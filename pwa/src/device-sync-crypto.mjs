export const base64url=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
export function unbase64url(value){if(typeof value!=='string'||!/^[A-Za-z0-9_-]+$/.test(value))throw new Error('Ungültiger Sync-Code.');return Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));}
export const randomSecret=()=>base64url(crypto.getRandomValues(new Uint8Array(32)));
export const secretHash=async value=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))].map(byte=>byte.toString(16).padStart(2,'0')).join('');
const aad=(channel,role,version)=>new TextEncoder().encode(`foama-sync/v1/${channel}/${role}/${version}`);
async function key(value){const bytes=unbase64url(value);if(bytes.length!==32)throw new Error('Ungültiger Sync-Schlüssel.');return crypto.subtle.importKey('raw',bytes,{name:'AES-GCM'},false,['encrypt','decrypt']);}
export async function encryptSync(payload,secret,channel,role,version){
 const bytes=new TextEncoder().encode(JSON.stringify(payload));if(bytes.length>33000)throw new Error('Die Sync-Auswahl ist zu groß. Bitte weniger Favoriten oder Tafeln abgleichen.');
 const iv=crypto.getRandomValues(new Uint8Array(12)),encrypted=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(channel,role,version),tagLength:128},await key(secret),bytes));
 // Avoid argument-count limits for long travel histories.
 let binary='';for(let i=0;i<encrypted.length;i+=8192)binary+=String.fromCharCode(...encrypted.subarray(i,i+8192));
 return {v:1,iv:base64url(iv),ciphertext:btoa(binary).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')};
}
export async function decryptSync(envelope,secret,channel,role,version){
 try{
  if(!envelope||envelope.v!==1||typeof envelope.ciphertext!=='string'||envelope.ciphertext.length>45000)throw new Error();const iv=unbase64url(envelope.iv);if(iv.length!==12)throw new Error();
  const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad(channel,role,version),tagLength:128},await key(secret),unbase64url(envelope.ciphertext));return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 }catch{throw new Error('Das Sync-Paket konnte nicht entschlüsselt werden. Schlüssel, Verbindung oder Daten stimmen nicht überein.');}
}
