import {DeviceSyncClient} from './device-sync-client.mjs?v=0.18.19';
import {localDeviceState,storeDeviceState} from './device-sync-model.mjs?v=0.18.19';

export function mountDeviceSync(root,{onApply=()=>{},doc=root.ownerDocument,win=doc.defaultView,store=win.localStorage}={}){
 const by=id=>root.querySelector('#'+id),group=root.closest('details');
 const name=by('deviceName'),code=by('deviceJoinCode'),invite=by('deviceInvite'),state=by('deviceSyncState'),error=by('deviceSyncError');
 const actions=by('deviceSyncActions'),linked=by('deviceSyncLinked'),conflict=by('deviceConflict'),confirm=by('deviceUnlinkConfirm');
 const create=by('deviceCreate'),join=by('deviceJoin'),copy=by('deviceCopy'),refresh=by('deviceRefresh'),unlink=by('deviceUnlink');
 const canSync=()=>!doc.hidden&&win.navigator.onLine!==false&&!doc.getElementById('boardEditor')?.open;
 let lastManual=0;
 const client=new DeviceSyncClient({getState:()=>localDeviceState(store),commit(next){
   if(!storeDeviceState(store,next))return false;
   onApply(next);return true;
  },canSync,changed:render,storage:store});
 function render(){
  const pair=client.pair,active=!!pair;
  const waiting=active&&!client.unavailable&&pair.role==='owner'&&pair.inviteExpires>Date.now()&&pair.code;
  const retryJoin=active&&pair.pending==='join'&&!client.unavailable;
  actions.hidden=active&&!retryJoin;linked.hidden=!active;conflict.hidden=!active||!client.conflicts.length;
  copy.hidden=!waiting;invite.hidden=!waiting;invite.textContent=waiting?pair.code.match(/.{4}/g).join(' – '):'';
  if(!active)confirm.hidden=true;
  const seen=pair?.syncedAt?new Date(pair.syncedAt).toLocaleString('de-AT',{dateStyle:'short',timeStyle:'short'}):'';
  state.textContent=!pair?'Nicht verbunden.':client.unavailable?'Diese Verbindung ist abgelaufen oder wurde getrennt.'
   :waiting?'Code auf dem zweiten Gerät eingeben. Er gilt 10 Minuten und nur einmal.'
   :retryJoin?'Einrichtung nicht abgeschlossen. Gib denselben Code erneut ein.'
   :pair.inviteExpires&&!pair.syncedAt?'Einladung abgelaufen. Trenne diese Verbindung für einen neuen Code.'
   :seen?`${pair.name||'Dieses Gerät'} · zuletzt abgeglichen: ${seen}`:'Verbindung eingerichtet.';
  error.textContent=client.error;by('deviceConflictNames').textContent=client.conflicts.map(c=>c.name).join(' · ');
  for(const button of root.querySelectorAll('button'))button.disabled=client.busy;
  refresh.disabled=client.busy||client.unavailable;create.disabled=client.busy||active;
  invite.setAttribute('aria-label',waiting?'Gerätecode '+pair.code.match(/.{4}/g).join(' '):'Gerätecode');
 }
 const run=fn=>async()=>{try{await fn();}catch{}};
 create.addEventListener('click',run(()=>client.create(name.value)));
 join.addEventListener('click',run(async()=>{await client.join(code.value,name.value);if(!client.error)code.value='';}));
 copy.addEventListener('click',run(async()=>{try{await win.navigator.clipboard.writeText(client.pair.code.match(/.{4}/g).join('-'));error.textContent='Gerätecode kopiert.';}catch{error.textContent='Bitte markiere und kopiere den Code manuell.';}}));
 refresh.addEventListener('click',run(()=>client.sync({manual:true})));
 unlink.addEventListener('click',()=>{confirm.hidden=false;by('deviceCancelUnlink').focus();});
 by('deviceCancelUnlink').addEventListener('click',()=>{confirm.hidden=true;unlink.focus();});
 by('deviceConfirmUnlink').addEventListener('click',run(async()=>{await client.disconnect();create.focus();}));
 for(const [button,choices] of [['deviceKeepLocal','local'],['deviceKeepRemote','remote']])by(button).addEventListener('click',run(()=>client.sync({manual:true,choices,conflictVersion:client.conflictVersion})));
 function resume(){
  render();
  if(client.pair&&!client.unavailable&&canSync()&&Date.now()-lastManual>=8000){lastManual=Date.now();void client.sync().catch(()=>{});}
 }
 group?.addEventListener('toggle',()=>{if(group.open)resume();});
 doc.addEventListener('visibilitychange',resume);
 doc.getElementById('boardEditor')?.addEventListener('close',()=>client.schedule());
 win.addEventListener('online',resume);
 win.addEventListener('foama-device-change',()=>client.schedule());
 win.addEventListener('storage',e=>{if(['foama.customBoards.v1','foama.favorites.v1',client.storageKey].includes(e.key))client.schedule();});
 // No scheduled network work while hidden, disconnected or awaiting conflict resolution.
 win.setInterval(()=>{if(!client.conflicts.length&&canSync()&&client.pair)resume();},30000);
 render();resume();
 return client;
}
