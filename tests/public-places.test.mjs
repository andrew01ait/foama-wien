import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {mergeSettings} from '../pwa/src/core.mjs';
import {mountPublicPlaceMarkers,publicPlaceKinds,publicPlaceLabel,publicPlacesNear,showNearbyPublicPlaces} from '../pwa/src/public-places.mjs';

const catalogue = JSON.parse(await readFile(new URL('../pwa/data/public-places.json',import.meta.url),'utf8'));
const center = {lat:48.2082,lon:16.3738};
const settings = mergeSettings({publicToilets:true,drinkingWater:true});

test('WC and water are independently opt-in for new and existing settings',() => {
 assert.deepEqual(publicPlaceKinds(mergeSettings({theme:'stadtplan'})),[]);
 assert.deepEqual(publicPlaceKinds(mergeSettings({publicToilets:true,drinkingWater:'false'})),['wc']);
 assert.deepEqual(publicPlaceKinds(mergeSettings({publicToilets:false,drinkingWater:true})),['water']);
 assert.equal(publicPlaceLabel(publicPlaceKinds(settings)),'WC & Trinkwasser');
});

test('the four city profiles have sourced locations of both kinds and a distance-ranked preview',() => {
 for (const city of ['wien','graz','linz','salzburg']) {
  for (const kind of ['wc','water']) {
   const source = catalogue.sources.findIndex(row => row.city === city && row.kind === kind);
   assert.ok(source >= 0);
   assert.ok(catalogue.places.some(place => place.source === source && place.kind === kind));
  }
 }
 assert.equal(catalogue.places.filter(p => /^wien-water/.test(p.id) && !/Trink/.test(p.name)).length,0);
 const places = publicPlacesNear(catalogue.places,['wc','water'],center,500,2);
 assert.deepEqual(places.map(place => place.kind),['wc','wc','water','water']);
 assert.ok(places.every(place => place.airMeters <= 500));
 assert.ok(places[0].airMeters <= places[1].airMeters && places[2].airMeters <= places[3].airMeters);
 assert.deepEqual(publicPlacesNear(catalogue.places,['wc'],center,500,3,() => false),[]);
});

