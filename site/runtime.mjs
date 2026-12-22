import {FOAMA_FEATURES} from '../pwa/src/usage-features.mjs';
import {foamaInsights} from './usage-insights.mjs';
import {handleAnalytics,recordDataExchange} from './site-analytics.mjs';
import {serveNativeRelease,nativeReleaseApi} from './native-releases.mjs';
import {createWearApproach} from './wear-approach.mjs';
import {CITY_PROFILES} from '../pwa/src/city-profiles.mjs';
// Serves the retained PWA and its fixed-endpoint API relay from one HTTPS origin.
export function createSiteWorker(apiWorker,assets){
  let pushCatalog=null,regionalCatalog=null;
  let wearApproach;
  const fromBase64=asset=>Uint8Array.from(atob(asset.base64),char=>char.charCodeAt(0));
  const readJson=path=>assets[path]?JSON.parse(new TextDecoder().decode(fromBase64(assets[path]))):null;
  const regional=()=>regionalCatalog??=Object.keys(CITY_PROFILES).filter(city=>city!=='wien').flatMap(city=>readJson('/data/cities/'+city+'.json')?.stops||[]);
  let intercityCatalog;
  const scheduleFiles=Object.keys(assets).filter(path=>path.startsWith('/data/intercity/')&&path.endsWith('.json.gz'));
  const datasetCache=new Map();
  async function readSchedule(path){
    if(datasetCache.has(path))return datasetCache.get(path);
    // Retain parsed values only. The decoding stream belongs to the current request.
    const data=await new Response(new Blob([fromBase64(assets[path])]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
    if(datasetCache.size>=8)datasetCache.delete(datasetCache.keys().next().value);
    datasetCache.set(path,data);
    return data;
  }
  const schedule=(kind,city,id)=>Promise.all(scheduleFiles.filter(path=>{
    if(!path.startsWith('/data/intercity/'+kind+'-'+city+'-'))return false;
    return kind!=='urban'||path.endsWith('-'+(Number(id.split(':').at(-1))%32)+'.json.gz');
  }).map(readSchedule));
  const catalogue=()=>pushCatalog??=(assets['/data/stops.json']?JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(assets['/data/stops.json'].base64),character=>character.charCodeAt(0)))).stops:[]);
  return {scheduled(controller,env,ctx){return apiWorker.scheduled?.(controller,env,ctx);},async fetch(request,env,ctx){
    const url=new URL(request.url);
    if(url.pathname==='/admin'||url.pathname.startsWith('/admin/')||url.pathname.startsWith('/usage/')){
      const analytics=await handleAnalytics(request,env.DB,{name:'Foama Wien',ownerEmailHash:env.ADMIN_OWNER_EMAIL_HASH,exchanges:['device-sync','phone-transfer'],features:FOAMA_FEATURES,publicLanding:true,insights:foamaInsights,theme:{
        scheme:'light',bg:'#f2ead7',panel:'#fffaf0',line:'#2e2921',ink:'#26221b',muted:'#5b5040',
        accent:'#af2b22',blue:'#283e93',amber:'#805305',violet:'#495996',rose:'#a32e4a',
        orange:'#914318',lime:'#386629',onAccent:'#ffffff',radius:16,controlRadius:9,
        shadow:'offset',mark:'fw',kicker:'Privater Abfahrtsmonitor',
      }});
      if(analytics)return analytics;
    }
    if(['/share-location','/share-target'].includes(url.pathname)&&request.method==='POST')return apiWorker.fetch(request,env,ctx);
    if(url.pathname==='/api/wear/approach'){
      wearApproach??=createWearApproach({assets});
      return wearApproach(request,internal=>apiWorker.fetch(internal,{...env,LINE_STOPS:catalogue()},ctx));
    }
    const native=await nativeReleaseApi(request,env,assets,ctx)||await serveNativeRelease(request,env,assets,ctx);if(native)return native;
    const bundledCatalogue=url.pathname==='/api/stops-index'&&['GET','HEAD'].includes(request.method)&&assets['/data/stops.json'];
    if((url.pathname.startsWith('/api/')&&!bundledCatalogue)||url.pathname==='/mcp'){
      // An accepted PUT here means the authenticated encrypted payload was stored.
      // Never derive analytics from the URL's identifiers, payload, headers or read polling.
      const exchange=request.method==='PUT'&&(
        /^\/api\/devices\/pairs\/[A-Za-z0-9_-]{22}\/?$/.test(url.pathname)?'device-sync':
        /^\/api\/transfer\/[A-Za-z0-9_-]{32}$/.test(url.pathname)?'phone-transfer':null
      );
      if(exchange){
        const response=await apiWorker.fetch(request,env,ctx);
        if(response.status===200&&env.DB&&ctx?.waitUntil)ctx.waitUntil(recordDataExchange(env.DB,exchange));
        return response;
      }
      if(url.pathname.startsWith('/api/push/')){
        return apiWorker.fetch(request,{...env,PUSH_STOPS:catalogue()},ctx);
      }
      if(url.pathname==='/api/monitor')return apiWorker.fetch(request,{...env,LINE_STOPS:catalogue()},ctx);
      if(url.pathname==='/api/regional/board')return apiWorker.fetch(request,{...env,REGIONAL_STOPS:regional(),INTERCITY_DATA:schedule},ctx);
      if(url.pathname==='/api/intercity/board')return apiWorker.fetch(request,{...env,INTERCITY_DATA:schedule,INTERCITY_CATALOG:intercityCatalog??=readJson('/data/intercity/stations.json')},ctx);
      if(url.pathname.startsWith('/api/journeys/'))return apiWorker.fetch(request,{...env,JOURNEY_STOPS:[...catalogue(),...regional()]},ctx);
      return apiWorker.fetch(request,env,ctx);
    }
    if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
    let path=bundledCatalogue?'/data/stops.json':url.pathname;
    if(path==='/')path='/index.html';
    if(path==='/diagnose'||path==='/diagnose/')path='/diagnose.html';
    const asset=assets[path];
    if(!asset)return new Response('Not found',{status:404,headers:{'content-type':'text/plain;charset=utf-8'}});
    const body=request.method==='HEAD'?null:Uint8Array.from(atob(asset.base64),character=>character.charCodeAt(0));
    const headers={'content-type':asset.type,'cache-control':'no-cache',
      'permissions-policy':'geolocation=(self), accelerometer=(self)','x-content-type-options':'nosniff'};
    if(path==='/transfer.html'){headers['referrer-policy']='no-referrer';headers['cache-control']='no-store';}
    if(path.startsWith('/apk/')&&path.endsWith('.apk'))headers['content-disposition']='attachment; filename="'+path.split('/').pop()+'"';
    return new Response(body,{headers});
  }};
}
