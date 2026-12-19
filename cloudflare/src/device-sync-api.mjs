import {secretHash as hashToken} from '../../pwa/src/device-sync-crypto.mjs';

const TOKEN=/^[A-Za-z0-9_-]{43}$/,HASH=/^[a-f0-9]{64}$/,URLSAFE=/^[A-Za-z0-9_-]+$/;
const DAY=86400000,HOUR=3600000,MINUTE=60000,PAIR_TTL=180*DAY,INVITE_TTL=10*MINUTE;
const MAX_CIPHERTEXT=45000,MAX_BODY=MAX_CIPHERTEXT+1000,MAX_VERSION=2147483647;
const notFound='Diese Geräteverbindung ist nicht vorhanden oder abgelaufen.';
const json=(data,status=200,extra={})=>Response.json(data,{status,headers:{
 'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',...extra}});
const fail=(message,status=400,headers)=>{throw Object.assign(new Error(message),{status,headers});};
const matches=(pattern,value)=>typeof value==='string'&&pattern.test(value);
const keysOnly=(obj,keys)=>!!obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(key=>Object.hasOwn(obj,key));
function validateEnvelope(envelope){
 if(!keysOnly(envelope,['v','iv','ciphertext'])||envelope.v!==1||
  typeof envelope.iv!=='string'||envelope.iv.length!==16||!URLSAFE.test(envelope.iv)||
  typeof envelope.ciphertext!=='string'||envelope.ciphertext.length<22||envelope.ciphertext.length>MAX_CIPHERTEXT||
  envelope.ciphertext.length%4===1||!URLSAFE.test(envelope.ciphertext))fail('Ungültiges verschlüsseltes Gerätepaket.');
 return JSON.stringify(envelope);
}
async function requestJson(request,limit=MAX_BODY){
 if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))fail('JSON erforderlich.',415);
 if(Number(request.headers.get('content-length'))>limit)fail('Das Gerätepaket ist zu groß.',413);
 const reader=request.body?.getReader();
 if(!reader)fail('Anfrage ist leer.');
 const chunks=[];let size=0;
 try{
  while(true){
   const {done,value}=await reader.read();if(done)break;
   size+=value.length;
   if(size>limit){await reader.cancel().catch(()=>{});fail('Das Gerätepaket ist zu groß.',413);}
   chunks.push(value);
  }
 }finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
 try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{fail('Ungültige Geräteanfrage.');}
}
async function limitRequest(db,request,now,enrollment){
 // Only the platform-provided IP header is used; counters retain rotating hashes, not raw IP addresses.
 const window=enrollment?HOUR:MINUTE,threshold=enrollment?24:240;
 const until=(Math.floor(now/window)+1)*window;
 const ip=request.headers.get('cf-connecting-ip')||'unknown';
 const bucket=await hashToken(`foama-device-rate:${window}:${until}:${ip}`);
 const result=await db.prepare('INSERT INTO foama_device_limits (id,count,expires) VALUES (?,1,?) ON CONFLICT(id) DO UPDATE SET count=count+1 RETURNING count').bind(bucket,until).first();
 if(result?.count>threshold)fail('Zu viele Geräteanfragen. Bitte versuche es später erneut.',429,{'Retry-After':String(Math.ceil((until-now)/1000))});
 if(result?.count===1)await db.prepare('DELETE FROM foama_device_limits WHERE expires<=?').bind(now).run();
 if(enrollment||result?.count===1)await db.prepare('DELETE FROM foama_device_pairs WHERE expires<=?').bind(now).run();
}
const readWhere='id=? AND expires>? AND (owner_hash=? OR guest_hash=?)';

