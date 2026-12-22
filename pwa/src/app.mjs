import {journeyStationTarget} from './journey-station-link.mjs?v=0.18.25';
import {recordFeature} from './usage-features.mjs?v=0.18.25';
import {mountDeviceSync} from './device-sync-ui.mjs?v=0.18.25';
import {createWalkingMap,loadWalkingRoute} from './walking-map.mjs?v=0.12.18';
import {stationMapMarker,stationMapPosition} from './station-map-marker.mjs?v=0.12.18';
import {monitorAllowedAt,claimMonitorAttempt,recordMonitorSource} from './monitor-timing.mjs?v=0.12.18';
import {CITY_PREFERENCE,CITY_PROFILES,cityPreference,stopCity,createCityController,recentDetectedCity,renderCityBrand,loadCityCatalogue} from './city-profiles.mjs?v=0.13.0';
import {regionalRequestStops,fetchRegionalBoards} from './regional-departures.mjs?v=0.13.0';
import {createTimetable,mergeTimetableDepartures} from './timetable.mjs?v=0.12.18';
import {installMapPositions,publishMapPosition,clearMapPosition,setMapPositionExternalTracking} from './map-position.mjs?v=0.12.18';
import {createAppUpdates} from './app-updates.mjs?v=0.18.25';
import {bindAppShare} from './app-share.mjs?v=0.12.18';
import {mountAppMasthead} from './app-masthead.mjs?v=0.18.25';
import {mountJourneyDisplay} from './journey-display.mjs?v=0.18.25';
import {createNotifications} from './notifications.mjs?v=0.12.18&r=3';
import {visibleStationIds,bindStationViewport} from './station-viewport.mjs?v=0.12.18';
import {jsonExportName} from './export-file.mjs?v=0.12.18';
import {transferableJourneys} from './journey-favorites.mjs?v=0.18.25';
import {mergeTransferBundle} from './transfer.mjs?v=0.18.25';
import {warningsForTargets,createWarningPanel,updateWarningPanel,stationNoticeSections,trafficNoticeMarkup as noticeMarkup} from './warning-panel.mjs?v=0.12.18';
import {createFavoriteMenuController} from './favorite-menu.mjs?v=0.12.18';
import {MODE_CHOICES,modeButtonMarkup,compactFiltersMarkup,bindModeToggles,bindLocationDisclosure} from './transport-controls.mjs?v=0.18.25';
import {applyDepartureDisplay,createThemeController} from './theme.mjs?v=0.12.18';
import {favoriteEntries,groupFavoriteEntries,moveFavoriteStation,removeFavoriteStation,addStationFavorite,favoriteDistanceText,favoriteStopIds} from './favorite-state.mjs?v=0.18.25';
import {openStationFavoritePicker} from './favorite-picker.mjs?v=0.18.25';
import {buildFavoriteCatalog,createFavoriteTransit,favoriteStopLabel,isIntercityFavoriteStop} from './favorite-transit.mjs?v=0.18.25';
import {fetchBoardChoices,loadIntercityCatalogue} from './intercity-board.mjs?v=0.18.25';
import {matchesBoardFilters,stationWords} from './board-filters.mjs?v=0.18.25';
import {intercityPreviewTime} from './board-cards.mjs?v=0.18.25';
import {boardRouteName,tripIdentity} from './board-identity.mjs?v=0.18.25';
import {connectionsAtStation} from './station-search.mjs?v=0.18.25';
import {createLocationController,locationMessage} from './location.mjs?v=0.12.18';
import {updateLocation,locationSnapshot,positionAgeText} from './location-state.mjs?v=0.12.18';
import {MODE_LABELS,stationLines,stationPriority,stationQueryIncomplete,stationMatchesModes,selectStopIds,enrichStops,nearbyMapStops} from './station-catalog.mjs?v=0.12.18';
import {retainDepartures,departureIsFresh,retryDelay} from './departure-cache.mjs?v=0.12.18';
import {vehicleAccessibilityMarkup,departureCorrectionMarkup} from './departure-indicators.mjs?v=0.12.18';
import {stationAddressMarkup} from './station-addresses.mjs?v=0.12.18';
import {createAddressLookup} from './address-index.mjs?v=0.12.18';
import {googleMapsLocation,googleMapsWalk,openStreetMapWalk} from './map-links.mjs?v=0.12.18';
import {mountPublicPlaceMarkers,publicPlaceKinds,publicPlaceLabel,showNearbyPublicPlaces} from './public-places.mjs?v=0.12.18';
import {updateTrafficCache,readTrafficCache,saveTrafficCache,mergeTrafficCaches,TRAFFIC_STORAGE_KEY,noticePriorityGroups,trafficAtStation,affectedNoticeLines} from './traffic-info.mjs?v=0.12.18';
import {createDebugging} from './debugging.mjs?v=0.18.25&r=2';
import {DEFAULTS,MAX_STOP_IDS,mergeSettings,parseWlStopsCsv,parseWlMonitors,normalizeApiDate,modeFromWl,badnerBahnRoute,withinRadius,haversineMeters,walkingMinutes,reachability,countdownMinutes,availableDeparts,railDepartures,dedupeFavorites,favoriteKey,favoriteMatches} from './core.mjs?v=0.12.18';
import {mergeObservedLines,evidenceForStation} from './line-evidence.mjs?v=0.12.18';
import {getCatalogue,putCatalogue} from './storage.mjs?v=0.12.18';
import {departureAtStation,connectionDepartures,connectionRequestIds,lineHasCurrentDeparture,connectionReach,createConnectionNavigation,connectionUrlTarget} from './connection-detail.mjs?v=0.18.25';
import {createStationVehiclePanel} from './vehicle-strip.mjs?v=0.12.18';
import {createNearbyRail,nearbyRailMarkup,railLocalId} from './nearby-rail.mjs?v=0.18.25';
import {compactNearby,compactFavorites} from './compact-stations.mjs?v=0.18.25';
import {createCompactView} from './compact-view.mjs?v=0.18.25';
import {createBoardCalls} from './board-calls.mjs?v=0.13.6';
import {createDepartureBoard} from './departure-board.mjs?v=0.18.25';
const $=id=>document.getElementById(id), escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const journeySettingsFrame=window.parent!==window&&new URLSearchParams(location.search).get('settings')==='journey';
const journeyStationFrame=journeyStationTarget(location.search,window.parent!==window);
if(journeyStationFrame)document.documentElement.dataset.journeyStation='true';
mountAppMasthead($('appHeader'));
let notifications=null;
const warningUi=createWarningPanel($('warningPanel'));
const timetable=createTimetable();
let plannedDepartures=[],scheduleRequest=null,regionalRequest=null,regionalRetry=0,regionalCycle=0;const cityLoads=new Map();
let walkingMatrixRequest=null,nearbyPinMap=null,nearbyPinRadius=null,renderNearbyPinStations=null,nearbyPinGeneration=0;
let renderNearbyPinPlaces;
const appUpdates=createAppUpdates({version:'0.18.25'});
const keys={settings:'foama.settings.v1',favorites:'foama.favorites.v1',stops:'foama.stops.v1',rail:'foama.rail.v1',departures:'foama.departures.v1',lines:'foama.stationLines.v1'};
function datasetDB(){return new Promise((resolve,reject)=>{if(!('indexedDB' in window))return reject(Error('IndexedDB fehlt'));const request=indexedDB.open('foama-wien',1);request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains('datasets'))db.createObjectStore('datasets');};request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});}
async function datasetGet(key){let db;try{db=await datasetDB();return await new Promise((resolve,reject)=>{const tx=db.transaction('datasets','readonly'),request=tx.objectStore('datasets').get(key);request.onsuccess=()=>resolve(request.result||null);request.onerror=()=>reject(request.error);});}catch{return null;}finally{db?.close();}}
async function datasetPut(key,value){const db=await datasetDB();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('datasets','readwrite');tx.objectStore('datasets').put(value,key);tx.oncomplete=()=>resolve(true);tx.onerror=()=>reject(tx.error);});}finally{db.close();}}
function retrieve(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}}
const state={settings:mergeSettings(retrieve(keys.settings,{})),favorites:dedupeFavorites(retrieve(keys.favorites,[])),stops:[],rail:null,position:null,manual:false,nearby:[],expanded:new Set(),departures:[],fetchError:'',locationError:'',routes:new Map(),lastWlFetch:0,lastRefresh:null,watchId:null,timer:null,renderTimer:null,fetchLock:false,mode:'',transfer:null,config:{apiBase:'',version:'0.18.25'},idleMode:false,stopsUnavailable:false,lastQueryKey:'',nextFetchTimer:null,lastRouteAt:0,lastWlData:[],map:null,liveSource:'auto'};
Object.assign(state,{locationData:{},locationPhase:'ready',locationInfo:{phase:'ready'},nearbyAnchor:null,addressLookup:null,bundledStops:[],learnedLines:retrieve(keys.lines,{}),apiFailures:0,retryAt:0,batchCycle:0,queriedIds:new Set(),platformChecks:new Map(),positionMap:null});
const themeControl=createThemeController({preference:state.settings.theme});
applyDepartureDisplay(state.settings.departureDisplay);
state.trafficCache=readTrafficCache();state.noticesError=false;
state.openDetails=new Set();state.batteryState='off';state.lineEvidence=retrieve('foama.stationLineEvidence.v1',{});
Object.assign(state,{focusedConnection:null,atStopUntil:0,monitorRequest:null,requestRevision:0,refreshPending:false,overviewScroll:0,connectionOpener:null});
const connectionNavigation=journeyStationFrame?{open:showConnection,back:()=>showConnection(null),sync(){}}:createConnectionNavigation({window,onChange:showConnection});
const favoriteMenus=createFavoriteMenuController({root:$('content'),document});
const stationViewport=bindStationViewport($('content'),()=>{if(!document.hidden){compactView.sync();void refreshDepartures();}});
const debugging=createDebugging({version:()=>state.config.version});
state.departures=retainDepartures(retrieve(keys.departures,[]));
if(state.departures.length)state.lastRefresh=state.departures[0].fetchedAt;
const compactLink=new URLSearchParams(location.search).get('stationskarten');
const recordAppFeature=(feature,trusted)=>{if(!compactExample&&!journeySettingsFrame&&!journeyStationFrame)recordFeature(feature,trusted);};
const compactExample=compactLink==='siemensstrasse';
let compactEnabled=compactExample||compactLink==='kompakt'||state.settings.compactStations===true;
const cityControl=createCityController({preference:journeyStationFrame?.city||(compactExample?'wien':cityPreference(retrieve(CITY_PREFERENCE,'auto'))),initialCity:recentDetectedCity(),onChange:profile=>void switchCity(profile)});state.cityProfile=cityControl.current();
const nearbyRail=createNearbyRail({onChange:render});
const favoriteTransit=createFavoriteTransit({onChange:render});
let favoriteIntercityStops, favoriteCatalogIndex;
const compactView=createCompactView({
 root:$('content'), dialog:$('compactStationDialog'), badge:routeBadge, walk:stop=>!state.position?'':state.manual&&metersFor(stop)<10?'Am gewählten Kartenpunkt':walkText(stop),
 reach:reachFor, quality:qualityText, calls:createBoardCalls(timetable), onChange:render,
 linkedRail:id=>favoriteStationCatalog().linkedRail(id),
 favorite:value=>state.favorites.find(f=>favoriteKey(f)===favoriteKey(value) ||
  (value.route&&value.stopId.startsWith('rail:')&&f.route===value.route&&stationWords(f.towards)===stationWords(value.towards)&&
   (f.stopId===value.stopId||favoriteStationCatalog().linkedRail(f.stopId)?.id===value.stopId))),
 toggle:toggleFav, onSelect:()=>{cancelMonitor();void refreshDepartures();},
 canLoad:()=>!document.hidden&&!document.querySelector('dialog[open]:not(#compactStationDialog)')
});
const board = createDepartureBoard({
 dialog: $('departureBoard'),
 timetable,
 getEntries: () => orderedFavorites('manual',null).filter(entry=>entry.stop),
 getFavoriteTransit: (entries,now) => updateFavoriteTransit(entries,now),
 getCity: () => state.cityProfile.id,
 getLocalStation(id) {
  const stop = findStop(id);
  return stop && stopCity(stop) === state.cityProfile.id && stop.provider !== 'rail' ? stop : null;
 },
 getDepartures: displayDepartures,
 getSettings: () => state.settings,
 loadConnections: favoriteConnections,
 async loadUrban(city) {
  await ensureCityStops(city);
  return state.stops.filter(stop => stopCity(stop) === city && stop.provider !== 'rail');
 },
 getReserve: () => state.settings.buffer,
 getError: stop => stop.provider === 'transitous' ? state.regionalError : state.fetchError,
 badge: routeBadge,
 quality: qualityText,
 onBoardSelection({kind, city, station}) {
  if(kind!=='favorites')favoriteTransit.pause();
  const url = new URL(location.href);
  if (kind === 'favorites') {
   for (const key of ['verkehr', 'stadt', 'station']) url.searchParams.delete(key);
  } else {
   url.searchParams.set('verkehr', kind === 'custom' ? 'eigen' : kind === 'rail' ? 'bahn' : kind === 'local' ? 'stadtverkehr' : 'fernbus');
   if (city) url.searchParams.set('stadt', city);
   else url.searchParams.delete('stadt');
   if (station) url.searchParams.set('station', station);
   else url.searchParams.delete('station');
  }
  if (url.href !== location.href) window.history.replaceState(window.history.state, '', url);
 },
 onVisibility(open) {
  const url = new URL(location.href);
  if (open) url.searchParams.set('tafel', '1');
  else for (const key of ['tafel', 'verkehr', 'stadt', 'station']) url.searchParams.delete(key);
  if (url.href !== location.href) window.history.replaceState(window.history.state, '', url);
  favoriteMenus.close();
  cancelMonitor();
  if (open) state.boardReturn = {view:state.settings.view, top:window.scrollY};
  renderMainTabs(open);
  if (open) {
   window.scrollTo({top:0,behavior:'instant'});
   $('boardTitle').focus({preventScroll:true});
   stationViewport.pause();
   compactView.leave();
   nearbyRail.pause();
   stopLocation();
   void refreshDepartures();
  } else {
   render();
   window.scrollTo({top:state.boardReturn?.view === state.settings.view ? state.boardReturn.top : 0,behavior:'instant'});
   if (usingDevicePosition() && !locationControl.enabled && !document.hidden) void locationControl.init();
   startActive();
  }
 },
 onTargets() {
  cancelMonitor();
  void refreshDepartures();
 }
});
function activeStops(){return state.stops.filter(stop=>stopCity(stop)===state.cityProfile.id);}
function favoriteStationCatalog(){
 const city=state.cityProfile.id,local=state.stops,remote=favoriteIntercityStops;
 if(favoriteCatalogIndex?.city!==city||favoriteCatalogIndex.local!==local||favoriteCatalogIndex.count!==local.length||favoriteCatalogIndex.remote!==remote){
  favoriteCatalogIndex={city,local,count:local.length,remote,catalog:buildFavoriteCatalog(local,remote||[],city)};
 }
 return favoriteCatalogIndex.catalog;
}
async function ensureFavoriteCatalogue(){
 if(!favoriteIntercityStops)favoriteIntercityStops=await loadIntercityCatalogue();
}
function updateFavoriteTransit(entries,now){
 return favoriteTransit.update(entries,favoriteStationCatalog().linkedRail,{now,active:!document.hidden&&!document.querySelector('dialog[open]:not(#departureBoard)')});
}
async function ensureCityStops(city){if(city==='wien'||state.stops.some(s=>s.city===city))return;if(!cityLoads.has(city))cityLoads.set(city,loadCityCatalogue(city).then(stops=>{state.stops.push(...stops);}).catch(error=>{cityLoads.delete(city);throw error;}));await cityLoads.get(city);}
function renderCity(){renderCityBrand(document,state.cityProfile);$('boardCityName').textContent=state.cityProfile.name;$('cityProfileStatus').textContent=state.cityProfile.name+' · '+(cityControl.preference()==='auto'?'Automatisch (Standard Wien)':'Manuell gewählt');for(const button of $('cityPreferences').querySelectorAll('[data-city-preference]'))button.setAttribute('aria-pressed',String(button.dataset.cityPreference===cityControl.preference()));$('cityCapabilities').textContent=state.cityProfile.id==='wien'?'Live-Daten mit unabhängigem Wiener Fahrplan-Fallback.':state.cityProfile.source+(state.cityProfile.id==='innsbruck'?'. Innsbruck ist in der Smartphone-PWA verfügbar.':'. Uhr-Unterstützung ab Version 0.7.0.');$('stopNames').innerHTML=activeStops().map(s=>`<option value="${escape(s.name)}"></option>`).join('');}
async function switchCity(profile){cancelMonitor();state.cityProfile=profile;state.cityLoading=true;state.nearby=[];state.lastRefresh=null;state.regionalError='';favoriteMenus.close();if(state.focusedConnection)connectionNavigation.back();state.routes.clear();state.expanded.clear();board.changeCity();renderCity();render();try{await ensureCityStops(profile.id);}catch{if(state.cityProfile.id===profile.id)state.regionalError='Haltestellen für diese Stadt sind gerade nicht verfügbar.';}if(state.cityProfile.id!==profile.id)return;state.cityLoading=false;board.refreshFavorites();renderCity();refreshNearby();void refreshDepartures();}
async function chooseCityPreference(value){
 value=cityPreference(value);const revision=state.cityChoiceRevision=(state.cityChoiceRevision||0)+1;
 try{localStorage.setItem(CITY_PREFERENCE,JSON.stringify(value));}catch{}
 const profile=cityControl.select(value);renderCity();await ensureCityStops(profile.id).catch(()=>{});
 if(revision!==state.cityChoiceRevision||cityControl.preference()!==value||cityControl.current().id!==profile.id)return;
 if(value!=='auto'&&(!state.position||haversineMeters(state.position,profile.center)>profile.radius)){
  locationControl.stop();setPosition(profile.center,true);
 }else if(value==='auto'&&state.manual){
  clearManualPosition();void locationControl.init();
 }
 refreshNearby();
}
function learnedFor(stop){const entry=state.learnedLines[stop.id],now=Date.now(),registry=state.lineEvidence[stop.id];const local=mergeObservedLines((entry?.lines||[]).map(line=>({...line,lastSeen:line.lastSeen??entry.at})),[],now);return [...local,...evidenceForStation(registry,now).filter(line=>!line.suppressed||!local.some(seen=>seen.route===line.route&&seen.mode===line.mode&&seen.lastSeen>registry.checkedAt))];}
function mergeLineEvidence(raw){
 const registry=raw.foamaLines,status=$('lineEvidenceStatus');
 if(status)status.textContent=registry?.status==='available'&&Array.isArray(registry.stations)?`Zentrale Linienbestätigung verfügbar · ${registry.stations.length} Stationen · ${registry.stations.reduce((count,entry)=>count+(entry.lines||[]).filter(line=>Number.isFinite(line.lastSeen)&&Date.now()-line.lastSeen<=30*86400_000).length,0)} bestätigte Linien. Stand ${new Date().toLocaleTimeString('de-AT',{timeZone:'Europe/Vienna',hour:'2-digit',minute:'2-digit'})}.`:'Zentrale Linienbestätigung derzeit nicht verfügbar · lokale Daten bleiben erhalten.';
 if(registry?.version!==1||registry.status!=='available'||!Array.isArray(registry.stations))return;
 for(const entry of registry.stations.slice(0,24))if(findStop(entry.stopId)&&Number.isFinite(entry.checkedAt)&&entry.checkedAt<=Date.now()+30_000&&entry.checkedAt>=(state.lineEvidence[entry.stopId]?.checkedAt||0)){
  const safe=evidenceForStation(entry);state.lineEvidence[entry.stopId]={stopId:entry.stopId,checkedAt:entry.checkedAt,lines:safe.filter(line=>!line.suppressed).slice(0,256),suppressed:safe.filter(line=>line.suppressed).slice(0,256).map(({route,mode})=>({route,mode}))};
 }
 state.lineEvidence=Object.fromEntries(Object.entries(state.lineEvidence).filter(([,entry])=>Date.now()-entry.checkedAt<=90*86400_000).sort((a,b)=>b[1].checkedAt-a[1].checkedAt).slice(0,2000));
 try{const json=JSON.stringify(state.lineEvidence);if(json.length<=1_000_000)localStorage.setItem('foama.stationLineEvidence.v1',json);}catch{}
}
function locationNow(){const snapshot=locationSnapshot(state.locationData,Date.now(),state.manual);snapshot.reliable=snapshot.reliable&&state.locationPhase==='active'&&state.batteryState!=='resting';return snapshot;}
function saveSettings(){try{localStorage.setItem(keys.settings,JSON.stringify(state.settings));}catch{}}
function saveFavorites(){let saved=false;try{localStorage.setItem(keys.favorites,JSON.stringify(state.favorites));saved=true;}catch{}$('favCount').textContent=String(state.favorites.length);notifications?.favoritesChanged();window.dispatchEvent(new Event('foama-device-change'));return saved;}
function msgStatus(message,offline=false){$('status').hidden=false;$('status').classList.toggle('offline',offline);$('status').querySelector('span:last-child').textContent=message;}
function metersFor(stop){const route=state.routes.get(stop.id);return route?.meters??((Number.isFinite(stop.airMeters)?stop.airMeters:haversineMeters(state.position,stop))*1.3);}
function hasRealRoute(stop){return !!state.routes.get(stop.id)?.real;}
function walkText(stop){const loc=locationNow(),m=metersFor(stop),mins=walkingMinutes(m,state.settings.speed);if(!state.manual&&(loc.moving||loc.stale||loc.approximate))return `ca. ${Math.round(haversineMeters(state.position,stop)/10)*10} m ${loc.stale?'zur letzten Position':'Luftlinie · ungefähr'}`;return `${Math.ceil(mins??0)} Min. Fußweg · ${Math.round(m/10)*10} m ${hasRealRoute(stop)?'':'(geschätzt)'}`;}
function statusText(s){return {good:'Gut erreichbar',tight:'Knapp',missed:'Kaum erreichbar',unknown:'Ungewiss'}[s];}
function statusSymbol(s){return {good:'●',tight:'●',missed:'●',unknown:'○'}[s];}
function displayDepartures(){return mergeTimetableDepartures(state.departures,plannedDepartures,state.stops);}
async function loadPlanned(stops){
 scheduleRequest?.abort();const controller=new AbortController(),revision=state.requestRevision;scheduleRequest=controller;
 try{const incoming=await timetable.load(stops,{signal:controller.signal});if(document.hidden||controller.signal.aborted||revision!==state.requestRevision)return;const selected=new Set(stops.map(s=>s.id));plannedDepartures=[...plannedDepartures.filter(d=>!selected.has(d.stopId)&&Date.parse(d.actual)>=Date.now()-30000),...incoming].slice(-10000);render();}catch{}finally{if(scheduleRequest===controller)scheduleRequest=null;}
}
function dataError(d){return d?.provider==='transitous'?!!state.regionalError:!!state.fetchError;}
function qualityText(d,now=Date.now()){return d?.source==='gtfs'?'FAHRPLAN':d?.provider!=='rail'&&(dataError(d)||!departureIsFresh(d,now))?'ÄLTER':d?.quality==='live'?'LIVE':'FAHRPLAN';}
function relevantDepartures(stop){return displayDepartures().filter(d=>departureAtStation(stop,d));}
function orderedFavorites(sort=state.settings.favoriteSort,position=state.position){
 const catalogue=favoriteStationCatalog();
 return favoriteEntries(state.favorites,catalogue.stations,position,sort).filter(entry=>stopCity(entry.stop||entry.favorite)===state.cityProfile.id)
  .map(entry=>({...entry,groupStop:catalogue.representative(entry.favorite.stopId)}));
}
function currentPlatformStops(){return state.settings.view==='fav'?orderedFavorites().map(entry=>entry.stop).filter(Boolean):state.nearby;}
function findStop(id){return state.stops.find(s=>s.id===id);}
function findFavoriteStop(id){return favoriteStationCatalog().byId.get(id);}
function timeMarkup(d){if(!d)return '<small>—</small>';const fresh=d.source==='gtfs'||d.provider==='rail'||(!dataError(d)&&departureIsFresh(d));return `${fresh?'':'~'}${countdownMinutes(d.actual)}′ <span class="quality ${fresh&&d.quality==='live'?'live':!fresh?'cached':''}" title="${!fresh?'Letzter Abruf '+escape(new Date(d.fetchedAt).toLocaleTimeString('de-AT',{hour:'2-digit',minute:'2-digit'})):''}">${qualityText(d)}${vehicleAccessibilityMarkup(d,{hasError:dataError(d)})}</span>`;}
function secondaryTimeMarkup(d){return d?`${countdownMinutes(d.actual)}′${vehicleAccessibilityMarkup(d,{hasError:dataError(d)})}`:'—';}
function correctionMarkup(d){return departureCorrectionMarkup(d,{hasError:dataError(d)});}
function usableForReach(stop,d){return !!stop&&!!d&&(d.source==='gtfs'||d.provider==='rail'||stop.kind==='rail'||(!dataError(d)&&departureIsFresh(d)));}
function reachFor(stop,d){if(!locationNow().reliable||!usableForReach(stop,d))return {status:'unknown'};const dist=haversineMeters(state.position,stop);if(dist>2200)return {status:'unknown'};const walk=walkingMinutes(metersFor(stop),state.settings.speed);return reachability(d.actual,walk,state.settings.buffer,Date.now(),true);}
function routeBadge(route,mode='bus'){return `<span class="route-pill ${escape(mode)}" data-route="${escape(String(route).replace(/\s+/g,'').toUpperCase())}">${escape(route)}</span>`;}
function connectionAttributes(stop,route,towards='',mode=''){return `data-connection-stop="${escape(stop.id)}" data-connection-route="${escape(route)}" data-connection-towards="${escape(towards)}" data-connection-mode="${escape(mode)}"`;}
function connectionLink(stop,route,towards='',mode=''){return `<button type="button" class="connection-link" ${connectionAttributes(stop,route,towards,mode)} aria-label="${escape(route+' Richtung '+(towards||'alle Richtungen')+' bei '+stop.name+' öffnen')}"></button>`;}
function stationBadges(stop,settings=state.settings){
 const selected=stationLines(stop,learnedFor(stop)).filter(l=>settings.modes[l.mode]!==false),modes=[...new Set((selected.length?selected.map(l=>l.mode):(stop.modes||[]).filter(mode=>settings.modes[mode]!==false)).map(mode=>MODE_LABELS[mode]).filter(Boolean))];
 const muted=selected.some(line=>!lineHasCurrentDeparture(stop,line,displayDepartures(),{hasError:stop.provider==='transitous'?!!state.regionalError:!!state.fetchError}));
 return `<span class="station-modes">${escape(modes.join(' · '))}</span><span class="station-badges">${selected.slice(0,8).map(line=>{
  const current=lineHasCurrentDeparture(stop,line,displayDepartures(),{hasError:stop.provider==='transitous'?!!state.regionalError:!!state.fetchError});
  return `<button type="button" class="station-line-button ${current?'':'line-unconfirmed'}" ${connectionAttributes(stop,line.route,'',line.mode)} aria-label="${escape(line.route+(current?' · aktuelle Abfahrten':' · keine aktuelle Abfahrt bestätigt')+' · Details öffnen')}" title="${current?'Aktuelle Abfahrten':'Keine aktuelle Abfahrt bestätigt'}">${routeBadge(line.route,line.mode)}</button>`;
 }).join('')}${selected.length>8?`<span class="more-lines">+${selected.length-8}</span>`:''}</span>${muted?'<small class="line-availability-hint">Gedimmt: aktuell keine Abfahrt bestätigt.</small>':''}`;
}
function noticesFor(stop,route=''){
 if(stop.provider!=='wl')return [];
 const routes=Array.isArray(route)?route:route?[route]:stationLines(stop,learnedFor(stop)).filter(line=>state.settings.view==='fav'||state.settings.modes[line.mode]!==false).map(line=>line.route);
 return trafficAtStation(state.trafficCache,stop,{routes});
}
function trafficNoticeMarkup(notice,stop=null){
 const lines=stop?stationLines(stop,learnedFor(stop)):[];
 return noticeMarkup(notice,{escape,hasError:!!state.fetchError,renderBadge:(route,mode)=>routeBadge(route,lines.find(item=>item.route===route)?.mode||mode)});
}
function noticeBadges(notices){return affectedNoticeLines(notices).map(line=>{const known=state.stops.flatMap(stop=>stop.lines||[]).find(item=>item.route===line.route);return routeBadge(line.route,known?.mode||line.mode);}).join('');}
function stationNotices(stop,route='',{overview=false}={}){
 const all=noticesFor(stop,route),notices=overview?noticePriorityGroups(all).information:all;if(!notices.length)return '';
 const key='notices:'+stop.id+':'+(Array.isArray(route)?route.join(','):route);
 return stationNoticeSections(notices,{key,isOpen:id=>state.openDetails.has(id),escape,renderNotice:notice=>trafficNoticeMarkup(notice,stop),renderLines:noticeBadges});
}
function renderWarnings(){
 if(state.cityProfile.id!=='wien'){$('warningPanel').hidden=true;return;}
 const targets=state.settings.view==='fav'?orderedFavorites().map(({stop,favorite})=>({stop,routes:favorite.route?[favorite.route]:null})):state.nearby.map(stop=>({stop,routes:stationLines(stop,learnedFor(stop)).filter(line=>state.settings.modes[line.mode]!==false).map(line=>line.route)}));
 const notices=warningsForTargets(state.trafficCache,targets);
 updateWarningPanel(warningUi,notices,notice=>trafficNoticeMarkup(notice),noticeBadges);
}
function connectionFavoriteButton(stop,{route,towards='',mode=''},focus){
 if(!route)return '';
 const key=favoriteKey({stopId:stop.id,route,towards});
 const candidate=state.favorites.find(f=>favoriteKey(f)===key)||
  (isIntercityFavoriteStop(stop)&&state.favorites.find(f=>f.stopId===stop.id&&f.route===route&&stationWords(f.towards)===stationWords(towards)));
 const saved=Boolean(candidate),target=candidate||{route,towards};
 const label=escape(route+(towards?' Richtung '+towards:'')+' als Favorit '+(saved?'entfernen':'speichern'));
 return `<button type="button" class="star-btn${saved?' saved':''}" data-favorite-line="${escape(stop.id)}" data-route="${escape(target.route)}"
  data-towards="${escape(target.towards)}" data-mode="${escape(mode)}" data-nearby-focus="${escape(focus||key+'|favorite')}"
  aria-pressed="${saved}" aria-label="${label}" title="${label}">${saved?'★':'☆'}</button>`;
}
function lineMarkup(stop,g){
 const [first,second]=g.departures,reach=reachFor(stop,first);
 return `<div class="line-row connection-row">${connectionLink(stop,g.route,g.towards,g.mode)}
  <div class="line-name"><div class="line-head">${routeBadge(g.route,g.mode)}${connectionFavoriteButton(stop,g)}</div><span class="line-towards">→ ${escape(g.towards)}</span></div>
  <div class="line-right"><div class="times"><strong>${timeMarkup(first)}</strong><small>${secondaryTimeMarkup(second)}</small></div>
  ${correctionMarkup(first)}<div class="mini-status ${reach.status}">${statusSymbol(reach.status)} ${statusText(reach.status)}</div></div></div>`;
}
function stopMarkup(stop,settings=state.settings,railMarkup=''){
 const expanded=state.expanded.has(stop.id),departures=availableDeparts(relevantDepartures(stop),settings),next=departures[0],best=next?.departures?.[0],faved=state.favorites.some(f=>f.stopId===stop.id&&!f.route),detailsId='departures-'+stop.id;
 const noData=state.fetchError?'Live-Daten derzeit nicht verfügbar':stop.rbl?.some(id=>state.queriedIds.has(id))?'Linien und Richtungen ansehen':'Abfahrten werden geladen';
 const incomplete=stationQueryIncomplete(stop,settings,state.platformChecks);
 const preview=expanded?`<span class="station-preview-copy">${departures.length?departures.length+' Linien &amp; Richtungen':'Linien &amp; Richtungen'}${incomplete?(state.fetchError?' · Abfrage unvollständig':' · weitere werden nachgeladen'):''}</span>`:
  next?`<span class="station-next-connection">${routeBadge(next.route,next.mode)}<span title="${escape(next.towards)}">${escape(next.towards)}</span></span>`:`<span class="station-preview-copy">${escape(noData)}</span>`;
 const local=stop.provider!=='rail';
 const toggle=`type="button" data-toggle="${escape(stop.id)}" aria-expanded="${expanded}" aria-controls="${escape(detailsId)}" aria-label="${local?'Linien und Richtungen':'Abfahrten'} für ${escape(stop.name)} ${expanded?'ausblenden':'anzeigen'}"`;
 const chevron='<span class="station-expand-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" focusable="false"><path d="m6 9 6 6 6-6"/></svg></span>';
 const departurePreview=`<span class="station-preview-main"><strong>${local?'Stadtverkehr <span aria-hidden="true">↗</span>':'Abfahrten'}</strong>${preview}${!expanded?correctionMarkup(best):''}</span><span class="station-preview-time">${!expanded&&best?`<strong>${timeMarkup(best)}</strong>`:''}</span>`;
 const previewFavorite=!expanded&&next?connectionFavoriteButton(stop,next):'';
 const boardHref='./?'+new URLSearchParams({tafel:'1',verkehr:'stadtverkehr',station:stop.id});
 const departureActions=local?
  `<div class="station-departures station-departure-actions"><a class="station-departure-link" href="${escape(boardHref)}" data-local-board="${escape(stop.id)}" data-nearby-focus="${escape(stop.id)}|board">${departurePreview}<span class="departure-board-sr-only">Abfahrtstafel für ${escape(stop.name)} öffnen</span></a>${previewFavorite}<button class="station-disclosure" ${toggle} data-nearby-focus="${escape(stop.id)}|disclosure">${chevron}</button></div>` :
  `<button class="station-departures" ${toggle}>${departurePreview}${chevron}</button>`;
 return `<article class="stop-card station-card ${expanded?'is-expanded':''}" data-station-id="${escape(stop.id)}">
  <div class="station-card-head"><div class="station-heading-block"><h3><button class="station-title-link" type="button" data-route-map="${escape(stop.id)}" aria-label="Fußweg zu ${escape(stop.name)} auf Karte öffnen"><span>${escape(stop.name)}</span><small>Karte ↗</small></button></h3><p class="station-walk-meta">${escape(journeyStationFrame&&!state.position?'':walkText(stop))}</p></div><button type="button" class="station-save ${faved?'saved':''}" data-stop-fav="${escape(stop.id)}" aria-pressed="${faved}" aria-label="${escape(stop.name)} als Haltestellenfavorit ${faved?'entfernen':'speichern'}"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3Z"/></svg></button></div>
  <div class="station-services">${stationBadges(stop,settings)}</div>${stationNotices(stop,'',{overview:true})}
  ${departureActions}
  <div class="stop-inner" id="${escape(detailsId)}" ${expanded?'':'hidden'}>${expanded?(departures.length?departures.map(g=>lineMarkup(stop,g)).join(''):`<div class="empty-departures"><p>${state.fetchError?'Live-Abfrage fehlgeschlagen. Die Linien oben bleiben aus dem lokalen Katalog verfügbar.':stop.rbl?.some(id=>state.queriedIds.has(id))?'Derzeit keine Abfahrten der gewählten Verkehrsmittel gemeldet.':'Abfahrten werden innerhalb des gemeinsamen Abrufintervalls geladen. Bestätigte Linien erscheinen danach.'}</p></div>`):''}</div>${railMarkup}</article>`;
}
function favoriteConnectionMarkup(stop,f,departures){
 const byDirection=new Map();
 for(const d of departures.filter(d=>favoriteMatches(f,d)))if(!byDirection.has(d.route+'|'+d.towards))byDirection.set(d.route+'|'+d.towards,[]);
 for(const d of departures.filter(d=>favoriteMatches(f,d)))byDirection.get(d.route+'|'+d.towards).push(d);
 const groups=[...byDirection.values()];if(!groups.length)groups.push([]);
 return groups.map(group=>{
  const [a,b]=group,reach=reachFor(stop,a),mode=a?.mode||stationLines(stop,learnedFor(stop)).find(line=>line.route===f.route)?.mode||f.mode||modeFromWl('',f.route);
  return `<div class="line-row favorite-selected-line connection-row">${connectionLink(stop,f.route,a?.towards||f.towards||'',mode)}<div class="line-name"><div class="line-head">${routeBadge(f.route,mode)}<button type="button" class="star-btn saved" data-remove-fav="${escape(favoriteKey(f))}" aria-label="Gespeicherte Verbindung ${escape(f.route+' Richtung '+(f.towards||'alle Richtungen'))} entfernen">★</button></div><span class="line-towards">→ ${escape(a?.towards||f.towards||'Alle Richtungen')}${correctionMarkup(a)}</span></div><div class="line-right"><div class="times"><strong>${timeMarkup(a)}</strong><small>${secondaryTimeMarkup(b)}</small></div><span class="mini-status ${reach.status}">${a?statusSymbol(reach.status)+' '+statusText(reach.status):'Keine Abfahrten'}</span></div></div>`;
 }).join('');
}
function favoriteTransitMarkup(entries,feeds){
 const groups=new Map(),now=Date.now();
 for(const {favorite} of entries){
  const card=feeds.get(favoriteKey(favorite));
  if(!card)continue;
  if(!groups.has(card.station.id))groups.set(card.station.id,[]);
  groups.get(card.station.id).push({...card,favorite});
 }
 return [...groups.values()].map(cards=>{
  const {station}=cards[0],rail=station.kind==='rail';
  const href='./?'+new URLSearchParams({tafel:'1',verkehr:rail?'bahn':'fernbus',station:station.id});
  const link=`href="${escape(href)}" data-${rail?'rail':'coach'}-board="${escape(station.id)}"`;
  const recent=(row, favorite, empty)=>{
   const departure=row?.departure;
   const route=departure?boardRouteName(departure):favorite.route;
   const mode=departure?tripIdentity(departure,station).mode:favorite.mode||(rail?'rail':'coach');
   const towards=departure?.towards||favorite?.towards||'Alle Richtungen';
   const remove=favorite?`<button type="button" class="star-btn saved" data-remove-fav="${escape(favoriteKey(favorite))}"
    aria-label="${escape(favorite.route+(favorite.towards?' Richtung '+favorite.towards:'')+' als Favorit entfernen')}">★</button>`:'';
   return `<div class="favorite-transit-row"><a ${link}>
    <span class="transit-row-label">${routeBadge(route,mode)}<span class="transit-destination">${escape(towards)}</span></span>
    ${row?intercityPreviewTime(row,now)
    :`<small class="favorite-transit-empty">${escape(empty)}</small>`}</a>${remove}</div>`;
  };
  const specific=cards.filter(card=>card.favorite.route);
  const whole=cards.find(card=>!card.favorite.route);
  const rows=(whole?.rows||[]).filter(({departure})=>!specific.some(card=>matchesBoardFilters(departure,card.filters,station))).slice(0,4);
  const markup=specific.map(card=>recent(card.rows[0],card.favorite,card.empty)).join('')+rows.map(row=>recent(row)).join('');
  return `<section class="favorite-transit"><div class="favorite-transit-heading"><h4>${favoriteStopLabel(station)}</h4><a class="small-btn" ${link}>${rail?'Bahnhofstafel':'Fernbustafel'} <span aria-hidden="true">↗</span></a></div>
   ${markup||`<p class="secondary-text">${escape(whole?.empty||cards[0].empty)}</p>`}</section>`;
 }).join('');
}
function favoriteMarkup(group,index,count,feeds){
 const {stopId,stop,distance,entries}=group,menuKey='station:'+stopId,name=stop?.name||entries[0].favorite.stopName||stopId;
 const local=entries.filter(entry=>!isIntercityFavoriteStop(entry.stop)), whole=local.find(({favorite:f})=>!f.route),selected=local.filter(({favorite:f})=>f.route);
 const stationFavorite=entries.find(({favorite:f})=>!f.route);
 const extra=favoriteTransitMarkup(entries,feeds);
 const menu=`<details class="favorite-menu" data-favorite-menu="${escape(menuKey)}" ${favoriteMenus.isOpen(menuKey)?'open':''}><summary aria-label="Favoriten für ${escape(name)} bearbeiten">⋯</summary><div class="favorite-menu-actions">${state.settings.favoriteSort==='distance'?'':`<button type="button" data-move-fav-station="${escape(stopId)}" data-delta="-1" ${index===0?'disabled':''}>Nach oben</button><button type="button" data-move-fav-station="${escape(stopId)}" data-delta="1" ${index===count-1?'disabled':''}>Nach unten</button>`}${stationFavorite&&entries.length>1?`<button type="button" data-remove-fav="${escape(favoriteKey(stationFavorite.favorite))}">Nur Stationsfavorit entfernen</button>`:''}<button type="button" class="remove-favorite" data-remove-fav-station="${escape(stopId)}">${entries.length>1?'Alle Favoriten dieser Station entfernen':'Entfernen'}</button></div></details>`;
 const heading=`<div class="fav-main"><div class="favorite-heading"><h3 class="fav-title">${escape(name)}</h3>${stop?`<button type="button" class="fav-place station-map-link" data-route-map="${escape(stopId)}" aria-label="Fußweg zu ${escape(name)} auf Karte öffnen">Fußweg & Karte ↗</button>`:''}${stationFavorite?'<small class="favorite-scope">Ganze Station</small>':''}${state.settings.favoriteSort==='distance'?`<small class="favorite-distance">${escape(favoriteDistanceText(distance))}</small>`:''}</div>${menu}</div>`;
 if(!stop)return `<article class="fav-card" data-station-id="${escape(stopId)}">${heading}<p class="secondary-text">Haltestelle aktuell nicht im lokalen Index</p>${selected.map(({favorite:f})=>`<div class="unknown-favorite"><span>${escape(f.route+' → '+(f.towards||'Alle Richtungen'))}</span><button type="button" class="small-btn" data-remove-fav="${escape(favoriteKey(f))}">Entfernen</button></div>`).join('')}</article>`;
 const departures=[...new Map(relevantDepartures(stop).filter(d=>Date.parse(d.actual)>=Date.now()-30_000).sort((a,b)=>Date.parse(a.actual)-Date.parse(b.actual)).map(d=>[d.route+'|'+d.towards+'|'+d.actual,d])).values()];
 const rows=selected.map(({favorite:f})=>favoriteConnectionMarkup(stop,f,departures)).join('');
 const remaining=whole?departures.filter(d=>!selected.some(({favorite:f})=>favoriteMatches(f,d))):[];
 const stationRows=[...new Map(remaining.map(d=>[d.route+'|'+d.towards,d])).values()].map(d=>{
  const row=remaining.filter(x=>x.route===d.route&&x.towards===d.towards).slice(0,2),r=reachFor(stop,row[0]);
  return `<div class="favorite-station-line connection-row">${connectionLink(stop,d.route,d.towards,d.mode)}${routeBadge(d.route,d.mode)}<div class="favorite-line-destination"><span class="line-towards">${escape(d.towards)}</span><span class="mini-status ${r.status}">${statusSymbol(r.status)} ${statusText(r.status)}</span>${correctionMarkup(row[0])}</div><span class="times"><strong>${timeMarkup(row[0])}</strong><small>${secondaryTimeMarkup(row[1])}</small></span></div>`;
 }).join('');
 const localMarkup=local.length?`${stationNotices(stop,whole?'':selected.map(({favorite:f})=>f.route),{overview:true})}${extra?'<h4 class="favorite-source-heading">Stadtverkehr</h4>':''}<div class="favorite-station-lines">${rows+stationRows||'<p class="secondary-text">Noch keine aktuellen Abfahrten geladen.</p>'}</div>`:'';
 return `<article class="fav-card" data-station-id="${escape(stopId)}">${heading}${localMarkup}${extra}</article>`;
}
function renderMainTabs(showingBoards=board.open){
 const favoriteView=state.settings.view==='fav';
 $('overviewHeading').hidden=$('overviewPanels').hidden=showingBoards;
 $('boardPageHeading').hidden=!showingBoards;
 for(const [id,active] of [['tabNear',!showingBoards&&!favoriteView],['tabFav',!showingBoards&&favoriteView],['tabBoards',showingBoards]]){
  const tab=$(id);
  tab.classList.toggle('active',active);
  if(active)tab.setAttribute('aria-current','page');
  else tab.removeAttribute('aria-current');
 }
}
function nearbyLocalSettings(separateRailModes=[]){
 const modes={...state.settings.modes,long:false};
 for(const mode of separateRailModes)modes[mode]=false;
 return {...state.settings,modes};
}
function renderNearbyCards(){
 const now=Date.now();
 const rail=nearbyRail.renderData({
  city:state.cityProfile.id,position:state.position,settings:state.settings,
  active:!document.hidden&&!document.querySelector('dialog[open]'),
 },now);
 const byLocal=new Map(), standalone=[];
 const localSettings=nearbyLocalSettings();
 for(const item of rail){
  const id=railLocalId(item.station,state.nearby);
  if(id)byLocal.set(id,item);
  else standalone.push(item);
 }
 const preview=(item,ownCard)=>nearbyRailMarkup(item.station,{
  ...item,walk:walkText(item.station),badge:routeBadge,standalone:ownCard,favoriteButton:connectionFavoriteButton,now,
 });
 const ordinary=state.nearby.slice().sort((a,b)=>stationPriority(a,localSettings,learnedFor(a))-stationPriority(b,localSettings,learnedFor(b))||metersFor(a)-metersFor(b));
 return ordinary.map(stop=>{
  const railStation=byLocal.get(stop.id);
  if(!railStation)return stopMarkup(stop,localSettings);
  const surfaceSettings=nearbyLocalSettings(railStation.railClasses);
  if(!stationMatchesModes(stop,surfaceSettings,learnedFor(stop)))return preview(railStation,true);
  return stopMarkup(stop,surfaceSettings,preview(railStation,false));
 }).join('')+standalone.map(item=>preview(item,true)).join('');
}
function updateNearbyCards(html){
 const content=$('content'),active=document.activeElement;
 const focus=content.contains(active)?active.dataset?.nearbyFocus:null;
 content.innerHTML=html;
 if(focus)[...content.querySelectorAll('[data-nearby-focus]')].find(item=>item.dataset.nearbyFocus===focus)?.focus({preventScroll:true});
}
function renderCompactOverview(fav, favorites) {
 nearbyRail.pause();
 favoriteTransit.pause();
 const catalogue=favoriteStationCatalog();
 const cards=fav?compactFavorites(groupFavoriteEntries(favorites),catalogue.linkedRail,state.settings):
  compactNearby(state.nearby,favoriteIntercityStops||[],state.cityProfile.id,state.position,state.settings);
 if(!fav)cards.sort((a,b)=>metersFor(a.stop)-metersFor(b.stop));
 const empty=fav?'Noch keine Favoriten gespeichert.':state.position?'Keine passenden Haltestellen im Suchradius.':'Standort aktivieren oder einen Punkt auf der Karte wählen.';
 const extra=(cards.length?'':'<p class="empty">'+escape(empty)+'</p>')+
  (fav?'<button type="button" class="primary-btn" data-add-fav>＋ Favorit hinzufügen</button>':'');
 const count=compactView.render(cards,displayDepartures(),state.settings,extra);
 if(count&&!state.lastRefresh)$('updated').textContent='Abfahrten verfügbar';
}
function render(){if(board.open){board.render();return;}if(state.focusedConnection){compactView.leave();favoriteTransit.pause();renderConnection();return;}
 if(journeyStationFrame){
  const stop=findStop(journeyStationFrame.stopId);
  updateNearbyCards(stop?stopMarkup(stop,{...state.settings,modes:{}}):'<p class="empty">Haltestelle gerade nicht verfügbar.</p>');
  return;
 }
 if($('locationMapDialog').open)syncMapFavorites();renderLocation();updateAppStatus();renderWarnings();if($('routeDialog').open)renderStationAddress();const fav=state.settings.view==='fav',favorites=orderedFavorites();$('viewTitle').textContent=fav?'Meine Favoriten':'In der Nähe';renderFavoriteTools(fav);$('nearTools').classList.toggle('hidden',fav);renderMainTabs(false);$('favCount').textContent=String(favorites.length);
  $('updated').textContent=state.lastRefresh?`Stand ${new Date(state.lastRefresh).toLocaleTimeString('de-AT',{hour:'2-digit',minute:'2-digit'})}`:'Noch keine Daten';
  if(state.cityLoading){compactView.leave();nearbyRail.pause();$('content').innerHTML=`<div class="empty"><strong>Haltestellen für ${escape(state.cityProfile.name)} werden geladen …</strong></div>`;return;}
  if(compactEnabled){renderCompactOverview(fav,favorites);}else if(!fav){favoriteTransit.pause();const cards=renderNearbyCards();if(cards)updateNearbyCards(cards);else if(nearbyRail.loading){$('content').innerHTML='<div class="empty"><strong>Bahnhöfe werden geladen …</strong></div>';}else{$('content').innerHTML=`<div class="empty"><strong>${state.stopsUnavailable?'Haltestellendaten fehlen':state.position?'Keine passenden Haltestellen im Suchradius':'Standort noch nicht verfügbar'}</strong><p>${state.stopsUnavailable?'Importiere die offizielle Haltepunkte-CSV über ⚙ Einstellungen. Danach erscheinen Haltestellen in deiner Nähe.':state.position?'Wähle passende Verkehrsmittel oder erweitere den Suchradius. Stationen ohne bestätigte Zuordnung werden ausgeblendet.':'Aktiviere deinen Standort oder wähle oben einen Punkt auf der Karte.'}</p><button class="primary-btn" data-open-settings>⚙ Einstellungen öffnen</button></div>`;}}
  else{nearbyRail.pause();const feeds=updateFavoriteTransit(favorites,Date.now());$('content').innerHTML=groupFavoriteEntries(favorites).map((group,index,groups)=>favoriteMarkup(group,index,groups.length,feeds)).join('')+`<button class="primary-btn" style="width:100%;margin-top:8px" data-add-fav>＋ Favorit hinzufügen</button>`;}
 if(!document.hidden)stationViewport.schedule();
}
function cancelMonitor(){state.requestRevision++;scheduleRequest?.abort();regionalRequest?.abort();regionalRequest=null;state.monitorRequest?.abort();clearTimeout(state.nextFetchTimer);state.nextFetchTimer=null;}
function showConnection(target){
 const stop=target&&findStop(target.stopId);if(target&&!stop)target=null;
 const previous=state.focusedConnection;
 if(!target||target.stopId!==previous?.stopId)state.atStopUntil=0;
 if(target&&!previous)state.overviewScroll=window.scrollY;
 cancelMonitor();favoriteMenus.close();stationViewport.pause();nearbyRail.pause();
 state.vehicleStrip?.dispose();state.vehicleStrip=null;
 if(journeyStationFrame)$('connectionBack').textContent='Alle Abfahrten';
 state.focusedConnection=target?{...target,ids:connectionRequestIds(stop,target,state.departures)}:null;
 if(target&&stop.provider==='wl'&&['metro','tram','bus'].includes(target.mode)){
  const panel=createStationVehiclePanel({target:{...target,rbls:state.focusedConnection.ids},onIdsChanged(){if(state.vehicleStrip!==panel)return;cancelMonitor();void refreshDepartures();}});state.vehicleStrip=panel;$('connectionVehicles').append(panel.element);
 }
 for(const id of ['appHeader','overviewMain','appFooter'])$(id).hidden=!!target;
 $('connectionView').hidden=!target;document.body.classList.toggle('connection-open',!!target);
 render();
 if(target)requestAnimationFrame(()=>{if(state.focusedConnection?.stopId!==target.stopId||state.focusedConnection?.route!==target.route||state.focusedConnection?.towards!==target.towards)return;window.scrollTo({top:0,behavior:'instant'});$('connectionTitle')?.focus({preventScroll:true});});
 else if(previous)requestAnimationFrame(()=>{
  window.scrollTo({top:state.overviewScroll,behavior:'instant'});
  const opener=state.connectionOpener?.dataset;
  const button=opener&&[...$('content').querySelectorAll('[data-connection-stop]')].find(b=>b.dataset.connectionStop===opener.connectionStop&&b.dataset.connectionRoute===opener.connectionRoute&&b.dataset.connectionTowards===opener.connectionTowards);
  button?.focus({preventScroll:true});stationViewport.schedule();
 });
 void refreshDepartures();
}
function connectionRefreshText(){
 const target=state.focusedConnection;if(!target)return '';
 if(document.hidden)return 'Aktualisierung pausiert.';
 if(state.fetchLock&&!state.monitorRequest?.signal.aborted)return 'Diese Verbindung wird aktualisiert …';
 if(findStop(target.stopId)?.provider==='transitous')return state.regionalError||state.cityProfile.source+' · Aktualisierung alle 30 s, nur sichtbar.';
 if(findStop(target.stopId)?.provider==='rail')return 'Fahrplandaten · keine Live-Prognose.';
 const wait=Math.ceil((Math.max(state.lastWlFetch+30_000,state.retryAt)-Date.now())/1000);
 if(state.fetchError)return state.fetchError+(wait>0?' Nächster Versuch in '+wait+' s.':'');
 return wait>0?'Nächste Aktualisierung in '+wait+' s · nur diese Verbindung.':'Alle 30 s, solange diese Ansicht sichtbar ist.';
}
function renderConnection(){
 const target=state.focusedConnection,stop=target&&findStop(target.stopId);if(!stop)return;
 const active=document.activeElement,focusAction=$('connectionContent').contains(active)&&active.id!=='connectionAtStop'?active.dataset.connectionAction:null;
 const departures=connectionDepartures(stop,target,displayDepartures()),first=departures[0];
 const atStop=Date.now()<state.atStopUntil;
 const reliableWalk=locationNow().reliable&&haversineMeters(state.position,stop)<=2200;
 const reach=connectionReach(first?.actual,{atStop,walkMinutes:reliableWalk?walkingMinutes(metersFor(stop),state.settings.speed):null,bufferMinutes:state.settings.buffer,dataUsable:usableForReach(stop,first)});
 const saved=state.favorites.some(f=>favoriteKey(f)===favoriteKey(target));
 const directions=[...new Set(connectionDepartures(stop,{route:target.route},displayDepartures()).map(d=>d.towards))];
 const checked=target.ids.length&&target.ids.every(id=>Date.now()-(state.platformChecks.get(id)||0)<=90_000);
 const empty=state.fetchError?'Live-Daten derzeit nicht verfügbar.':checked?'Derzeit keine Abfahrten für diese Verbindung gemeldet.':stop.provider==='rail'?'Keine aktuellen Fahrplandaten für diese Verbindung.':'Für diese Verbindung ist noch keine aktuelle Abfahrt bestätigt.';
 const clock=iso=>new Date(iso).toLocaleTimeString('de-AT',{timeZone:'Europe/Vienna',hour:'2-digit',minute:'2-digit'});
 $('connectionHeading').innerHTML=`<div class="connection-heading"><div class="eyebrow">${escape(MODE_LABELS[target.mode]||'VERBINDUNG')}</div><div class="connection-title-row"><h1 id="connectionTitle" tabindex="-1">${escape(stop.name)}</h1><button type="button" class="star-btn connection-favorite ${saved?'saved':''}" data-connection-action="favorite" id="connectionFavorite" aria-pressed="${saved}" aria-label="${saved?'Favorit entfernen':'Als Favorit speichern'}" title="${saved?'Favorit entfernen':'Als Favorit speichern'}">${saved?'★':'☆'}</button></div><div class="connection-destination ${lineHasCurrentDeparture(stop,target,displayDepartures(),{hasError:stop.provider==='transitous'?!!state.regionalError:!!state.fetchError})?'':'line-unconfirmed'}">${routeBadge(target.route,target.mode||first?.mode||'bus')}<h2>→ ${escape(target.towards||'Alle Richtungen')}</h2></div></div>
  ${!target.towards&&directions.length?`<div class="connection-directions" aria-label="Richtung auswählen">${directions.map((direction,i)=>`<button type="button" class="small-btn" data-connection-action="direction-${i}" data-connection-direction="${escape(direction)}">→ ${escape(direction)}</button>`).join('')}</div>`:''}`;
 $('connectionDepartures').innerHTML=`<section class="connection-countdown" aria-label="Nächste Abfahrt">${first?`<span class="connection-next-label">Nächste Abfahrt${!target.towards?' → '+escape(first.towards):''}</span><div class="connection-time">${timeMarkup(first)}</div><p class="connection-clock">um ${escape(clock(first.actual))}${first.platform?' · Bahnsteig '+escape(first.platform):''}</p>${correctionMarkup(first)}<p class="mini-status ${reach.status}">${statusSymbol(reach.status)} ${escape(reach.label)}</p>`:`<div class="connection-time">—</div><p>${escape(empty)}</p>`}</section>
 `;
 // Mount once after the countdown so older cached HTML stays compatible and the chip keeps focus.
 if(!$('connectionAtStop'))$('connectionDepartures').insertAdjacentHTML('afterend',
  '<div class="connection-walk"><div class="connection-walk-row"><strong id="connectionWalkText" aria-live="polite"></strong><button type="button" class="connection-at-stop" data-connection-action="at-stop" id="connectionAtStop" aria-pressed="false" aria-label="Schon da? Gehzeit nicht berücksichtigen">Schon da?</button></div><span id="connectionReserve"></span></div><div id="connectionActions"></div>');
 const walkStatus=$('connectionWalkText'),walkLabel=atStop?'An der Haltestelle ✓':state.position?walkText(stop):'Gehzeit ohne Standort ungewiss';
 if(walkStatus.textContent!==walkLabel)walkStatus.textContent=walkLabel;
 $('connectionReserve').textContent='Gewünschte Reserve: '+state.settings.buffer+' Min.';
 const atStopButton=$('connectionAtStop'),pressed=String(atStop);
 if(atStopButton.getAttribute('aria-pressed')!==pressed){
  atStopButton.setAttribute('aria-pressed',pressed);
  atStopButton.setAttribute('aria-label',atStop?'Rückgängig: Gehzeit wieder berücksichtigen':'Schon da? Gehzeit nicht berücksichtigen');
  atStopButton.textContent=atStop?'Rückgängig':'Schon da?';
 }
 $('connectionActions').innerHTML=`  <div class="connection-actions" role="group" aria-label="Aktionen für diese Verbindung"><button type="button" class="primary-btn" data-connection-action="map" id="connectionMap"${atStop?' hidden':''}>Fußweg zur Haltestelle</button>
  ${stop.provider==='wl'?`<nav class="connection-plan-links" aria-label="Linieninformationen"><a class="outline-btn" href="./linienkarte.html?${new URLSearchParams({linie:target.route,verkehrsmittel:target.mode||first?.mode||'bus',halt:stop.id,richtung:target.towards||''})}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m3 5 6-3 6 3 6-3v17l-6 3-6-3-6 3V5Zm6-3v17m6-14v17"/></svg><span>Linienkarte</span></a><a class="outline-btn" href="./fahrplan.html?${new URLSearchParams({linie:target.route,verkehrsmittel:target.mode||first?.mode||'bus',halt:stop.id,richtung:target.towards||''})}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6m10-6v6M3 11h18m-13 4h3m3 0h3"/></svg><span>Fahrplan &amp; PDF</span></a></nav>`:''}</div>
  <p class="connection-refresh-status" id="connectionRefreshStatus" role="status">${escape(connectionRefreshText())}</p>
  ${departures.length>1?`<section class="connection-following"><h3>Danach</h3><ol>${departures.slice(1,7).map(d=>`<li><span>${escape(clock(d.actual))}${!target.towards?`<small>→ ${escape(d.towards)}</small>`:''}${correctionMarkup(d)}</span><strong>${timeMarkup(d)}</strong></li>`).join('')}</ol></section>`:''}

`;
 $('connectionNotices').innerHTML=stationNotices(stop,target.route);
 if(journeyStationFrame)for(const link of $('connectionContent').querySelectorAll('a[href]')){link.target='_blank';link.rel='noopener';}
 if(focusAction)[...$('connectionContent').querySelectorAll('[data-connection-action]')].find(b=>b.dataset.connectionAction===focusAction)?.focus({preventScroll:true});
}
function renderFavoriteTools(visible){
 $('favoriteTools').hidden=!visible;for(const button of $('favoriteSort').querySelectorAll('[data-favorite-sort]'))button.setAttribute('aria-pressed',String(button.dataset.favoriteSort===state.settings.favoriteSort));
 const missingPosition=state.settings.favoriteSort==='distance'&&!state.position;$('favoriteSortHint').hidden=!missingPosition;$('favoriteTools').classList.toggle('has-context',missingPosition);$('favoriteSortHint').textContent=missingPosition?'Ohne Standort gilt deine gespeicherte Reihenfolge.':'';
}
function nearbyStopsFrom(position){return nearbyMapStops(activeStops(),position,nearbyLocalSettings(),learnedFor,15);}
function refreshNearby(shouldRoute=false){
 state.nearby=nearbyStopsFrom(state.position);
 updateNearbyPinPreview();
 render();
 if(shouldRoute)void walkingMatrix();
}
function locationDescription(){
 const loc=locationNow();
 if(!state.position)return locationMessage(state.locationInfo);
 const phase=state.locationPhase;
 if(state.manual)return {title:'Kartenpunkt',detail:'Gehzeiten beziehen sich auf den gewählten Punkt.'};
 if(loc.stale)return {title:'Letzter bekannter Standort',detail:'Keine aktuelle Position – etwa im Tunnel. Stationen beziehen sich auf den letzten Fix; die Geh-Erreichbarkeit bleibt ungewiss.'};
 if(loc.approximate)return {title:'Standort nur ungefähr',detail:'Nähe-Suche um die ungefähre / letzte brauchbare Position. Keine verlässliche Geh-Erreichbarkeit. Bei besserem Empfang aktualisiert sich die App automatisch.'};
 if(['requesting','timeout','unavailable','denied','error'].includes(phase))return {title:'Letzter bekannter Standort',detail:phase==='requesting'?'Standort wird aktualisiert. Der letzte Fix bleibt sichtbar.':locationMessage(state.locationInfo).detail};
 if(loc.moving)return {title:'Unterwegs',detail:'Du bewegst dich schneller als zu Fuß. Nahe Stationen folgen deiner Position; Geh-Erreichbarkeit und präzise Gehwegberechnung pausieren.'};
 if(state.batteryState==='resting')return {title:'Standort spart Akku',detail:'Wenig Bewegung und zuletzt stabile Position. Ortung pausiert kurz; bei Bewegung oder spätestens nach einer Minute wird erneut geprüft. Geh-Erreichbarkeit bleibt bis zum nächsten Fix ungewiss.'};
 return {title:'Dein Standort',detail:''};
}
function renderLocation(){
 renderBatteryState();
 const loc=locationNow(),message=locationDescription(),position=state.position;
 $('locationPanel').hidden=false;$('locationPanel').classList.toggle('has-position',!!position);$('locationTitle').textContent=state.manual?'Gewählter Kartenpunkt':'Dein Standort';$('locationHelp').textContent=message.detail;
 $('locationSource').hidden=state.settings.view==='fav';
 updatePublicPlacesButton();
 $('nearbyFromGps').setAttribute('aria-pressed',String(!state.manual));
 $('nearbyFromMap').setAttribute('aria-pressed',String(state.manual));
 const updating=position&&!state.manual&&!loc.stale&&!loc.approximate&&state.locationPhase==='requesting';
 let status=updating?'Standort wird aktualisiert':message.title==='Dein Standort'?'Standort aktiv':message.title;
 const problem=position&&!state.manual&&(loc.stale||loc.approximate||!['active','inaccurate','requesting'].includes(state.locationPhase));
 $('locationStatus').dataset.state=problem||(!position&&locationMessage(state.locationInfo).isError)?'warning':updating||state.locationPhase==='requesting'?'waiting':!state.manual&&position&&!loc.moving&&state.batteryState!=='resting'?'active':'neutral';
 $('locationRefresh').hidden=!!state.fetchError||!state.stops.length;
 const warning=position&&!state.manual&&(loc.stale||loc.approximate||!['active','inaccurate'].includes(state.locationPhase));
 $('locationHelp').hidden=!message.detail;
 $('locationPanel').classList.toggle('location-error',!position&&locationMessage(state.locationInfo).isError);
 $('locationPanel').classList.toggle('location-warning',!!warning);
 $('locationMap').disabled=!position;$('locationAddress').hidden=!position;$('locationMeta').hidden=!position;
 if(position){
  const address=state.addressLookup?.(position),nearest=withinRadius(activeStops(),position,1500)[0];
  const rough=!state.manual&&position.accuracy>150;
  $('locationAddress').textContent=address?(rough?`Grobe Umgebung · ${address.postcode} Wien`:address.text):nearest?`Ungefähr bei ${nearest.name}`:state.cityProfile.id==='wien'?'Keine Straßenumgebung im lokalen Wien-Index':state.cityProfile.name+' · Haltestellenumgebung';
  const accuracy=Number.isFinite(position.accuracy)?`±${Math.round(position.accuracy)} m`:'Genauigkeit unbekannt';
  const recent=state.locationData.latest,extra=!state.manual&&recent&&recent!==position&&state.locationData.coarseReceived?` · neuer Empfang nur ±${Math.round(recent.accuracy)} m`:'';
  const text=state.manual?`Suchradius ${state.settings.radius} m`:`${accuracy} · Fix ${positionAgeText(loc.age)}${extra}`;
  if(state.manual)status=nearest?`Bei ${nearest.name}`:`Suchradius ${state.settings.radius} m · ${state.cityProfile.name}`;
  $('locationMeta').textContent=text;$('locationDetails').textContent=`${$('locationAddress').textContent} · ${text}`;
 }
 if($('locationStatus').textContent!==status)$('locationStatus').textContent=status;
 const waiting=state.locationPhase==='requesting';
 $('activateLocation').hidden=state.manual?state.settings.view!=='fav':!!position&&!['denied','unsupported','policy','insecure'].includes(state.locationPhase);
 $('activateLocation').textContent=waiting?'Standort wird angefragt …':'⌖ Standort aktivieren';$('activateLocation').disabled=waiting;
}
function updateAppStatus(){
 if(state.cityProfile.id!=='wien'){if(state.regionalError){msgStatus(state.regionalError,true);return;}$('status').hidden=true;return;}
 if(state.fetchError){const wait=Math.max(0,Math.ceil((state.retryAt-Date.now())/1000));msgStatus(`${state.fetchError}${wait?' · Nächster Versuch in '+wait+' s':''}`,true);return;}
 if(state.stopsUnavailable){msgStatus('Haltestellenkatalog fehlt · CSV importieren oder Serverdaten aktivieren',true);return;}
 if(!state.stops.length){msgStatus('Haltestellenindex wird geladen',true);return;}
 // Location status has one home: the location card, including errors and uncertainty.
 $('status').hidden=true;
}

