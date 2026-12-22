import {journeyStationUrl} from './journey-station-link.mjs?v=0.18.25';
import {recordFeature} from './usage-features.mjs?v=0.18.25';
import {mountJourneyShare,takeLocationShare} from './journey-share.mjs?v=0.12.18';
import {monitorAllowedAt,claimMonitorAttempt,recordMonitorSource} from './monitor-timing.mjs?v=0.12.18';
import {CITY_PREFERENCE,cityPreference,stopCity,createCityController,recentDetectedCity,renderCityBrand,loadCityCatalogue} from './city-profiles.mjs?v=0.13.0';
import {regionalRequestStops,fetchRegionalBoards} from './regional-departures.mjs?v=0.13.0';
import {createTimetable,mergeTimetableDepartures} from './timetable.mjs?v=0.12.18';
import {mountOnwardSearch} from './journey-onward.mjs?v=0.12.18';
import {journeyFamily,journeyPathKey,journeyBranch,journeyTransfers} from './journey-variants.mjs?v=0.12.18';
import {mergeSettings,parseWlMonitors,countdownMinutes,availableDeparts} from './core.mjs?v=0.12.18';
import {applyDepartureDisplay,createThemeController} from './theme.mjs?v=0.12.18';
import {MODE_CHOICES,modeButtonMarkup,bindModeToggles} from './transport-controls.mjs?v=0.18.25';
import {createJourneyClient,createJourneyComparisonClient,viennaInput,viennaTime,formatJourneyDate,parseJourneyDate,parseJourneyClock,upcomingBoardings,focusedJourneyBoardings,journeyWarningTargets,journeyMonitorIds} from './journey-client.mjs?v=0.18.25';
import {rankedJourneyIndices,compareJourneyOptions,reverseJourneyEndpoints} from './journey-options.mjs?v=0.12.18';
import {mountJourneyPlaces} from './journey-places-ui.mjs?v=0.18.25';
import {journeyLineDepartures,uniqueJourneyPlaces} from './journey-planning.mjs?v=0.13.0';
import {sanitizeJourneyFavorites,saveJourneyFavorite,savedJourney} from './journey-favorites.mjs?v=0.18.25';
import {createFavoriteMenuController} from './favorite-menu.mjs?v=0.12.18';
import {createJourneyMap} from './journey-map.mjs?v=0.12.18';
import {currentMapPosition,publishMapPosition} from './map-position.mjs?v=0.12.18';
import {coordinate,inJourneyArea} from './journey-geometry.mjs?v=0.12.18';
import {journeyStationMarkup,journeyTrafficNotices,journeyNoticeMarkup} from './journey-station.mjs?v=0.12.18';
import {updateTrafficCache,readTrafficCache,saveTrafficCache,mergeTrafficCaches,TRAFFIC_STORAGE_KEY} from './traffic-info.mjs?v=0.12.18';
import {createStationVehiclePanel} from './vehicle-strip.mjs?v=0.12.18';
import {selectStopIds} from './station-catalog.mjs?v=0.12.18';
import {retainDepartures} from './departure-cache.mjs?v=0.12.18';
import {vehicleAccessibilityMarkup,departureCorrectionMarkup} from './departure-indicators.mjs?v=0.12.18';
import {jsonExportName} from './export-file.mjs?v=0.12.18';
import {bindAppShare} from './app-share.mjs?v=0.12.18';
import {mountAppMasthead} from './app-masthead.mjs?v=0.18.25';
import {journeyOverviewMarkup,journeyWalkHeading,journeyWalkPosition} from './journey-overview.mjs?v=0.18.25';
import {mountJourneyDisplay} from './journey-display.mjs?v=0.18.25';
import {journeyTimelineMarkup,updateJourneyTimelineNow} from './journey-timeline.mjs?v=0.18.25';
import {mountRecentDestinations} from './journey-recents.mjs?v=0.18.25';
import {journeyTripStopsDisclosure,mountJourneyTripStops} from './journey-trip-stops.mjs?v=0.18.25';

