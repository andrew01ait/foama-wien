import {DEFAULTS} from './core.mjs?v=0.12.18';

export async function loadWalkingRoute(from,to,{base=DEFAULTS.routingBase,signal}={}){
 const payload={locations:[from,to].map(({lat,lon})=>({lat,lon})),costing:'pedestrian',format:'osrm',shape_format:'geojson',units:'kilometers'};
 const timeout=AbortSignal.timeout(12000);
 const response=await fetch(`${base}/route?json=${encodeURIComponent(JSON.stringify(payload))}`,{
  credentials:'omit',cache:'no-store',signal:signal?AbortSignal.any([signal,timeout]):timeout
 });
 if(!response.ok)throw Error('Routingdienst nicht erreichbar.');
 return response.json();
}

export function walkingRoutePoints(route){
 const geometry=route?.geometry,coordinates=geometry?.coordinates;
 if(geometry?.type!=='LineString'||!Array.isArray(coordinates)||coordinates.length<2||coordinates.length>50000||coordinates.some(p=>!Array.isArray(p)||p.length<2||!Number.isFinite(p[0])||!Number.isFinite(p[1])||Math.abs(p[0])>180||Math.abs(p[1])>90))return [];
 return coordinates.map(([lon,lat])=>[lat,lon]);
}

export function createWalkingMap({holder,stop,from=null,manual=false,loadMap,loadRoute=null,isCurrent=()=>true,
 label='Stationskarte',targetIcon,locateWithManualStart=false,onMap,onRoute=()=>{},onStatus=()=>{},onTileError=onStatus}){
 let disposed=false,map=null;const controller=new AbortController(),current=()=>!disposed&&!controller.signal.aborted&&isCurrent();
 holder.textContent=label+' wird geladen …';
 // Routing must never keep the map blank.
 const route=from&&loadRoute?Promise.resolve().then(()=>current()?loadRoute(controller.signal):null).then(result=>({result}),()=>({failed:true})):Promise.resolve(null);
 const ready=(async()=>{
  try{
   const L=await loadMap();if(!current())return;
   holder.innerHTML='';
   map=L.map(holder,{zoomControl:true,attributionControl:true,showCurrentPosition:!manual||locateWithManualStart,locateInManualMode:locateWithManualStart}).setView([stop.lat,stop.lon],16);
   L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,referrerPolicy:'strict-origin-when-cross-origin',attribution:'© OpenStreetMap-Mitwirkende'}).addTo(map).on('tileerror',()=>{if(current())onTileError('Kartenhintergrund gerade nicht verfügbar.');});
   const name=holder.ownerDocument.createElement('span');
   name.textContent=stop.name;
   L.marker([stop.lat,stop.lon],{title:stop.name,alt:stop.name,...(targetIcon?{icon:targetIcon(L)}:{})}).addTo(map).bindPopup(name);
   if(from){L.circleMarker([from.lat,from.lon],{radius:7,color:'#13806b',fillColor:'#55e4ba',fillOpacity:.95}).addTo(map).bindPopup(manual?'Manueller Routenstart':'Startpunkt der Fußwegroute');map.fitBounds([[from.lat,from.lon],[stop.lat,stop.lon]],{padding:[24,24],maxZoom:17});onStatus('Fußweg wird geladen …','loading');}
   else onStatus('Für einen Fußweg fehlt eine Startposition.','no-start');
   map.invalidateSize();
   onMap?.(L,map);
   const answer=await route;if(!current()||!from)return;
   const result=answer?.result,points=walkingRoutePoints(result?.routes?.[0]);
   if(!points.length){
    onStatus('Fußweg gerade nicht verfügbar. Du kannst die externen Karten öffnen.','route-unavailable');return;
   }
   L.polyline(points,{color:'#1e9d7f',weight:5,opacity:.94}).addTo(map);map.fitBounds(L.latLngBounds(points).pad(.25),{maxZoom:18});onRoute(result.routes[0]);
  }catch{if(current()){map?.remove();map=null;holder.replaceChildren();onStatus('Die eingebettete Karte konnte nicht geladen werden.','map-unavailable');}}
 })();
 return {ready,dispose(){disposed=true;controller.abort();map?.remove();map=null;}};
}
