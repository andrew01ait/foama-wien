import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import vm from 'node:vm';
import {jsonExportName} from '../pwa/src/export-file.mjs';
import * as diagnosticCore from '../pwa/src/diagnostic-core.mjs';

const pwa=new URL('../pwa/',import.meta.url);
const source=name=>readFile(new URL(name,pwa),'utf8');

test('installable pages provide the Apple Home Screen icon and the Safari installation guide',async()=>{
  const pages=(await readdir(pwa)).filter(name=>name.endsWith('.html'));
  const html=new Map(await Promise.all(pages.map(async name=>[name,await source(name)])));
  const home=html.get('index.html');
  const welcome=html.get('willkommen.html');
  const declaration=/<link rel="apple-touch-icon" sizes="180x180" href="([^"]+)">/;
  const icon=home.match(declaration)?.[1];
  assert.ok(icon);
  for(const [name,page] of html){
    if(!page.includes('rel="manifest"'))continue;
    assert.equal(page.match(declaration)?.[1],icon,name);
    assert.match(page,/<meta name="apple-mobile-web-app-title" content="foama-wien">/,name);
  }
  const png=await readFile(new URL(icon,pwa));
  assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a');
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20),png[24],png[25]],[180,180,8,2]);
  assert.deepEqual(await readFile(new URL('apple-touch-icon.png',pwa)),png);
  const worker=await source('sw.js');
  assert.ok(worker.includes(JSON.stringify(icon)));
  assert.ok(worker.includes(JSON.stringify('./apple-touch-icon.png')));
  const settings=home.match(/<details id="settingsApp"[\s\S]*?<\/details>/)?.[0]??'';
  assert.match(settings,/href="\.\/willkommen\.html#installieren" data-install-app/);
  const guide=welcome.match(/<article id="ios-install"[^>]*>([\s\S]*?)<\/article>/)?.[1]??'';
  assert.ok(guide.includes(`src="${icon}"`));
  assert.match(guide,/Safari[\s\S]*Teilen[\s\S]*Zu Home-Bildschirm hinzufügen[\s\S]*Als Web-App öffnen[\s\S]*Hinzufügen[\s\S]*Aktionen bearbeiten/);
});

test('the web app offers watch transfer from favorite settings',async()=>{
  const [home,journey,wear]=await Promise.all(['index.html','journey.html','wear.html'].map(source));
  const transferLink=/<a\b[^>]*\bhref="\.\/transfer\.html(?:[?#][^"]*)?"/g;
  const settings=home.match(/<details id="settingsFavorites"[\s\S]*?<\/details>/)?.[0]??'';
  assert.equal([...settings.matchAll(transferLink)].length,1);
  assert.equal([...home.matchAll(transferLink)].length,1);
  assert.equal([...journey.matchAll(transferLink)].length,0);
  assert.equal([...wear.matchAll(transferLink)].length,0);
});

test('each appearance choice has a labelled, non-interactive preview',async()=>{
  const home=await source('index.html');
  for(const [id,count] of [['themeChoices',4],['stationCardChoices',2],['departureDisplayChoices',2],['journeyDisplayChoices',2]]){
    const group=home.match(new RegExp(`<div id="${id}"[^>]+aria-labelledby="[^"]+"[\\s\\S]*?<\\/div>`))?.[0]??'';
    const choices=[...group.matchAll(/<button[^>]+aria-pressed="(?:true|false)"[^>]*>([\s\S]*?)<\/button>/g)];
    assert.equal(choices.length,count,id);
    for(const [,choice] of choices){
      assert.match(choice,/class="appearance-choice-name">\S/);
      assert.match(choice,/class="appearance-preview[^"]*"[^>]+aria-hidden="true"/);
      assert.match(choice,/class="appearance-description">\S/);
    }
  }
});

test('saved boards share the board settings disclosure while creation is directly accessible',async()=>{
  const app=await source('index.html');
  const settings=app.match(/<details id="boardSettings"[\s\S]*?<\/details>(?=\s*<div id="customBoardTools")/)?.[0]??'';
  assert.match(settings,/id="customBoardChoice"/);
  assert.match(settings,/id="customBoardEdit"/);
  assert.doesNotMatch(settings,/id="customBoardNew"/);
  assert.match(app,/<div id="customBoardTools"[^>]*>\s*<button[^>]*id="customBoardNew"/);
});

