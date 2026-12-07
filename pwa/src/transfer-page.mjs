import {readCustomBoards} from './custom-board-model.mjs?v=0.18.13';
import {commuterSelection,watchImportMode,watchImportPayload} from './commuter-transfer.mjs?v=0.18.13';
import {jsonExportName} from './export-file.mjs?v=0.12.18';
import {transferLink,transferBundle,mergeTransferBundle,encryptTransfer,decryptTransfer} from './transfer.mjs?v=0.18.13';
const $=id=>document.getElementById(id),escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const FAVORITES='foama.favorites.v1',ROUTES='foama.journeyFavorites.v1';let link=null,source={favorites:[],journeys:[]},received=null,expires=0,timer,request=null,finished=false,busy=false,generation=0,routeSupport=false,alternativeSupport=false,citySupport=false;
let importMode='legacy', boards=[];
const boardPicker=$('commuterChoice'), boardChecked=$('commuterChecked'), sendButton=$('transferSend');
const includesBoard=()=>importMode==='commuter'||importMode==='all'&&boardChecked.checked;
const canIncludeBoard=()=>importMode==='commuter'||importMode==='all';
const selectedBoard=()=>boards.find(board=>board.id===boardPicker.value);
function selectedFavorites() {
 const selected=[...$('transferChoices').querySelectorAll('input:checked')];
 return {
  favorites:selected.filter(input=>input.dataset.transferKind==='favorite').map(input=>source.favorites[Number(input.value)]),
  journeys:selected.filter(input=>input.dataset.transferKind==='journey').map(input=>source.journeys[Number(input.value)]),
 };
}
function updateSendButton() {
 const {favorites,journeys}=selectedFavorites(), table=includesBoard();
 sendButton.disabled=table ? !commuterSelection(selectedBoard()).available.length : !favorites.length&&!journeys.length;
}
function showBoardPreview() {
 const board=selectedBoard(), {available,skipped}=commuterSelection(board);
 const lines=$('commuterStations');lines.replaceChildren();
 boardPicker.disabled=!includesBoard();
 for(const entry of includesBoard()?available:[]) {
  const row=document.createElement('li');
  row.textContent=[entry.name,entry.line,entry.destinations.join(' oder ')].filter(Boolean).join(' · ');
  lines.append(row);
 }
 $('commuterSummary').textContent=board
  ? (!available.length?'Für diese Tafel sind auf der Uhr keine Stationen verfügbar.':
   available.length===1?'Eine Station in der Abfahrtsliste.':available.length+' Stationen in einer Abfahrtsliste.') +
   (skipped?' '+skipped+(skipped===1?' Eintrag ist auf der Uhr nicht verfügbar.':' Einträge sind auf der Uhr nicht verfügbar.'):'')
  : 'Du hast in diesem Browser noch keine eigene Tafel gespeichert.';
 updateSendButton();
}
function loadBoards() {
 const saved=readCustomBoards(localStorage);
 boards=saved.boards;
 boardPicker.replaceChildren(...boards.map(board=>new Option(board.name,board.id)));
 const preferred=boards.find(board=>board.id===saved.selected&&commuterSelection(board).available.length)
  || boards.find(board=>commuterSelection(board).available.length);
 if(preferred)boardPicker.value=preferred.id;
 $('commuterPick').hidden=!boards.length;
 $('commuterCreate').hidden=boards.length>0;
 $('commuterInclude').hidden=importMode!=='all'||!boards.length;
 boardChecked.checked=Boolean(preferred);
 showBoardPreview();
}
boardPicker.addEventListener('change',showBoardPreview);
boardChecked.addEventListener('change',showBoardPreview);
$('transferChoices').addEventListener('change',updateSendButton);
const status=(message,error=false)=>{$('transferStatus').textContent=message;$('transferStatus').dataset.error=String(error);};
const label=f=>[f.stopName||f.stopId,f.route||'Alle Linien',f.towards?'→ '+f.towards:''].filter(Boolean).join(' · ');
function localFavorites(){return transferBundle({format:'foama-favorites-v2',favorites:JSON.parse(localStorage.getItem(FAVORITES)||'[]'),journeys:JSON.parse(localStorage.getItem(ROUTES)||'[]')});}
async function api(method='GET',data,current=link){
 if(!current)throw Error('Bitte einen neuen Code scannen.');request?.abort();const controller=new AbortController();request=controller;const timeout=setTimeout(()=>controller.abort(),12000);
 try{const response=await fetch('./api/transfer/'+current.session,{method,signal:controller.signal,headers:{'X-Transfer-Secret':current.auth,...(data?{'Content-Type':'application/json'}:{})},body:data?JSON.stringify(data):undefined,cache:'no-store',referrerPolicy:'no-referrer'});let value;try{value=await response.json();}catch{throw Error('Transferdienst nicht erreichbar.');}if(!response.ok)throw Object.assign(Error(value.error||'Transfer nicht erreichbar.'),{status:response.status});return value;}finally{clearTimeout(timeout);}
}
const regionalId=id=>/^(graz|linz|salzburg|innsbruck):/.test(id||'');
const watchStation=f=>citySupport||!regionalId(f.stopId);
const watchJourney=f=>citySupport||[f,...(f.alternatives||[])].every(row=>row.legs.every(leg=>!regionalId(leg.from.stopId)&&!regionalId(leg.to.stopId)));
function choices(){
 const favorites=importMode==='routes'||importMode==='commuter'?[]:source.favorites;
 const journeys=importMode==='stations'||importMode==='commuter'?[]:source.journeys;
 $('transferChoices').innerHTML=(favorites.length?'<h3>Stationen &amp; Linien</h3>'+favorites.map((f,index)=>`<label><input type="checkbox" data-transfer-kind="favorite" value="${index}" ${watchStation(f)?'checked':'disabled'}><span>${escape(label(f))}${watchStation(f)?'':'<small>Diese Stadt wird auf der Uhr noch nicht unterstützt.</small>'}</span></label>`).join(''):'')+(journeys.length?'<h3>Gespeicherte Routen</h3>'+(routeSupport?'':'<p class="fineprint">Für Routen bitte zuerst die Uhr-App auf Version 0.6.1 aktualisieren und einen neuen Code öffnen.</p>')+(journeys.some(f=>f.alternatives?.length)&&routeSupport&&!alternativeSupport?'<p class="fineprint">Mit dieser Uhr-Version wird die Hauptroute übertragen. Für alle Alternativen bitte auf Uhr-App 0.6.1 aktualisieren.</p>':'')+journeys.map((f,index)=>`<label><input type="checkbox" data-transfer-kind="journey" value="${index}" ${routeSupport&&watchJourney(f)?'checked':'disabled'}><span><strong>${escape(f.name)}</strong><small>${escape(f.from.name)} → ${escape(f.to.name)}${watchJourney(f)?'':' · Stadt auf der Uhr noch nicht unterstützt'}${f.alternatives?.length?' · '+f.alternatives.length+' Alternativen':''}</small></span></label>`).join(''):'');
 const empty=importMode==='routes'?'Keine gespeicherten Routen':importMode==='stations'?'Keine gespeicherten Stationen oder Linien':'Keine Favoriten';
 if(!favorites.length&&!journeys.length)$('transferChoices').innerHTML='<p>'+empty+' in diesem Browser.</p>';
 updateSendButton();
}
async function complete(message){
 const current=link,g=++generation;busy=true;clearTimeout(timer);request?.abort();$('transferUpload').hidden=true;$('commuterUpload').hidden=true;$('transferDownload').hidden=true;status(message);$('transferFinish').hidden=false;
 try{await api('DELETE',undefined,current);if(g!==generation)return;finished=true;link=null;source={favorites:[],journeys:[]};received=null;$('transferFinish').hidden=true;$('transferExpiry').hidden=true;status(message+' Der verschlüsselte Transferinhalt wurde gelöscht.');}catch{if(g!==generation)return;status(message+' Der Abschluss ist noch offen. Tippe auf „Übertragung abschließen“.');}finally{if(g===generation)busy=false;}
}
async function check(){
 if(!link||finished||document.hidden||busy)return;if(expires&&expires<=Date.now()){status('Code abgelaufen. Öffne einen neuen Code auf deiner Uhr.',true);link=null;$('transferUpload').hidden=true;$('commuterUpload').hidden=true;$('transferDownload').hidden=true;return;}const current=link,g=generation;clearTimeout(timer);busy=true;
 try{const value=await api('GET',undefined,current);if(g!==generation)return;expires=value.expiresAt;
  const nextMode=current.action==='upload'&&value.direction==='to-watch'?watchImportMode(value.capabilities):'legacy';
  const changedMode=nextMode!==importMode;
  if(changedMode){importMode=nextMode;if(canIncludeBoard())loadBoards();}
  const nextCitySupport=value.capabilities?.includes('city-profiles-v1')===true;
  const supports=value.capabilities?.includes('journey-favorites-v1')===true,alternatives=value.capabilities?.includes('journey-alternatives-v1')===true;if(changedMode||supports!==routeSupport||alternatives!==alternativeSupport||nextCitySupport!==citySupport){citySupport=nextCitySupport;routeSupport=supports;alternativeSupport=alternatives;choices();}
  $('transferExpiry').hidden=false;$('transferExpiry').textContent='Gültig bis '+new Date(expires).toLocaleTimeString('de-AT',{timeZone:'Europe/Vienna',hour:'2-digit',minute:'2-digit'})+' · Uhr geöffnet lassen';
  if(value.status==='done'){$('transferExpiry').hidden=true;finished=true;link=null;status('Übertragung abgeschlossen. Der verschlüsselte Inhalt ist gelöscht.');$('transferUpload').hidden=true;$('commuterUpload').hidden=true;$('transferDownload').hidden=true;return;}
  if(current.action==='upload'){
   if(value.direction!=='to-watch')throw Error('Transfer passt nicht zu diesem QR-Code.');
   const waiting=value.status==='waiting';
   $('transferTitle').textContent=({
    all:'Alles auf die Uhr',stations:'Stationen und Linien auf die Uhr',
    routes:'Routen auf die Uhr',commuter:'Abfahrtstafel auf die Uhr',
   })[importMode]||'Vom Handy auf die Uhr';
   $('transferUpload').hidden=!waiting;
   $('transferFavorites').hidden=importMode==='commuter';
   $('commuterUpload').hidden=!canIncludeBoard();
   status(waiting?(importMode==='commuter'?'Wähle eine eigene Tafel.':'Prüfe deine Auswahl und sende sie an die Uhr.'):'Gesendet. Prüfe und bestätige die Übernahme auf deiner Uhr.');
  }else{
   if(value.direction!=='to-phone')throw Error('Transfer passt nicht zu diesem QR-Code.');$('transferTitle').textContent='Von der Uhr auf dein Handy';
   if(value.status==='ready'&&!received){const decoded=await decryptTransfer(value,current.key);if(g!==generation)return;received=transferBundle(decoded);$('transferPreview').innerHTML=received.favorites.map(f=>`<div class="transfer-preview-row">${escape(label(f))}</div>`).join('')+received.journeys.map(f=>`<div class="transfer-preview-row"><strong>${escape(f.name)}</strong><small>Route · ${escape(f.from.name)} → ${escape(f.to.name)}${f.alternatives?.length?' · '+f.alternatives.length+' Alternativen':''}</small></div>`).join('');$('transferDownload').hidden=false;status(received.favorites.length+' Stations-/Linienfavoriten und '+received.journeys.length+' Routen von deiner Uhr.');}
   else if(value.status!=='ready')status('Warte auf die Favoriten von deiner Uhr …');
  }
 }catch(error){if(g!==generation)return;if(error.name!=='AbortError')status(error.message,true);if([400,403,410].includes(error.status)){link=null;$('transferUpload').hidden=true;$('commuterUpload').hidden=true;$('transferDownload').hidden=true;}}finally{if(g===generation){busy=false;if(link&&!finished&&!document.hidden)timer=setTimeout(check,4000);}}
}
$('transferFile').addEventListener('change',async event=>{
 const g=generation;
 try {
  const file=event.target.files?.[0];
  if(!file)return;
  if(file.size>512*1024)throw Error('Datei zu groß. Maximal 512 KB.');
  const value=JSON.parse(await file.text());
  if(g!==generation)return;
  source=transferBundle(value);choices();
  status('Favoriten aus der Datei geladen. Prüfe deine Auswahl.');
 } catch(error) {if(g===generation)status(error.message,true);}
});
sendButton.addEventListener('click',async()=>{
 if(!link||busy||document.hidden)return;
 const current=link,g=generation;
 clearTimeout(timer);busy=true;sendButton.disabled=true;
 try {
  const {favorites,journeys}=selectedFavorites();
  if(favorites.some(f=>!watchStation(f))||journeys.some(f=>!watchJourney(f)))
   throw Error('Diese Städte werden auf der Uhr noch nicht unterstützt.');
  if(journeys.length&&!routeSupport)throw Error('Uhr-App zuerst aktualisieren und einen neuen QR-Code öffnen.');
  const routes=alternativeSupport?journeys:journeys.map(journey=>({...journey,alternatives:undefined}));
  const payload=watchImportPayload(importMode,favorites,routes,includesBoard()?selectedBoard():null);
  if(new TextEncoder().encode(JSON.stringify(payload)).length>32768)
   throw Error('Auswahl zu groß. Bitte weniger Routen oder Stationen auswählen.');
  const encrypted=await encryptTransfer(payload,current.key);
  if(g!==generation)return;
  await api('PUT',encrypted,current);
  if(g!==generation)return;
  $('transferUpload').hidden=true;
  status('Verschlüsselt gesendet. Bitte auf deiner Uhr bestätigen.');
 } catch(error) {
  if(g!==generation)return;
  updateSendButton();
  status(error.message,true);
 } finally {
  if(g===generation){busy=false;if(link)timer=setTimeout(check,4000);}
 }
});
$('transferMerge').addEventListener('click',async()=>{if(!received)return;try{const existing=localFavorites(),merged=mergeTransferBundle(existing,received),oldFavorites=localStorage.getItem(FAVORITES),oldRoutes=localStorage.getItem(ROUTES);try{localStorage.setItem(FAVORITES,JSON.stringify(merged.favorites));localStorage.setItem(ROUTES,JSON.stringify(merged.journeys));}catch(error){if(oldFavorites===null)localStorage.removeItem(FAVORITES);else localStorage.setItem(FAVORITES,oldFavorites);if(oldRoutes===null)localStorage.removeItem(ROUTES);else localStorage.setItem(ROUTES,oldRoutes);throw error;}await complete(merged.added+' Stations-/Linienfavoriten und '+merged.addedJourneys+' Routen ergänzt, '+merged.updatedJourneys+' aktualisiert.');}catch(error){status(error.message,true);}});
$('transferSave').addEventListener('click',async()=>{if(!received)return;const value=received.journeys.length?received:{format:'foama-favorites-v1',favorites:received.favorites},blob=new Blob([JSON.stringify(value,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=jsonExportName('favoriten');a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);await complete('JSON-Download gestartet. Favoriten auf der Uhr bleiben erhalten.');});
$('transferFinish').addEventListener('click',()=>complete('Favoriten übernommen.'));
const pause=()=>{clearTimeout(timer);request?.abort();};window.addEventListener('pagehide',()=>{generation++;pause();link=null;source={favorites:[],journeys:[]};received=null;});document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();else if(link&&!finished)void check();});
function startFromHash(){
 if(!location.hash)return;pause();generation++;busy=false;finished=false;expires=0;received=null;source={favorites:[],journeys:[]};link=null;routeSupport=false,alternativeSupport=false,citySupport=false;$('transferUpload').hidden=true;$('commuterUpload').hidden=true;$('transferDownload').hidden=true;$('transferFinish').hidden=true;$('transferExpiry').hidden=true;
 importMode='legacy';
 boards=[];
 try{link=transferLink(location.hash);history.replaceState(null,'',location.pathname+location.search);try{source=localFavorites();}catch{}choices();status('Transfer wird geöffnet …');void check();}catch(error){history.replaceState(null,'',location.pathname);status(error.message,true);}
}
if(!location.hash && new URLSearchParams(location.search).get('pendler')==='1'){
 $('transferTitle').textContent='Abfahrtstafel auf die Uhr';
 status('Öffne auf der Uhr „Einstellungen → Favoriten → Aus PWA importieren → Abfahrtstafeln“. Scanne den QR-Code mit der Handykamera und wähle deine Tafel.');
}
window.addEventListener('hashchange',startFromHash);startFromHash();
