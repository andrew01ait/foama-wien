export const themePreference=value=>['system','dark','light','stadtplan'].includes(value)?value:'system';

export function applyDepartureDisplay(value, doc = document) {
 const display = value === 'matrix' ? 'matrix' : 'standard';
 doc.documentElement.dataset.departureDisplay = display;
 for (const button of doc.querySelectorAll('[data-departure-display-choice]')) {
  button.setAttribute('aria-pressed', String(button.dataset.departureDisplayChoice === display));
 }
 return display;
}

export function createThemeController({doc=document,win=window,preference='system'}={}){
 let selected=themePreference(preference);
 const media=win.matchMedia?.('(prefers-color-scheme: dark)')||{matches:false};
 function apply(){
  const cityMap=selected==='stadtplan';
  const effective=selected==='system'?(media.matches?'dark':'light'):cityMap?'light':selected;
  const root=doc.documentElement;
  root.dataset.theme=effective;
  if(cityMap)root.dataset.appStyle=selected;
  else delete root.dataset.appStyle;
  root.style.colorScheme=effective;
  const chromeColor=cityMap?'#f2ead7':effective==='dark'?'#0e2538':'#edf4f7';
  doc.querySelector('meta[name="theme-color"]')?.setAttribute('content',chromeColor);
  for(const button of doc.querySelectorAll('[data-theme-choice]'))button.setAttribute('aria-pressed',String(button.dataset.themeChoice===selected));
  return effective;
 }
 const changed=()=>{if(selected==='system')apply();};
 if(media.addEventListener)media.addEventListener('change',changed);else media.addListener?.(changed);
 apply();
 return {set(value){selected=themePreference(value);return apply();},get preference(){return selected;},get effective(){return doc.documentElement.dataset.theme;},
  dispose(){if(media.removeEventListener)media.removeEventListener('change',changed);else media.removeListener?.(changed);}};
}