test('settings links open once and a reload clears even an old settings URL without opening the dialog',async()=>{
  const app=await source('src/app.mjs');
  const startup=new vm.Script(app.slice(app.indexOf('async function init(){'),app.indexOf('\ninit().catch('))+'\ninit();');
  const finished=new Error('Settings startup finished');
  const historyState={existing:'kept'};

  for(const flags of ['settings=1','debugging=1','settings=1&debugging=1']){
    const requested=new URL('https://app.example/?'+flags+'&tafel=1&verkehr=bahn#favoriten');
    const cleared='https://app.example/?tafel=1&verkehr=bahn#favoriten';
    let current=requested,openings=0,replacements=0;
    async function launch(type){
      await assert.rejects(startup.runInNewContext({
        mountDeviceSync(){},
        URL,URLSearchParams,location:current,
        window:{history:{state:historyState,replaceState(saved,_title,url){
          assert.equal(saved,historyState);
          current=new URL(url);
          replacements++;
        }}},
        performance:{getEntriesByType:()=>[{type}]},
        state:{config:{}},journeyStationFrame:null,journeySettingsFrame:false,fetchJson:async()=>({}),configureUI(){},bindEvents(){},appUpdates:{start(){}},
        $:()=>({showModal(){openings++;}}),
        ensureFavoriteCatalogue(){throw finished;}
      }),error=>error===finished);
    }

    await launch('navigate');
    assert.equal(current.href,cleared);
    assert.equal(openings,1);
    assert.equal(replacements,1);

    await launch('reload');
    assert.equal(openings,1);
    assert.equal(replacements,1);

    current=requested;
    await launch('reload');
    assert.equal(current.href,cleared);
    assert.equal(openings,1);
    assert.equal(replacements,2);
  }
});

test('embedded journey settings keep their address and notify the parent when opened and closed',async()=>{
  const app=await source('src/app.mjs');
  const startup=new vm.Script(app.slice(app.indexOf('async function init(){'),app.indexOf('\ninit().catch('))+'\ninit();');
  const finished=new Error('Settings startup finished');
  const request=new URL('https://app.example/?settings=journey');
  const dialog=new EventTarget(), link={}, messages=[];
  dialog.showModal=()=>{dialog.open=true;};
  dialog.querySelectorAll=()=>[link];
  const document={documentElement:{dataset:{}}};
  await assert.rejects(startup.runInNewContext({
    mountDeviceSync(){},URL,location:request,document,journeyStationFrame:null,journeySettingsFrame:true,
    window:{parent:{postMessage(...message){messages.push(message);}}},
    state:{config:{}},fetchJson:async()=>({}),configureUI(){},bindEvents(){},appUpdates:{start(){}},
    $:()=>dialog,ensureFavoriteCatalogue(){throw finished;}
  }),error=>error===finished);
  assert.equal(document.documentElement.dataset.journeySettings,'true');
  assert.equal(dialog.open,true);
  assert.equal(link.target,'_top');
  assert.deepEqual(messages,[['foama-journey-settings-ready',request.origin]]);
  dialog.dispatchEvent(new Event('close'));
  assert.deepEqual(messages.at(-1),['foama-journey-settings-close',request.origin]);
});

