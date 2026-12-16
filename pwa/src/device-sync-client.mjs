import {base64url,randomSecret,secretHash,encryptSync,decryptSync} from './device-sync-crypto.mjs?v=0.18.20';
import {deviceSnapshot,emptyDeviceSnapshot,mergeDeviceSnapshots,applyDeviceSnapshot} from './device-sync-model.mjs?v=0.18.20';

const alphabet='0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const prefix='foama.devices.v1.';
const te=new TextEncoder();
const stable=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
export function createDeviceCode(){return Array.from(crypto.getRandomValues(new Uint8Array(20)),b=>alphabet[b&31]).join('');}
export function normalizeDeviceCode(raw){
 const value=String(raw??'').toUpperCase().replace(/[\s-]/g,'').replaceAll('O','0').replace(/[IL]/g,'1');
 if(value.length!==20||[...value].some(c=>!alphabet.includes(c)))throw Error('Bitte gib den 20-stelligen Gerätecode ein.');
 return value;
}
export async function deviceCredentials(raw){
 const code=normalizeDeviceCode(raw),derive=async scope=>new Uint8Array(await crypto.subtle.digest('SHA-256',te.encode('foama/devices/v1/'+scope+'/'+code)));
 const [id,key,invite]=await Promise.all(['id','data','join'].map(derive));
 return {id:base64url(id.slice(0,16)),key:base64url(key),invite:base64url(invite)};
}
const deviceName=name=>String(name??'').replace(/[\x00-\x1f\x7f]/g,'').trim().slice(0,40)||'Dieses Gerät';
class DeviceError extends Error{constructor(message,status){super(message);this.status=status;}}
export class DeviceSyncClient{
 constructor({getState,commit,changed=()=>{},canSync=()=>true,storage=globalThis.localStorage,fetcher=(...args)=>globalThis.fetch(...args)}){
  Object.assign(this,{getState,commit,changed,canSync,storage,fetcher});this.busy=false;this.error='';this.conflicts=[];this.timer=0;this.unavailable=false;
 }
 get storageKey(){return prefix+'pair';}
 get pair(){try{const p=JSON.parse(this.storage.getItem(this.storageKey)||'null');return p?.id&&p?.key&&p?.token?p:null;}catch{return null;}}
 persist(pair,key=this.storageKey){try{if(pair)this.storage.setItem(key,JSON.stringify(pair));else this.storage.removeItem(key);}catch{throw Error('Dieser Browser konnte die Verbindung nicht speichern. Bitte prüfe den verfügbaren Speicher.');}}
 async request(path,method='GET',token,body){
  const res=await this.fetcher('/api/devices/pairs'+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store',redirect:'error',credentials:'omit',signal:AbortSignal.timeout(12000)});
  if(!res.ok)throw new DeviceError(({404:'Die Geräteverbindung oder der Code ist nicht mehr verfügbar.',409:'Auf dem anderen Gerät wurde gerade etwas geändert. Bitte versuche den Abgleich erneut.',429:'Zu viele Anfragen. Bitte versuche es in ein paar Minuten erneut.'})[res.status]||'Der Geräteabgleich ist gerade nicht verfügbar. Deine lokalen Daten bleiben erhalten.',res.status);
  return res.json();
 }
 async run(fn){
  if(this.busy)return;this.busy=true;this.error='';this.changed();
  try{return await fn(this.storageKey);}catch(error){this.error=error instanceof TypeError?'Keine Verbindung. Deine Änderungen bleiben auf diesem Gerät.':error.message;throw error;}
  finally{this.busy=false;this.changed();}
 }
 assertProfile(key){if(key!==this.storageKey||!this.canSync({manual:true}))throw Error('Die App ist nicht mehr für den Abgleich geöffnet.');}
 async create(rawName){return this.run(async storageKey=>{
  if(this.pair)throw Error('Trenne zuerst die vorhandene Geräteverbindung.');
  const code=createDeviceCode(),{id,key,invite}=await deviceCredentials(code),token=randomSecret(),base=deviceSnapshot(this.getState());
  const envelope=await encryptSync(base,key,id,'devices',1);
  this.assertProfile(storageKey);
  const pair={id,key,token,name:deviceName(rawName),role:'owner',base,pending:'create',inviteExpires:Date.now()+600000,code};
  this.persist(pair,storageKey);
  try{await this.request('','POST',null,{id,ownerHash:await secretHash(token),inviteHash:await secretHash(invite),envelope});}
  catch(error){try{await this.request('/'+id,'GET',token);}catch{if(error.status&&error.status<500)this.persist(null,storageKey);throw error;}}
  this.assertProfile(storageKey);this.persist({...pair,pending:null},storageKey);this.unavailable=false;return code;
 });}
 async join(raw,rawName){return this.run(async storageKey=>{
  const {id,key,invite}=await deviceCredentials(raw),existing=this.pair;
  if(existing&&!(existing.pending==='join'&&existing.id===id))throw Error('Trenne zuerst die vorhandene Geräteverbindung.');
  this.assertProfile(storageKey);
  const pair=existing??{id,key,token:randomSecret(),name:deviceName(rawName),role:'guest',base:emptyDeviceSnapshot(),pending:'join'};
  this.persist(pair,storageKey);
  try{await this.request('/'+id+'/join','POST',null,{token:invite,guestHash:await secretHash(pair.token)});}
  catch(error){try{await this.request('/'+id,'GET',pair.token);}catch{if(error.status===404)this.persist(null,storageKey);throw error;}}
  this.assertProfile(storageKey);this.persist({...pair,pending:null},storageKey);this.unavailable=false;
  await this.reconcile(storageKey,{manual:true});
 });}
 async sync(options={}){if(!this.pair)return;return this.run(key=>this.reconcile(key,options));}
 async reconcile(storageKey,{manual=false,choices,conflictVersion}={}){
  const pair=this.pair;if(!pair||!this.canSync({manual}))return;
  let remote;
  try{remote=await this.request('/'+pair.id,'GET',pair.token);}catch(error){if(error.status===404)this.unavailable=true;throw error;}
  this.assertProfile(storageKey);
  if(!remote.joined){if(pair.pending==='create')this.persist({...pair,pending:null},storageKey);return;}
  if(!this.canSync({manual}))return;
  const remoteSnapshot=await decryptSync(remote.envelope,pair.key,pair.id,'devices',remote.version);
  this.assertProfile(storageKey);
  if(!this.canSync({manual}))return;
  const local=deviceSnapshot(this.getState());
  const merged=mergeDeviceSnapshots(pair.base,local,remoteSnapshot,conflictVersion===remote.version?choices:undefined);
  this.conflicts=merged.conflicts;this.conflictVersion=remote.version;
  if(this.conflicts.length)return;
  // Validate the allowlisted package before publishing.
  applyDeviceSnapshot(this.getState(),merged.snapshot);
  if(stable(merged.snapshot)!==stable(remoteSnapshot)){
   const envelope=await encryptSync(merged.snapshot,pair.key,pair.id,'devices',remote.version+1);
   this.assertProfile(storageKey);
   if(!this.canSync({manual})||stable(local)!==stable(deviceSnapshot(this.getState()))){this.schedule();return;}
   await this.request('/'+pair.id,'PUT',pair.token,{expectedVersion:remote.version,envelope});
  }
  this.assertProfile(storageKey);
  if(!this.canSync({manual})||stable(local)!==stable(deviceSnapshot(this.getState()))){this.schedule();return;}
  if(stable(merged.snapshot)!==stable(local)){
   const next=applyDeviceSnapshot(this.getState(),merged.snapshot);
   if(!this.commit(next))throw Error('Der neue Stand konnte lokal nicht gespeichert werden.');
  }
  this.persist({...pair,base:merged.snapshot,code:undefined,inviteExpires:undefined,pending:null,syncedAt:Date.now()},storageKey);
  this.unavailable=false;
 }
 schedule(){clearTimeout(this.timer);if(!this.pair||this.unavailable)return;this.timer=setTimeout(()=>{if(this.canSync({manual:false}))this.sync().catch(()=>{});},1800);}
 async disconnect(){return this.run(async storageKey=>{
  const pair=this.pair;if(!pair)return;
  // A 404 (including a revoked/expired pair) means there is no connection left to delete.
  try{await this.request('/'+pair.id,'DELETE',pair.token);}catch(error){if(error.status!==404)throw error;}
  this.persist(null,storageKey);this.conflicts=[];this.unavailable=false;clearTimeout(this.timer);
 });}
}
