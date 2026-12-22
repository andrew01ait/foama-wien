import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSiteWorker} from '../site/runtime.mjs';
import {localD1} from '../site/local-d1.mjs';
import apiWorker from '../cloudflare/src/index.js';
import {transferHash} from '../cloudflare/src/transfer-relay.mjs';
import {secretHash,randomSecret} from '../pwa/src/device-sync-crypto.mjs';
import {chartBuckets,classifyDevice,handleAnalytics,recordDataExchange} from '../site/site-analytics.mjs';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const base='https://foama.test';
const worker=createSiteWorker({fetch(){assert.fail('analytics must not enter the transit API');}},
 Object.fromEntries(['index.html','willkommen.html'].map(name=>['/'+name,{type:'text/html',base64:readFileSync(new URL('../pwa/'+name,import.meta.url)).toString('base64')}])));
const nav={'Sec-Fetch-Mode':'navigate','Sec-Fetch-Dest':'document','User-Agent':'Mozilla/5.0'};
const bodyHeaders={Origin:base,'Sec-Fetch-Site':'same-origin'};
const get=(path,headers={})=>new Request(base+path,{headers:{...nav,...headers}});
const post=(path,headers={},form)=>new Request(base+path,{method:'POST',headers:{...bodyHeaders,...headers},body:form?new URLSearchParams(form):undefined});

test('public landing counts the visible page once, never a prefetch, iframe, or app-root request',async t=>{
 const db=localD1();t.after(()=>db.close());
 const jobs=[],ctx={waitUntil(job){jobs.push(job);}};
 const visit=(path,headers={})=>worker.fetch(get(path,headers),{DB:db},ctx);
 assert.match(await (await visit('/willkommen.html')).text(), /src="\/usage\/landing.js"/);
 assert.doesNotMatch(await (await visit('/')).text(), /src="\/usage\/landing.js"/);
 await Promise.all(jobs);
 assert.equal((await db.prepare('SELECT * FROM site_usage_daily').all()).results.length,0);
 const file=await (await visit('/usage/landing.js')).text();
 const handlers={},pending=[],events=[];
 const document={visibilityState:'hidden',prerendering:true,referrer:'https://www.google.at/search?q=do-not-retain',addEventListener:(key,handler)=>handlers[key]=handler};
 const window={isSecureContext:true};window.top=window.self=window;
 const fetch=(path,opts)=>{
   const headers=opts.referrerPolicy==='origin'?{}:{Origin:'null'};
   events.push(opts);
   const p=worker.fetch(post(path,{...headers,'User-Agent':'Mozilla/5.0 (Windows NT 10.0)'},opts.body),{DB:db},ctx);
   pending.push(p);return p;
 };
 const run=(pathname,window)=>runInNewContext(file,{document,window,location:{pathname,hostname:'foama.test'},URL,URLSearchParams,fetch});
 run('/willkommen.html',window);
 assert.equal(events.length,0);
 document.prerendering=false;document.visibilityState='visible';
 handlers.prerenderingchange();handlers.visibilitychange();
 run('/',window);run('/willkommen.html',{...window,top:{}});
 assert.equal(events.length,1);
 assert.equal(events[0].mode,'same-origin');assert.equal(events[0].credentials,'omit');
 assert.deepEqual([...events[0].body],[['kind','landing'],['source','Google']]);
 assert.equal((await pending[0]).status,204);
 const {results}=await db.prepare('SELECT kind,source,country,n FROM site_usage_daily').all();
 assert.deepEqual(results.map(r=>({...r})),[{kind:'landing',source:'Google',country:'',n:1}]);
 const device=await db.prepare("SELECT device,n FROM site_usage_device_daily WHERE kind='landing'").first();
 assert.deepEqual({...device},{device:'computer',n:1});
 assert.equal((await worker.fetch(post('/usage/event',{'Origin':'null'},{kind:'pwa'}),{DB:db},ctx)).status,404);
 assert.equal((await worker.fetch(post('/usage/event',{'Origin':'https://other.invalid'},{kind:'pwa'}),{DB:db},ctx)).status,404);
 assert.equal((await worker.fetch(post('/usage/event',{},{kind:'pwa'}),{DB:db},ctx)).status,204);
 assert.equal((await db.prepare("SELECT n FROM site_usage_daily WHERE kind='pwa'").first()).n,1);
});