test('diagnostics controls export valid JSON after hosting success and network failure',async()=>{
  const elements=new Map(),downloads=[],requests=[],timers=new Set();
  const element=id=>{
    if(!elements.has(id))elements.set(id,{value:id==='stopId'?'4111':'',checked:false,
      textContent:'',innerHTML:'',handlers:{},addEventListener(type,fn){this.handlers[type]=fn;}});
    return elements.get(id);
  };
  const storage=new Map([
    ['foama.settings.v1','PRIVATE_SETTINGS_SENTINEL'],
    ['foama.favorites.v1','PRIVATE_FAVORITES_SENTINEL'],
    ['position','PRIVATE_LOCATION_SENTINEL']
  ]);
  const config=await source('config.json');
  const context=vm.createContext({diagnosticCore,jsonExportName,TypeError,Date,JSON,URL,Blob,
    AbortController,performance,console,confirm:()=>true,
    setTimeout(fn,ms){const timer=setTimeout(fn,ms);timers.add(timer);return timer;},
    clearTimeout,
    localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)},
    location:{protocol:'https:'},
    window:{isSecureContext:true,addEventListener(){}},
    navigator:{onLine:true,serviceWorker:{controller:{},addEventListener(){},register:async()=>({})}},
    document:{getElementById:element,body:{append(){}},createElement(){return {
      click(){downloads.push({url:this.href,filename:this.download});},remove(){}
    };}},
    fetch:async url=>{
      requests.push(String(url));
      if(String(url).startsWith('./config.json'))return new Response(config,{status:200,headers:{'Content-Type':'application/json'}});
      throw new TypeError('Simulated browser network failure');
    }
  });
  const diagnosticSource=(await source('src/diagnostics.mjs')).replace(/import \{jsonExportName\} from '[^']+';\n/,'').replace(
    /import\s*\{([\s\S]*?)\}\s*from '\.\/diagnostic-core\.mjs(?:\?v=[0-9.]+)?';/,
    'const {$1}=diagnosticCore;');
  try{
    new vm.Script(diagnosticSource).runInContext(context);
    assert.equal(requests.length,0,'opening diagnostics must not query the transport API');
    const waitForCount=async count=>{
      for(let i=0;i<30&&element('eventsCount').textContent!==String(count);i++)await new Promise(setImmediate);
      assert.equal(element('eventsCount').textContent,String(count));
    };
    element('testHosting').handlers.click();await waitForCount(1);
    element('testMonitor').handlers.click();await waitForCount(2);
    element('testMonitor').handlers.click();
    assert.equal(requests.length,2,'rate limit must also cover failed network calls');
    element('downloadLog').handlers.click();
    assert.equal(downloads.length,1);
    assert.match(downloads[0].filename,/^\d{8}_foama-wien-api-diagnose\.json$/);
    const text=await (await fetch(downloads[0].url)).text();
    const report=JSON.parse(text);
    assert.equal(report.format,'foama-wien-api-diagnose-v1');
    assert.equal(report.version,'0.18.25');
    assert.equal(report.events[0].category,'hosting-ok');
    assert.equal(report.events[0].httpStatus,200);
    assert.equal(report.events[1].category,'browser-network');
    assert.equal(report.events[1].httpStatus,null);
    assert.equal(report.optionalPublicTransportResponse,undefined);
    assert.equal(report.environment.secureContext,true);
    assert.ok(!text.includes('PRIVATE_'),'export must exclude unrelated local data');
    URL.revokeObjectURL(downloads[0].url);
  }finally{for(const timer of timers)clearTimeout(timer);}
});

