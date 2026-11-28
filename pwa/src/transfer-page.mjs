import {readCustomBoards} from './custom-board-model.mjs?v=0.17.3';
import {COMMUTER_CAPABILITY,commuterPayload,commuterSelection} from './commuter-transfer.mjs?v=0.17.3';
import {jsonExportName} from './export-file.mjs?v=0.12.18';
import {transferLink,transferBundle,mergeTransferBundle,encryptTransfer,decryptTransfer} from './transfer.mjs?v=0.13.0';
const $=id=>document.getElementById(id),escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const FAVORITES='foama.favorites.v1',ROUTES='foama.journeyFavorites.v1';let link=null,source={favorites:[],journeys:[]},received=null,expires=0,timer,request=null,finished=false,busy=false,generation=0,routeSupport=false,alternativeSupport=false,citySupport=false;
let boardMode=false, boards=[];
const boardPicker=$('commuterChoice'), boardSend=$('commuterSend');
const selectedBoard=()=>boards.find(board=>board.id===boardPicker.value);
function showBoardPreview() {
 const board=selectedBoard(), {available,skipped}=commuterSelection(board);
 const lines=$('commuterStations');lines.replaceChildren();
 for(const entry of available) {
  const row=document.createElement('li');
  row.textContent=[entry.name,entry.line,entry.destinations.join(' oder ')].filter(Boolean).join(' · ');
  lines.append(row);
 }
 $('commuterSummary').textContent=board
  ? (!available.length?'Für diese Tafel sind auf der Uhr keine Stationen verfügbar.':
   available.length===1?'Eine Station in der Abfahrtsliste.':available.length+' Stationen in einer Abfahrtsliste.') +
   (skipped?' '+skipped+(skipped===1?' Eintrag ist auf der Uhr nicht verfügbar.':' Einträge sind auf der Uhr nicht verfügbar.'):'')
  : 'Du hast in diesem Browser noch keine eigene Tafel gespeichert.';
 boardSend.disabled=!available.length;
}
function loadBoards() {
 const saved=readCustomBoards(localStorage);
 boards=saved.boards;
 boardPicker.replaceChildren(...boards.map(board=>new Option(board.name,board.id)));
 if(boards.some(board=>board.id===saved.selected))boardPicker.value=saved.selected;
 $('commuterPick').hidden=!boards.length;
 $('commuterCreate').hidden=boards.length>0;
 showBoardPreview();
}
boardPicker.addEventListener('change',showBoardPreview);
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
 const favorites=source.favorites,journeys=source.journeys;
 $('transferChoices').innerHTML=(favorites.length?'<h3>Stationen &amp; Linien</h3>'+favorites.map((f,index)=>`<label><input type="checkbox" data-transfer-kind="favorite" value="${index}" ${watchStation(f)?'checked':'disabled'}><span>${escape(label(f))}${watchStation(f)?'':'<small>Diese Stadt wird auf der Uhr noch nicht unterstützt.</small>'}</span></label>`).join(''):'')+(journeys.length?'<h3>Gespeicherte Routen</h3>'+(routeSupport?'':'<p class="fineprint">Für Routen bitte zuerst die Uhr-App auf Version 0.6.1 aktualisieren und einen neuen Code öffnen.</p>')+(journeys.some(f=>f.alternatives?.length)&&routeSupport&&!alternativeSupport?'<p class="fineprint">Mit dieser Uhr-Version wird die Hauptroute übertragen. Für alle Alternativen bitte auf Uhr-App 0.6.1 aktualisieren.</p>':'')+journeys.map((f,index)=>`<label><input type="checkbox" data-transfer-kind="journey" value="${index}" ${routeSupport&&watchJourney(f)?'checked':'disabled'}><span><strong>${escape(f.name)}</strong><small>${escape(f.from.name)} → ${escape(f.to.name)}${watchJourney(f)?'':' · Stadt auf der Uhr noch nicht unterstützt'}${f.alternatives?.length?' · '+f.alternatives.length+' Alternativen':''}</small></span></label>`).join(''):'');
 if(!favorites.length&&!journeys.length)$('transferChoices').innerHTML='<p>Keine Favoriten in diesem Browser. Wähle oben deine exportierte JSON-Datei aus.</p>';
 $('transferSend').disabled=!favorites.some(watchStation)&&(!routeSupport||!journeys.some(watchJourney));
}
async function complete(message){
 const current=link,g=++generation;busy=true;clearTimeout(timer);request?.abort();$('transferUpload').hidden=true;$('commuterUpload').hidden=true;$('transferDownload').hidden=true;status(message);$('transferFinish').hidden=false;
 try{await api('DELETE',undefined,current);if(g!==generation)return;finished=true;link=null;source={favorites:[],journeys:[]};received=null;$('transferFinish').hidden=true;$('transferExpiry').hidden=true;status(message+' Der verschlüsselte Transferinhalt wurde gelöscht.');}catch{if(g!==generation)return;status(message+' Der Abschluss ist noch offen. Tippe auf „Übertragung abschließen“.');}finally{if(g===generation)busy=false;}
}
async function check(){
 if(!link||finished||document.hidden||busy)return;if(expires&&expires<=Date.now()){status('Code abgelaufen. Öffne einen neuen Code auf deiner Uhr.',true);link=null;$('transferUpload').hidden=true;$('commuterUpload').hidden=true;$('transferDownload').hidden=true;return;}const current=link,g=generation;clearTimeout(timer);busy=true;
 try{const value=await api('GET',undefined,current);if(g!==generation)return;expires=value.expiresAt;
  const nextBoardMode=current.action==='upload' && value.direction==='to-watch' && value.capabilities?.includes(COMMUTER_CAPABILITY)===true;
  if(nextBoardMode!==boardMode){boardMode=nextBoardMode;if(boardMode)loadBoards();}
  const nextCitySupport=value.capabilities?.includes('city-profiles-v1')===true;
  const supports=value.capabilities?.includes('journey-favorites-v1')===true,alternatives=value.capabilities?.includes('journey-alternatives-v1')===true;if(supports!==routeSupport||alternatives!==alternativeSupport||nextCitySupport!==citySupport){citySupport=nextCitySupport;routeSupport=supports;alternativeSupport=alternatives;choices();}
  $('transferExpiry').hidden=false;$('transferExpiry').textContent='Gültig bis '+new Date(expires).toLocaleTimeString('de-AT',{timeZone:'Europe/Vienna',hour:'2-digit',minute:'2-digit'})+' · Uhr geöffnet lassen';
  if(value.status==='done'){$('transferExpiry').hidden=true;finished=true;link=null;status('Übertragung abgeschlossen. Der verschlüsselte Inhalt ist gelöscht.');$('transferUpload').hidden=true;$('commuterUpload').hidden=true;$('transferDownload').hidden=true;return;}
  if(current.action==='upload'){
   if(value.direction!=='to-watch')throw Error('Transfer passt nicht zu diesem QR-Code.');
   const waiting=value.status==='waiting';
   $('transferTitle').textContent=boardMode?'Pendler-Tafel auf die Uhr':'Vom Handy auf die Uhr';
   $('transferUpload').hidden=!waiting||boardMode;
   $('commuterUpload').hidden=!waiting||!boardMode;
   status(waiting?(boardMode?'Wähle eine eigene Tafel.':'Stationen oder Routen auswählen, senden und auf der Uhr bestätigen.'):'Gesendet. Prüfe und bestätige die Übernahme auf deiner Uhr.');
  }else{
   if(value.direction!=='to-phone')throw Error('Transfer passt nicht zu diesem QR-Code.');$('transferTitle').textContent='Von der Uhr auf dein Handy';
   if(value.status==='ready'&&!received){const decoded=await decryptTransfer(value,current.key);if(g!==generation)return;received=transferBundle(decoded);$('transferPreview').innerHTML=received.favorites.map(f=>`<div class="transfer-preview-row">${escape(label(f))}</div>`).join('')+received.journeys.map(f=>`<div class="transfer-preview-row"><strong>${escape(f.name)}</strong><small>Route · ${escape(f.from.name)} → ${escape(f.to.name)}${f.alternatives?.length?' · '+f.alternatives.length+' Alternativen':''}</small></div>`).join('');$('transferDownload').hidden=false;status(received.favorites.length+' Stations-/Linienfavoriten und '+received.journeys.length+' Routen von deiner Uhr.');}
   else if(value.status!=='ready')status('Warte auf die Favoriten von deiner Uhr …');
  }
 }catch(error){if(g!==generation)return;if(error.name!=='AbortError')status(error.message,true);if([400,403,410].includes(error.status)){link=null;$('transferUpload').hidden=true;$('commuterUpload').hidden=true;$('transferDownload').hidden=true;}}finally{if(g===generation){busy=false;if(link&&!finished&&!document.hidden)timer=setTimeout(check,4000);}}
}
$('transferFile').addEventListener('change',async event=>{try{const file=event.target.files?.[0];if(!file)return;if(file.size>512*1024)throw Error('Datei zu groß. Maximal 512 KB.');source=transferBundle(JSON.parse(await file.text()));choices();status(source.favorites.length+' Stations-/Linienfavoriten und '+source.journeys.length+' Routen aus der Datei. Deine lokale Liste bleibt erhalten.');}catch(error){status(error.message,true);}});
$('transferSend').addEventListener('click',async()=>{
 if(!link||boardMode||busy||document.hidden)return;const current=link,g=generation;clearTimeout(timer);busy=true;$('transferSend').disabled=true;
 try{const selected=[...$('transferChoices').querySelectorAll('input:checked')],favorites=selected.filter(input=>input.dataset.transferKind==='favorite').map(input=>source.favorites[Number(input.value)]),journeys=selected.filter(input=>input.dataset.transferKind==='journey').map(input=>source.journeys[Number(input.value)]).map(f=>alternativeSupport?f:{...f,alternatives:undefined});
  if(favorites.some(f=>!watchStation(f))||journeys.some(f=>!watchJourney(f)))throw Error('Diese Städte werden auf der Uhr noch nicht unterstützt. Die Favoriten bleiben in der PWA erhalten.');
  if(journeys.length&&!routeSupport)throw Error('Uhr-App zuerst aktualisieren und einen neuen QR-Code öffnen.');if(!favorites.length&&!journeys.length)throw Error('Wähle mindestens eine Station, Linie oder Route.');
  const safe=transferBundle({format:'foama-favorites-v2',favorites,journeys}),value=safe.journeys.length?safe:{format:'foama-favorites-v1',favorites:safe.favorites};if(new TextEncoder().encode(JSON.stringify(value)).length>32768)throw Error('Auswahl zu groß. Bitte weniger Routen oder Stationen auswählen.');
  const encrypted=await encryptTransfer(value,current.key);if(g!==generation)return;await api('PUT',encrypted,current);if(g!==generation)return;$('transferUpload').hidden=true;status('Verschlüsselt gesendet. Bitte auf deiner Uhr bestätigen.');
 }catch(error){if(g!==generation)return;status(error.message,true);$('transferSend').disabled=false;}finally{if(g===generation){busy=false;if(link)timer=setTimeout(check,4000);}}
});
boardSend.addEventListener('click',async()=>{
 if(!link||!boardMode||busy||document.hidden)return;
 const current=link,g=generation;
 clearTimeout(timer);busy=true;boardSend.disabled=true;
 try {
  const payload=commuterPayload(selectedBoard());
  const encrypted=await encryptTransfer(payload,current.key);
  if(g!==generation)return;
  await api('PUT',encrypted,current);
  if(g!==generation)return;
  $('commuterUpload').hidden=true;
  status('Tafel gesendet. Bitte auf der Uhr prüfen und übernehmen.');
 } catch(error) {
  if(g!==generation)return;
  showBoardPreview();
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
 boardMode=false;
 boards=[];
 try{link=transferLink(location.hash);history.replaceState(null,'',location.pathname+location.search);try{source=localFavorites();}catch{}choices();status('Transfer wird geöffnet …');void check();}catch(error){history.replaceState(null,'',location.pathname);status(error.message,true);}
}
if(!location.hash && new URLSearchParams(location.search).get('pendler')==='1'){
 $('transferTitle').textContent='Pendler-Tafel auf die Uhr';
 status('Öffne auf der Uhr Favoriten → Pendler → Per QR importieren. Scanne den QR-Code mit der Kamera deines Handys. Danach kannst du deine Tafel auswählen.');
}
window.addEventListener('hashchange',startFromHash);startFromHash();