function setPosition(loc,manual=false){
 const old=state.position;state.manual=manual;syncMapTracking();
 state.locationData=updateLocation(manual?{}:state.locationData,{...loc,timestamp:loc.timestamp||Date.now(),accuracy:manual?0:loc.accuracy});
 state.position=state.locationData.position;if(!state.position)return;
 if(manual){cancelMonitor();cancelWalkingMatrix();clearMapPosition();state.locationPhase='manual';state.locationInfo={phase:'manual'};}
 if(!manual){cityControl.observe({...loc,timestamp:loc.timestamp||Date.now()},{visible:!document.hidden});try{sessionStorage.setItem('foama.detectedCity.v1',JSON.stringify({city:cityControl.automatic().id,at:Date.now()}));}catch{}}
 const anchor=state.nearbyAnchor,distance=anchor?haversineMeters(anchor,state.position):Infinity;
 const changed=!old||manual||distance>=state.settings.movementMeters||(old.accuracy>150)!==(state.position.accuracy>150);
 if(changed){state.nearbyAnchor=state.position;state.routes.clear();refreshNearby(true);void refreshDepartures(true);}else render();
}
function locationState(info){state.locationInfo=info;state.locationPhase=info.phase;state.locationError=locationMessage(info).isError?locationMessage(info).title:'';syncMapTracking();if(['denied','unavailable','timeout','error','policy','unsupported'].includes(info.phase))clearMapPosition();render();}
function renderBatteryState(){
 const messages={off:'Aus · normale, energiesparende Browser-Ortung.',
  'waiting-location':'Standort aktivieren, um die Bewegungshilfe zu nutzen.',
  checking:'Bewegungshilfe aktiv · Ortung läuft, bis Sensor und Standort ausreichend Ruhe zeigen.',
  resting:'Akku-Pause · neue Standortprüfung spätestens nach einer Minute, sofort bei erkannter Bewegung.',
  paused:'Pausiert · keine Sensoren oder Ortung im Hintergrund.',
  unsupported:'Bewegungssensor hier nicht unterstützt · normale Ortung bleibt aktiv.',
  blocked:'Bewegungssensor gesperrt · normale Ortung bleibt aktiv. Prüfe bei Bedarf die Website-Berechtigung für Bewegungssensoren.',
  unavailable:'Keine verlässlichen Sensordaten · normale Ortung bleibt aktiv.'};
 $('motionSavingStatus').textContent=messages[state.batteryState]||messages.off;
}
const locationControl=createLocationController({batterySaving:state.settings.motionBatterySaving===true,onPosition:loc=>{
 if(usingDevicePosition()){publishMapPosition(loc);setPosition(loc);}
},onState:locationState,onBatteryState:value=>{state.batteryState=value;render();}});
function usingDevicePosition(){return !journeyStationFrame&&!state.manual&&!$('nearbyPinDialog').open;}
function syncMapTracking(){
 const manual=!usingDevicePosition();
 setMapPositionExternalTracking(!manual&&locationControl.enabled,{manual});
}
function stopLocation(){locationControl.pause();}
function clearManualPosition(){
 if(!state.manual)return;
 state.manual=false;state.locationData={};state.position=null;state.nearbyAnchor=null;state.nearby=[];state.routes.clear();
 state.locationPhase='ready';state.locationInfo={phase:'ready'};
 cancelMonitor();syncMapTracking();
}
function requestLocation(){clearManualPosition();locationControl.request();}
function stopActive(){compactView.pause();nearbyRail.pause();favoriteTransit.pause();closeWalkingMap();cancelWalkingMatrix();cancelMonitor();state.refreshPending=false;clearInterval(state.timer);clearInterval(state.renderTimer);clearTimeout(state.nextFetchTimer);state.timer=state.renderTimer=state.nextFetchTimer=null;stationViewport.pause();stopLocation();}
function startActive(){if(journeySettingsFrame||document.hidden)return;state.trafficCache=mergeTrafficCaches(state.trafficCache,readTrafficCache());if(usingDevicePosition()&&!board.open)locationControl.resume();clearInterval(state.timer);clearInterval(state.renderTimer);state.timer=setInterval(()=>{if(!document.hidden)void refreshDepartures();},30_000);state.renderTimer=setInterval(()=>{if(!document.hidden)render();},10_000);void refreshDepartures();}
async function fetchJson(url,timeoutMs=12000,signal=null){const ctrl=new AbortController(),abort=()=>ctrl.abort();if(signal?.aborted)ctrl.abort();else signal?.addEventListener('abort',abort,{once:true});const t=setTimeout(abort,timeoutMs);try{const res=await fetch(url,{signal:ctrl.signal,cache:'no-store'});if(!res.ok){let payload={};try{payload=await res.json();}catch{}const error=new Error(`HTTP ${res.status}${payload.error?' · '+payload.error:''}`);error.status=res.status;error.upstreamStatus=payload.upstreamHttpStatus||0;throw error;}return await res.json();}finally{clearTimeout(t);signal?.removeEventListener('abort',abort);}}
function learnMonitorLines(raw){
 for(const monitor of raw.data?.monitors||[]){const rbl=String(monitor.locationStop?.properties?.attributes?.rbl??'');
  const stop=state.stops.find(s=>s.provider==='wl'&&s.rbl?.includes(rbl));if(!stop)continue;
  const incoming=(monitor.lines||[]).filter(line=>line.name).map(line=>{
   const mode=modeFromWl(line.type||monitor.type,line.name);
   return {route:badnerBahnRoute(String(line.name),mode),mode};
  });
  if(incoming.length){const previous=state.learnedLines[stop.id];state.learnedLines[stop.id]={at:Date.now(),lines:mergeObservedLines((previous?.lines||[]).map(line=>({...line,lastSeen:line.lastSeen??previous.at})),incoming)};}
 }
 const entries=Object.entries(state.learnedLines).filter(([,v])=>Date.now()-v.at<30*86400_000).sort((a,b)=>b[1].at-a[1].at).slice(0,2000);
 state.learnedLines=Object.fromEntries(entries);try{localStorage.setItem(keys.lines,JSON.stringify(state.learnedLines));}catch{}
}
async function fetchWl(stops,requestedIds=null,signal=null){
 const vehicleSink=state.vehicleStrip;vehicleSink?.requesting?.();
 const rbl=requestedIds||[...new Set(stops.filter(s=>s.provider==='wl').flatMap(s=>s.rbl))].slice(0,MAX_STOP_IDS);
 if(!rbl.length)return [];
 const qs=new URLSearchParams();for(const id of rbl)qs.append('stopId',id);
 const base=state.settings.proxyBase||state.config.apiBase||(location.origin!=='null'?location.origin:'');
 const sources=(state.config.preferProxy||state.settings.proxyBase||state.directWlBlocked)?[]:[`https://www.wienerlinien.at/ogd_realtime/monitor?${qs}`];
 if(base&&(!state.config.staticOnly||state.settings.proxyBase||state.config.apiBase))sources.push(`${base.replace(/\/$/,'')}/api/monitor?${qs}`);
 let lastError;
 for(const url of sources){const start=performance.now();try{
  const raw=await fetchJson(url,12000,signal);if(signal?.aborted)throw new DOMException('Request cancelled','AbortError');if(vehicleSink===state.vehicleStrip)vehicleSink?.ingest(raw,rbl);recordMonitorSource(raw,rbl);
  const sourceTime=normalizeApiDate(raw.message?.serverTime)||normalizeApiDate(raw.foamaMonitorAt)||new Date().toISOString();
  const departures=parseWlMonitors(raw,sourceTime);learnMonitorLines(raw);mergeLineEvidence(raw);state.queriedIds=new Set(rbl);
  const checkedAt=Date.now();for(const id of rbl)state.platformChecks.set(String(id),checkedAt);for(const [id,at] of state.platformChecks)if(checkedAt-at>600000)state.platformChecks.delete(id);
  try{state.trafficCache=saveTrafficCache(updateTrafficCache(mergeTrafficCaches(state.trafficCache,readTrafficCache()),raw,rbl));state.noticesError=raw.foamaTraffic?.status==='unavailable';}catch{state.noticesError=true;}
  debugging.record({kind:'monitor',outcome:'ok',code:'ok',httpStatus:200,elapsedMs:performance.now()-start,stopCount:rbl.length,departureCount:departures.length,noticeCount:raw.data?.trafficInfos?.length||0});return departures;
 }catch(e){if(signal?.aborted)throw e;lastError=e;debugging.record({kind:'monitor',outcome:'error',code:e.upstreamStatus?'upstream-http':e.status?'http':e.name==='AbortError'?'timeout':e.name==='SyntaxError'?'invalid-data':'network',httpStatus:e.status,upstreamHttpStatus:e.upstreamStatus,elapsedMs:performance.now()-start,stopCount:rbl.length});if(url.includes('wienerlinien.at/ogd_realtime/monitor'))state.directWlBlocked=true;}}
 const error=new Error(lastError?.message||'Wiener-Linien-Livedaten nicht erreichbar (Netzwerk/CORS)');error.upstreamStatus=lastError?.upstreamStatus||0;error.status=lastError?.status||0;throw error;
}
function apiErrorMessage(error){const code=error.upstreamStatus||error.status;
 if(code===403)return 'Wiener Linien lässt derzeit keine Live-Abfrage zu. Gespeicherter Stand bleibt sichtbar.';
 if(code===429)return 'Live-Abfragen vorübergehend begrenzt. Gespeicherter Stand bleibt sichtbar.';
 return 'Live-Daten vorübergehend nicht verfügbar. Gespeicherter Stand bleibt sichtbar.';
}
function saveDepartureCache(){try{localStorage.setItem(keys.departures,JSON.stringify(retainDepartures(state.departures)));}catch{}}
async function loadRegional(stops,{picker=false}={}){
 const selected=regionalRequestStops(stops,{visible:visibleStationIds($('content')),expanded:state.expanded,cycle:regionalCycle});
 if(!selected.length||document.hidden||regionalRequest)return;
 let last=0;try{last=Number(localStorage.getItem('foama.regional.lastApiAttempt.v1')||0);}catch{}
 if(Date.now()<Math.max(last+30000,regionalRetry))return;
 const controller=new AbortController(),revision=state.requestRevision;let timedOut=false;const timer=setTimeout(()=>{timedOut=true;controller.abort();},14000);regionalRequest=controller;
 try{localStorage.setItem('foama.regional.lastApiAttempt.v1',String(Date.now()));}catch{}
 try{const result=await fetchRegionalBoards(selected,{signal:controller.signal});if(document.hidden||controller.signal.aborted||revision!==state.requestRevision)return;state.departures=retainDepartures(state.departures,result.departures,result.stations);state.regionalError=result.partial?'Einige regionale Stationen konnten noch nicht geladen werden.':'';regionalRetry=0;regionalCycle++;state.lastRefresh=new Date(result.checkedAt||Date.now()).toISOString();
  for(const stop of selected){const lines=result.departures.filter(d=>d.stopId===stop.id).map(d=>({route:d.route,mode:d.mode,lastSeen:Date.parse(d.fetchedAt)}));if(lines.length){const old=state.learnedLines[stop.id];state.learnedLines[stop.id]={at:Date.now(),lines:mergeObservedLines(old?.lines||[],lines,result.checkedAt)};}}
  try{localStorage.setItem(keys.lines,JSON.stringify(state.learnedLines));}catch{}saveDepartureCache();render();
 }catch(error){if((timedOut||!controller.signal.aborted)&&revision===state.requestRevision&&!document.hidden){state.regionalError=timedOut?'Regionale Abfahrtsabfrage dauert zu lange.':error.message||'Regionale Abfahrten gerade nicht verfügbar.';regionalRetry=Date.now()+60000;render();}}
 finally{clearTimeout(timer);if(regionalRequest===controller)regionalRequest=null;}
}
async function refreshDepartures(force=false){
 if(journeySettingsFrame||document.hidden||(journeyStationFrame&&!state.stationFrameReady)||document.querySelector('dialog[open]:not(#departureBoard):not(#compactStationDialog)'))return;
 if(state.fetchLock){state.refreshPending=true;return;}
 const showingBoard=board.open,focused=showingBoard?null:state.focusedConnection;
 const stops=showingBoard?board.targets():$('compactStationDialog')?.open?[compactView.selectedLocal()].filter(Boolean):focused?[findStop(focused.stopId)].filter(Boolean):journeyStationFrame?[findStop(journeyStationFrame.stopId)].filter(Boolean):currentPlatformStops().slice();
 if(!showingBoard&&state.settings.view!=='fav')stops.sort((a,b)=>Number(state.expanded.has(b.id))-Number(state.expanded.has(a.id)));
 void loadPlanned(stops);void loadRegional(stops);
 const railStopIds=stops.filter(s=>s?.provider==='rail').flatMap(s=>s.platformIds||[s.id.slice(5)]);
 const visible=visibleStationIds($('content'));
 const ids=showingBoard?favoriteStopIds(stops,MAX_STOP_IDS,state.batchCycle):focused?[...new Set([...focused.ids,...(state.vehicleStrip?.ids()||[])])].slice(0,MAX_STOP_IDS):journeyStationFrame?selectStopIds(stops,null,MAX_STOP_IDS,state.batchCycle):state.settings.view==='fav'?(visible.size?selectStopIds(stops,null,MAX_STOP_IDS,state.batchCycle,new Set(),visible):favoriteStopIds(stops,MAX_STOP_IDS,state.batchCycle)):selectStopIds(stops,state.settings,MAX_STOP_IDS,state.batchCycle,state.expanded,visible);
 const now=Date.now();
 const next=monitorAllowedAt(ids,{lastAttempt:state.lastWlFetch,retryAt:Math.max(state.retryAt,state.vehicleStrip?.notBefore?.()||0)});
 if(ids.length&&now<next){state.vehicleStrip?.waiting?.(next-now);clearTimeout(state.nextFetchTimer);state.nextFetchTimer=setTimeout(()=>{if(!document.hidden)void refreshDepartures(true);},next-now+100);updateAppStatus();if(focused)renderConnection();return;}
 state.fetchLock=true;state.refreshPending=false;const controller=new AbortController(),revision=state.requestRevision;state.monitorRequest=controller;let incoming=[];if(focused)renderConnection();
 try{
  if(ids.length){const claim=await claimMonitorAttempt(ids,{lastAttempt:state.lastWlFetch,retryAt:Math.max(state.retryAt,state.vehicleStrip?.notBefore?.()||0)});if(controller.signal.aborted||revision!==state.requestRevision||document.hidden)return;if(claim.wait){state.vehicleStrip?.waiting?.(claim.wait);clearTimeout(state.nextFetchTimer);state.nextFetchTimer=setTimeout(()=>void refreshDepartures(),claim.wait+100);return;}state.lastWlFetch=claim.at;
   incoming=await fetchWl(stops,ids,controller.signal);if(controller.signal.aborted||revision!==state.requestRevision)return;state.lastWlData=incoming;state.lastQueryKey=ids.join(',');state.batchCycle++;
   state.departures=retainDepartures(state.departures,incoming,ids);state.lastRefresh=new Date().toISOString();state.apiFailures=0;state.retryAt=0;state.fetchError='';saveDepartureCache();
  }
 }catch(error){if(controller.signal.aborted||revision!==state.requestRevision)return;state.apiFailures++;state.retryAt=Date.now()+retryDelay(state.apiFailures,error.upstreamStatus||error.status);state.fetchError=apiErrorMessage(error);
  state.vehicleStrip?.fail(state.fetchError);state.vehicleStrip?.waiting?.(Math.max(0,state.retryAt-Date.now()));
  clearTimeout(state.nextFetchTimer);state.nextFetchTimer=setTimeout(()=>{if(!document.hidden)void refreshDepartures();},state.retryAt-Date.now()+100);
 }finally{state.fetchLock=false;if(state.monitorRequest===controller)state.monitorRequest=null;if(state.refreshPending){state.refreshPending=false;queueMicrotask(()=>void refreshDepartures());}}
 if(controller.signal.aborted||revision!==state.requestRevision)return;
 const rail=railDepartures(state.rail,railStopIds,new Date());state.departures=[...retainDepartures(state.departures),...rail];
 render();
}
function cancelWalkingMatrix(){walkingMatrixRequest?.abort();walkingMatrixRequest=null;}
async function walkingMatrix(){
 if(document.hidden||!state.settings.enableRouting||!usingDevicePosition()||!locationNow().reliable||!state.position||walkingMatrixRequest||!state.nearby.length||Date.now()-state.lastRouteAt<75_000)return;
 state.lastRouteAt=Date.now();
 const stops=state.focusedConnection?[findStop(state.focusedConnection.stopId)].filter(Boolean):state.nearby.slice(0,10);
 const origin=state.position,anchor=state.nearbyAnchor,request=new AbortController();
 walkingMatrixRequest=request;
 const base=state.settings.routingBase||DEFAULTS.routingBase;
 const payload={sources:[{lat:origin.lat,lon:origin.lon}],targets:stops.map(s=>({lat:s.lat,lon:s.lon})),costing:'pedestrian',units:'kilometers'};
 try{
  const url=`${base}/sources_to_targets?json=${encodeURIComponent(JSON.stringify(payload))}`;
  const response=await fetch(url,{signal:request.signal,headers:{'X-Client-Id':'foama-wien'}});
  if(!response.ok)throw Error('Routingdienst nicht erreichbar');
  const data=await response.json();
  if(request.signal.aborted||document.hidden||state.nearbyAnchor!==anchor||!usingDevicePosition()||!state.settings.enableRouting)return;
  const results=data.sources_to_targets?.[0]||[];
  for(const [index,stop] of stops.entries()){
   const distance=results[index]?.distance;
   if(Number.isFinite(distance)&&distance>0&&distance<15)state.routes.set(stop.id,{meters:Math.round(distance*1000),real:true});
  }
  render();
 }catch{/* Use the existing estimated walking distance. */}
 finally{if(walkingMatrixRequest===request)walkingMatrixRequest=null;}
}
function setView(view){favoriteMenus.close();state.settings.view=view;saveSettings();if(board.open)board.close();render();void refreshDepartures(true);}
function configureCompactChoice(){
 for(const button of $('stationCardChoices').querySelectorAll('button'))button.setAttribute('aria-pressed',String((button.dataset.stationCards==='compact')===compactEnabled));
}
function configureUI(){configureCompactChoice();$('modeFilters').innerHTML=MODE_CHOICES.map(([id])=>modeButtonMarkup(id,state.settings.modes[id]!==false)).join('');$('radius').value=state.settings.radius;$('radiusValue').textContent=`${state.settings.radius} m`;$('speed').value=state.settings.speed;$('speedValue').textContent=state.settings.speed.toFixed(1).replace('.',',')+' km/h';$('buffer').value=state.settings.buffer;$('bufferValue').textContent=state.settings.buffer+' Min.';$('apiBase').value=state.settings.proxyBase||'';$('routingConsent').checked=!!state.settings.enableRouting;$('motionSaving').checked=state.settings.motionBatterySaving===true;$('version').textContent='v'+state.config.version;configureFilters();}
function configureFilters(){const collapsed=state.settings.filtersCollapsed===true;$('filterBody').hidden=collapsed;$('filterSummary').hidden=!collapsed;$('toggleFilters').setAttribute('aria-expanded',String(!collapsed));$('filterChevron').textContent=collapsed?'⌄':'⌃';$('filterSummary').innerHTML=compactFiltersMarkup(state.settings.modes,state.settings.radius);$('filterRadius').hidden=!collapsed;$('filterRadius').textContent=state.settings.radius+' m';}
function toggleFav(f,trustedAction=false){favoriteMenus.close();const i=state.favorites.findIndex(x=>favoriteKey(x)===favoriteKey(f));if(i>=0)state.favorites.splice(i,1);else state.favorites.push(f);if(saveFavorites()&&i<0)recordAppFeature('favorite-add',trustedAction);render();}
const favoriteDepartureCache=new Map();
async function favoriteConnections(stop,{signal}={}){
 if(isIntercityFavoriteStop(stop)){
  const timeout=AbortSignal.timeout(12_000);
  const result=await fetchBoardChoices(stop.id,'',signal?AbortSignal.any([signal,timeout]):timeout);
  return {connections:result.connections||[]};
 }
 if(stop.provider==='transitous'){await loadRegional([stop],{picker:true});return {connections:connectionsAtStation(state.departures,stop),notice:state.regionalError||'Aktuelle Linien und Richtungen; gemeinsame Abrufpause 30 Sekunden.'};}
 const planned=await timetable.load([stop]).catch(()=>[]);
 const existing=connectionsAtStation(mergeTimetableDepartures(state.departures,planned,state.stops),stop);
 if(existing.length)return {connections:existing,notice:'Linie und Richtung auswählen. Die zuletzt geladenen Abfahrten werden verwendet.'};
 if(stop.provider==='rail')return {connections:connectionsAtStation(railDepartures(state.rail,stop.platformIds||[stop.id.slice(5)],new Date()),stop),notice:'Verbindungen aus dem importierten ÖBB-Sollfahrplan.'};
 const ids=[...new Set(stop.rbl||[])].slice(0,MAX_STOP_IDS),remaining=monitorAllowedAt(ids,{lastAttempt:state.lastWlFetch,retryAt:Math.max(state.retryAt,state.vehicleStrip?.notBefore?.()||0)})-Date.now();
 if(remaining>0)return {connections:[],notice:`Bitte noch ${Math.ceil(remaining/1000)} Sekunden warten und dann „Linien & Richtungen laden“ antippen (API-Fair-Use). Die ganze Haltestelle kannst du sofort speichern.`};
 if(document.hidden)throw Error('Zum Laden der Verbindungen die App geöffnet lassen.');
 const claim=await claimMonitorAttempt(ids,{lastAttempt:state.lastWlFetch,retryAt:Math.max(state.retryAt,state.vehicleStrip?.notBefore?.()||0)});if(claim.wait)return {connections:[],notice:'Eine andere Ansicht lädt gerade Live-Daten. Bitte kurz warten.'};state.lastWlFetch=claim.at;
 signal?.throwIfAborted();
 let departures;try{departures=await fetchWl([stop],ids,signal);signal?.throwIfAborted();state.apiFailures=0;state.retryAt=0;state.fetchError='';}catch(error){if(signal?.aborted)throw error;state.apiFailures++;state.retryAt=Date.now()+retryDelay(state.apiFailures,error.upstreamStatus||error.status);state.fetchError=apiErrorMessage(error);updateAppStatus();throw new Error(state.fetchError);}
 favoriteDepartureCache.set(stop.id,{departures,at:Date.now()});if(favoriteDepartureCache.size>24)favoriteDepartureCache.delete(favoriteDepartureCache.keys().next().value);
 state.departures=retainDepartures(state.departures,departures,stop.rbl);saveDepartureCache();render();
 return {connections:connectionsAtStation(departures,stop)};
}
async function openFavoritePicker(stopId=''){
 const city=state.cityProfile.id,dialog=$('favoriteDialog');
 await ensureFavoriteCatalogue().catch(()=>{});
 if(dialog.open||city!==state.cityProfile.id)return;
 const catalogue=favoriteStationCatalog();
 openStationFavoritePicker({dialog,root:$('favoriteForm'),stops:catalogue.searchStops,nearby:state.nearby,
  initialStop:catalogue.representative(stopId),getSources:catalogue.sources,getFavorites:()=>state.favorites,
  routeBadge,loadConnections:favoriteConnections,onSave:(favorite,trustedAction)=>{
   if(state.favorites.some(item=>favoriteKey(item)===favoriteKey(favorite)))return;
   const cached=favoriteDepartureCache.get(favorite.stopId),stop=findStop(favorite.stopId);
   if(cached&&stop&&Date.now()-cached.at<90_000){const ids=new Set(stop.rbl||[]);state.departures=[...state.departures.filter(d=>d.provider!=='wl'||!ids.has(d.rbl)),...cached.departures];}
   state.favorites.push(favorite);if(saveFavorites())recordAppFeature('favorite-add',trustedAction);state.settings.view='fav';saveSettings();render();
   if($('locationMapDialog').open){syncMapFavorites();$('positionMapFeedback').textContent=favorite.route?`${favorite.stopName}: ${favorite.route} → ${favorite.towards} gespeichert.`:`${favorite.stopName} ist als Haltestelle gespeichert.`;}
  }});
}
let leafletLoading=null;
async function ensureLeaflet(){
 if(window.L)return installMapPositions(window.L);if(leafletLoading)return leafletLoading;
 leafletLoading=new Promise((resolve,reject)=>{
  if(!document.querySelector('[data-leaflet-css]')){const css=document.createElement('link');css.rel='stylesheet';css.href='./vendor/leaflet/leaflet.css';css.dataset.leafletCss='';document.head.append(css);}
  const script=document.createElement('script'),timer=setTimeout(()=>{script.remove();reject(Error('Kartenmodul nicht verfügbar'));},10000);
  script.src='./vendor/leaflet/leaflet.js';script.onload=()=>{clearTimeout(timer);window.L?resolve(installMapPositions(window.L)):reject(Error('Kartenmodul fehlt'));};script.onerror=()=>{clearTimeout(timer);script.remove();reject(Error('Kartenmodul nicht verfügbar'));};document.head.append(script);
 }).catch(error=>{leafletLoading=null;throw error;});return leafletLoading;
}
function mapStationPopup(stop){
 const lines=stationLines(stop,learnedFor(stop)).filter(line=>state.settings.modes[line.mode]!==false),address=state.addressLookup?.(stop);
 return `<div class="station-popup"><strong>${escape(stop.name)}</strong><div class="station-badges">${lines.map(line=>routeBadge(line.route,line.mode)).join('')}</div><p>${stationAddressMarkup(stop,state.stationAddresses,address,{escape})}</p><div class="map-station-actions"><button type="button" class="small-btn" data-map-station="${escape(stop.id)}">Fußweg &amp; Navigation →</button><button type="button" class="small-btn map-favorite-btn" data-map-favorite="${escape(stop.id)}">☆ Ganze Haltestelle merken</button><button type="button" class="small-btn" data-map-lines="${escape(stop.id)}">☆ Linien &amp; Richtungen wählen</button></div></div>`;
}
function selectedNearbyPin(){
 const {lat,lng}=nearbyPinMap.getCenter().wrap();
 return {lat,lon:lng};
}
function createNearbyPinStationLayer(L,map){
 const layer=L.layerGroup().addTo(map);
 const icon=L.divIcon({className:'nearby-pin-station',html:'<span aria-hidden="true">H</span>',iconSize:[44,44],iconAnchor:[22,22]});
 const details=$('nearbyPinStation');
 let lastStations='',selected=null;
 return stops=>{
  const entries=stops.map(stop=>({
   stop,
   lines:stationLines(stop,learnedFor(stop)).filter(line=>state.settings.modes[line.mode]!==false)
  }));
  const signature=JSON.stringify(entries.map(({stop,lines})=>[
   stop.id,stop.name,stop.lat,stop.lon,lines
  ]).sort((a,b)=>a[0].localeCompare(b[0])));
  if(signature===lastStations)return;
  lastStations=signature;selected=null;details.hidden=true;layer.clearLayers();
  for(const {stop,lines} of entries){
   const marker=L.marker([stop.lat,stop.lon],{icon,title:stop.name,keyboard:true,autoPanOnFocus:false,bubblingMouseEvents:false}).addTo(layer);
   const element=marker.getElement();
   element?.setAttribute('aria-label',[stop.name,...lines.map(line=>line.route)].join(', '));
   element?.setAttribute('aria-controls','nearbyPinStation');
   element?.setAttribute('aria-pressed','false');
   marker.on('click',()=>{
    selected?.getElement()?.setAttribute('aria-pressed','false');
    selected=selected===marker?null:marker;
    details.hidden=!selected;
    if(!selected)return;
    element?.setAttribute('aria-pressed','true');
    $('nearbyPinStationName').textContent=stop.name;
    $('nearbyPinStationLines').innerHTML=lines.map(line=>routeBadge(line.route,line.mode)).join('')||'Linien im Katalog nicht verfügbar';
   });
  }
 };
}
function fitNearbyPinRadius(){
 const bounds=nearbyPinRadius.getBounds().pad(.12);
 nearbyPinMap.setZoom(Math.min(17,nearbyPinMap.getBoundsZoom(bounds)),{animate:false});
}
function updateNearbyPinPreview(){
 if(!nearbyPinRadius||!$('nearbyPinDialog').open||document.hidden)return;
 const radius=state.settings.radius;
 nearbyPinRadius.setLatLng(nearbyPinMap.getCenter());
 if(nearbyPinRadius.getRadius()!==radius){
  nearbyPinRadius.setRadius(radius);
  fitNearbyPinRadius();
  renderNearbyPinPlaces?.();
 }
 const stops=nearbyStopsFrom(selectedNearbyPin()),count=stops.length;
 renderNearbyPinStations(stops);
 const text=count?`${count} ${count===1?'Haltestelle':'Haltestellen'} im Suchradius von ${radius} m`:
  `Keine passenden Haltestellen im Suchradius von ${radius} m · ${state.cityProfile.name}`;
 const status=$('nearbyPinStatus');
 if(status.textContent!==text)status.textContent=text;
}
function disposeNearbyPinMap(){
 nearbyPinGeneration++;nearbyPinMap?.remove();nearbyPinMap=null;nearbyPinRadius=null;renderNearbyPinStations=null;
 renderNearbyPinPlaces=null;
 $('nearbyPinStation').hidden=true;
}
async function drawNearbyPinMap(){
 const dialog=$('nearbyPinDialog');
 if(!dialog.open||document.hidden||nearbyPinMap)return;
 const token=++nearbyPinGeneration;
 const holder=$('nearbyPinMap'),marker=$('nearbyPinMarker'),status=$('nearbyPinStatus'),apply=$('applyNearbyPin'),tileStatus=$('nearbyPinTileStatus');
 apply.disabled=true;marker.hidden=true;tileStatus.hidden=true;
 status.textContent='Karte wird geladen …';
 try{
  const L=await ensureLeaflet();
  if(!dialog.open||document.hidden||token!==nearbyPinGeneration)return;
  const initial=state.position||state.cityProfile.center;
  holder.replaceChildren();
  const map=nearbyPinMap=L.map(holder,{locateInManualMode:true,positionPopupAutoPan:false,maxZoom:19,zoomSnap:.25});
  map.setView([initial.lat,initial.lon],16);
  nearbyPinRadius=L.circle(map.getCenter(),{radius:state.settings.radius,color:'#087f66',weight:2,dashArray:'5 5',fillOpacity:.06,interactive:false}).addTo(map);
  fitNearbyPinRadius();
  const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,referrerPolicy:'strict-origin-when-cross-origin',attribution:'© OpenStreetMap-Mitwirkende'});
  tiles.on('tileerror',()=>{if(dialog.open&&nearbyPinMap===map)tileStatus.hidden=false;});
  tiles.addTo(map);
  renderNearbyPinStations=createNearbyPinStationLayer(L,map);
  map.on('click',event=>map.panTo(event.latlng,{animate:false}));
  map.on('moveend',updateNearbyPinPreview);
  renderNearbyPinPlaces=mountPublicPlaceMarkers(L,map,{settings:state.settings,getCenter:selectedNearbyPin,
   getStart:()=>({...selectedNearbyPin(),manual:true,name:'Gewählter Kartenpunkt'})});
  updateNearbyPinPreview();
  marker.hidden=false;apply.disabled=false;
 }catch{
  if(!dialog.open||token!==nearbyPinGeneration)return;
  disposeNearbyPinMap();
  status.textContent='Die Karte konnte nicht geladen werden. Schließe sie und öffne sie erneut.';
 }
}
function openNearbyPin(){
 const dialog=$('nearbyPinDialog');
 if(dialog.open)return;
 dialog.showModal();
 syncMapTracking();
 stopLocation();
 cancelWalkingMatrix();
 cancelMonitor();
 void drawNearbyPinMap();
}
function updatePublicPlacesButton(){
 const kinds=publicPlaceKinds(state.settings),button=$('openPublicPlaces');
 button.hidden=kinds.length===0||state.settings.view==='fav';
 const label=publicPlaceLabel(kinds);
 if(button.getAttribute('aria-label')===label)return;
 button.setAttribute('aria-label',label);
 button.title=label;
 for(const icon of button.querySelectorAll('[data-place-icon]')){
  icon.toggleAttribute('hidden',!kinds.includes(icon.dataset.placeIcon));
 }
}
function publicPlaceStart(){
 const position=state.position,loc=locationNow();
 if(!position||loc.stale)return null;
 const name=state.manual?'Gewählter Kartenpunkt':loc.approximate?'Dein ungefährer Standort':'Dein Standort';
 return {...position,manual:state.manual,name};
}
function bindPublicPlaces(){
 for(const input of $('publicPlaceSettings').querySelectorAll('input')){
  const key=input.name;
  input.checked=state.settings[key]===true;
  input.addEventListener('change',()=>{
   state.settings[key]=input.checked;
   saveSettings();
   updatePublicPlacesButton();
  });
 }
 updatePublicPlacesButton();
 $('openPublicPlaces').addEventListener('click',()=>{
  const start=publicPlaceStart();
  if(!start){openNearbyPin();return;}
  void showNearbyPublicPlaces(start,{settings:state.settings,loadMap:ensureLeaflet,getStart:publicPlaceStart});
 });
}
function applyNearbyPin(){
 if(!nearbyPinMap||!$('nearbyPinDialog').open)return;
 locationControl.stop();
 setPosition(selectedNearbyPin(),true);
 $('nearbyPinDialog').close();
}
function onNearbyPinClose(){
 if($('nearbyPinDialog').open)return;
 disposeNearbyPinMap();
 syncMapTracking();
 if(document.hidden||board.open)return;
 if(usingDevicePosition()){
  if(locationControl.enabled)locationControl.resume();
  else void locationControl.init();
 }
 void refreshDepartures(true);
}
async function drawPositionMap(){
 const dialog=$('locationMapDialog'),position=state.position;if(!position||!dialog.open)return;
 const token=state.positionMapGeneration=(state.positionMapGeneration||0)+1,stops=nearbyMapStops(activeStops(),position,state.settings,learnedFor);
 const accuracy=state.manual?0:Math.max(position.accuracy||0,state.locationData.coarseReceived?state.locationData.latest?.accuracy||0:0);
 $('positionMapInfo').textContent=`${locationDescription().title} · ${$('locationAddress').textContent} · ${$('locationMeta').textContent}`;
 $('positionMapSummary').textContent=`${stops.length}${stops.length===60?' (max. 60)':''} passende Haltestellen · ${state.settings.radius} m Suchradius · Stationen antippen zeigt Linien, Adresse und Favoriten für Haltestelle oder Linie/Richtung.`;
 $('positionMapListTitle').textContent=`Haltestellen als Liste (${stops.length})`;
 $('positionMapStations').innerHTML=stops.map(stop=>`<div class="map-station-item">${mapStationPopup(stop)}</div>`).join('')||'<p>Keine passenden Stationen im gewählten Radius. Prüfe Verkehrsmittel und Suchradius.</p>';
 $('externalPosition').href=`https://www.openstreetmap.org/?mlat=${position.lat}&mlon=${position.lon}#map=16/${position.lat}/${position.lon}`;
 $('googlePosition').href=googleMapsLocation(position);$('positionMapTileStatus').hidden=true;syncMapFavorites();
 const holder=$('positionMapHolder');if(state.positionMap){state.positionMap.remove();state.positionMap=null;}holder.innerHTML='<p>Karte wird geladen …</p>';
 try{
  const [L,stationPoints]=await Promise.all([ensureLeaflet(),fetchJson('./data/station-map-points.json?v=0.18.25',2500).catch(()=>null)]);if(!dialog.open||token!==state.positionMapGeneration||document.hidden)return;holder.innerHTML='';
  const map=L.map(holder,{zoomControl:true,attributionControl:true,showCurrentPosition:!state.manual}).setView([position.lat,position.lon],16);state.positionMap=map;
  const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,referrerPolicy:'strict-origin-when-cross-origin',attribution:'© OpenStreetMap-Mitwirkende'}).addTo(map);let tileErrorLogged=false;
  tiles.on('tileerror',()=>{if(!dialog.open||token!==state.positionMapGeneration)return;$('positionMapTileStatus').hidden=false;$('positionMapTileStatus').textContent='Kartenhintergrund nicht verfügbar. Haltestellen, Linien und die Liste bleiben nutzbar.';if(!tileErrorLogged){debugging.record({kind:'map',outcome:'error',code:'network'});tileErrorLogged=true;}});
  const radius=L.circle([position.lat,position.lon],{radius:state.settings.radius,color:'#299c82',weight:1.5,dashArray:'5 6',fill:false}).addTo(map),bounds=radius.getBounds();
  if(state.manual)L.circleMarker([position.lat,position.lon],{radius:7,color:'#103c38',fillColor:'#73e0b7',fillOpacity:1,weight:2}).addTo(map).bindPopup('Gewählter Kartenpunkt');
  for(const stop of stops){
   const lines=stationLines(stop,learnedFor(stop)).filter(line=>state.settings.modes[line.mode]!==false);
   const icon=L.divIcon(stationMapMarker(lines,routeBadge));
   const point=stationMapPosition(stop,stationPoints,lines);
   const marker=L.marker(point,{icon,title:stop.name,keyboard:true}).addTo(map).bindPopup(mapStationPopup(stop));
   marker.on('popupopen',syncMapFavorites);marker.getElement()?.setAttribute('role','button');marker.getElement()?.setAttribute('aria-label',stop.name+': '+lines.map(line=>line.route).join(', '));bounds.extend(point);
  }
  map.fitBounds(bounds.pad(.15),{maxZoom:17});setTimeout(()=>{if(dialog.open&&state.positionMap===map)map.invalidateSize();},100);
  mountPublicPlaceMarkers(L,map,{settings:state.settings,getCenter:()=>position,getStart:publicPlaceStart});
 }catch{
  if(!dialog.open||token!==state.positionMapGeneration)return;state.positionMap?.remove();state.positionMap=null;
  holder.innerHTML='<p class="map-fallback">Die Karte konnte nicht geladen werden. Die Haltestellenliste mit Linien und Adressen ist weiterhin verfügbar. Du kannst die Position auch in Google Maps öffnen.</p>';
  debugging.record({kind:'map',outcome:'error',code:window.L?'unexpected':'network'});
 }
}
function syncMapFavorites(){
 for(const button of $('locationMapDialog').querySelectorAll('[data-map-favorite]')){
  const stop=findStop(button.dataset.mapFavorite),saved=state.favorites.some(f=>f.stopId===stop?.id&&!f.route&&!f.towards);
  button.disabled=saved;button.textContent=saved?'★ Haltestelle gespeichert':'☆ Ganze Haltestelle merken';
  button.setAttribute('aria-label',saved?`${stop?.name}: als Haltestelle gespeichert`:`${stop?.name}: Haltestelle als Favorit speichern`);
 }
}
function openLocationMap(){if(!state.position)return;$('positionMapFeedback').textContent='';$('locationMapDialog').showModal();void drawPositionMap();}
function renderStationAddress(){
 const stop=state.routeStop;if(!stop)return;
 const address=state.addressLookup?.(stop);$('routeTraffic').innerHTML=stationNotices(stop);
 $('stationAddress').innerHTML=stationAddressMarkup(stop,state.stationAddresses,address,{escape});
}
function closeWalkingMap(){state.walkingMap?.dispose();state.walkingMap=null;}
function openRoute(stop){
 if(!stop)return;closeWalkingMap();state.routeStop=stop;renderStationAddress();
 const dialog=$('routeDialog'),from=state.position?{...state.position}:null,manual=state.manual;
 const startDescription=manual?'manueller Startpunkt':locationNow().reliable?'dein aktueller Standort':'ungefähre / letzte Position';
 $('googleRoute').href=googleMapsWalk(stop,manual?from:null);
 $('routeInfo').textContent=stop.name+' · '+(from?walkText(stop)+' · Start: '+startDescription:'Für die eingebettete Fußwegroute fehlt eine Startposition. Google Maps kann deinen Telefonstandort verwenden.');
 $('externalRoute').textContent=from?'Route in OpenStreetMap öffnen ↗':'Station in OpenStreetMap öffnen ↗';
 $('externalRoute').href=openStreetMapWalk(stop,from);
 if(!dialog.open)dialog.showModal();
 const view=createWalkingMap({holder:$('mapHolder'),stop,from,manual,loadMap:ensureLeaflet,isCurrent:()=>dialog.open&&state.walkingMap===view&&!document.hidden,
  onMap:(L,map)=>mountPublicPlaceMarkers(L,map,{settings:state.settings,getStart:publicPlaceStart}),
  loadRoute:signal=>loadWalkingRoute(from,stop,{base:state.settings.routingBase||DEFAULTS.routingBase,signal}),
  onStatus:text=>{$('routeInfo').textContent=stop.name+' · '+text;},
  onRoute:route=>{if(Number.isFinite(route.distance)&&route.distance>=0){state.routes.set(stop.id,{meters:Math.round(route.distance),real:true});$('routeInfo').textContent=stop.name+' · '+Math.round(route.distance)+' m entlang der Fußwege · '+Math.ceil(walkingMinutes(route.distance,state.settings.speed))+' Min. · Start: '+startDescription;}}
 });state.walkingMap=view;
}
function saveFile(name,text){const a=document.createElement('a'),u=URL.createObjectURL(new Blob([text],{type:'application/json'}));a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),2000);}
function validateFavorites(obj){
 const favs=obj?.favorites;
 if(!Array.isArray(favs)||favs.length>1000)throw Error('Keine gültige Favoriten-Datei');
 return dedupeFavorites(favs.filter(x=>x&&typeof x.stopId==='string'&&x.stopId.length<100&&typeof(x.route||'')==='string'&&typeof(x.towards||'')==='string').map(x=>({
  stopId:x.stopId,stopName:String(x.stopName||'').slice(0,120),route:String(x.route||'').slice(0,40),towards:String(x.towards||'').slice(0,100),
  ...(Object.hasOwn(CITY_PROFILES,x.city)?{city:x.city}:{}),
  ...(['metro','tram','bus','sbahn','regional','long','rail','coach'].includes(x.mode)?{mode:x.mode}:{})
 })));
}
function bindEvents(){const persistDetails=e=>{const key=e.target.dataset?.persistKey;if(key)e.target.open?state.openDetails.add(key):state.openDetails.delete(key);};$('content').addEventListener('toggle',persistDetails,true);$('routeTraffic').addEventListener('toggle',persistDetails,true);$('connectionContent').addEventListener('toggle',persistDetails,true);
 $('connectionBack').addEventListener('click',()=>connectionNavigation.back());$('connectionRefresh').addEventListener('click',()=>void refreshDepartures(true));
 $('connectionContent').addEventListener('click',e=>{const button=e.target.closest('button');if(!button||!state.focusedConnection)return;const target=state.focusedConnection,stop=findStop(target.stopId);
  if(button.dataset.connectionDirection!==undefined)connectionNavigation.open({...target,towards:button.dataset.connectionDirection});
  else if(button.id==='connectionFavorite')toggleFav({stopId:stop.id,stopName:stop.name,route:target.route,towards:target.towards},e.isTrusted);
  else if(button.id==='connectionMap')openRoute(stop);
  else if(button.id==='connectionAtStop'){state.atStopUntil=Date.now()<state.atStopUntil?0:Date.now()+30*60_000;renderConnection();}
 });
 const clickView=e=>setView(e.currentTarget.id.toLowerCase().includes('fav')?'fav':'near');for(const id of ['tabNear','tabFav'])$(id).addEventListener('click',clickView);
  $('openDepartureBoard').addEventListener('click', e => {if(!board.open&&state.favorites.length){board.show('favorites');if(board.open)recordAppFeature('departures-board-open',e.isTrusted);}else board.show('favorites');});
  $('tabBoards').addEventListener('click', () => board.show());
  $('cityPreferences').addEventListener('click',event=>{const button=event.target.closest('[data-city-preference]');if(button)void chooseCityPreference(button.dataset.cityPreference);});
  $('settingsToggle').addEventListener('click',()=>{$('settings').showModal();void notifications?.refresh();});bindAppShare();bindPublicPlaces();
  $('toggleFilters').addEventListener('click',()=>{state.settings.filtersCollapsed=!state.settings.filtersCollapsed;saveSettings();configureFilters();});
  $('resetModes').addEventListener('click',()=>{state.settings.modes={...DEFAULTS.modes};saveSettings();configureUI();refreshNearby(true);void refreshDepartures();});
  $('favoriteSort').addEventListener('click',e=>{const button=e.target.closest('[data-favorite-sort]');if(!button||button.dataset.favoriteSort===state.settings.favoriteSort)return;favoriteMenus.close();state.settings.favoriteSort=button.dataset.favoriteSort==='distance'?'distance':'manual';saveSettings();render();void refreshDepartures(true);});
  const toggleMode=mode=>{
   const focused=document.activeElement?.closest?.('[data-mode]'),container=focused?.parentElement?.closest?.('#modeFilters,#filterSummary')?.id;
   state.settings.modes[mode]=state.settings.modes[mode]===false;saveSettings();configureUI();
   if(container)$(container).querySelector(`[data-mode="${mode}"]`)?.focus({preventScroll:true});
   refreshNearby(true);void refreshDepartures();
  };
  bindModeToggles($('modeFilters'),toggleMode);bindModeToggles($('filterSummary'),toggleMode);
  bindLocationDisclosure($('toggleLocation'),$('locationBody'),$('locationChevron'));
  let radiusWait;$('radius').addEventListener('input',e=>{state.settings.radius=Number(e.target.value);$('radiusValue').textContent=e.target.value+' m';clearTimeout(radiusWait);radiusWait=setTimeout(()=>{saveSettings();configureFilters();refreshNearby(true);void refreshDepartures(true);},350);});
  $('speed').addEventListener('input',e=>{state.settings.speed=Number(e.target.value);$('speedValue').textContent=state.settings.speed.toFixed(1).replace('.',',')+' km/h';saveSettings();render();});
  $('buffer').addEventListener('input',e=>{state.settings.buffer=Number(e.target.value);$('bufferValue').textContent=e.target.value+' Min.';saveSettings();render();});
  $('apiBase').addEventListener('change',e=>{state.settings.proxyBase=e.target.value.trim().replace(/\/$/,'');state.liveSource='auto';saveSettings();});
  $('routingConsent').addEventListener('change',e=>{state.settings.enableRouting=e.target.checked;saveSettings();if(e.target.checked){state.lastRouteAt=0;void walkingMatrix();}else{state.routes.clear();render();}});
  $('motionSaving').addEventListener('change',e=>{state.settings.motionBatterySaving=e.target.checked;saveSettings();locationControl.setBatterySaving(e.target.checked);});
  $('stationCardChoices').addEventListener('click',event=>{
   const button=event.target.closest('[data-station-cards]');if(!button)return;
   compactEnabled=button.dataset.stationCards==='compact';state.settings.compactStations=compactEnabled;saveSettings();
   const url=new URL(location.href);url.searchParams.delete('stationskarten');window.history.replaceState(window.history.state,'',url);
   compactView.leave();configureCompactChoice();render();
  });
  for(const dialog of document.querySelectorAll('dialog'))dialog.addEventListener('toggle',()=>compactView.sync());
  $('themeChoices').addEventListener('click',e=>{const button=e.target.closest('[data-theme-choice]');if(!button||button.dataset.themeChoice===state.settings.theme)return;state.settings.theme=button.dataset.themeChoice;saveSettings();themeControl.set(state.settings.theme);});
  mountJourneyDisplay($('journeyDisplayChoices'));
  $('departureDisplayChoices')?.addEventListener('click', event => {
   const button = event.target.closest('[data-departure-display-choice]');
   if (!button) return;
   state.settings.departureDisplay = applyDepartureDisplay(button.dataset.departureDisplayChoice);
   saveSettings();
  });
  $('nearbyFromGps').addEventListener('click',()=>{if(state.manual||!locationControl.enabled)requestLocation();});
  $('nearbyFromMap').addEventListener('click',openNearbyPin);
  $('applyNearbyPin').addEventListener('click',applyNearbyPin);
  $('closeNearbyPin').addEventListener('click',()=>$('nearbyPinDialog').close());
  $('nearbyPinDialog').addEventListener('close',onNearbyPinClose);
  $('locationMap').addEventListener('click',openLocationMap);const stationMapClick=e=>{
   const button=e.target.closest('button');if(!button)return;
   if(button.dataset.mapLines){const stop=findStop(button.dataset.mapLines);if(stop)openFavoritePicker(stop.id);return;}
   if(button.dataset.mapFavorite){
    const stop=findStop(button.dataset.mapFavorite),result=addStationFavorite(state.favorites,stop);
    if(result.added){state.favorites=result.favorites;if(saveFavorites())recordAppFeature('favorite-add',e.isTrusted);render();}
    syncMapFavorites();$('positionMapFeedback').textContent=stop?`${stop.name} ist als Haltestelle gespeichert.`:'';return;
   }
   const id=button.dataset.mapStation,stop=id&&findStop(id);if(!stop)return;$('locationMapDialog').close();void openRoute(stop);recordAppFeature('nearby-stop-open',e.isTrusted);
  };$('positionMapHolder').addEventListener('click',stationMapClick);$('positionMapStations').addEventListener('click',stationMapClick);$('recenterLocationMap').addEventListener('click',()=>void drawPositionMap());$('closeLocationMap').addEventListener('click',()=>$('locationMapDialog').close());$('locationMapDialog').addEventListener('close',()=>{state.positionMapGeneration++;state.positionMap?.remove();state.positionMap=null;});
  $('requestGps').addEventListener('click',requestLocation);$('activateLocation').addEventListener('click',requestLocation);
  $('chooseStop').addEventListener('click',()=>{const q=$('manualStop').value.trim().toLocaleLowerCase('de-AT');const stop=activeStops().find(s=>s.name.toLocaleLowerCase('de-AT')===q)||activeStops().find(s=>s.name.toLocaleLowerCase('de-AT').includes(q));if(!q||!stop){alert('Haltestelle nicht im importierten Katalog gefunden.');return;}locationControl.stop();setPosition({lat:stop.lat,lon:stop.lon},true);$('settings').close();});
  $('stopsFile').addEventListener('change',async e=>{const f=e.target.files?.[0];if(!f)return;try{const stops=enrichStops(parseWlStopsCsv(await f.text()),state.bundledStops);if(!stops.length)throw Error('Keine gültigen Haltepunkte gefunden');state.stops=[...state.stops.filter(s=>s.provider!=='wl'),...stops];await datasetPut('wl',stops).catch(()=>localStorage.setItem(keys.stops,JSON.stringify(stops)));state.stopsUnavailable=false;refreshNearby(true);render();alert(`${stops.length} Haltestellen importiert.`);}catch(err){alert(err.message);}});
  $('railFile').addEventListener('change',async e=>{const f=e.target.files?.[0];if(!f)return;try{const data=JSON.parse(await f.text());if(!Array.isArray(data.stops)||!Array.isArray(data.departures))throw Error('Ungültige ÖBB-Fahrplandatei');state.rail=data;state.stops=[...state.stops.filter(s=>s.provider!=='rail'),...data.stops];await datasetPut('rail',data).catch(()=>{throw Error('Fahrplan ist zu groß für lokale Speicherung. Bitte die vorbereitete rail.json statisch ausliefern.');});refreshNearby(true);void refreshDepartures(true);alert(`${data.stops.length} Bahnstationen / ${data.departures.length} Fahrplanabfahrten geladen.`);}catch(err){alert(err.message);}});
  $('exportFav').addEventListener('click',()=>{const journeys=transferableJourneys(retrieve('foama.journeyFavorites.v1',[]));saveFile(jsonExportName('favoriten'),JSON.stringify({format:journeys.length?'foama-favorites-v2':'foama-favorites-v1',favorites:state.favorites,...(journeys.length?{journeys}:{})},null,2));});
  $('importFav').addEventListener('change',async e=>{try{const f=e.target.files?.[0];if(!f)return;if(f.size>512*1024)throw Error('Favoriten-Datei zu groß.');const value=JSON.parse(await f.text());if(value?.format==='foama-favorites-v2'){const old=localStorage.getItem('foama.journeyFavorites.v1'),merged=mergeTransferBundle({favorites:state.favorites,journeys:retrieve('foama.journeyFavorites.v1',[])},value);try{localStorage.setItem('foama.journeyFavorites.v1',JSON.stringify(merged.journeys));localStorage.setItem(keys.favorites,JSON.stringify(merged.favorites));}catch(error){if(old===null)localStorage.removeItem('foama.journeyFavorites.v1');else localStorage.setItem('foama.journeyFavorites.v1',old);throw error;}state.favorites=merged.favorites;window.dispatchEvent(new Event('foama-device-change'));render();alert(`${merged.added} Stationsfavoriten und ${merged.addedJourneys} Routen hinzugefügt, ${merged.updatedJourneys} aktualisiert.`);}else{const fs=validateFavorites(value);state.favorites=dedupeFavorites([...state.favorites,...fs]);saveFavorites();render();alert(`${fs.length} Favoriten verarbeitet.`);}}catch(err){alert(err.message);}});
  $('routeDialog').addEventListener('close',()=>{if(!$('routeDialog').open)closeWalkingMap();});$('closeRoute').addEventListener('click',()=>$('routeDialog').close());$('closeFavoriteDialog').addEventListener('click',()=>$('favoriteDialog').close());$('favoriteDialog').addEventListener('close',()=>{render();void refreshDepartures(true);});$('closeTransfer').addEventListener('click',()=>$('transferDialog').close());
  $('content').addEventListener('click',e=>{
    const boardLink=e.target.closest('[data-rail-board], [data-local-board], [data-coach-board]');
    if(boardLink&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){
     const {railBoard,localBoard,coachBoard}=boardLink.dataset;
     e.preventDefault();if(!board.open){board.show(railBoard?'rail':coachBoard?'coach':'local',{station:railBoard||coachBoard||localBoard});if(board.open)recordAppFeature('departures-board-open',e.isTrusted);}return;
    }
    const b=e.target.closest('button');if(!b)return;const x=b.dataset;
    if(x.railPage){nearbyRail.movePage(x.railStation,Number(x.railPage));return;}
    if(x.connectionStop){state.connectionOpener=b;connectionNavigation.open({stopId:x.connectionStop,route:x.connectionRoute,towards:x.connectionTowards,mode:x.connectionMode});if(state.focusedConnection)recordAppFeature(state.settings.view==='fav'?'favorite-open':'nearby-stop-open',e.isTrusted);return;}
    if(x.toggle){if(state.expanded.has(x.toggle))state.expanded.delete(x.toggle);else{state.expanded.add(x.toggle);recordAppFeature(state.settings.view==='fav'?'favorite-open':'nearby-stop-open',e.isTrusted);}render();void refreshDepartures(true);return;}
    if(x.stopFav){const stop=findStop(x.stopFav);if(stop)toggleFav({stopId:stop.id,stopName:stop.name,route:'',towards:''},e.isTrusted);return;}
    if(x.favoriteLine){
      const stop=findStop(x.favoriteLine)||findFavoriteStop(x.favoriteLine);
      if(stop)toggleFav({stopId:stop.id,stopName:stop.name,route:x.route,towards:x.towards,
        ...(stop.city?{city:stop.city}:{}),...(isIntercityFavoriteStop(stop)&&x.mode?{mode:x.mode}:{})},e.isTrusted);
      return;
    }
    if(x.routeMap){const stop=findStop(x.routeMap)||findFavoriteStop(x.routeMap);if(stop){openRoute(stop);recordAppFeature(state.settings.view==='fav'?'favorite-open':'nearby-stop-open',e.isTrusted);}return;}
    if(x.removeFav!==undefined){const index=state.favorites.findIndex(f=>favoriteKey(f)===x.removeFav);favoriteMenus.close();if(index>=0){state.favorites.splice(index,1);saveFavorites();render();}return;}
    if(x.removeFavStation!==undefined){favoriteMenus.close();state.favorites=removeFavoriteStation(state.favorites,x.removeFavStation,favoriteStationCatalog().representative);saveFavorites();render();return;}
    if(x.moveFavStation!==undefined){
      const key='station:'+x.moveFavStation;favoriteMenus.close();if(state.settings.favoriteSort==='distance')return;
      const catalogue=favoriteStationCatalog(),belongs=f=>stopCity(catalogue.byId.get(f.stopId)||f)===state.cityProfile.id;
      const result=moveFavoriteStation(state.favorites.filter(belongs),x.moveFavStation,Number(x.delta),catalogue.representative);if(!result.moved)return;
      let moved=0;state.favorites=state.favorites.map(f=>belongs(f)?result.favorites[moved++]:f);saveFavorites();render();
      Array.from($('content').querySelectorAll('.favorite-menu')).find(menu=>menu.dataset.favoriteMenu===key)?.querySelector('summary')?.focus({preventScroll:true});
      void refreshDepartures(true);return;
    }
    if(x.addFav!==undefined)openFavoritePicker();if(x.openSettings!==undefined)$('settings').showModal();});
  for(const dialog of document.querySelectorAll('dialog:not(#departureBoard)'))dialog.addEventListener('close',()=>void refreshDepartures());
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopActive();else{startActive();if($('nearbyPinDialog').open)void drawNearbyPinMap();if($('routeDialog').open&&state.routeStop)openRoute(state.routeStop);}});window.addEventListener('pagehide',stopActive);
}
async function prepareTransfer(){if(location.hash.includes('session='))location.replace('./transfer.html'+location.hash);}
async function init(){
 if(!journeyStationFrame)mountDeviceSync($('deviceSyncPanel'),{onApply(next){state.favorites=next.favorites;board.reloadCustom();render();}});
  const url=new URL(location.href);
  const settingsRequested=url.searchParams.has('settings')||url.searchParams.has('debugging');
  if(settingsRequested&&!journeySettingsFrame){
    url.searchParams.delete('settings');
    url.searchParams.delete('debugging');
    if(url.searchParams.get('returnTo')==='journey')url.searchParams.delete('returnTo');
    window.history.replaceState(window.history.state,'',url);
  }
  try{const config=await fetchJson('./config.json?v=0.18.25');state.config={...state.config,...config};}catch{}
  configureUI();
  bindEvents();
  if(!journeyStationFrame)appUpdates.start();
  if(journeySettingsFrame){
    document.documentElement.dataset.journeySettings='true';
    const dialog=$('settings');
    for(const link of dialog.querySelectorAll('a[href]:not([target]):not([download])'))link.target='_top';
    dialog.addEventListener('close',()=>window.parent.postMessage('foama-journey-settings-close',url.origin));
    dialog.showModal();
    window.parent.postMessage('foama-journey-settings-ready',url.origin);
  }else if(settingsRequested&&performance.getEntriesByType('navigation')[0]?.type!=='reload'){
    $('settings').showModal();
  }

  const favoriteCatalogueReady=ensureFavoriteCatalogue().catch(()=>{});
  try{const baked=await fetchJson('./data/stops.json?v=0.12.18');state.stops=Array.isArray(baked.stops)?baked.stops:[];state.bundledStops=state.stops;}catch{}
  const storedStops=(await datasetGet('wl'))||retrieve(keys.stops,[]);if(storedStops.length)state.stops=[...state.stops.filter(s=>s.provider!=='wl'),...enrichStops(storedStops,state.bundledStops)];
  try{state.rail=(await datasetGet('rail'))||retrieve(keys.rail,null)||await fetchJson('./data/rail.json');if(state.rail?.stops)state.stops.push(...state.rail.stops);}catch{}
  await Promise.all([ensureCityStops(state.cityProfile.id).catch(()=>{}),favoriteCatalogueReady]);renderCity();
  if(journeyStationFrame){
   const stop=findStop(journeyStationFrame.stopId);
   if(stop)state.expanded.add(stop.id);
   $('overviewMain').setAttribute('aria-label','Alle Abfahrten');
   state.stationFrameReady=true;
   if(stop&&journeyStationFrame.connection){
    showConnection(journeyStationFrame.connection);
    if(journeyStationFrame.vehicles&&state.vehicleStrip)state.vehicleStrip.element.open=true;
   }else render();
   startActive();
   return;
  }
  const example=compactExample&&findStop('wl:60201248');
  if(example){
   state.settings.view='near';setPosition({lat:example.lat,lon:example.lon},true);
   requestAnimationFrame(()=>$('content').querySelector('[data-station-id="wl:60201248"]')?.scrollIntoView({block:'start'}));
  }
  else if(cityControl.preference()!=='auto'&&!state.position)setPosition(state.cityProfile.center,true);
  state.stopsUnavailable=!state.stops.length;$('stopNames').innerHTML=activeStops().slice(0,9000).map(s=>`<option value="${escape(s.name)}"></option>`).join('');
  // Request a prepared WL index from the proxy only if the static bundle contains none.
  if(state.stopsUnavailable&&(!state.config.staticOnly||state.settings.proxyBase||state.config.apiBase)){try{const api=state.settings.proxyBase||state.config.apiBase||(location.origin!=='null'?location.origin:'');if(!api)throw Error('Kein Index-Backend konfiguriert');const index=await fetchJson(`${api}/api/stops-index`,10_000);if(index.stops?.length){state.stops=index.stops;state.stopsUnavailable=false;$('stopNames').innerHTML=state.stops.map(s=>`<option value="${escape(s.name)}"></option>`).join('');}}catch{}}
  void fetchJson('./data/station-addresses.json?v=0.12.18').then(data=>{state.stationAddresses=data;renderStationAddress();}).catch(()=>{});
  void fetchJson('./data/streets.json?v=0.12.18').then(data=>{state.addressLookup=createAddressLookup(data);renderLocation();renderStationAddress();}).catch(()=>{state.addressLookup=()=>null;renderStationAddress();});
  for(const stop of state.stops.filter(s=>s.provider==='rail')){const departures=(state.rail?.departures||[]).filter(d=>(stop.platformIds||[stop.id.slice(5)]).includes(d.stop));stop.lines=[...new Map(departures.map(d=>[(d.mode||'regional')+'|'+d.route,{route:d.route,mode:d.mode||'regional'}])).values()];}
  if(!journeySettingsFrame){
    if(['#favoriten','#naehe'].includes(location.hash)){state.settings.view=location.hash==='#favoriten'?'fav':'near';saveSettings();}
    saveFavorites();
    const linkedConnection=connectionUrlTarget(location.search,state.stops);
    if(linkedConnection&&!window.history.state?.foamaConnection)connectionNavigation.open(linkedConnection,{replace:true});
    else connectionNavigation.sync();
    refreshNearby();
    await prepareTransfer();
    const boardLink=new URLSearchParams(location.search);
    if(boardLink.get('tafel')==='1'&&!document.querySelector('dialog[open]')&&!state.focusedConnection)board.show(boardLink.get('verkehr'),{station:boardLink.get('station')});
    if(usingDevicePosition()&&!state.focusedConnection&&!board.open)void locationControl.init();
    startActive();
    if(!compactExample&&window.top===window.self&&window.isSecureContext){
      const analytics=document.createElement('script');
      analytics.src='/usage/analytics.js';analytics.dataset.kind='pwa';analytics.referrerPolicy='no-referrer';
      document.head.append(analytics);
    }
    if(state.stopsUnavailable)msgStatus('Haltestellenkatalog fehlt · CSV importieren oder Serverdaten aktivieren',true);
  }
  notifications=createNotifications({getFavorites:()=>state.favorites,getStops:()=>state.stops,getJourneys:()=>retrieve('foama.journeyFavorites.v1',[])});
  if('serviceWorker'in navigator && location.protocol==='https:')navigator.serviceWorker.register('./sw.js').then(registration=>{appUpdates.setRegistration(registration);return notifications.init();}).catch(()=>notifications.init());
  else void notifications.init();
}
init().catch(err=>{msgStatus('Startfehler: '+err.message,true);debugging.record({kind:'app',outcome:'error',code:'unexpected'});console.error(err);});

window.addEventListener('storage',event=>{if(event.key===TRAFFIC_STORAGE_KEY){state.trafficCache=readTrafficCache();if(!document.hidden)render();}});
