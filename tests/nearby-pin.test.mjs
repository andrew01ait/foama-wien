import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {haversineMeters} from '../pwa/src/core.mjs';
import {updateLocation} from '../pwa/src/location-state.mjs';
import {nearbyMapStops,stationLines} from '../pwa/src/station-catalog.mjs';

const app=await readFile(new URL('../pwa/src/app.mjs',import.meta.url),'utf8');
const functions=(from,to)=>app.slice(app.indexOf(from),app.indexOf(to));
const flush=()=>new Promise(setImmediate);
const oper={id:'oper',name:'Wien Oper',lat:48.2028,lon:16.3695,lines:[{route:'LB',mode:'tram'}]};
const baden={id:'baden',name:'Baden Josefsplatz',lat:48.006,lon:16.231,lines:[{route:'LB',mode:'tram'}]};
const bus={id:'bus',name:'Baden Bus',lat:48.0061,lon:16.2311,lines:[{route:'303',mode:'bus'}]};
const point=(lat,lng)=>({lat,lng,wrap(){return this;}});

function fixture({enabled=false,slowMap=false}={}){
 const gps={pause:0,stop:0,resume:0,init:0,request:0},tracking=[],refreshes=[],tiles={},events={};
 const state={position:oper,manual:false,locationData:{},nearby:[oper],nearbyAnchor:oper,routes:new Map(),
  settings:{radius:300,modes:{bus:false},movementMeters:40},cityProfile:{name:'Wien',center:oper}};
 let resolveMap,center,options,zoom,radius,removed=0,cancelled=0,context;
 const dialog={open:false,showModal(){this.open=true;},close(){this.open=false;context.onNearbyPinClose();}};
 const elements={nearbyPinDialog:dialog,nearbyPinMap:{replaceChildren(){}},nearbyPinMarker:{},nearbyPinStatus:{textContent:''},applyNearbyPin:{},nearbyPinTileStatus:{},nearbyPinStation:{hidden:true},nearbyPinStationName:{},nearbyPinStationLines:{}};
 const map={setView([lat,lng]){center=point(lat,lng);},getCenter:()=>center,on(name,callback){events[name]=callback;},
  getBoundsZoom(){return radius>300?14.75:15.25;},setZoom(value){zoom=value;events.moveend?.();},panTo(value){center=value;events.moveend();},remove(){removed++;}};
 const circle={addTo(){return this;},setLatLng(){return this;},getRadius(){return radius;},setRadius(value){radius=value;},getBounds(){return {pad(){return this;}};}};
 const markers=[];
 const L={map(holder,value){options=value;return map;},tileLayer(){return {on(name,callback){tiles[name]=callback;},addTo(){}};},circle(position,options){radius=options.radius;return circle;},
  layerGroup:()=>({addTo(){return this;},clearLayers(){markers.length=0;}}),divIcon:value=>value,
  marker(coordinates,options){
   const attrs={},element={setAttribute(key,value){attrs[key]=value;}};
   return {coordinates,options,attrs,addTo(){markers.push(this);return this;},getElement:()=>element,on(name,callback){this[name]=callback;return this;}};
  }
 };
 const locationControl={enabled,pause(){gps.pause++;},stop(){gps.stop++;this.enabled=false;},resume(){gps.resume++;},init(){gps.init++;},request(){gps.request++;}};
 context=vm.createContext({journeyStationFrame:null,state,board:{open:false},document:{hidden:false},$:id=>elements[id],nearbyPinMap:null,nearbyPinRadius:null,renderNearbyPinStations:null,nearbyPinGeneration:0,
  ensureLeaflet:()=>slowMap?new Promise(resolve=>{resolveMap=()=>resolve(L);}):Promise.resolve(L),locationControl,
  mountPublicPlaceMarkers(){},renderNearbyPinPlaces:null,
  activeStops:()=>[oper,baden,bus],learnedFor:()=>[],nearbyMapStops,stationLines,routeBadge:route=>`<b>${route}</b>`,updateLocation,haversineMeters,
  setMapPositionExternalTracking:(value,options)=>tracking.push([value,options.manual]),cancelWalkingMatrix(){},clearMapPosition(){},cancelMonitor(){cancelled++;},render(){},walkingMatrix(){},
  refreshDepartures(){if(!dialog.open)refreshes.push(...state.nearby.map(stop=>stop.id));}
 });
 vm.runInContext([
  functions('function nearbyLocalSettings(', 'function renderNearbyCards('),
  functions('function nearbyStopsFrom(', 'function locationDescription('),
  functions('function setPosition(', 'function locationState('),
  functions('function usingDevicePosition(', 'function stopActive('),
  functions('function selectedNearbyPin(', 'async function drawPositionMap(')
 ].join('\n'),context);
 return {state,gps,tracking,refreshes,elements,events,dialog,context,markers,get options(){return options;},get zoom(){return zoom;},get removed(){return removed;},get cancelled(){return cancelled;},
  resolveMap:()=>resolveMap()};
}

