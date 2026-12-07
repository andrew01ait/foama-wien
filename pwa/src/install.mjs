// The browser owns installation. Instructions stay available without an install event.
export function installPlatform({userAgent='', platform='', maxTouchPoints=0}={}) {
 if (/iPad|iPhone|iPod/i.test(userAgent) || (platform==='MacIntel' && maxTouchPoints>1)) return 'ios';
 return /Android/i.test(userAgent) ? 'android' : 'desktop';
}
export function mountInstall({win, doc, nav}) {
 const mode=win.matchMedia('(display-mode: standalone)');
 const platform=installPlatform(nav);
 const panels=doc.querySelectorAll('[data-install-panel]');
 const actions=doc.querySelectorAll('[data-install-app]');
 const statuses=doc.querySelectorAll('[data-install-status]');
 let deferred=null, confirmed=false;
 const installed=()=>confirmed||mode.matches||nav.standalone===true;
 function refresh(){
  for(const panel of panels) panel.hidden=installed();
  for(const action of actions) action.hidden=installed();
  for(const status of statuses) status.hidden=!installed();
 }
 for(const guide of doc.querySelectorAll('[data-install-guide]')) guide.hidden=guide.dataset.installGuide!==platform;
 for(const guide of doc.querySelectorAll('[data-install-card]')) {
  if(guide.dataset.installCard===platform)guide.classList.add('install-recommended');
 }
 function showHelp(action){
  const help=action.dataset.installHelp && doc.getElementById(action.dataset.installHelp);
  if(!help)return false;
  help.hidden=false;action.setAttribute('aria-expanded','true');help.focus();
  return true;
 }
 win.addEventListener('beforeinstallprompt',event=>{
  if(!actions.length||installed())return;
  event.preventDefault();deferred=event;
 });
 win.addEventListener('appinstalled',()=>{confirmed=true;deferred=null;refresh();});
 for(const action of actions) action.addEventListener('click',async event=>{
  if(event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return;
  if(installed()){event.preventDefault();return;}
  if(!deferred){
   if(showHelp(action))event.preventDefault();
   return;
  }
  event.preventDefault();
  const prompt=deferred;deferred=null;
  try{await prompt.prompt();await prompt.userChoice;}
  catch{if(!showHelp(action))win.location.assign(action.href);}
 });
 mode.addEventListener?.('change',refresh);
 refresh();
}
if(typeof window!=='undefined')mountInstall({win:window,doc:document,nav:navigator});
