export const FOAMA_FEATURES=Object.freeze({
 'route-search':'A nach B: Planung gestartet',
 'favorite-open':'Favorit geöffnet',
 'favorite-add':'Favorit gespeichert',
 'nearby-stop-open':'Haltestelle in der Nähe geöffnet',
 'departures-board-open':'Konkrete Abfahrtstafel geöffnet'
});
export function recordFeature(feature,trustedAction,target=globalThis.window){
 if(trustedAction!==true||!Object.hasOwn(FOAMA_FEATURES,feature))return;
 try{
  if(!target?.isSecureContext||target.top!==target.self||target.document.visibilityState!=='visible'||
    target.localStorage.getItem('site-usage-feature-opt-in-v1')!=='yes')return;
  void target.fetch('/usage/event',{method:'POST',credentials:'omit',keepalive:true,
   mode:'same-origin',referrerPolicy:'origin',body:new URLSearchParams({kind:'feature',feature})}).catch(()=>{});
 }catch{ /* Measurement must not interrupt Foama or persist retry state. */ }
}