test('the point picker previews local stations and only changes the filtered departure scope on confirmation',async()=>{
 const f=fixture({enabled:true});
 f.context.openNearbyPin();await flush();
 assert.equal(f.options.locateInManualMode,true);
 assert.equal(f.options.positionPopupAutoPan,false);
 assert.equal(f.gps.pause,1);
 assert.deepEqual(f.tracking.at(-1),[false,true]);
 f.events.click({latlng:point(baden.lat,baden.lon)});
 assert.match(f.elements.nearbyPinStatus.textContent,/^1 Haltestelle im Suchradius von 300 m$/);
 assert.equal(f.state.position,oper);
 assert.deepEqual(f.refreshes,[]);
 f.context.applyNearbyPin();
 assert.equal(f.state.manual,true);
 assert.equal(f.state.position.lat,baden.lat);
 assert.deepEqual(f.state.nearby.map(stop=>stop.id),['baden']);
 assert.deepEqual(f.state.nearby[0].lines,baden.lines);
 assert.equal(f.gps.stop,1);
 assert.equal(f.gps.resume,0);
 assert.equal(f.gps.init,0);
 assert.equal(f.removed,1);
 assert.equal(f.cancelled,2);
 assert.deepEqual(f.refreshes,['baden']);

 f.context.requestLocation();
 assert.equal(f.state.manual,false);
 assert.equal(f.state.position,null);
 assert.equal(f.state.nearby.length,0);
 assert.equal(f.gps.request,1);
});

test('map markers follow the selected area and tapping a stop previews its filtered lines at the same pin',async()=>{
 const f=fixture();
 f.context.openNearbyPin();await flush();
 assert.equal(f.zoom,15.25);
 assert.deepEqual(f.markers.map(marker=>marker.options.title),['Wien Oper']);
 f.state.settings.radius=500;
 f.context.updateNearbyPinPreview();
 assert.equal(f.zoom,14.75);

 f.events.click({latlng:point(baden.lat,baden.lon)});
 assert.deepEqual(f.markers.map(marker=>marker.options.title),['Baden Josefsplatz']);
 const [marker]=f.markers;
 assert.equal(marker.options.autoPanOnFocus,false);
 assert.equal(marker.options.bubblingMouseEvents,false);
 assert.equal(marker.attrs['aria-label'],'Baden Josefsplatz, LB');
 marker.click();
 assert.equal(marker.attrs['aria-pressed'],'true');
 assert.equal(f.elements.nearbyPinStation.hidden,false);
 assert.equal(f.elements.nearbyPinStationName.textContent,'Baden Josefsplatz');
 assert.equal(f.elements.nearbyPinStationLines.innerHTML,'<b>LB</b>');
 const pin=f.context.selectedNearbyPin();
 assert.equal(pin.lat,baden.lat);assert.equal(pin.lon,baden.lon);
 f.events.moveend();
 assert.strictEqual(f.markers[0],marker);

 f.state.settings.modes.bus=true;
 f.context.updateNearbyPinPreview();
 assert.match(f.elements.nearbyPinStatus.textContent,/^2 Haltestellen im Suchradius von 500 m$/);
 assert.deepEqual(f.markers.map(item=>item.options.title),['Baden Josefsplatz','Baden Bus']);
 assert.equal(f.elements.nearbyPinStation.hidden,true);
 f.events.click({latlng:point(48.1,16.3)});
 assert.equal(f.markers.length,0);
 assert.match(f.elements.nearbyPinStatus.textContent,/^Keine passenden Haltestellen/);
 assert.deepEqual(f.refreshes,[]);
});

test('closing a pending picker preserves the active origin and cleans up late map initialization',async()=>{
 const f=fixture({enabled:true,slowMap:true});
 f.context.openNearbyPin();
 f.dialog.close();
 f.resolveMap();await flush();
 assert.equal(f.options,undefined);
 assert.equal(f.state.position,oper);
 assert.equal(f.state.manual,false);
 assert.deepEqual(f.tracking.at(-1),[true,false]);
 assert.equal(f.gps.resume,1);
 assert.equal(f.gps.request,0);
 assert.equal(f.cancelled,1);
 assert.deepEqual(f.refreshes,['oper']);
});

test('an old device walking estimate cannot enter the results after a map point is set',async()=>{
 const state={settings:{enableRouting:true},manual:false,position:oper,nearby:[baden],nearbyAnchor:oper,lastRouteAt:0,routes:new Map()};
 let respond,signal;
 const context=vm.createContext({journeyStationFrame:null,state,walkingMatrixRequest:null,document:{hidden:false},AbortController,
  DEFAULTS:{routingBase:'https://routing.invalid'},usingDevicePosition:()=>!state.manual,locationNow:()=>({reliable:true}),
  fetch(url,options){signal=options.signal;return new Promise(resolve=>{respond=resolve;});},
  render(){assert.fail('cancelled walking estimates must not reach the station list');}
 });
 vm.runInContext(functions('function cancelWalkingMatrix(', 'function setView('),context);
 const pending=context.walkingMatrix();
 context.cancelWalkingMatrix();
 state.manual=true;state.nearbyAnchor=baden;
 respond({ok:true,json:async()=>({sources_to_targets:[[{distance:.1}]]})});await pending;
 assert.equal(signal.aborted,true);
 assert.equal(state.routes.size,0);
});
