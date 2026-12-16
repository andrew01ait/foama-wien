import {dedupeFavorites,favoriteKey} from './core.mjs?v=0.12.18';
import {MAX_BOARDS,readCustomBoards,sanitizeCustomBoard,writeCustomBoards} from './custom-board-model.mjs?v=0.18.19';

const favoriteStorage='foama.favorites.v1',boardStorage='foama.customBoards.v1',maxFavorites=200;
const fields=['stopName','route','towards','city','mode'];
const invalid=()=>Error('Ungültige Favoriten oder Tafeln im Gerätepaket.');
const tooMany=()=>Error('Für den Abgleich passen höchstens 200 Favoriten und 12 eigene Tafeln in eine Verbindung.');
const read=(store,key)=>{try{return JSON.parse(store.getItem(key));}catch{return null;}};
const simple=(v,n)=>typeof v==='string'?v.replace(/[\x00-\x1f\x7f]/g,'').trim().slice(0,n):'';
export const stable=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const eq=(a,b)=>stable(a)===stable(b);
const fav=row=>{
 if(!row||typeof row.stopId!=='string'||!/^[\w:.-]{1,140}$/.test(row.stopId))return null;
 return {stopId:row.stopId,...Object.fromEntries(fields.flatMap(field=>{
  const value=simple(row[field],field==='stopName'||field==='towards'?160:40);
  return value||field==='route'||field==='towards'?[[field,value]]:[];
 }))};
};
const board=row=>{
 // Do not export the board origin, even if it is an intentionally saved point.
 const valid=sanitizeCustomBoard({id:row?.id,name:row?.name,stations:row?.stations});
 if(!valid)return null;
 return {id:valid.id,name:valid.name,stations:valid.stations};
};
const kinds={favorites:{normalize:fav,key:favoriteKey,max:maxFavorites},boards:{normalize:board,key:row=>row.id,max:MAX_BOARDS}};
export const emptyDeviceSnapshot=()=>({v:1,favorites:[],boards:[]});
function normalize(value,strict){
 if(value?.v!==1||!Array.isArray(value.favorites)||!Array.isArray(value.boards))throw invalid();
 const result=emptyDeviceSnapshot();
 for(const [kind,{normalize,key,max}] of Object.entries(kinds)){
  if(value[kind].length>max)throw tooMany();
  const valid=value[kind].map(normalize);
  result[kind]=[...new Map(valid.filter(Boolean).map(row=>[key(row),row])).values()];
  if(strict&&(result[kind].length!==value[kind].length||!eq(result[kind],value[kind])))throw invalid();
 }
 if(strict&&!eq(result,value))throw invalid();
 return result;
}
export function localDeviceState(store=globalThis.localStorage){
 return {favorites:dedupeFavorites(read(store,favoriteStorage)||[]),...readCustomBoards(store)};
}
export function deviceSnapshot(state){
 return normalize({v:1,favorites:state.favorites,boards:state.boards},false);
}
export function mergeDeviceSnapshots(base,local,remote,choice){
 base=normalize(base,true);local=normalize(local,true);remote=normalize(remote,true);
 const result=emptyDeviceSnapshot(),conflicts=[];
 for(const [kind,{key,max}] of Object.entries(kinds)){
  const maps=[base,local,remote].map(s=>new Map(s[kind].map(row=>[key(row),row])));
  const [before,here,there]=maps, rows=new Map();
  for(const id of new Set(maps.flatMap(m=>[...m.keys()]))){
   const b=before.get(id),l=here.get(id),r=there.get(id);
   const conflict=!eq(l,r)&&!eq(l,b)&&!eq(r,b);
   if(conflict&&!choice)conflicts.push({kind,id,name:l?.name||l?.stopName||r?.name||r?.stopName||b?.name||b?.stopName||id});
   const selected=eq(l,r)?l:eq(l,b)?r:eq(r,b)?l:choice==='remote'?r:l;
   if(selected)rows.set(id,selected);
  }
  // Propagate ordering edits on shared entries; additions/deletions cannot be mistaken for reordering.
  const baseline=[...before.keys()].filter(id=>here.has(id)&&there.has(id)&&rows.has(id));
  const shared=new Set(baseline),left=[...here.keys()].filter(id=>shared.has(id)),right=[...there.keys()].filter(id=>shared.has(id));
  const conflictOrder=!eq(left,right)&&!eq(left,baseline)&&!eq(right,baseline);
  if(conflictOrder&&!choice)conflicts.push({kind,id:null,name:kind==='boards'?'Tafel-Reihenfolge':'Favoriten-Reihenfolge'});
  const preferRemote=conflictOrder?choice==='remote':!eq(right,baseline)&&eq(left,baseline);
  const primary=preferRemote?there:here,secondary=preferRemote?here:there;
  // Keep the preferred device’s order, then append unmatched entries.
  const order=[...new Set([...primary.keys(),...secondary.keys(),...rows.keys()])];
  // For a new pair with independent lists, order deterministically by identity to avoid ping-pong.
  if(!before.size&&here.size&&there.size&&!eq([...here.keys()],[...there.keys()]))order.sort();
  result[kind]=order.flatMap(id=>rows.has(id)?[rows.get(id)]:[]);
  if(result[kind].length>max)throw tooMany();
 }
 return {snapshot:result,conflicts};
}
export function applyDeviceSnapshot(state,snapshot){
 const safe=normalize(snapshot,true),origins=new Map(state.boards.map(row=>[row.id,row.origin]));
 const localById=new Map(state.favorites.map(row=>[favoriteKey(row),row]));
 const localOnly=state.favorites.filter(row=>!fav(row));
 return {favorites:[...safe.favorites.map(row=>({...localById.get(favoriteKey(row)),...row})),...localOnly],boards:safe.boards.map(row=>({...row,origin:origins.get(row.id)||null})),
  selected:safe.boards.some(b=>b.id===state.selected)?state.selected:null};
}
export function storeDeviceState(store,next){
 const prior=store.getItem(favoriteStorage);
 try{store.setItem(favoriteStorage,JSON.stringify(next.favorites));writeCustomBoards(store,next.boards,next.selected);return true;}
 catch{try{if(prior===null)store.removeItem(favoriteStorage);else store.setItem(favoriteStorage,prior);}catch{}return false;}
}