const $=id=>document.getElementById(id),escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const get=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
let sharedSettings=mergeSettings(get('foama.settings.v1',{}));
const settings={...sharedSettings,modes:{...sharedSettings.modes}};
const client=createJourneyComparisonClient(),placeClient=createJourneyClient(),walkClient=createJourneyClient();
let placesUI=null;
const timetable=createTimetable();let plannedDepartures=[],scheduleRequest=null,regionalRequest=null,regionalCycle=0,regionalRetry=0;
function displayDepartures(){return mergeTimetableDepartures(state.departures,plannedDepartures,state.stops);}
async function loadPlanned(stops){scheduleRequest?.abort();const controller=new AbortController(),revision=state.monitorRevision;scheduleRequest=controller;try{const rows=await timetable.load(stops,{signal:controller.signal});if(document.hidden||controller.signal.aborted||revision!==state.monitorRevision)return;plannedDepartures=rows;renderCurrent();}catch{}finally{if(scheduleRequest===controller)scheduleRequest=null;}}
const themeControl=createThemeController({preference:settings.theme});
applyDepartureDisplay(settings.departureDisplay);
bindAppShare();
mountAppMasthead(document.querySelector('.app-masthead'));
const state={stops:[],from:{kind:'current',name:'Dein Standort'},to:null,journeys:[],selected:null,departures:[],monitor:null,monitorTimer:null,renderTimer:null,error:'',lastAttempt:0,retryAt:0,revision:0,monitorRevision:0,busy:false,searchScroll:0,station:null,stationScroll:0,stationCycle:0,routeView:'list',overviewMode:'search',map:null,picker:null,pickerRevision:0,walk:null,focusedLeg:null,stationConnection:null,walkMaps:new Map(),renderedJourney:null,renderedWalk:null,renderedName:null,undoTimer:null,undoUntil:0,family:[],currentJourneyKey:null,variantIndex:0,familyFavoriteId:null};
const cityControl=createCityController({preference:cityPreference(get(CITY_PREFERENCE,'auto')),initialCity:recentDetectedCity(),onChange:profile=>{renderCityBrand(document,profile);void ensureJourneyCities([profile.id]);}});renderCityBrand(document,cityControl.current());
const journeyCityLoads=new Map();
state.trafficCache=readTrafficCache();state.openNotices=new Set();
async function ensureJourneyCities(cities){for(const city of [...new Set(cities)]){if(city==='wien'||state.stops.some(stop=>stop.city===city))continue;if(!journeyCityLoads.has(city))journeyCityLoads.set(city,loadCityCatalogue(city).catch(error=>{journeyCityLoads.delete(city);throw error;}));const rows=await journeyCityLoads.get(city),known=new Set(state.stops.map(stop=>stop.id));state.stops.push(...rows.filter(stop=>!known.has(stop.id)));}}
function journeyCities(journeys){return journeys.flatMap(journey=>[journey,...(journey.alternatives||[])]).flatMap(journey=>journey.legs||[]).flatMap(leg=>[leg.from,leg.to]).map(stopCity);}
const routeMenus=createFavoriteMenuController({root:$('journeyFavoriteList')});
state.preference=get('foama.journeyPreference.v1','fastest')==='transfers'?'transfers':'fastest';state.planContext=null;
state.favorites=sanitizeJourneyFavorites(get('foama.journeyFavorites.v1',[]));
const journeyDisplay=mountJourneyDisplay($('journeyDisplayChoices'),{onChange:showResults});
const recentDestinations=mountRecentDestinations({
 input:$('journeyTo'),panel:$('toRecent'),list:$('toRecentList'),clear:$('toRecentClear'),
 onChoose:point=>{cancelSearch();invalidateResults();selectPoint('to',point);},
});
let timelineClock=null;
const clock=value=>new Date(value).toLocaleTimeString('de-AT',{timeZone:'Europe/Vienna',hour:'2-digit',minute:'2-digit'});
const date=value=>new Date(value).toLocaleDateString('de-AT',{timeZone:'Europe/Vienna',day:'2-digit',month:'2-digit'});
const minutes=value=>Math.max(0,Math.ceil(value/60));
const tripStops=mountJourneyTripStops([$('journeySteps'),$('journeyStationTrip')],{
 getLeg:index=>state.selected?.legs[index],createClient:createJourneyClient,stationName,clock,escape
});
const badge=leg=>`<span class="route-pill ${escape(leg.mode)}" data-route="${escape(leg.route)}">${escape(leg.route)}</span>`;
const rides=journey=>journey.legs.filter(leg=>leg.mode!=='walk');
const onwardSearch=mountOnwardSearch({dialog:$('journeyOnward'),client:createJourneyClient(),stationName,escape,badge,clock,date,minutes});
const summary=journey=>`${journey.transfers?journey.transfers+' Umstieg'+(journey.transfers===1?'':'e'):'Direkt'} · ${minutes(journey.walkSeconds)} Min. zu Fuß`;
const top=(id='journeyTitle')=>requestAnimationFrame(()=>{window.scrollTo({top:0,behavior:'instant'});$(id)?.focus({preventScroll:true});});
if('scrollRestoration'in history)history.scrollRestoration='manual';
function status(message){$('journeyStatus').textContent=message;}
function busy(value){state.busy=value;$('journeySubmit').disabled=value;$('journeySubmit').textContent=value?'Verbindung wird gesucht …':'Verbindungen suchen →';}
function cancelSearch(){state.revision++;client.abort();placeClient.abort();walkClient.abort();if(state.busy){busy(false);status('Suche angehalten. Bei Bedarf erneut suchen.');}}
function invalidateResults(){
 state.journeys=[];state.planContext=null;
 $('journeyDisplayChoices').hidden=true;
 $('journeyResultList').replaceChildren();
}
function setOverviewMode(mode){cancelSearch();state.overviewMode=mode;$('journeyForm').hidden=mode==='saved';$('journeyFavorites').hidden=mode!=='saved';$('journeyModeSearch').setAttribute('aria-pressed',String(mode==='search'));$('journeyModeSaved').setAttribute('aria-pressed',String(mode==='saved'));$('journeyResults').hidden=mode==='saved';recentDestinations.close();updateTimelineClock();status('');state.share?.visibility();}
function pointControls(){
 for(const kind of ['from','to']){
  const point=state[kind],key=kind==='from'?'From':'To',input=$('journey'+key),context=$('journey'+key+'Context');
  $(kind+'Address').disabled=!!point;
  const label=placesUI?.describeParts?.(point)||{name:point?.name||'',detail:point?.detail||''};
  if(point)input.value=label.name;
  input.title=point?[label.name,label.detail].filter(Boolean).join(' · '):'';
  context.textContent=point?label.detail:'';context.hidden=!context.textContent;
 }
 const current=state.from?.kind==='current';$('journeyGps').setAttribute('aria-pressed',String(current));$('journeyGpsHint').hidden=!current;
 $('journeyGpsHint').textContent=state.from?.fixedAt?'Standort als Start gesetzt. „Verbindungen suchen“ startet die Planung.':'GPS wird beim Tippen auf „Verbindungen suchen“ ermittelt.';
 const swap=$('journeySwap');
 swap.disabled=!(state.from&&state.to);
 swap.title=swap.disabled?'Start und Ziel auswählen':'Start und Ziel tauschen';
}
function selectPoint(kind,point){
 if(kind==='to')recentDestinations.close();
 state[kind]={name:point.name,kind:point.kind==='current'?'current':'point',...(coordinate(point)||{}),...(point.kind!=='current'&&typeof point.detail==='string'&&point.detail.trim()?{detail:point.detail.trim().slice(0,160)}:{}),...(point.fixedAt?{fixedAt:point.fixedAt}:{}),...(point.placeId?{placeId:point.placeId}:{})};
 const input=$('journey'+(kind==='from'?'From':'To'));input.value=point.name;input.dataset.chosen='true';$(kind+'Choices').replaceChildren();$('journeyGps').setAttribute('aria-pressed',String(state.from?.kind==='current'));pointControls();state.share?.pointChanged(kind,state[kind]);status('');
}
function localChoices(kind){
 cancelSearch();invalidateResults();state[kind]=null;const input=$('journey'+(kind==='from'?'From':'To'));delete input.dataset.chosen;pointControls();state.share?.pointChanged(kind,null);
 const query=input.value.trim().toLocaleLowerCase('de-AT'),rows=query.length<2?[]:state.stops.filter(stop=>stop.name.toLocaleLowerCase('de-AT').includes(query)).sort((a,b)=>Number(stopCity(b)===cityControl.current().id)-Number(stopCity(a)===cityControl.current().id)).slice(0,5);
 choices(kind,rows,'Haltestelle');
}
function choices(kind,rows,label,afterChoice=null){
 const box=$(kind+'Choices');box.replaceChildren();
 for(const row of rows){const button=document.createElement('button');button.type='button';button.append(document.createTextNode(row.name));const small=document.createElement('small');small.textContent=[row.kind==='address'?'Adresse':row.kind==='stop'?'Haltestelle':label,row.detail].filter(Boolean).join(' · ');button.append(small);button.addEventListener('click',()=>{selectPoint(kind,row);afterChoice?.();});box.append(button);}
 const query=$('journey'+(kind==='from'?'From':'To')).value.trim();
 if(label==='Haltestelle'&&query.length>=3){
  const button=document.createElement('button');
  button.type='button';
  button.className='journey-address-choice';
  const link=kind==='to'&&/(?:https?:\/\/|geo:)/i.test(query);
  button.textContent=link?'Kartenlink als Ziel öffnen':'Adresse oder Ort „'+query.slice(0,160)+'“ suchen';
  button.addEventListener('click',()=>void address(kind));
  box.append(button);
 }
}
async function lookupPlace(kind,{automatic=false,revision=state.revision}={}){
 const input=$('journey'+(kind==='from'?'From':'To')),text=input.value.trim();if(text.length<3)throw Error('Bitte eine Adresse, einen Ort oder eine Haltestelle eingeben.');
 // Android keyboards can insert a copied link as ordinary input, without a paste event.
 if(kind==='to'&&/(?:https?:\/\/|geo:)/i.test(text)){
  openDestination({text});
  return false;
 }
 if(text.length>160)throw Error('Bitte nur die Adresse, den Stationsnamen oder den Kartenlink eingeben.');
 const exact=state.stops.filter(stop=>stop.name.toLocaleLowerCase('de-AT')===text.toLocaleLowerCase('de-AT'));if(automatic&&exact.length===1){selectPoint(kind,exact[0]);return true;}
 status((kind==='from'?'Start':'Ziel')+' wird gesucht …');const {places}=await placeClient.places(text);if(document.hidden||revision!==state.revision)throw new DOMException('Suche beendet','AbortError');
 const unique=uniqueJourneyPlaces(places);
 if(automatic&&unique.length===1){selectPoint(kind,unique[0]);return true;}
 choices(kind,unique,'Ort',automatic?()=>{if(!document.hidden&&revision===state.revision)void search();}:null);status(unique.length?'Bitte '+(kind==='from'?'den Start':'das Ziel')+' aus den gefundenen Orten auswählen.':'Keine passende Adresse gefunden. Bitte Straße, Hausnummer und Stadt angeben.');
 input.scrollIntoView({block:'center',behavior:'smooth'});return false;
}
async function address(kind){cancelSearch();invalidateResults();const revision=state.revision;try{await lookupPlace(kind,{revision});}catch(error){if(revision===state.revision)status(error.name==='AbortError'?'Ortssuche angehalten.':error.message);}}
function getLocation(revision=state.revision){
 return new Promise((resolve,reject)=>{if(!navigator.geolocation){reject(Error('Standort nicht verfügbar. Bitte eine Adresse oder eine Station wählen.'));return;}
  navigator.geolocation.getCurrentPosition(fix=>{if(document.hidden||revision!==state.revision){reject(new DOMException('Standortsuche beendet','AbortError'));return;}if(Date.now()-fix.timestamp>90000||fix.coords.accuracy>150){reject(Error('Standort zu alt oder ungenau. Bitte eine Adresse wählen oder erneut versuchen.'));return;}publishMapPosition({lat:fix.coords.latitude,lon:fix.coords.longitude,accuracy:fix.coords.accuracy,timestamp:fix.timestamp});cityControl.observe({lat:fix.coords.latitude,lon:fix.coords.longitude,accuracy:fix.coords.accuracy,timestamp:fix.timestamp},{visible:!document.hidden});try{sessionStorage.setItem('foama.detectedCity.v1',JSON.stringify({city:cityControl.automatic().id,at:Date.now()}));}catch{}resolve({kind:'current',name:'Dein Standort',lat:fix.coords.latitude,lon:fix.coords.longitude,fixedAt:fix.timestamp});},()=>reject(Error('Standort nicht verfügbar. Du kannst direkt eine Adresse oder eine Station eingeben.')),{enableHighAccuracy:true,timeout:15000,maximumAge:30000});
 });
}
async function useGps(){cancelSearch();invalidateResults();selectPoint('from',{kind:'current',name:'Dein Standort'});const revision=state.revision;status('Standort wird ermittelt …');try{selectPoint('from',await getLocation(revision));status(state.to?'Standort ist als Start gesetzt. Jetzt „Verbindungen suchen“ tippen.':'Standort ist als Start gesetzt. Ziel wählen und „Verbindungen suchen“ tippen.');$('journeySubmit').scrollIntoView({block:'nearest',behavior:'smooth'});}catch(error){if(revision===state.revision)status(error.name==='AbortError'?'Standortsuche angehalten.':error.message);}}