test('the app and offline shell use the current release of the display modules',async()=>{
  const boardModules=['departure-board','intercity-board','custom-board','custom-board-editor','custom-board-model',
    'board-station-picker','board-operator-picker','board-filters','board-identity','board-cards','nearby-rail',
    'favorite-state','favorite-picker','favorite-transit','station-search','compact-stations','compact-view'].map(name=>`src/${name}.mjs`);
  const releaseAssets=new Set(['src/device-sync-ui.mjs','src/device-sync-crypto.mjs','src/device-sync-model.mjs','src/device-sync-client.mjs','src/app.mjs','src/journey-page.mjs','src/journey-display.mjs','src/journey-timeline.mjs','src/journey-favorites.mjs','src/journey-overview.mjs','src/journey-recents.mjs','src/transport-controls.mjs','src/app-masthead.mjs','config.json','appearance.css','departure-board.css','departure-display.css','journey.css','compact-stations.css','transfer.css','src/transfer-page.mjs','src/transfer.mjs','src/commuter-transfer.mjs','data/intercity/stations.json',...boardModules]);
  const version=JSON.parse(await source('config.json')).version;
  const root='https://app.example/';
  const modules=['index.html','journey.html','transfer.html','sw.js','src/app.mjs','src/journey-page.mjs','src/journey-timeline.mjs','src/transfer-page.mjs','src/transfer.mjs','src/commuter-transfer.mjs','src/vehicle-map.mjs','src/vehicle-page.mjs','src/vehicle-strip.mjs',...boardModules];
  const files=await Promise.all(modules.map(path=>source(path)));
  const precached=new Set(), references=[];
  for(const [index, path] of modules.entries()){
    for(const match of files[index].matchAll(/['"](\.\/[^'"\s?]+\?v=[^'"\s]+)['"]/g)){
      const url=new URL(match[1],new URL(path,root)), asset=url.pathname.slice(1);
      if(!releaseAssets.has(asset))continue;
      assert.equal(url.searchParams.get('v'),version,`${path} must load the current ${asset}`);
      if(path==='sw.js')precached.add(url.href);
      else references.push(url.href);
    }
  }
  for(const asset of releaseAssets)assert.ok([...precached].some(url=>new URL(url).pathname===`/${asset}`),asset);
  for(const url of references)assert.ok(precached.has(url),`${url} must also work offline`);
});

test('service worker installs the complete shell and serves app and diagnostics offline',async()=>{
  const origin='https://foama-wien.endruuu.chatgpt.site';
  const handlers={},stores=new Map([['foama-old-shell',new Map()]]);
  let claimed=false,skipped=false,networkCalls=0;
  const absolute=path=>new URL(typeof path==='string'?path:path.url,origin+'/').href;
  const caches={
    async open(name){
      if(!stores.has(name))stores.set(name,new Map());
      const store=stores.get(name);
      return {async put(req,res){store.set(absolute(req),res);}};
    },
    async match(req){for(const store of stores.values()){
      const response=store.get(absolute(req));if(response)return response.clone();
    }},
    async keys(){return [...stores.keys()];},
    async delete(key){return stores.delete(key);}
  };
  const pushSource=await source('src/push-worker.js');
  let context,onlineInstall=true;
  context=vm.createContext({caches,URL,Promise,location:{origin},importScripts(){new vm.Script(pushSource).runInContext(context);},
    self:{location:{href:origin+'/sw.js'},addEventListener:(type,fn)=>handlers[type]=fn,skipWaiting:async()=>{skipped=true;},clients:{claim:async()=>{claimed=true;}}},
    fetch:async input=>{
      if(!onlineInstall){networkCalls++;throw Error('offline');}
      const path=new URL(absolute(input)).pathname;
      return new Response(await readFile(new URL(path==='/'?'index.html':path.slice(1),pwa)));
    }
  });
  new vm.Script(await source('sw.js')).runInContext(context);
  for(const type of ['install','activate']){
    let pending;handlers[type]({waitUntil:promise=>pending=promise});await pending;
  }
  onlineInstall=false;
  assert.equal(claimed,true);
  assert.equal(skipped,false,'installing an update must not activate it without the user action');
  let activation;handlers.message({data:{type:'FOAMA_ACTIVATE_UPDATE'},waitUntil:promise=>activation=promise});await activation;
  assert.equal(skipped,true,'the update action explicitly activates the waiting worker');
  assert.equal(stores.has('foama-old-shell'),false);
  for(const path of ['/','/diagnose.html','/staedte.html','/willkommen.html','/impressum.html','/licenses.html','/wear.html','/src/site-theme.js?v=0.12.18','/site-pages.css?v=0.12.18','/fahrplan.html','/linienkarte.html','/src/line-map-page.mjs?v=0.12.18','/src/timetable-pdf.mjs?v=0.12.18','/src/journey-overview.mjs?v=0.18.25','/src/journey-recents.mjs?v=0.18.25','/src/install.mjs','/manifest.webmanifest','/departure-display.css?v=0.18.25','/style.css?v=0.18.25','/departure-board.css?v=0.18.25','/src/departure-board.mjs?v=0.18.25','/src/board-nearby.mjs?v=0.18.25','/src/intercity-board.mjs?v=0.18.25','/src/board-calls.mjs?v=0.13.6','/src/custom-board-map.mjs?v=0.13.8','/src/walking-map.mjs?v=0.13.6','/src/board-filters.mjs?v=0.18.25','/data/cities/innsbruck.json?v=0.13.0','/vendor/doto/doto-latin.woff2','/vendor/doto/doto-latin-ext.woff2']){
    let pending;handlers.fetch({request:new Request(origin+path),respondWith:promise=>pending=promise});
    const response=await pending;assert.equal(response.status,200);assert.ok((await response.text()).length>0);
  }
  let intercepted=false;
  handlers.fetch({request:new Request(origin+'/config.json?diagnostic=hosting'),respondWith(){intercepted=true;}});
  assert.equal(intercepted,false,'hosting diagnosis must measure the network');
  assert.equal(networkCalls,1,'manifest revalidates once, then uses the offline fallback');
  let navigation;handlers.fetch({request:{url:origin+'/linienkarte.html?linie=U1',method:'GET',mode:'navigate'},respondWith:promise=>navigation=promise});
  assert.match(await (await navigation).text(),/Geografische Linienkarte/,'offline navigation returns the map page, not the monitor');
  let mapDataIntercepted=false;handlers.fetch({request:new Request(origin+'/data/line-maps/wien/index.json'),respondWith(){mapDataIntercepted=true;}});
  assert.equal(mapDataIntercepted,false,'map packages use the versioned data cache, not unversioned shell caching');
});
