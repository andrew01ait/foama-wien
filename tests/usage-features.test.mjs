import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {recordFeature,FOAMA_FEATURES} from '../pwa/src/usage-features.mjs';
import {createSiteWorker} from '../site/runtime.mjs';
import {localD1} from '../site/local-d1.mjs';
import {foamaInsights} from '../site/usage-insights.mjs';

const read=file=>readFileSync(new URL('../pwa/'+file,import.meta.url),'utf8');

test('only independent opt-in permits a visible trusted action; request contains no data beyond its category',()=>{
 const requests=[],store=new Map([['site-usage-opt-in-v1-pwa','yes'],['site-usage-opt-in-v1','yes']]);
 const target={localStorage:{getItem:k=>store.get(k)},isSecureContext:true,document:{visibilityState:'visible'},fetch:(...r)=>{requests.push(r);return Promise.resolve();}};
 target.top=target.self=target;
 recordFeature('route-search',true,target);
 assert.equal(requests.length,0);
 store.set('site-usage-feature-opt-in-v1','yes');
 recordFeature('route-search',false,target);
 recordFeature('place:private',true,target);
 target.document.visibilityState='hidden';
 recordFeature('route-search',true,target);
 target.document.visibilityState='visible';
 target.top={};
 recordFeature('route-search',true,target);
 target.top=target;
 recordFeature('route-search',true,target);
 store.set('site-usage-feature-opt-in-v1','no');
 recordFeature('favorite-open',true,target);
 assert.equal(requests.length,1);
 const [url,opts]=requests[0];
 assert.equal(url,'/usage/event');
 assert.equal(opts.credentials,'omit');
 assert.equal(opts.referrerPolicy,'origin');
 assert.equal(opts.mode,'same-origin');
 assert.equal(opts.keepalive,true);
 assert.deepEqual([...opts.body],[['kind','feature'],['feature','route-search']]);
});

test('validated route planning fires at the real planner call, not on automatic searches or invalid endpoints',async()=>{
 const source=read('src/journey-page.mjs');
 const start=source.indexOf('async function search('),end=source.indexOf('function plannedTime(',start);
 const execute=source.slice(start,end)+'\nsearch({trustedAction});';
 const reports=[],plans=[];
 function run(from,to,trustedAction){
  const state={from,to,revision:0,share:null};
  return runInNewContext(execute,{
   state,trustedAction,Date,document:{hidden:false},$:()=>({value:'now',scrollIntoView(){}}),
   busy(){},status(){},cancelSearch(){},invalidateResults(){},inJourneyArea:()=>true,
   coordinate:x=>x&&Number.isFinite(x.lat)&&Number.isFinite(x.lon),
   lookupPlace:async()=>false,recentDestinations:{remember(){},close(){}},settings:{modes:{}},
   client:{async plan(request){plans.push(request);return {journeys:[]};}},
   async ensureJourneyCities(){},journeyCities:()=>[],showResults(){},
   recordFeature:(id,user)=>{if(user===true)reports.push(id);},
  });
 }
 await run({lat:48,lon:16},{lat:48,lon:16},true);
 await run({lat:48,lon:16},{lat:48.2,lon:16.05},false);
 await run({lat:48,lon:16},{lat:48.2,lon:16.05},true);
 assert.equal(plans.length,2);
 assert.deepEqual(reports,['route-search']);
});

test('Foama worker rejects unknown feature values and unexpected identifiers, storing only coarse categories',async t=>{
 const db=localD1();t.after(()=>db.close());
 const worker=createSiteWorker({},{}), origin='https://foama.test';
 const post=form=>worker.fetch(new Request(origin+'/usage/event',{
   method:'POST',headers:{Origin:origin,'Sec-Fetch-Site':'same-origin'},body:new URLSearchParams(form),
 }),{DB:db},{});
 for(const feature of Object.keys(FOAMA_FEATURES))assert.equal((await post({kind:'feature',feature})).status,204);
 assert.equal((await post({kind:'feature',feature:'does-not-exist'})).status,404);
 assert.equal((await post({kind:'feature',feature:'favorite-open',id:'secret-station'})).status,404);
 const {results}=await db.prepare('SELECT * FROM site_usage_feature_daily ORDER BY feature').all();
 assert.deepEqual(results.map(x=>[x.feature,x.n,Object.keys(x).sort()]),Object.keys(FOAMA_FEATURES).sort().map(x=>[x,1,['day','feature','n']]));
});

test('device snapshot counts only joined unexpired pairs without IDs or a historical range',async t=>{
 const db=localD1();t.after(()=>db.close());
 for(const [id,guest,expires] of [['joined','guest',Date.now()+60000],['pending',null,Date.now()+60000],['expired','guest',Date.now()-1]]){
  await db.prepare('INSERT INTO foama_device_pairs(id,owner_hash,guest_hash,invite_hash,version,envelope,expires) VALUES (?,?,?,?,?,?,?)').bind(id,'owner',guest,null,1,'{}',expires).run();
 }
 const result=await foamaInsights(db);
 assert.equal(result.cards.length,1);
 assert.equal(result.cards[0].value,1);
 assert.match(result.cards[0].description,/kein Konto/i);
 assert.doesNotMatch(JSON.stringify(result),/pending|expired|joined|guest|owner/);
});