function renderFavorites(){
 routeMenus.close();
 $('journeyFavoriteCount').textContent=String(state.favorites.length);$('journeyFavoriteEmpty').hidden=!!state.favorites.length;
 $('journeyFavoriteList').innerHTML=state.favorites.map(f=>{
  const id=escape(f.id);
  const endpoints=[f.from,f.to].map(place=>[place.name,place.detail].filter(Boolean).join(', ')).join(' → ');
  const duration=minutes(f.legs.reduce((seconds,leg)=>seconds+leg.durationSeconds,0));
  const path=journeyOverviewMarkup(f,{stationName,badge,escape,preview:true});
  const alternatives=f.alternatives?.length||0;
  return `<article class="journey-favorite">
    <button type="button" class="journey-favorite-open" data-route-favorite="${id}">
      <span class="journey-favorite-head">
        <strong>${escape(f.name)}</strong>
        <span class="journey-favorite-duration">${duration} Min.<small>Fahr- und Gehzeit</small></span>
      </span>
      ${f.name===endpoints?'':`<small class="journey-favorite-endpoints">${escape(endpoints)}</small>`}
      ${path}
      ${alternatives?`<small class="journey-favorite-alternatives">${alternatives} Alternative${alternatives===1?'':'n'}</small>`:''}
    </button>
    <details class="journey-favorite-menu favorite-menu" data-favorite-menu="${id}">
      <summary aria-label="${escape(f.name)} bearbeiten">⋯</summary>
      <div>
        <button type="button" data-route-reverse="${id}">Rückfahrt planen</button>
        <button type="button" data-route-rename="${id}">Umbenennen</button>
        <button type="button" data-route-remove="${id}">Entfernen</button>
      </div>
    </details>
  </article>`;
 }).join('');
}
function refreshSavedJourneys(){const next=sanitizeJourneyFavorites(get('foama.journeyFavorites.v1',[]));if(JSON.stringify(next)!==JSON.stringify(state.favorites)){state.favorites=next;renderFavorites();if(state.selected&&!state.station)showSteps();}}
function persistFavorites(){try{localStorage.setItem('foama.journeyFavorites.v1',JSON.stringify(state.favorites));renderFavorites();return true;}catch{state.favorites=sanitizeJourneyFavorites(get('foama.journeyFavorites.v1',[]));renderFavorites();status('Die Route konnte auf diesem Gerät nicht gespeichert werden.');return false;}}
function updateTimelineClock(){
 clearTimeout(timelineClock);
 timelineClock=null;
 if(document.hidden||$('journeyResults').hidden)return;
 if(updateJourneyTimelineNow($('journeyResultList'),clock))timelineClock=setTimeout(updateTimelineClock,15000);
}
function showResults(){
 const order=rankedJourneyIndices(state.journeys,{preference:state.preference,arriveBy:state.planContext?.arriveBy});
 $('journeyDisplayChoices').hidden=!order.length;
 const useTimeline=journeyDisplay.value==='timeline';
 const timeline=useTimeline?journeyTimelineMarkup(state.journeys,order,{escape,clock,date,summary,referenceTime:state.planContext?.referenceTime}):'';
 const fallback=useTimeline&&order.length&&!timeline?'<p class="fineprint">Für diese Verbindungen fehlen Zeitangaben für die Zeitachse.</p>':'';
 $('journeyResultList').innerHTML=comparisonMarkup()+(timeline||fallback+order.map(index=>{
  const journey=state.journeys[index];
  const path=journeyOverviewMarkup(journey,{stationName,badge,escape,preview:true});
  const firstDay=date(journey.startTime),lastDay=date(journey.endTime);
  const quality=rides(journey).some(leg=>leg.quality==='live')?'Mit Echtzeitangaben':'Fahrplan';
  return `<button type="button" class="journey-result" data-journey="${index}">
    <span class="journey-result-head"><strong>${escape(clock(journey.startTime))} → ${escape(clock(journey.endTime))}</strong><span>${minutes(journey.durationSeconds)} Min.</span></span>
    ${path}
    <span class="journey-result-details">${escape(summary(journey))}</span>
    <small>${escape(firstDay)}${firstDay!==lastDay?' → '+escape(lastDay):''} · ${quality} · Reise ansehen →</small>
  </button>`;
 }).join(''));
 updateTimelineClock();
}
function stationName(place){return state.stops.find(stop=>stop.id===place?.stopId)?.name||place?.name||'';}
function renderRouteOverview(){
 if(!state.selected)return;const from=state.from||state.openedFavorite?.from,to=state.to||state.openedFavorite?.to;
 for(const [key,point] of [['From',from],['To',to]]){
  const label=placesUI?.describeParts?.(point)||{name:point?.name||'',detail:point?.detail||''};
  $('journeyRoute'+key).textContent=label.name;
  const detail=$('journeyRoute'+key+'Detail');detail.textContent=label.detail;detail.hidden=!label.detail;
 }
 const favorite=state.favorites.find(f=>f.id===state.selected.favoriteId)||state.openedFavorite;
 const automatic=favorite&&favorite.from.name+' → '+favorite.to.name;
 $('journeyRouteTitle').textContent=favorite?.name&&favorite.name!==automatic&&favorite.name!==automatic.slice(0,160)?favorite.name:'Deine Reise';
 $('journeySummary').innerHTML=journeyOverviewMarkup(state.selected,{stationName,badge,escape,date,minutes});
}
function comparisonMarkup(){
 if(!state.planContext||!state.journeys.length)return '';
 const comparison=compareJourneyOptions(state.journeys,state.planContext);if(!comparison)return '';
 const cards=[['fastest','Schnellste Route',comparison.fastest],['transfers','Wenig Umstiege',comparison.fewest]].map(([choice,label,index])=>{
  const journey=state.journeys[index],pressed=state.preference===choice;
  return `<button type="button" class="journey-comparison-choice" data-journey-choice="${choice}" aria-pressed="${pressed}"><strong>${label}</strong><span>${escape(clock(journey.startTime))} → ${escape(clock(journey.endTime))}</span><small>${minutes(journey.durationSeconds)} Min. · ${journey.transfers===0?'Direkt':journey.transfers+' Umstieg'+(journey.transfers===1?'':'e')}</small></button>`;
 }).join('');
 const difference=comparison.same?'Schnellste Route hat bereits die wenigsten Umstiege.':comparison.fewerTransfers===0?'Beide Optionen haben gleich viele Umstiege.':`${comparison.fewerTransfers} Umstieg${comparison.fewerTransfers===1?'':'e'} weniger · ${comparison.minutes?comparison.minutes+' Min. '+(comparison.arriveBy?'früher los':'später am Ziel'):'gleiche '+(comparison.arriveBy?'Abfahrtszeit':'Ankunftszeit')}`;
 return `<section class="journey-comparison" aria-label="Routen vergleichen"><div class="journey-comparison-choices">${cards}</div><p class="fineprint">${difference}${state.planContext.comparisonComplete?'':' Vergleich unvollständig; angezeigt werden die verfügbaren Verbindungen.'}</p></section>`;
}
function setJourneyPreference(value){
 if(!['fastest','transfers'].includes(value))return;state.preference=value;try{localStorage.setItem('foama.journeyPreference.v1',JSON.stringify(value));}catch{}
 for(const button of document.querySelectorAll('[data-journey-preference]'))button.setAttribute('aria-pressed',String(button.dataset.journeyPreference===value));
 if(state.journeys.length)showResults();
}
async function reverseRoute(favorite=null,trustedAction=false){
 try{
  const source=favorite||state.openedFavorite||{from:state.from,to:state.to},reverse=reverseJourneyEndpoints(source.from,source.to);
  showJourney(null);setOverviewMode('search');invalidateResults();state.family=[];state.familyFavoriteId=null;state.currentJourneyKey=null;state.openedFavorite=null;setTime('now');selectPoint('from',reverse.from);
  if(reverse.to)selectPoint('to',reverse.to);else{state.to=null;$('journeyTo').value='';delete $('journeyTo').dataset.chosen;pointControls();}
  top();if(reverse.requiresDestination){status('Für die Rückfahrt bitte das Ziel wählen. Dein früherer GPS-Standort wurde nicht gespeichert.');$('journeyTo').focus({preventScroll:true});return;}
  await search({openFirst:true,trustedAction});
 }catch(error){status(error.message);}
}
function stopName(place,boardingIndex=null){
 if(!place?.stopId||!state.stops.some(stop=>stop.id===place.stopId))return escape(place?.name);
 const target=boardingIndex===null?`data-journey-station="${escape(place.stopId)}"`:`data-journey-leg="${boardingIndex}"`;
 return `<button class="journey-stop-link" type="button" ${target} aria-haspopup="dialog">${escape(stationName(place))}</button>`;
}
function focusLeg(index,opener,vehicles=false){
 const leg=state.selected?.legs[index];if(!leg)return;state.focusedLeg=index;
 if(leg.mode==='walk'){void toggleWalkMap(index);return;}
 if(!leg.from.stopId||!state.stops.some(stop=>stop.id===leg.from.stopId)){status('Für diesen Einstieg ist noch kein Abfahrtsmonitor zugeordnet.');return;}
 const connection=leg.route&&leg.towards?.trim()?{route:leg.route,mode:leg.mode,towards:leg.towards}:null;
 openSharedStation(leg.from.stopId,connection,opener,vehicles);
}
function liveMarkup(leg,index){
 const target={stopId:leg.from.stopId,route:leg.route,mode:leg.mode,towards:leg.towards},active=focusedJourneyBoardings(state.selected,state.focusedLeg).some(t=>t.stopId===target.stopId&&t.route===target.route&&t.towards===target.towards);
 if(!leg.from.stopId||!state.stops.some(stop=>stop.id===leg.from.stopId))return '<p class="fineprint">Für diese Station ist noch kein Abfahrtsmonitor zugeordnet.</p>';
 if(!active)return `<button type="button" class="small-btn" data-journey-leg="${index}">Aktuelle Abfahrten dieser Verbindung</button>`;
 const now=Date.now();
 const saved=state.selected.savedPath;
 const boardingTime=saved?now:Date.parse(leg.startTime);
 const earliest=Number.isFinite(boardingTime)?Math.max(now,boardingTime):now;
 const heading=earliest>now?'Abfahrten dieser Richtung ab '+clock(earliest):'Aktuelle Abfahrten dieser Richtung';
 const departures=journeyLineDepartures(target,displayDepartures(),state.stops,{earliest,now});
 const buttons=departures.map(departure=>{
  const time=clock(departure.actual);
  const quality=departure.quality==='live'?'LIVE':'Fahrplan';
  const remaining=saved?`in ${countdownMinutes(departure.actual,now)} Min.`:'';
  const label=`${departure.route} Richtung ${leg.towards}, Abfahrt um ${time}${remaining?', '+remaining:''}, ${quality}. Verbindungsdetails von ${leg.from.name} öffnen`;
  const countdown=remaining?`<br><small>${remaining}</small>`:'';
  return `<button type="button" class="journey-departure" data-journey-leg="${index}" aria-label="${escape(label)}">
   <strong>${escape(time)}</strong>
   <span>${quality}${vehicleAccessibilityMarkup(departure)}${countdown}${departureCorrectionMarkup(departure,{compact:true})}</span>
  </button>`;
 }).join('');
 const empty=state.error||(state.monitor?'Wird geladen …':'Keine aktuelle Abfahrt für diese Richtung bestätigt.');
 const note=saved?'':'<p class="fineprint">Die geplante Fahrt und der Anschluss können sich ändern.</p>';
 return `<div class="journey-live"><button type="button" class="journey-stop-link journey-departure-heading" data-journey-leg="${index}" aria-haspopup="dialog">${escape(heading)}</button><div class="journey-live-list">${buttons||escape(empty)}</div>${note}</div>`;
}
function variantChoices(){
 const choices=[];
 for(const [index,journey] of state.family.entries()){
  if(journey===state.selected)continue;
  const branch=journeyBranch(state.selected,journey);
  if(branch)choices.push({journey,index,branch});
 }
 return choices;
}
function variantRow({journey,index,branch},wholeRoute=false){
 const allRides=rides(journey),remaining=allRides.slice(branch.common),first=remaining[0];
 const changes=journey.transfers;
 const transfers=changes===0?'ohne Umstieg':changes+' Umstieg'+(changes===1?'':'e');
 const transfersLabel=branch.common&&!wholeRoute?'Gesamtweg: '+transfers:transfers;
 let title='Zu Fuß weiter';
 if(first){
  const interchanges=remaining.slice(1).filter(leg=>!leg.staySeated).map(leg=>stationName(leg.from));
  const differentBoarding=branch.slot==='origin'||(branch.anchor&&stationName(branch.anchor)!==stationName(first.from));
  if(differentBoarding)title='Ab '+stationName(first.from)+(interchanges.length?' über '+interchanges.join(' und '):'');
  else if(interchanges.length)title='Über '+interchanges.join(' und ');
  else title='Richtung '+(first.towards||stationName(first.to));
 }
 if(wholeRoute&&branch.anchor)title='Ab '+stationName(branch.anchor)+(first?' weiter mit '+first.route:' zu Fuß weiter');
 const lines=(wholeRoute?allRides:remaining).map(badge).join('<span aria-hidden="true">→</span>');
 const info=[transfersLabel];
 if(journey.savedPath)info.push('Gespeicherter Weg');
 else if(journey.startTime!==state.selected.startTime)info.push('Start '+clock(journey.startTime));
 const end=Date.parse(journey.endTime),baseEnd=Date.parse(state.selected.endTime);
 let arrival='';
 if(!journey.savedPath&&Number.isFinite(end)){
  const delta=Math.floor(end/60000)-Math.floor(baseEnd/60000);
  const difference=Number.isFinite(delta)?(delta===0?'gleiche Ankunft':Math.abs(delta)+' Min. '+(delta>0?'später':'früher')):'';
  arrival=`<span class="variant-arrival"><strong>Ankunft ${escape(clock(end))}</strong><small>${escape(difference)}</small></span>`;
 }
 return `<button type="button" class="journey-variant" data-journey-variant="${index}"><span class="variant-way"><strong>${escape(title)}</strong>${lines?'<span class="variant-lines">'+lines+'</span>':''}<small>${escape(info.join(' · '))}</small></span>${arrival}<span class="variant-next" aria-hidden="true">›</span></button>`;
}
function variantsMarkup(choices,slot,openSlots,transferIndex=null){
 const wholeRoute=slot==='origin';
 const here=wholeRoute?choices:choices.filter(choice=>choice.branch.slot===slot);
 const anchor=wholeRoute?null:here[0]?.branch.anchor||(transferIndex!==null?state.selected.legs[transferIndex].to:null);
 const station=anchor?stationName(anchor):'';
 const searchLabel=here.length?'Weitere Wege suchen':'Weiterfahrt ab '+station+' suchen';
 const search=transferIndex===null?'':`<button type="button" class="small-btn journey-onward-search" data-onward-leg="${transferIndex}" aria-haspopup="dialog" aria-label="${escape(here.length?'Weitere Wege ab '+station+' zum Ziel suchen':searchLabel)}">${escape(searchLabel)}</button>`;
 if(!here.length)return search;
 const label=here.length+(here.length===1?' Alternative':' Alternativen')+(wholeRoute?' für die ganze Route':' ab '+station);
 return `<details class="journey-variants" data-variant-slot="${slot}"${openSlots.has(slot)?' open':''}><summary><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 20V4m0 12c8 0 12-4 12-12m-4 4 4-4 3 4"/></svg><span>${escape(label)}</span><span class="variant-chevron" aria-hidden="true">⌄</span></summary><div class="variant-choices">${here.map(choice=>variantRow(choice,wholeRoute)).join('')}${search}</div></details>`;
}
function searchFromTransfer(index){
 const journey=state.selected;
 if(!journey||state.station||!journeyTransfers(journey).includes(index))return;
 const destination=state.to||state.openedFavorite?.to;
 if(!destination)return;
 const known=[journey.legs.slice(index+1)];
 for(const choice of variantChoices()){
  if(choice.branch.slot==='arrival-'+index)known.push(choice.journey.legs.slice(choice.branch.candidateLegIndex));
 }
 return onwardSearch.open({journey,index,destination,stops:state.stops,settings,known});
}
function showVariant(index,slot){
 const candidate=state.family[index];if(!candidate)return;
 const branch=journeyBranch(state.selected,candidate);
 showJourney(state.currentJourneyKey,{variantIndex:index,focusLegIndex:slot==='origin'?0:branch?.candidateLegIndex??null});
}
function showSteps(){
 const journey=state.selected;if(!journey||state.station)return;const cached=journey.savedPath,name=state.favorites.find(f=>f.id===journey.favoriteId)?.name||state.openedFavorite?.name||'Gespeicherte Route',saved=state.favorites.some(f=>f.id===journey.favoriteId);
 const noticeHost=$('journeyNotices'),noticeMarkup=journeyNoticeMarkup(journeyTrafficNotices(journey,state.stops,state.trafficCache),{escape,badge,key:'journey:'+journeyPathKey(journey),isOpen:key=>state.openNotices.has(key),hasError:!!state.error});
 if(noticeHost.noticeMarkup!==noticeMarkup){noticeHost.innerHTML=noticeMarkup;noticeHost.noticeMarkup=noticeMarkup;}
 $('journeySave').textContent=saved?'★':'☆';$('journeySave').setAttribute('aria-pressed',String(saved));$('journeySave').setAttribute('aria-label',saved?'Route aus Favoriten entfernen':'Route speichern');
 const currentStart=state.from?.kind==='current'||!state.from,walkAction=currentStart?'Standort & Gehweg aktualisieren':'Gehweg zum Einstieg aktualisieren';
 $('journeyWalkRefresh').hidden=!cached;$('journeyWalkRefreshLabel').textContent=currentStart?'Standort':'Fußweg';$('journeyWalkRefresh').setAttribute('aria-label',walkAction);$('journeyWalkRefresh').setAttribute('title',walkAction);
 if(state.renderedJourney===journey&&state.renderedWalk===state.walk&&state.renderedName===name){for(const slot of $('journeySteps').querySelectorAll('[data-live-leg]'))slot.innerHTML=liveMarkup(journey.legs[Number(slot.dataset.liveLeg)],Number(slot.dataset.liveLeg));return;}
 renderRouteOverview();
 const choices=variantChoices(),transfers=new Set(journeyTransfers(journey));
 const openSlots=new Set(state.renderedJourney===journey?Array.from($('journeySteps').querySelectorAll('details[data-variant-slot][open]'),item=>item.dataset.variantSlot):[]);
 clearWalkMaps();state.renderedJourney=journey;state.renderedWalk=state.walk;state.renderedName=name;
 const legs=journey.legs.map((original,index)=>{
  const leg={...original,from:{...original.from,name:index===0?(state.from?.name||original.from.name):original.from.name},to:{...original.to,name:index===journey.legs.length-1?(state.to?.name||original.to.name):original.to.name},...(cached&&index===0&&original.mode==='walk'&&state.walk?state.walk:{})};
  const wait=!cached&&index?Math.round((Date.parse(leg.startTime)-Date.parse(journey.legs[index-1].endTime))/60000):0;
  const isWalk=leg.mode==='walk',legTime=value=>cached?'':`<time>${escape(clock(value))}</time>`;
  const fromPlatform=leg.from.platform?`<span class="journey-platform">Bahnsteig ${escape(leg.from.platform)}</span>`:'',toPlatform=leg.to.platform?`<span class="journey-platform">Bahnsteig ${escape(leg.to.platform)}</span>`:'';
  const startMeta=legTime(leg.startTime)+fromPlatform;
  const position=journeyWalkPosition(index,journey.legs.length);
  const rideKind=journey.legs.slice(0,index).some(step=>step.mode!=='walk')?(leg.staySeated?'Im Fahrzeug bleiben':'Umstieg'):'Einstieg';
  const measure=Number.isFinite(leg.durationSeconds)?minutes(leg.durationSeconds)+' Min.':'';
  const heading=isWalk?`<h3><button type="button" class="journey-walk-toggle" data-walk-toggle="${index}" aria-expanded="false" aria-controls="journeyWalkPanel-${index}">${journeyWalkHeading(position,measure,leg.distanceMeters,escape)}<span class="journey-walk-chevron" aria-hidden="true">⌄</span></button></h3>`:`<div class="journey-leg-head"><div class="journey-detail-boarding"><span class="journey-schematic-kind">${rideKind}</span>${startMeta?`<span class="journey-leg-meta">${startMeta}</span>`:''}</div><h3 class="journey-leg-station journey-schematic-stop">${stopName(leg.from,index)}</h3><button type="button" class="journey-connection-heading" data-journey-leg="${index}"><span class="journey-detail-ride-line">${badge(leg)}${!cached&&measure?`<span class="journey-schematic-duration">${measure}</span>`:''}</span><span class="journey-schematic-direction">Richtung ${escape(leg.towards||leg.to.name)}</span></button></div>`;
  const vehicleAction=!isWalk&&['metro','tram','bus'].includes(leg.mode)&&state.stops.some(s=>s.id===leg.from.stopId&&s.provider==='wl')?`<button type="button" class="small-btn journey-vehicle-action" data-vehicle-leg="${index}">Fahrzeuge im Anflug →</button>`:'';
  const sameStation=!!leg.from.stopId&&leg.from.stopId===leg.to.stopId;
  const endMeta=legTime(leg.endTime)+toPlatform;
  const walkPoints=sameStation?`${stopName(leg.from)}${!cached||fromPlatform||toPlatform?`<span class="journey-platform-path">${startMeta||'<span>Start</span>'}<span aria-hidden="true">→</span>${endMeta||'<span>Ziel</span>'}</span>`:''}`:`<span class="journey-leg-point">${legTime(leg.startTime)}${stopName(leg.from)}${fromPlatform?`<span aria-hidden="true">·</span>${fromPlatform}`:''}</span><span class="journey-point-arrow" aria-hidden="true">→</span><span class="journey-leg-point">${legTime(leg.endTime)}${stopName(leg.to)}${toPlatform?`<span aria-hidden="true">·</span>${toPlatform}`:''}</span>`;
  const endpoints=`<p class="journey-arrival">${legTime(leg.endTime)}<span>${journey.legs.slice(index+1).some(step=>step.mode!=='walk')?'Ankunft:':'Ausstieg:'}</span>${stopName(leg.to)}${toPlatform?`<span aria-hidden="true">·</span>${toPlatform}`:''}</p>`;
  const walkNote=cached?(index===0&&state.walk?'Weg gerade berechnet · Gehzeit geschätzt · Bahnsteigweg zusätzlich':'Gespeicherter Fußweg · Schätzung'):'Berechneter Fußweg';
  const walkPanel=`<div id="journeyWalkPanel-${index}" class="journey-walk-panel" hidden><div class="journey-walk-points">${walkPoints}</div><p class="fineprint">${walkNote}</p><div id="journeyWalkMap-${index}" class="journey-walk-map" aria-label="Karte dieses Fußwegs"></div><p id="journeyWalkMapStatus-${index}" class="fineprint" role="status"></p></div>`;
  const rideNote=cached?'Gespeicherter Linienweg · aktuelle Fahrzeit offen':(leg.quality==='live'?'Echtzeit · Transitous':'Fahrplan · Transitous')+(leg.staySeated?' · Im Fahrzeug bleiben':'');
  const ridePanel=isWalk?'':`${endpoints}<p class="fineprint">${rideNote}</p>${journeyTripStopsDisclosure(original,index,{savedPath:cached})}<div class="journey-live-slot" data-live-leg="${index}">${liveMarkup(leg,index)}</div>${vehicleAction}`;
  return `${wait>0?`<p class="journey-wait">Wartezeit · ${wait} Min.</p>`:''}<article class="journey-leg${isWalk?' walk journey-schematic-walk':' journey-detail-ride'}">${heading}${isWalk?walkPanel:ridePanel}</article>${variantsMarkup(choices,'arrival-'+index,openSlots,transfers.has(index)?index:null)}`;

 }).join('');
 $('journeySteps').innerHTML=variantsMarkup(choices,'origin',openSlots)+legs;
}
function renderCurrent(){if(state.station){$('journeyStationDepartures').innerHTML=journeyStationMarkup(state.station,displayDepartures(),{escape,badge,error:state.station.provider==='transitous'?state.regionalError:state.error,connection:state.stationConnection,trafficCache:state.trafficCache,isNoticeOpen:key=>state.openNotices.has(key)});}else showSteps();}
async function loadRegional(stops){
 const selected=regionalRequestStops(stops,{cycle:regionalCycle});if(!selected.length||document.hidden||regionalRequest)return;
 let last=0;try{last=Number(localStorage.getItem('foama.regional.lastApiAttempt.v1')||0);}catch{}
 if(Date.now()<Math.max(last+30000,regionalRetry))return;
 const controller=new AbortController(),revision=state.monitorRevision;let timedOut=false;const timer=setTimeout(()=>{timedOut=true;controller.abort();},14000);regionalRequest=controller;
 try{localStorage.setItem('foama.regional.lastApiAttempt.v1',String(Date.now()));}catch{}
 try{const result=await fetchRegionalBoards(selected,{signal:controller.signal});if(controller.signal.aborted||document.hidden||revision!==state.monitorRevision)return;state.departures=retainDepartures(state.departures,result.departures,result.stations);state.regionalError=result.partial?'Einige Abfahrten sind noch nicht verfügbar.':'';regionalCycle++;regionalRetry=0;renderCurrent();}
 catch(error){if((timedOut||!controller.signal.aborted)&&!document.hidden&&revision===state.monitorRevision){state.regionalError=timedOut?'Regionale Abfahrtsabfrage dauert zu lange.':error.message;regionalRetry=Date.now()+60000;renderCurrent();}}
 finally{clearTimeout(timer);if(regionalRequest===controller)regionalRequest=null;}
}
function pauseMonitor(){state.monitorRevision++;scheduleRequest?.abort();regionalRequest?.abort();clearTimeout(state.monitorTimer);clearInterval(state.renderTimer);state.monitorTimer=state.renderTimer=null;state.monitor?.abort();state.monitor=null;}
async function monitor(){
 if(document.hidden||state.sharedStationOpen||(!state.selected&&!state.station)||state.monitor)return;
 const scheduleStops=state.station?[state.station]:focusedJourneyBoardings(state.selected,state.focusedLeg).map(target=>state.stops.find(stop=>stop.id===target.stopId)).filter(Boolean);void loadPlanned(scheduleStops);void loadRegional(scheduleStops);
 const primary=state.station?(state.stationConnection?journeyMonitorIds([{stopId:state.station.id,...state.stationConnection}],state.stops,state.departures):selectStopIds([state.station],null,24,state.stationCycle)):journeyMonitorIds(focusedJourneyBoardings(state.selected,state.focusedLeg),state.stops,state.departures);const warningIds=state.station?[]:journeyMonitorIds(journeyWarningTargets(state.selected),state.stops,state.departures);const ids=[...new Set([...primary,...(state.vehicleStrip?.ids()||[]),...warningIds])].slice(0,24);if(!ids.length){state.monitorTimer=setTimeout(monitor,30000);return;}
 const now=Date.now(),allowed=monitorAllowedAt(ids,{lastAttempt:state.lastAttempt,retryAt:Math.max(state.retryAt,state.vehicleStrip?.notBefore?.()||0)});
 if(now<allowed){state.vehicleStrip?.waiting?.(allowed-now);clearTimeout(state.monitorTimer);state.monitorTimer=setTimeout(monitor,allowed-now+100);return;}
 const controller=new AbortController(),revision=state.monitorRevision,timer=setTimeout(()=>controller.abort(),12000);state.monitor=controller;
 try{
  const claim=await claimMonitorAttempt(ids,{lastAttempt:state.lastAttempt,retryAt:Math.max(state.retryAt,state.vehicleStrip?.notBefore?.()||0)});if(controller.signal.aborted||revision!==state.monitorRevision||document.hidden)return;if(claim.wait){clearTimeout(timer);state.monitor=null;state.vehicleStrip?.waiting?.(claim.wait);state.monitorTimer=setTimeout(monitor,claim.wait+100);return;}state.lastAttempt=claim.at;state.vehicleStrip?.requesting?.(claim.at);
  const params=new URLSearchParams();ids.forEach(id=>params.append('stopId',id));const response=await fetch('./api/monitor?'+params,{signal:controller.signal,cache:'no-store',credentials:'omit'});
  if(!response.ok){state.retryAt=Date.now()+Math.max(30,Math.min(300,Number(response.headers.get('retry-after'))||60))*1000;throw Error('Abfahrten vorübergehend nicht verfügbar.');}
  const raw=await response.json();if(controller.signal.aborted||revision!==state.monitorRevision||document.hidden)return;
  const departures=parseWlMonitors(raw,new Date().toISOString()),trafficCache=saveTrafficCache(updateTrafficCache(mergeTrafficCaches(state.trafficCache,readTrafficCache()),raw,ids,Date.now()));
  recordMonitorSource(raw,ids);state.vehicleStrip?.ingest(raw,ids);state.departures=retainDepartures(state.departures,departures,ids);state.trafficCache=trafficCache;state.error='';state.retryAt=0;state.stationCycle++;
 }catch(error){if(revision===state.monitorRevision&&!document.hidden){state.retryAt=Math.max(state.retryAt,Date.now()+60000);state.error='Aktuelle Abfahrten vorübergehend nicht verfügbar.';state.vehicleStrip?.fail(state.error);}}
 finally{clearTimeout(timer);if(state.monitor===controller)state.monitor=null;}
 if(revision!==state.monitorRevision||document.hidden)return;renderCurrent();const remaining=monitorAllowedAt(ids,{lastAttempt:state.lastAttempt,retryAt:Math.max(state.retryAt,state.vehicleStrip?.notBefore?.()||0)})-Date.now();state.vehicleStrip?.waiting?.(Math.max(0,remaining));state.monitorTimer=setTimeout(monitor,Math.max(100,remaining+100));
}
function resumeMonitor(){pauseMonitor();if(document.hidden||state.sharedStationOpen||(!state.selected&&!state.station))return;state.trafficCache=mergeTrafficCaches(state.trafficCache,readTrafficCache());renderCurrent();void monitor();state.renderTimer=setInterval(renderCurrent,10000);}
function showJourney(index,{historyChange=true,variantIndex=0,focusLegIndex=null}={}){
 onwardSearch.close();
 state.vehicleStrip?.dispose();state.vehicleStrip=null;
 const keepBundle=state.currentJourneyKey===index?state.familyFavoriteId:null;
 pauseMonitor();cancelSearch();closePicker();clearWalkMaps();state.renderedJourney=null;state.focusedLeg=focusLegIndex;state.station=null;state.stationConnection=null;state.walk=null;$('journeyStation').hidden=true;$('journeyWalkRefresh').disabled=false;$('journeyWalkStatus').textContent='';
 const favorite=typeof index==='string'?state.favorites.find(f=>f.id===index):null,base=favorite?savedJourney(favorite):Number.isInteger(index)?state.journeys[index]:null;state.openedFavorite=favorite;
 state.family=base?(favorite?[base,...(favorite.alternatives||[]).map(option=>savedJourney({...favorite,legs:option.legs,alternatives:[]}))]:journeyFamily(state.journeys,base)):[];state.currentJourneyKey=index;state.variantIndex=state.family[variantIndex]?variantIndex:0;state.familyFavoriteId=favorite?.id||keepBundle||null;const journey=state.family[state.variantIndex];if(journey&&state.familyFavoriteId)journey.favoriteId=state.familyFavoriteId;
 if(favorite){invalidateResults();setTime('now');for(const kind of ['from','to'])selectPoint(kind,favorite[kind]);}
 if(journey){
  if(!state.selected)state.searchScroll=window.scrollY;
  state.selected=journey;
  $('journeyIntro').hidden=true;
  $('journeySearch').hidden=true;
  $('journeyResults').hidden=true;
  $('journeyDetail').hidden=false;
  updateTimelineClock();
  status('');
  showSteps();
  if(historyChange){
   const entry={foamaJourneyVariant:state.variantIndex,...(favorite?{foamaJourneyFavorite:favorite.id}:{foamaJourney:index})};
   history.pushState(entry,'','#reise');
  }
  setRouteView('list');
  state.share?.visibility();
  const target=focusLegIndex===null?null:$('journeySteps').querySelector(`[data-walk-toggle="${focusLegIndex}"],.journey-connection-heading[data-journey-leg="${focusLegIndex}"]`);
  if(target){target.focus({preventScroll:true});target.scrollIntoView({block:'center'});}else top('journeyDetail');
  resumeMonitor();}
 else{$('journeyIntro').hidden=false;state.selected=null;state.map?.destroy();state.map=null;$('journeySearch').hidden=false;$('journeyDetail').hidden=true;setOverviewMode(state.overviewMode);if(historyChange)history.replaceState(null,'',location.pathname);requestAnimationFrame(()=>window.scrollTo({top:state.searchScroll,behavior:'instant'}));}
}
const stationDialog=$('journeySharedStation'), stationHost=$('journeySharedStationHost');
let stationOpener=null;
function openSharedStation(id,connection=null,opener=null,vehicles=false){
 const stop=state.stops.find(s=>s.id===id),url=journeyStationUrl(stop,connection,vehicles);
 if(!url||stationDialog.open)return;
 onwardSearch.close();
 pauseMonitor();
 stationOpener=opener?{...opener.dataset,restoreClass:opener.className,label:opener.getAttribute('aria-label')}:null;
 const frame=document.createElement('iframe');
 frame.title='Abfahrten · '+stop.name;
 frame.src=url;
 stationHost.replaceChildren(frame);
 state.sharedStationOpen=true;
 stationDialog.showModal();
}
$('journeySharedStationBack').addEventListener('click',()=>stationDialog.close());
stationDialog.addEventListener('close',()=>{
 stationHost.replaceChildren();
 state.sharedStationOpen=false;
 const data=stationOpener;
 stationOpener=null;
 resumeMonitor();
 // The journey renderer may have replaced the initiating button meanwhile.
 if(data){
  const match=[...$('journeySteps').querySelectorAll('button')].find(button=>[
   'journeyStation','journeyLeg','vehicleLeg'
  ].some(key=>data[key]!==undefined&&button.dataset[key]===data[key])&&button.className===data.restoreClass&&button.getAttribute('aria-label')===data.label);
  match?.focus({preventScroll:true});
 }
});
function openStation(id,{historyChange=true,connection=null}={}){
 onwardSearch.close();
 state.vehicleStrip?.dispose();state.vehicleStrip=null;
 const stop=state.stops.find(s=>s.id===id);if(!stop)return;pauseMonitor();cancelSearch();clearWalkMaps();if(!state.station)state.stationScroll=window.scrollY;$('journeyIntro').hidden=true;state.station=stop;state.stationConnection=connection;state.error='';$('journeyStationAll').hidden=!connection;$('journeySearch').hidden=true;$('journeyResults').hidden=true;$('journeyDetail').hidden=true;$('journeyStation').hidden=false;
 const leg=state.selected?.legs[connection?.legIndex];
 $('journeyStationTrip').innerHTML=leg?.from.stopId===id&&leg.route===connection.route&&leg.mode===connection.mode&&leg.towards===connection.towards
  ?journeyTripStopsDisclosure(leg,connection.legIndex,{savedPath:state.selected.savedPath}):'';
 if(connection&&stop.provider==='wl'&&['metro','tram','bus'].includes(connection.mode)){const panel=createStationVehiclePanel({target:{stopId:id,...connection},onIdsChanged(){if(state.vehicleStrip===panel)resumeMonitor();}});state.vehicleStrip=panel;$('journeyStationVehicles').append(panel.element);}
 state.share?.visibility();if(historyChange)history.pushState({...history.state,foamaJourneyStation:id,foamaJourneyConnection:connection},'','#station');renderCurrent();top('journeyStationTitle');resumeMonitor();
}
function closeStation(){state.vehicleStrip?.dispose();state.vehicleStrip=null;pauseMonitor();state.station=null;state.stationConnection=null;$('journeyStation').hidden=true;if(state.selected){$('journeyDetail').hidden=false;showSteps();state.map?.invalidate();resumeMonitor();requestAnimationFrame(()=>window.scrollTo({top:state.stationScroll,behavior:'instant'}));}else showJourney(null,{historyChange:false});}
function journeyPublicPlaceStart(start=state.from){
 const point=coordinate(start);
 if(point&&start.kind!=='current')return {...point,name:stationName(start)||'Gewählter Routenstart',manual:true};
 const fix=currentMapPosition();
 return fix?{...fix,name:fix.accuracy<=150?'Dein Standort':'Dein ungefährer Standort'}:null;
}
async function setRouteView(view){
 state.routeView=view;
 $('journeyShowList').setAttribute('aria-pressed',String(view==='list'));
 $('journeyShowMap').setAttribute('aria-pressed',String(view==='map'));
 $('journeyRouteMapPanel').hidden=view!=='map';
 $('journeySteps').hidden=view!=='list';
 $('journeyWalkTools').hidden=view!=='list';
 if(view!=='map'||!state.selected)return;
 const selected=state.selected;
 const status=$('journeyMapStatus');
 status.textContent='Karte wird geladen …';
 try{
  if(!state.map){
   if(state.mapLoading)return;
   state.mapLoading=true;
   try{
    const isCurrent=()=>state.selected===selected&&state.routeView==='map'&&!state.station;
    const map=await createJourneyMap({
     holder:$('journeyRouteMap'),stops:state.stops,
     onStation:stop=>openSharedStation(stop.id),isCurrent
    });
    if(!isCurrent()){map.destroy();return;}
    state.map=map;
   }finally{state.mapLoading=false;}
  }
  if(state.selected!==selected||state.routeView!=='map')return;
  const {hasGeometry,schematic}=state.map.draw(selected,{fit:true});
  status.textContent=hasGeometry
   ? (schematic?'Gestrichelte Abschnitte sind schematisch zwischen bekannten Punkten dargestellt.':'Fahrtverlauf laut Transitous. Gespeicherte Wege können sich inzwischen geändert haben.')
   : 'Für diese gespeicherte Route fehlt ein Kartenverlauf. „Neu planen“ lädt die aktuelle Fahrtkarte.';
 }catch(error){if(state.routeView==='map')status.textContent=error.message;}
}
function clearWalkMaps(){
 for(const value of state.walkMaps.values())value.map?.destroy();state.walkMaps.clear();
 for(const button of $('journeySteps').querySelectorAll('[data-walk-toggle]')){button.setAttribute('aria-expanded','false');const panel=$('journeyWalkPanel-'+button.dataset.walkToggle);if(panel)panel.hidden=true;}
}
async function toggleWalkMap(index){
 const journey=state.selected,leg=journey?.legs[index],button=$('journeySteps').querySelector('[data-walk-toggle="'+index+'"]'),panel=$('journeyWalkPanel-'+index);
 if(!leg||leg.mode!=='walk'||!button||!panel)return;const opening=button.getAttribute('aria-expanded')!=='true';button.setAttribute('aria-expanded',String(opening));panel.hidden=!opening;
 if(!opening){state.walkMaps.get(index)?.map?.destroy();state.walkMaps.delete(index);return;}
 const current={map:null};state.walkMaps.set(index,current);const box=$('journeyWalkMapStatus-'+index);box.textContent='Fußwegkarte wird geladen …';
 try{const map=await createJourneyMap({holder:$('journeyWalkMap-'+index),stops:state.stops,publicPlaceSettings:settings,getPublicPlaceStart:()=>journeyPublicPlaceStart(index===0?state.from:leg.from),onStation:stop=>openSharedStation(stop.id),isCurrent:()=>state.selected===journey&&state.walkMaps.get(index)===current&&button.getAttribute('aria-expanded')==='true'&&!document.hidden});
 if(state.walkMaps.get(index)!==current){map.destroy();return;}current.map=map;const result=map.draw({legs:[leg]},{fit:true});box.textContent=result.hasGeometry?(result.schematic?'Schematische Verbindung der bekannten Punkte. „Neu planen“ lädt den aktuellen Fußwegverlauf.':'Dieser Fußweg laut Planung. Gestrichelt dargestellt.'): 'Für diesen gespeicherten Fußweg fehlt der Kartenverlauf. Bitte „Neu planen“ wählen.';
 }catch(error){if(state.walkMaps.get(index)===current)box.textContent=error.message;}
}
function closePicker(){state.pickerRevision++;state.picker?.destroy();state.picker=null;if($('journeyMapPicker').open)$('journeyMapPicker').close();}
async function pickOnMap(kind){
 cancelSearch();closePicker();const revision=state.pickerRevision;$('journeyMapPickerTitle').textContent=(kind==='from'?'Start':'Ziel')+' auf Karte wählen';$('journeyPickerStatus').textContent='Karte wird geladen …';$('journeyMapPicker').showModal();
 const choose=point=>{selectPoint(kind,point);invalidateResults();closePicker();};
 try{const map=await createJourneyMap({holder:$('journeyPickerMap'),stops:state.stops,getModes:()=>settings.modes,picker:kind,center:coordinate(state[kind])||coordinate(state.from)||cityControl.current().center,onStation:choose,onPoint:choose,isCurrent:()=>revision===state.pickerRevision});if(revision!==state.pickerRevision){map.destroy();return;}state.picker=map;$('journeyPickerStatus').textContent='Station wählen oder Kartenausschnitt verschieben.';}catch(error){if(revision===state.pickerRevision)$('journeyPickerStatus').textContent=error.message;}
}
async function search({openFirst=false,trustedAction=false}={}){
 if(state.share?.focusUnresolved())return;
 cancelSearch();const revision=state.revision;busy(true);status('Start und Ziel werden geprüft …');
 try{
  const when=$('journeyWhen').value, scheduled=when==='now'?null:plannedTime();
  // Resolve typed addresses before requesting GPS, so a typo never causes an
  // unnecessary permission prompt. Never silently pick an ambiguous place.
  for(const kind of ['from','to'])if(!state[kind]&&!(await lookupPlace(kind,{automatic:true,revision})))return;
  for(const p of [state.from,state.to])if(p?.kind!=='current'&&coordinate(p)&&!inJourneyArea(p))throw Error('Bitte Start und Ziel in Österreich oder Umgebung wählen.');
  for(const kind of ['from','to'])if(state[kind]?.kind==='current'&&(!coordinate(state[kind])||Date.now()-(state[kind].fixedAt||0)>90000)){status('Standort wird ermittelt …');selectPoint(kind,await getLocation(revision));}
  if(document.hidden||revision!==state.revision)return;
  if(!coordinate(state.from)||!coordinate(state.to))throw Error('Bitte Start und Ziel auswählen.');
  if(state.from.lat===state.to.lat&&state.from.lon===state.to.lon)throw Error('Start und Ziel sind gleich. Bitte ein anderes Ziel wählen.');
  const point=p=>({lat:p.lat,lon:p.lon}),request={from:point(state.from),to:point(state.to),time:scheduled??new Date(Math.floor(Date.now()/60000)*60000).toISOString(),arriveBy:when==='arrive',modes:settings.modes,speed:settings.speed,buffer:settings.buffer};
  recentDestinations.remember(state.to);recentDestinations.close();
  status('Schnelle Wege und Wege mit wenig Umstiegen werden verglichen …');invalidateResults();if(trustedAction)recordFeature('route-search',true);const result=await client.plan(request);if(document.hidden||revision!==state.revision)return;
  await ensureJourneyCities(journeyCities(result.journeys));if(document.hidden||revision!==state.revision)return;
  state.journeys=result.journeys;state.planContext={arriveBy:request.arriveBy,comparisonComplete:result.comparisonComplete,referenceTime:when==='now'?Date.parse(request.time):undefined};
  showResults();status(result.journeys.length?'':'Keine passende Verbindung gefunden. Bitte Zeit oder Verkehrsmittel ändern.');
  if(state.journeys.length){
   if(openFirst){
    const [index]=rankedJourneyIndices(state.journeys,{preference:state.preference,arriveBy:request.arriveBy});
    showJourney(index);
   }else $('journeyResults').scrollIntoView({block:'start',behavior:'smooth'});
  }
 }catch(error){if(revision===state.revision)status(error.name==='AbortError'?'Suche angehalten oder zu langsam. Bitte erneut versuchen.':error.message);}
 finally{if(revision===state.revision)busy(false);}
}
function plannedTime(){
 const dateField=$('journeyDate'), timeField=$('journeyTime');
 const date=parseJourneyDate(dateField.value), time=parseJourneyClock(timeField.value);
 if(!date){
  dateField.focus();
  throw Error('Bitte gib ein gültiges Datum im Format TT.MM.JJJJ ein.');
 }
 if(!time){
  timeField.focus();
  throw Error('Bitte gib die Uhrzeit im 24-Stunden-Format HH:MM ein.');
 }
 return viennaTime(date+'T'+time);
}
function setTime(value){
 $('journeyWhen').value=value;
 for(const button of document.querySelectorAll('[data-journey-when]'))button.setAttribute('aria-pressed',String(button.dataset.journeyWhen===value));
 $('journeyTimeFields').hidden=value==='now';
}
function saveRoute(event){
 const journey=state.selected;if(!journey)return;const existing=state.favorites.find(f=>f.id===journey.favoriteId);
 if(existing){removeFavorite(existing.id);showSteps();return;}
 try{const saved=saveJourneyFavorite(state.favorites,{from:state.from??state.openedFavorite?.from,to:state.to??state.openedFavorite?.to,journey,alternatives:state.family});state.favorites=saved.favorites;if(persistFavorites()){recordFeature('favorite-add',event?.isTrusted);journey.favoriteId=saved.favorite.id;state.familyFavoriteId=saved.favorite.id;showSteps();status('Route unter „Meine Routen“ gespeichert.');}}catch(error){status(error.message);}
}
function expireUndo(){clearTimeout(state.undoTimer);state.undoTimer=null;state.deletedFavorite=null;state.undoUntil=0;$('journeyUndo').hidden=true;}
function removeFavorite(id){const index=state.favorites.findIndex(f=>f.id===id);if(index<0)return;const deleted={favorite:state.favorites[index],index};state.favorites=state.favorites.filter(f=>f.id!==id);if(persistFavorites()){clearTimeout(state.undoTimer);state.deletedFavorite=deleted;state.undoUntil=Date.now()+60000;$('journeyUndo').hidden=false;state.undoTimer=setTimeout(expireUndo,60000);}}
function undoRemoval(){const deleted=state.deletedFavorite;if(!deleted)return;if(Date.now()>=state.undoUntil){expireUndo();return;}if(state.favorites.some(f=>f.id===deleted.favorite.id)){expireUndo();return;}if(state.favorites.length>=30){status('Bitte zuerst Platz für die Route schaffen.');return;}state.favorites.splice(Math.min(deleted.index,state.favorites.length),0,deleted.favorite);if(persistFavorites())expireUndo();}