test('admin reaches the branded login without fetch metadata; requests not rendering a document get no private HTML',async t=>{
 const db=localD1();t.after(()=>db.close());
 const ctx={waitUntil(){}};
 const bare=await worker.fetch(new Request(base+'/admin'),{DB:db},ctx);
 assert.equal(bare.status,200);
 assert.match(bare.headers.get('Cache-Control'),/no-store/);
 const login=await bare.text();
 assert.match(login,/Mit ChatGPT anmelden/);
 assert.match(login,/--bg:#f2ead7/);
 const embedded=await worker.fetch(get('/admin',{'Sec-Fetch-Dest':'iframe'}),{DB:db},ctx);
 assert.equal(embedded.status,403);
 assert.match(await embedded.text(),/in neuem Tab öffnen/);
 assert.equal(classifyDevice(new Headers({'User-Agent':'Mozilla/5.0 (Linux; Android 15; Pixel) Mobile'})),'phone');
 assert.equal(classifyDevice(new Headers({'User-Agent':'Mozilla/5.0 (iPad; CPU OS 16_1 like Mac OS X)'})),'tablet');
 assert.equal(classifyDevice(new Headers({'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'})),'computer');
 assert.equal(classifyDevice(new Headers()),'unknown');
});
test('password onboarding, exchange chart and logout use the migrated local D1 binding',async t=>{
 const db=localD1();t.after(()=>db.close());
 const email='admin@test.invalid';
 const cfg={name:'Foama (Test)',ownerEmailHash:createHash('sha256').update(email).digest('hex'),exchanges:['device-sync','phone-transfer']};
 const owner={'oai-authenticated-user-id':'synthetic-owner','oai-authenticated-user-email':email};
 const call=r=>handleAnalytics(r,db,cfg);
 const secret='Synthetic-form-test-passphrase';
 assert.match(await (await call(get('/admin',owner))).text(),/Passwort festlegen/);
 const setup=await call(post('/admin/setup',owner,{password:secret,confirm:secret}));
 assert.equal(setup.status,303);
 const cookie=setup.headers.get('set-cookie');
 assert.match(cookie,/HttpOnly; SameSite=Strict/);
 assert.match(cookie,/Path=\/admin;.*Secure/);
 const auth={...owner,Cookie:cookie.split(';')[0]};
 const day=new Date().toISOString().slice(0,10);
 assert.equal((await call(post('/admin/android',auth,{day,users:'14'}))).status,404);
 await recordDataExchange(db,'device-sync');
 await recordDataExchange(db,'phone-transfer');
 const result=await call(get('/admin?tage=7',auth));
 assert.equal(result.status,200);
 const page=await result.text();
 assert.match(page,/7 Tage/);
 assert.match(page,/Geräte · Landingpage/);
 assert.match(page,/Länder · Top 10/);
 assert.match(page,/Geräteabgleich/);
 assert.match(page,/Übertragung zwischen App und Website/);
 assert.doesNotMatch(page,/Play.Console|\/admin\/android/);
 assert.match(page,/<svg class="plot plot-bars"/);
 assert.equal((await call(post('/admin/abmelden',auth))).status,303);
 assert.match(await (await call(get('/admin',auth))).text(),/Admin anmelden/);
 const accounts=await db.prepare('SELECT * FROM site_usage_admin').all();
 assert.doesNotMatch(JSON.stringify(accounts),/Synthetic-form-test-passphrase/);
});

test('actual device and QR relay routes count committed uploads, not create/claim, reads, deletes, failed writes or metadata',async t=>{
 const db=localD1();t.after(()=>db.close());
 const jobs=[],ctx={waitUntil(job){jobs.push(job);}};
 const served=createSiteWorker(apiWorker,{
  '/data/timetables/wien/watch.json':{type:'application/json',base64:Buffer.from('{}').toString('base64')},
  '/data/timetables/wien/watch-60baec0d98320892b6d0.zip':{type:'application/zip',base64:Buffer.from('fixture').toString('base64')},
 });
 const call=(path,method,headers={},value)=>served.fetch(new Request(base+path,{
  method,headers:{...(value?{'Content-Type':'application/json'}:{}),...headers},
  body:value?JSON.stringify(value):undefined,
 }),{DB:db},ctx);
 const id='A'.repeat(22), versioned='/api/devices/pairs/'+id;
 const auth=randomSecret(), invite=randomSecret(), guest=randomSecret();
 const envelope={v:1,iv:'a'.repeat(16),ciphertext:'b'.repeat(24)};
 const accepted={expectedVersion:1,envelope};
 assert.equal((await call('/api/devices/pairs','POST',{},{
  id,ownerHash:await secretHash(auth),inviteHash:await secretHash(invite),envelope,
 })).status,201);
 assert.equal((await call(versioned+'/join','POST',{},{token:invite,guestHash:await secretHash(guest)})).status,200);
 assert.equal((await call(versioned,'GET',{Authorization:'Bearer '+auth})).status,200);
 assert.equal((await call(versioned,'PUT',{},accepted)).status,401);
 const writes=await Promise.all([call(versioned,'PUT',{Authorization:'Bearer '+guest},accepted),call(versioned,'PUT',{Authorization:'Bearer '+auth},accepted)]);
 assert.deepEqual(writes.map(r=>r.status).sort(),[200,409]);
 assert.equal((await call(versioned,'DELETE',{Authorization:'Bearer '+auth})).status,200);

 const token='B'.repeat(32),read='C'.repeat(32),write='D'.repeat(32),qr='/api/transfer/'+token;
 assert.equal((await call('/api/transfer/session','POST',{},{
  token,readHash:await transferHash(read),writeHash:await transferHash(write),direction:'to-watch',
 })).status,201);
 assert.equal((await call(qr,'GET',{'X-Transfer-Secret':read})).status,200);
 const qrEnvelope={iv:envelope.iv,ciphertext:envelope.ciphertext};
 assert.equal((await call(qr,'PUT',{'X-Transfer-Secret':read},qrEnvelope)).status,403);
 assert.equal((await call(qr,'PUT',{'X-Transfer-Secret':write},qrEnvelope)).status,200);
 assert.equal((await call(qr,'PUT',{'X-Transfer-Secret':write},qrEnvelope)).status,409);
 assert.equal((await call(qr,'DELETE',{'X-Transfer-Secret':read})).status,200);
 assert.equal((await call('/data/timetables/wien/watch.json','GET')).status,200);
 assert.equal((await call('/data/timetables/wien/watch-60baec0d98320892b6d0.zip','GET')).status,200);
 await Promise.all(jobs);
 const {results}=await db.prepare('SELECT * FROM site_usage_exchanges ORDER BY kind').all();
 const day=new Date().toISOString().slice(0,10);
 assert.deepEqual(results.map(r=>({...r})),[{day,kind:'device-sync',n:1},{day,kind:'phone-transfer',n:1}]);
});

test('dashboard renders grouped website bars, stacked action counts and places device snapshot below usage',async t=>{
 const db=localD1();t.after(()=>db.close());
 const email='local-chart-test@tests.invalid';
 const cfg={name:'Foama (Test)',ownerEmailHash:createHash('sha256').update(email).digest('hex'),
  features:{'route-search':'A nach B: Planung gestartet','favorite-open':'Favorit geöffnet'},
  exchanges:['device-sync'],
  insights:async()=>({title:'Aktive Gerätepaarungen · Momentaufnahme',cards:[{label:'Gekoppelt',value:1}]})};
 const owner={'oai-authenticated-user-id':'local-chart-test-owner','oai-authenticated-user-email':email};
 const call=r=>handleAnalytics(r,db,cfg);
 const secret='Synthetic-chart-fixture-passphrase';
 const setup=await call(post('/admin/setup',owner,{password:secret,confirm:secret}));
 assert.equal(setup.status,303);
 const auth={...owner,Cookie:setup.headers.get('set-cookie').split(';')[0]};
 const day=new Date().toISOString().slice(0,10);
 await db.prepare('INSERT INTO site_usage_daily(day,kind,source,country,n) VALUES (?,?,?,?,?)').bind(day,'landing','Google','AT',7).run();
 await db.prepare('INSERT INTO site_usage_daily(day,kind,source,country,n) VALUES (?,?,?,?,?)').bind(day,'pwa','','',3).run();
 await db.prepare('INSERT INTO site_usage_feature_daily(day,feature,n) VALUES (?,?,?)').bind(day,'route-search',5).run();
 await db.prepare('INSERT INTO site_usage_feature_daily(day,feature,n) VALUES (?,?,?)').bind(day,'favorite-open',2).run();
 await recordDataExchange(db,'device-sync');
 for(const [span,group] of [[7,'day'],[30,'week'],[90,'week']]){
  const response=await call(get('/admin?tage='+span,auth));
  assert.equal(response.status,200);
  const html=await response.text();
  assert.equal((html.match(new RegExp('data-grouping="'+group+'"','g'))??[]).length,3);
  assert.match(html,/<rect class="timeline-bar"/);
  assert.match(html,/A nach B: Planung gestartet: 5/);
  assert.match(html,/Favorit geöffnet: 2/);
  assert.match(html,/Werte als Tabelle/);
  assert(html.indexOf('Web-Nutzung im Verlauf')<html.indexOf('Funktionen im Verlauf'));
  assert(html.indexOf('Funktionen im Verlauf')<html.indexOf('Datenaustausch mit der Website'));
  assert(html.indexOf('Datenaustausch mit der Website')<html.indexOf('Woher kamen die Aufrufe?'));
  assert(html.indexOf('Datenaustausch mit der Website')<html.indexOf('Aktive Gerätepaarungen · Momentaufnahme'));
 }
});

test('seven-day buckets count only actual selected dates and retain integer totals',()=>{
 const rows=Array.from({length:30},(_,i)=>({day:'fixture-'+i,landing:2,pwa:1}));
 const specs=[{key:'landing'},{key:'pwa'}];
 const blocks=chartBuckets(rows,specs,30);
 assert.deepEqual(blocks.map(x=>x.length),[2,7,7,7,7]);
 assert.deepEqual(blocks[0],{from:'fixture-0',to:'fixture-1',length:2,partial:true,values:{landing:4,pwa:2}});
 assert.equal(blocks.reduce((n,x)=>n+x.values.landing,0),60);
 assert.deepEqual(chartBuckets(rows.slice(0,7),specs,7).map(b=>b.length),Array(7).fill(1));
});