export async function handleDeviceSyncAPI(request,db,{now=Date.now()}={}){
 try{
  const url=new URL(request.url),origin=request.headers.get('origin');
  if(url.protocol!=='https:'&&!['localhost','127.0.0.1'].includes(url.hostname))fail('HTTPS erforderlich.',400);
  if(origin&&origin!==url.origin)fail('Diese Herkunft ist nicht erlaubt.',403);
  const match=/^\/api\/devices\/pairs(?:\/([A-Za-z0-9_-]{22})(\/join)?)?\/?$/.exec(url.pathname);
  if(!match)fail('Unbekannte Geräteanfrage.',404);
  const [,id,join]=match,method=request.method,enrollment=!id||!!join;
  if(enrollment?method!=='POST':!['GET','PUT','DELETE'].includes(method))fail('Diese Geräteaktion ist nicht verfügbar.',405,{Allow:enrollment?'POST':'GET, PUT, DELETE'});
  if(!db)fail('Der Geräteabgleich ist gerade nicht erreichbar.',503);
  await limitRequest(db,request,now,enrollment);
  if(!id){
   const data=await requestJson(request);
   if(!keysOnly(data,['id','ownerHash','inviteHash','envelope'])||
    !matches(/^[A-Za-z0-9_-]{22}$/,data.id)||!matches(HASH,data.ownerHash)||!matches(HASH,data.inviteHash)||
    data.ownerHash===data.inviteHash)fail('Ungültige Geräteeinladung.');
   const envelope=validateEnvelope(data.envelope);
   const saved=await db.prepare('INSERT INTO foama_device_pairs (id,owner_hash,invite_hash,version,envelope,expires) VALUES (?,?,?,1,?,?) ON CONFLICT(id) DO NOTHING RETURNING version')
     .bind(data.id,data.ownerHash,data.inviteHash,envelope,now+INVITE_TTL).first();
   if(!saved)fail('Diese Geräteverbindung gibt es bereits.',409);
   return json({version:saved.version},201);
  }
  if(join){
   const data=await requestJson(request,400);
   if(!keysOnly(data,['token','guestHash'])||!matches(TOKEN,data.token)||!matches(HASH,data.guestHash))fail('Ungültige Geräteeinladung.');
   const inviteHash=await hashToken(data.token);
   if(inviteHash===data.guestHash)fail('Ungültige Geräteeinladung.');
   const claimed=await db.prepare('UPDATE foama_device_pairs SET guest_hash=?,invite_hash=NULL,expires=? WHERE id=? AND guest_hash IS NULL AND expires>? AND invite_hash=? AND owner_hash<>? RETURNING version')
     .bind(data.guestHash,now+PAIR_TTL,id,now,inviteHash,data.guestHash).first();
   if(!claimed)fail(notFound,404);
   return json({version:claimed.version});
  }
  const auth=/^Bearer ([A-Za-z0-9_-]{43})$/i.exec(request.headers.get('authorization')||'');
  if(!auth)fail('Der Geräteschlüssel fehlt.',401,{'WWW-Authenticate':'Bearer'});
  const hash=await hashToken(auth[1]),params=[id,now,hash,hash];
  if(method==='GET'){
   const found=await db.prepare('SELECT version,envelope,guest_hash,expires FROM foama_device_pairs WHERE '+readWhere).bind(...params).first();
   if(!found)fail(notFound,404);
   if(found.guest_hash&&found.expires<=now+PAIR_TTL-DAY)await db.prepare('UPDATE foama_device_pairs SET expires=? WHERE '+readWhere+' AND guest_hash IS NOT NULL AND expires<=?')
     .bind(now+PAIR_TTL,...params,now+PAIR_TTL-DAY).run();
   return json({version:found.version,envelope:JSON.parse(found.envelope),joined:!!found.guest_hash});
  }
  if(method==='DELETE'){
   const deleted=await db.prepare('DELETE FROM foama_device_pairs WHERE '+readWhere+' RETURNING id').bind(...params).first();
   if(!deleted)fail(notFound,404);
   return json({ok:true});
  }
  const data=await requestJson(request);
  if(!keysOnly(data,['expectedVersion','envelope'])||!Number.isInteger(data.expectedVersion)||data.expectedVersion<1||data.expectedVersion>=MAX_VERSION)fail('Ungültige Geräteversion.');
  const envelope=validateEnvelope(data.envelope);
  const updated=await db.prepare('UPDATE foama_device_pairs SET version=version+1,envelope=?,expires=CASE WHEN guest_hash IS NULL THEN expires ELSE ? END WHERE '+readWhere+' AND version=? RETURNING version')
    .bind(envelope,now+PAIR_TTL,...params,data.expectedVersion).first();
  if(updated)return json({version:updated.version});
  if(!await db.prepare('SELECT 1 FROM foama_device_pairs WHERE '+readWhere).bind(...params).first())fail(notFound,404);
  fail('Das andere Gerät hat diese Sicherung gerade aktualisiert.',409);
 }catch(error){
  if(Number.isInteger(error?.status))return json({error:error.message},error.status,error.headers);
  return json({error:'Der Geräteabgleich ist gerade nicht erreichbar.'},503);
 }
}