test('nearby lists and markers use the transit radius and only route after an explicit action',async t => {
 const tick=()=>new Promise(setImmediate);
 class Element extends EventTarget {
  constructor(tag) { super();this.tag=tag;this.children=[];this.attrs={};this.ownerDocument=document; }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children=children; }
  setAttribute(key,value) { this.attrs[key]=value; }
  get outerHTML() { return `<${this.tag} class="${this.className}">${this.textContent||''}</${this.tag}>`; }
  showModal() { this.open=true; }
  close() { this.open=false;this.dispatchEvent(new Event('close')); }
  click() { this.dispatchEvent(new Event('click')); }
  focus() {}
 }
 const document = new EventTarget();
 Object.assign(document,{hidden:false,body:new Element('body'),createElement:tag => new Element(tag)});
 const requests=[];
 let failRoute=false;
 t.mock.method(globalThis,'fetch',async (url,{signal}) => {
  if (url.startsWith('./data/public-places.json?v=')) return {ok:true,json:async () => catalogue};
  const endpoint=new URL(url);
  assert.equal(endpoint.origin,'https://valhalla1.openstreetmap.de');
  assert.equal(endpoint.pathname,'/route');
  const payload=JSON.parse(endpoint.searchParams.get('json'));
  requests.push({payload,signal});
  if(failRoute)return {ok:false};
  return {ok:true,json:async()=>({routes:[{distance:215,geometry:{type:'LineString',coordinates:payload.locations.map(({lat,lon})=>[lon,lat])}}]})};
 });
 globalThis.document=document;
 t.after(() => { delete globalThis.document; });
 const markers=[],events={},attributions=new Set(),paths=[];
 let removed=0,walkingOptions;
 const walkingMap={setView(){return this;},fitBounds(){},invalidateSize(){},remove(){removed++;}};
 const layer=()=>({addTo(){return this;},bindPopup(){return this;},on(){return this;}});
 const L = {
  map(holder,options){walkingOptions=options;return walkingMap;},tileLayer:layer,circleMarker:layer,
  polyline(points){paths.push(points);return layer();},latLngBounds:()=>({pad(){return {};}}),
  layerGroup:() => ({addTo(){return this;},clearLayers(){markers.length=0;}}),
  divIcon:value => value,
  marker:(coords,options) => {
   const target = new Element('span');
   const marker = {coords,options,addTo(map){if(map!==walkingMap)markers.push(this);return this;},bindPopup(){return this;},getElement:() => target,
    on(name,callback){this[name]=callback;}};
   return marker;
  }
 };
 const map = {getCenter:() => ({wrap:() => ({lat:center.lat,lng:center.lon})}),getBounds:() => ({contains:() => true}),
  attributionControl:{addAttribution:entry => attributions.add(entry),removeAttribution:entry => attributions.delete(entry)},
  on(name,callback){events[name]=callback;},once(name,callback){events[name]=callback;},off(name){delete events[name];}};
 mountPublicPlaceMarkers(L,map,{settings:{}});
 assert.equal(globalThis.fetch.mock.callCount(),0);
 let origin = center;
 const nearbySettings=mergeSettings({publicToilets:true,radius:100});
 const getStart=()=>({...origin,manual:true,name:'Gewählter Kartenpunkt'});
 mountPublicPlaceMarkers(L,map,{settings:nearbySettings,getCenter:()=>origin,getStart});
 const context={settings:nearbySettings,loadMap:async()=>L,getStart};
 await showNearbyPublicPlaces(origin,context);
 const dialog=document.body.children[0];
 const find = (node,match) => [...(match(node) ? [node] : []),...node.children.flatMap(child=>find(child,match))];
 const walkButton=()=>find(dialog,node=>node.tag==='button'&&node.textContent==='Fußweg anzeigen')[0];
 const findStatus=()=>find(dialog,node=>node.attrs.role==='status')[0].textContent;
 assert.match(findStatus(),/100 m.*keine passenden Standorte/);
 assert.equal(globalThis.fetch.mock.callCount(),1);
 assert.equal(markers.length,0);
 assert.equal(walkButton(),undefined);
 nearbySettings.radius=300;
 events.moveend();
 await showNearbyPublicPlaces(origin,context);
 assert.equal(findStatus(),'Suchradius 300 m');
 assert.ok(walkButton());
 assert.deepEqual(requests,[]);
 assert.ok(markers.length>0 && markers.length<=6);
 assert.ok(markers.every(marker => /Öffentliches WC/.test(marker.options.title) && marker.options.bubblingMouseEvents===false));
 const marker=markers[0];
 assert.equal(marker.getElement().attrs['aria-haspopup'],'dialog');
 origin={lat:center.lat+.00001,lon:center.lon};
 events.moveend();
 marker.click();
 assert.ok(walkButton());
 assert.deepEqual(requests,[]);
 for (const key of ['Enter',' ']) {
  dialog.close();
  const keydown=Object.assign(new Event('keydown',{cancelable:true}),{key});
  marker.getElement().dispatchEvent(keydown);
  assert.equal(keydown.defaultPrevented,true);
  assert.equal(dialog.open,true);
  assert.ok(walkButton());
 }
 walkButton().click();
 await tick();
 assert.match(findStatus(),/215 m Fußweg/);
 assert.equal(paths.length,1);
 assert.equal(walkingOptions.showCurrentPosition,true);
 assert.equal(walkingOptions.locateInManualMode,true);
 assert.equal(requests[0].payload.costing,'pedestrian');
 assert.deepEqual(requests[0].payload.locations,[origin,{lat:marker.coords[0],lon:marker.coords[1]}]);
 const fallback=()=>find(dialog,node=>node.tag==='details')[0];
 const openStreetMapUrl=()=>new URL(find(fallback(),node=>node.tag==='a')[0].href);
 assert.equal(Boolean(fallback().open),false);
 assert.equal(openStreetMapUrl().searchParams.get('route'),`${origin.lat},${origin.lon};${marker.coords.join(',')}`);
 find(dialog,node=>node.tag==='button'&&node.textContent==='Zurück')[0].click();
 assert.equal(removed,1);
 assert.equal(requests[0].signal.aborted,true);
 failRoute=true;
 await showNearbyPublicPlaces(center,{...context,getStart:()=>({...center,name:'Dein Standort'})});
 walkButton().click();
 await tick();
 assert.equal(fallback().open,true);
 assert.match(findStatus(),/Fußweg gerade nicht verfügbar/);
 assert.equal(paths.length,1);
 await showNearbyPublicPlaces(center,{...context,getStart:()=>null});
 walkButton().click();
 await tick();
 assert.equal(requests.length,2);
 assert.match(findStatus(),/Startposition/);
 assert.equal(fallback().open,true);
 assert.equal(openStreetMapUrl().searchParams.get('mlat'),String(marker.coords[0]));
 assert.equal(globalThis.fetch.mock.callCount(),3);
 dialog.close();
 origin={lat:48.7,lon:16.7};events.moveend();
 assert.equal(markers.length,0);
 assert.equal(attributions.size,0);
 events.unload();
 assert.equal(events.moveend,undefined);
});