$('journeyForm').addEventListener('submit',event=>{event.preventDefault();void search({trustedAction:event.isTrusted});});
for(const kind of ['from','to']){const input=$('journey'+(kind==='from'?'From':'To'));input.addEventListener('input',()=>localChoices(kind));input.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();if(state[kind])void search({trustedAction:event.isTrusted});else void address(kind);}});$(kind+'Address').addEventListener('click',()=>void address(kind));$(kind+'Map').addEventListener('click',()=>void pickOnMap(kind));}
$('journeyGps').addEventListener('click',()=>void useGps());
$('journeySwap').addEventListener('click',()=>{
 const {from,to}=state;
 if(!from||!to)return;
 cancelSearch();invalidateResults();
 selectPoint('from',to);selectPoint('to',from);
});
const journeyDate=$('journeyDate'), journeyTime=$('journeyTime'), journeyCalendar=$('journeyCalendar'), calendarButton=$('journeyCalendarButton');
const [initialDate, initialTime]=viennaInput().split('T');
journeyDate.value=formatJourneyDate(initialDate);
journeyTime.value=initialTime;
function journeyTimeChanged(){cancelSearch();invalidateResults();}
journeyDate.addEventListener('blur',()=>{
 const date=parseJourneyDate(journeyDate.value);
 if(date)journeyDate.value=formatJourneyDate(date);
});
journeyTime.addEventListener('blur',()=>{
 const time=parseJourneyClock(journeyTime.value);
 if(time)journeyTime.value=time;
});
journeyDate.addEventListener('input',journeyTimeChanged);
journeyTime.addEventListener('input',journeyTimeChanged);
calendarButton.hidden=typeof journeyCalendar.showPicker!=='function';
calendarButton.addEventListener('click',()=>{
 journeyCalendar.value=parseJourneyDate(journeyDate.value)||viennaInput().split('T')[0];
 try{journeyCalendar.showPicker();}catch{journeyDate.focus();}
});
journeyCalendar.addEventListener('change',()=>{
 if(!journeyCalendar.value)return;
 journeyDate.value=formatJourneyDate(journeyCalendar.value);
 journeyTimeChanged();
});
document.querySelectorAll('[data-journey-when]').forEach(button=>button.addEventListener('click',()=>{cancelSearch();invalidateResults();setTime(button.dataset.journeyWhen);}));
function renderJourneyModes(){
 $('journeyModes').innerHTML=MODE_CHOICES.map(([id])=>modeButtonMarkup(id,settings.modes[id]!==false,{compact:true})).join('');
 $('journeyWalk').textContent=settings.speed.toFixed(1).replace('.',',')+' km/h zu Fuß · '+settings.buffer+' Min. Umstiegsreserve';
}
function refreshJourneySettings(){
 const next=mergeSettings(get('foama.settings.v1',{}));
 const modes={...settings.modes};
 for(const [id] of MODE_CHOICES)if(next.modes[id]!==sharedSettings.modes[id])modes[id]=next.modes[id];
 Object.assign(settings,next,{modes});
 sharedSettings=next;
 themeControl.set(settings.theme);
 applyDepartureDisplay(settings.departureDisplay);
 renderJourneyModes();
}
renderJourneyModes();
bindModeToggles($('journeyModes'),mode=>{
 cancelSearch();invalidateResults();settings.modes[mode]=!settings.modes[mode];renderJourneyModes();
 $('journeyModes').querySelector(`[data-mode="${mode}"]`)?.focus({preventScroll:true});
});
$('journeyModeSearch').addEventListener('click',()=>setOverviewMode('search'));$('journeyModeSaved').addEventListener('click',()=>setOverviewMode('saved'));
$('journeyResults').addEventListener('click',event=>{
 const choice=event.target.closest('[data-journey-choice]');
 if(choice){
  const preference=choice.dataset.journeyChoice;
  setJourneyPreference(preference);
  $('journeyResultList').querySelector(`[data-journey-choice="${preference}"]`)?.focus({preventScroll:true});
  return;
 }
 const button=event.target.closest('[data-journey]');
 if(button)showJourney(Number(button.dataset.journey));
});
document.querySelectorAll('[data-journey-preference]').forEach(button=>button.addEventListener('click',()=>setJourneyPreference(button.dataset.journeyPreference)));
const persistNotice=event=>{const key=event.target.dataset?.persistKey;if(key)event.target.open?state.openNotices.add(key):state.openNotices.delete(key);};
$('journeyNotices').addEventListener('toggle',persistNotice,true);$('journeyStationContent').addEventListener('toggle',persistNotice,true);
$('journeyReverse').addEventListener('click',event=>void reverseRoute(null,event.isTrusted));
$('journeyAlternatives').addEventListener('click',()=>history.back());$('journeyReplan').addEventListener('click',event=>{showJourney(null);setOverviewMode('search');top();void search({trustedAction:event.isTrusted});});$('journeySave').addEventListener('click',saveRoute);
$('journeyShowList').addEventListener('click',()=>void setRouteView('list'));$('journeyShowMap').addEventListener('click',()=>void setRouteView('map'));
$('journeySteps').addEventListener('click',event=>{
 const control=event.target.closest('button');
 if(!control)return;
 const {onwardLeg,vehicleLeg,journeyVariant,walkToggle,journeyLeg,journeyStation}=control.dataset;
 if(onwardLeg!==undefined)void searchFromTransfer(Number(onwardLeg));
 else if(vehicleLeg!==undefined){
  focusLeg(Number(vehicleLeg),control,true);
 }else if(journeyVariant!==undefined)showVariant(Number(journeyVariant),control.closest('[data-variant-slot]')?.dataset.variantSlot);
 else if(walkToggle!==undefined)void toggleWalkMap(Number(walkToggle));
 else if(journeyLeg!==undefined)focusLeg(Number(journeyLeg),control);
 else if(journeyStation)openSharedStation(journeyStation,null,control);
});
$('journeyStationBack').addEventListener('click',()=>history.back());$('journeyStationRefresh').addEventListener('click',()=>void monitor());$('journeyStationAll').addEventListener('click',()=>{const id=state.station?.id;if(!id)return;history.replaceState({...history.state,foamaJourneyConnection:null},'','#station');openStation(id,{historyChange:false});});
$('journeyMapPickerClose').addEventListener('click',closePicker);$('journeyMapPicker').addEventListener('cancel',event=>{event.preventDefault();closePicker();});
$('journeyPickerLocate').addEventListener('click',async()=>{const revision=state.revision,picker=state.picker;$('journeyPickerStatus').textContent='Standort wird ermittelt …';try{const fix=await getLocation(revision);if(picker&&picker===state.picker){picker.recenter(fix);$('journeyPickerStatus').textContent='Dein Standort. Wähle eine Station oder einen Kartenpunkt.';}}catch(error){$('journeyPickerStatus').textContent=error.message;}});
$('journeyFavoriteList').addEventListener('click',event=>{
 const rename=event.target.closest('[data-route-rename]'),remove=event.target.closest('[data-route-remove]'),reverse=event.target.closest('[data-route-reverse]'),open=event.target.closest('[data-route-favorite]');
 if(remove){routeMenus.close();removeFavorite(remove.dataset.routeRemove);}else if(reverse){routeMenus.close();void reverseRoute(state.favorites.find(f=>f.id===reverse.dataset.routeReverse),event.isTrusted);}else if(rename){routeMenus.close();state.renameId=rename.dataset.routeRename;const favorite=state.favorites.find(f=>f.id===state.renameId);if(!favorite)return;$('journeyRenameInput').value=favorite.name;$('journeyRenameDialog').showModal();}else if(open){routeMenus.close();showJourney(open.dataset.routeFavorite);if(state.openedFavorite)recordFeature('favorite-open',event.isTrusted);}
});
$('journeyRenameClose').addEventListener('click',()=>$('journeyRenameDialog').close());$('journeyRenameForm').addEventListener('submit',event=>{event.preventDefault();const name=$('journeyRenameInput').value.trim();if(!name)return;state.favorites=state.favorites.map(f=>f.id===state.renameId?{...f,name}:f);if(persistFavorites())$('journeyRenameDialog').close();});
$('journeyUndoAction').addEventListener('click',undoRemoval);
$('journeyWalkRefresh').addEventListener('click',async()=>{
 const selected=state.selected;if(!selected?.savedPath)return;cancelSearch();const revision=state.revision,box=$('journeyWalkStatus');$('journeyWalkRefresh').disabled=true;box.textContent='Gehweg wird ermittelt …';
 try{const first=selected.legs.find(leg=>leg.mode!=='walk'),stop=state.stops.find(stop=>stop.id===first?.from.stopId);if(!stop)throw Error('Für diesen Einstieg fehlt eine genaue Stationszuordnung. Bitte neu planen.');let from=state.from;if(!from||from.kind==='current')from=await getLocation(revision);if(document.hidden||revision!==state.revision||state.selected!==selected)return;const {walk}=await walkClient.walk({from:{lat:from.lat,lon:from.lon},stopId:stop.id,speed:settings.speed});if(document.hidden||revision!==state.revision||state.selected!==selected)return;state.walk=walk;showSteps();box.textContent=`Zum Einstieg ${stop.name}: ca. ${minutes(walk.durationSeconds)} Min. · ${Math.round(walk.distanceMeters)} m. Aus Weglänge und Gehtempo geschätzt; Bahnsteigwege zusätzlich.`;}catch(error){if(revision===state.revision)box.textContent=error.name==='AbortError'?'Gehwegsuche angehalten.':error.message;}finally{if(revision===state.revision)$('journeyWalkRefresh').disabled=false;}
});
window.addEventListener('popstate',()=>{
 const entry=history.state;
 if(entry?.foamaJourneyStation){
  const connection=entry.foamaJourneyConnection||null;
  if(state.station?.id!==entry.foamaJourneyStation||JSON.stringify(state.stationConnection)!==JSON.stringify(connection)){
   openStation(entry.foamaJourneyStation,{historyChange:false,connection});
  }
  return;
 }
 if(state.station){closeStation();return;}
 const index=entry?.foamaJourneyFavorite??(Number.isInteger(entry?.foamaJourney)?entry.foamaJourney:null);
 const variantIndex=entry?.foamaJourneyVariant||0;
 if(state.selected&&state.currentJourneyKey===index&&state.variantIndex===variantIndex)return;
 showJourney(index,{historyChange:false,variantIndex});
});
function pause(){clearTimeout(timelineClock);recentDestinations.close();onwardSearch.pause();tripStops.pause();cancelSearch();pauseMonitor();closePicker();clearWalkMaps();placesUI?.pause();state.share?.pause();}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();else{state.share?.visibility();refreshSavedJourneys();placesUI?.refresh();if(state.undoUntil&&Date.now()>=state.undoUntil)expireUndo();updateTimelineClock();resumeMonitor();}});window.addEventListener('pagehide',pause);window.addEventListener('storage',event=>{if(event.key===TRAFFIC_STORAGE_KEY){state.trafficCache=readTrafficCache();if(!document.hidden)renderCurrent();}if(event.key==='foama.journeyFavorites.v1')refreshSavedJourneys();if(event.key==='foama.journeyPlaces.v1')placesUI?.refresh();});
window.addEventListener('pageshow',event=>{
 if(event.persisted)refreshJourneySettings();
 state.share?.visibility();refreshSavedJourneys();placesUI?.refresh();
 if(state.undoUntil&&Date.now()>=state.undoUntil)expireUndo();
 if(!document.hidden){updateTimelineClock();resumeMonitor();}
});
const settingsDialog=$('journeySettingsDialog'),settingsLoading=$('journeySettingsLoading');
let settingsFrame=null;
$('journeySettings').addEventListener('click',()=>{
 if(settingsDialog.open)return;
 settingsFrame=document.createElement('iframe');
 settingsFrame.title='Foama Wien Einstellungen';
 settingsFrame.hidden=true;
 settingsFrame.src='./?settings=journey';
 settingsDialog.append(settingsFrame);
 settingsDialog.showModal();
 pauseMonitor();
});
$('journeySettingsCancel').addEventListener('click',()=>settingsDialog.close());
settingsDialog.addEventListener('close',()=>{
 settingsFrame?.remove();
 settingsFrame=null;
 settingsLoading.hidden=false;
 refreshJourneySettings();
 if(!document.hidden)resumeMonitor();
});
window.addEventListener('message',event=>{
 if(!settingsFrame||event.source!==settingsFrame.contentWindow||event.origin!==location.origin)return;
 if(event.data==='foama-journey-settings-ready'){
  settingsLoading.hidden=true;
  settingsFrame.hidden=false;
  settingsFrame.focus();
 }else if(event.data==='foama-journey-settings-close')settingsDialog.close();
});
placesUI=mountJourneyPlaces({client:createJourneyClient(),escape,getPoint:kind=>state[kind],onOpen:cancelSearch,onChoose:(kind,point)=>{cancelSearch();invalidateResults();setOverviewMode('search');selectPoint(kind,point);},onChange:()=>{pointControls();if(state.selected&&!state.station)renderRouteOverview();}});
pointControls();renderFavorites();setJourneyPreference(state.preference);setOverviewMode(location.hash==='#routen'?'saved':'search');
const initialShare=takeLocationShare(location,history);
const catalogueReady=(async()=>{
 try{
  const response=await fetch('./data/stops.json?v=0.12.18');if(!response.ok)throw Error();
  const data=await response.json();state.stops=Array.isArray(data.stops)?data.stops:[];
  await ensureJourneyCities([cityControl.current().id,...journeyCities(state.favorites)]);
  renderFavorites();
  if(history.state?.foamaJourneyStation)openStation(history.state.foamaJourneyStation,{historyChange:false,connection:history.state.foamaJourneyConnection||null});
  else if(history.state?.foamaJourneyFavorite)showJourney(history.state.foamaJourneyFavorite,{historyChange:false,variantIndex:history.state?.foamaJourneyVariant||0});
 }catch{if(!state.share)status('Haltestellenkatalog gerade nicht verfügbar. Adressen kannst du weiterhin über „Suchen“ wählen.');}
 return state.stops;
})();
function openDestination(payload,{resetStart=false}={}){
 if(!payload)return;
 if(state.selected||state.station)showJourney(null,{historyChange:false});
 setOverviewMode('search');invalidateResults();
 if(resetStart)selectPoint('from',{kind:'current',name:'Dein Standort'});
 state.share??=mountJourneyShare({
  document,client:createJourneyClient(),loadStops:()=>catalogueReady,createMap:createJourneyMap,
  getStart:()=>state.from,choose:point=>selectPoint('to',point),refreshFields:pointControls,plan:()=>search(),
  writeQuery:text=>{
   state.to=null;const input=$('journeyTo');input.value=text;delete input.dataset.chosen;
   $('toChoices').replaceChildren();pointControls();
  }
 });
 state.share.open(payload);
}
const destinationInput=$('journeyTo');
destinationInput.addEventListener('paste',event=>{
 // A partial selection edits the address in place, just like typing.
 if(destinationInput.value&&(destinationInput.selectionStart!==0||destinationInput.selectionEnd!==destinationInput.value.length))return;
 const text=event.clipboardData?.getData('text/plain')?.trim();
 if(!text)return;
 event.preventDefault();
 if(text.length>destinationInput.maxLength){
  status('Der eingefügte Text ist zu lang. Bitte nur die Adresse oder den Kartenlink einfügen.');
  return;
 }
 openDestination({text});
});
openDestination(initialShare,{resetStart:true});
window.addEventListener('hashchange',()=>openDestination(takeLocationShare(location,history),{resetStart:true}));
if(location.protocol==='https:'&&'serviceWorker' in navigator)void navigator.serviceWorker.register('./sw.js').catch(()=>{});
