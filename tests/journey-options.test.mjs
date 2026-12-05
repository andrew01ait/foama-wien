import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {rankedJourneyIndices,compareJourneyOptions,reverseJourneyEndpoints,mergeJourneyResults} from '../pwa/src/journey-options.mjs';
import {createJourneyComparisonClient} from '../pwa/src/journey-client.mjs';
import {motisPlanUrl} from '../pwa/src/journey-planning.mjs';
import {journeyOverviewMarkup} from '../pwa/src/journey-overview.mjs';
import {sanitizeJourneyPlaces,saveJourneyPlace,journeyPlacePoint,matchingJourneyPlace,journeyEndpointLabel} from '../pwa/src/journey-places.mjs';
const from={kind:'point',name:'Westbahnhof',lat:48.1966,lon:16.3375},to={kind:'point',name:'Karlsplatz',lat:48.2,lon:16.3695};
const trip=(start,end,transfers=1,route='U3')=>({startTime:`2026-11-09T${start}:00Z`,endTime:`2026-11-09T${end}:00Z`,transfers,durationSeconds:(Date.parse(`2026-11-09T${end}Z`)-Date.parse(`2026-11-09T${start}Z`))/1000,walkSeconds:120,legs:[{mode:'metro',route,towards:'Ziel',from,to}]});
test('fastest means earliest arrival, while fewer transfers shows the actual arrival penalty',()=>{
 const journeys=[trip('10:00','10:20',1),trip('10:00','10:35',0),trip('10:30','10:40',1)];
 assert.deepEqual(rankedJourneyIndices(journeys),[0,1,2]);assert.deepEqual(rankedJourneyIndices(journeys,{preference:'transfers'}),[1,0,2]);
 assert.deepEqual(compareJourneyOptions(journeys),{fastest:0,fewest:1,minutes:15,fewerTransfers:1,arriveBy:false,same:false});
 assert.equal(compareJourneyOptions([trip('10:00','10:20',0)]).same,true);
});
test('arrive-by comparison uses latest possible departure and shows how much earlier to leave',()=>{
 const journeys=[trip('10:40','11:00',2),trip('10:20','10:55',0),trip('10:30','10:45',1)];
 assert.deepEqual(rankedJourneyIndices(journeys,{arriveBy:true}),[0,2,1]);assert.equal(compareJourneyOptions(journeys,{arriveBy:true}).minutes,20);
 assert.equal(compareJourneyOptions([{savedPath:true,legs:[]}]),null);
});
test('one timetable and one transfer-optimized request preserve distinct complete itineraries without duplicating the same trip',async()=>{
 const a=trip('10:00','10:20',1),b=trip('10:00','10:35',0,'1'),calls=[];
 const client=createJourneyComparisonClient({fetch:async(url,options)=>{const body=JSON.parse(options.body);calls.push({url,body});return Response.json({journeys:body.profile==='timetable'?[a]:[a,b],plannedAt:'2026-11-09T09:00:00Z'});}});
 assert.equal(calls.length,0);const result=await client.plan({from,to});assert.deepEqual(result.journeys,[a,b]);assert.equal(result.comparisonComplete,true);assert.equal(calls.length,2);assert.deepEqual(calls.map(c=>c.body.profile),['timetable','transfers']);
 await client.plan({from,to});assert.equal(calls.length,2,'switching/reopening within the memory-cache window needs no upstream calls');
 const body={from,to,time:'2026-11-09T10:00:00Z',modes:{metro:true}};
 assert.equal(motisPlanUrl(body,'https://api.transitous.org').searchParams.get('timetableView'),'true');assert.equal(motisPlanUrl({...body,profile:'transfers'},'https://api.transitous.org').searchParams.get('timetableView'),'false');
 assert.throws(()=>motisPlanUrl({...body,profile:'https://elsewhere.test'},'https://api.transitous.org'),/Routenpräferenz/);
 assert.equal(mergeJourneyResults([{journeys:Array.from({length:30},(_,i)=>trip('10:00','10:20',1,String(i)))}]).length,16);
});
test('comparison honestly reports partial service results and cancels both profiles without accepting late answers',async()=>{
 const client=createJourneyComparisonClient({fetch:async(url,options)=>JSON.parse(options.body).profile==='transfers'?Response.json({error:'offline'},{status:503}):Response.json({journeys:[trip('10:00','10:20')],plannedAt:'now'})});
 assert.equal((await client.plan({from,to})).comparisonComplete,false);
 const calls=[],pendingClient=createJourneyComparisonClient({fetch:(url,options)=>new Promise(resolve=>calls.push({options,resolve}))});const pending=pendingClient.plan({from,to});pendingClient.abort();assert.ok(calls.every(c=>c.options.signal.aborted));for(const call of calls)call.resolve(Response.json({journeys:[]}));await assert.rejects(pending,{name:'AbortError'});
});
test('return route swaps fixed endpoints without changing the outward favorite and never invents an old GPS target',()=>{
 const original=JSON.stringify({from,to}),reversed=reverseJourneyEndpoints(from,to);assert.deepEqual(reversed,{from:to,to:from,requiresDestination:false});assert.equal(JSON.stringify({from,to}),original);
 const gps=reverseJourneyEndpoints({kind:'current',name:'Dein Standort',lat:48.123456,lon:16.123456,fixedAt:123},to);assert.equal(gps.to,null);assert.equal(gps.requiresDestination,true);assert.ok(!JSON.stringify(gps).includes('48.123456'));
 assert.deepEqual(reverseJourneyEndpoints(from,{kind:'current',name:'Dein Standort'}).from,{kind:'current',name:'Dein Standort'});
});
test('labeled places keep physical addresses for route identity, reject dynamic GPS and duplicate labels, and persist bounded known fields',()=>{
 const result=saveJourneyPlace([],{label:'Arbeit',address:'Giefinggasse 4',detail:'1210 Wien',lat:48.267,lon:16.427,private:'discard'},{id:'work'});
 assert.equal(result.place.label,'Arbeit');assert.ok(!JSON.stringify(result).includes('discard'));const point=journeyPlacePoint(result.place);assert.equal(point.name,'Giefinggasse 4');assert.equal(matchingJourneyPlace(result.places,point)?.label,'Arbeit');assert.equal(matchingJourneyPlace(result.places,{...point,lat:48.2}),null);
 assert.throws(()=>saveJourneyPlace(result.places,{...result.place,id:null,label:'ARBEIT'},{id:'duplicate'}),/bereits/);
 const edited=saveJourneyPlace(result.places,{...result.place,label:'AIT'}).places;assert.equal(edited[0].id,'work');assert.equal(edited[0].label,'AIT');assert.deepEqual(sanitizeJourneyPlaces([{...result.place,kind:'current',fixedAt:1}]),[]);
 const full=Array.from({length:30},(_,i)=>({...result.place,id:'p'+i,label:'Ort '+i}));assert.throws(()=>saveJourneyPlace(full,{...result.place,id:null,label:'Neuer Ort'},{id:'new'}),/30/);assert.equal(full.length,30);
});
test('renamed favorites and the top route summary always show boarding and final alighting stations',()=>{
 const source=readFileSync(new URL('../pwa/src/journey-page.mjs',import.meta.url),'utf8'),elements=new Map(),$=id=>{if(!elements.has(id))elements.set(id,{});return elements.get(id);};
 const route={name:'AIT nach Hause',favoriteId:'saved',savedPath:true,from,to,legs:[{mode:'metro',route:'U6',towards:'Floridsdorf',durationSeconds:540,from:{name:'Thaliastraße U'},to:{name:'Floridsdorf S U'}}]},state={stops:[],selected:route,from,to,favorites:[{...route,id:'saved',alternatives:[]}]};
 const places=[{id:'work',label:'Arbeit',address:from.name,lat:from.lat,lon:from.lon},{id:'home',label:'Zu Hause',address:to.name,lat:to.lat,lon:to.lon}],original=JSON.stringify(state.favorites);
 const ctx=vm.createContext({state,$,placesUI:{describe:p=>p.name,describeParts:p=>journeyEndpointLabel(places,p)},escape:s=>s,routeMenus:{close(){}},journeyOverviewMarkup,badge:leg=>leg.route,date:null,minutes:seconds=>Math.ceil(seconds/60)});
 vm.runInContext(source.slice(source.indexOf('function stationName('),source.indexOf('function comparisonMarkup('))+source.slice(source.indexOf('function renderFavorites('),source.indexOf('function refreshSavedJourneys(')),ctx);ctx.renderRouteOverview();ctx.renderFavorites();
 assert.equal($('journeyRouteTitle').textContent,'AIT nach Hause');assert.equal($('journeyRouteFrom').textContent,'Arbeit');assert.equal($('journeyRouteFromDetail').textContent,'Westbahnhof');assert.equal($('journeyRouteTo').textContent,'Zu Hause');assert.equal($('journeyRouteToDetail').textContent,'Karlsplatz');assert.match($('journeySummary').innerHTML,/Einstieg.*Thaliastraße U.*U6.*Ausstieg.*Floridsdorf S U/);assert.equal(JSON.stringify(state.favorites),original,'display labels must not change saved physical endpoints');
 assert.match($('journeyFavoriteList').innerHTML,/AIT nach Hause.*9 Min\..*Fahr- und Gehzeit/s);
 assert.match($('journeyFavoriteList').innerHTML,/journey-schematic.*Thaliastraße U.*U6.*Richtung Floridsdorf.*Ausstieg.*Floridsdorf S U/s);
 assert.match($('journeyFavoriteList').innerHTML,/Rückfahrt planen/);
 state.favorites[0].name=from.name+' → '+to.name;ctx.renderRouteOverview();assert.equal($('journeyRouteTitle').textContent,'Deine Reise','an automatic endpoint title is not repeated');
 state.favorites[0].from={...from,name:'Ein sehr langer Start '.repeat(7)};state.favorites[0].name=(state.favorites[0].from.name+' → '+to.name).slice(0,160);ctx.renderRouteOverview();assert.equal($('journeyRouteTitle').textContent,'Deine Reise','legacy truncated automatic titles are not duplicated either');
 assert.deepEqual(journeyEndpointLabel(places,{kind:'current',name:'Dein Standort'}),{name:'Dein Standort',detail:''});assert.deepEqual(journeyEndpointLabel(places,{...from,lat:48.3}),{name:'Westbahnhof',detail:''},'a matching name at another coordinate does not inherit an unrelated place label');
});

for(const display of ['standard','timeline'])test(`${display} comparisons stay in results and the selected journey has a single return entry`,()=>{
 const source=readFileSync(new URL('../pwa/src/journey-page.mjs',import.meta.url),'utf8');
 const slice=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
 const elements=new Map(),historyEntries=[null],shows=[];
 const element=id=>{
  if(!elements.has(id))elements.set(id,{
   addEventListener(_type,listener){this.click=listener;},
   querySelector(){return null;}
  });
  return elements.get(id);
 };
 const journeys=[trip('10:00','10:20',1),trip('10:00','10:24',0,'U4')];
 const state={journeys,selected:null,routeView:'list',favorites:[],overviewMode:'search'};
 const window={scrollY:240,scrollTo(){},addEventListener(_type,listener){this.popstate=listener;}};
 const history={
  get state(){return historyEntries.at(-1);},
  pushState(entry){historyEntries.push(entry);},
  replaceState(entry){historyEntries[historyEntries.length-1]=entry;}
 };
 function noop(){}
 const ctx=vm.createContext({
  state,history,window,$:element,rankedJourneyIndices,journeyDisplay:{value:display},
  localStorage:{setItem(){}},document:{querySelectorAll:()=>[]},
  showResults:()=>shows.push(rankedJourneyIndices(journeys,{preference:state.preference})[0]),
  onwardSearch:{close:noop},pauseMonitor:noop,cancelSearch:noop,closePicker:noop,clearWalkMaps:noop,
  journeyFamily:(_list,base)=>[base],showSteps:noop,updateTimelineClock:noop,status:noop,top:noop,
  setRouteView:view=>{state.routeView=view;},resumeMonitor:noop,requestAnimationFrame:noop,
  setOverviewMode:()=>{element('journeyResults').hidden=false;}
 });
 vm.runInContext(
  slice('function setJourneyPreference(', 'async function reverseRoute(')+
  slice('function showJourney(', 'function openStation(')+
  slice("$('journeyResults').addEventListener(", 'const persistNotice=')+
  slice("window.addEventListener('popstate'", 'function pause(){'),ctx
 );
 const choice=value=>({target:{closest:selector=>selector==='[data-journey-choice]'?{dataset:{journeyChoice:value}}:null}});
 element('journeyResults').click(choice('transfers'));
 assert.equal(shows.at(-1),1);
 assert.equal(ctx.journeyDisplay.value,display);
 assert.equal(state.selected,null);
 assert.equal(historyEntries.length,1);
 element('journeyResults').click(choice('fastest'));
 assert.equal(shows.at(-1),0);
 assert.equal(state.selected,null);
 assert.equal(historyEntries.length,1);
 element('journeyResults').click({target:{closest:selector=>selector==='[data-journey]'?{dataset:{journey:'1'}}:null}});
 assert.equal(state.selected,journeys[1]);
 assert.equal(state.searchScroll,240);
 assert.equal(historyEntries.length,2);
 assert.equal(history.state.foamaJourney,1);
 assert.equal(elements.has('journeyDetailComparison'),false);
 historyEntries.pop();
 window.popstate();
 assert.equal(state.selected,null);
 assert.equal(element('journeyResults').hidden,false);
 assert.equal(ctx.journeyDisplay.value,display);
});

test('the settings dialog opens and closes over the loaded journey without navigating',()=>{
 const source=readFileSync(new URL('../pwa/src/journey-page.mjs',import.meta.url),'utf8');
 const dialog=new EventTarget(),open=new EventTarget(),cancel=new EventTarget(),window=new EventTarget();
 const loading={hidden:false},frame={contentWindow:{},focus(){this.focused=true;},remove(){this.removed=true;}},messages=[];
 const elements={journeySettingsDialog:dialog,journeySettingsLoading:loading,journeySettings:open,journeySettingsCancel:cancel};
 dialog.append=element=>{assert.equal(element,frame);};
 dialog.showModal=()=>{dialog.open=true;};
 dialog.close=()=>{dialog.open=false;dialog.dispatchEvent(new Event('close'));};
 vm.runInNewContext(source.slice(source.indexOf('const settingsDialog='),source.indexOf('placesUI=mountJourneyPlaces')),{
  $:id=>elements[id],window,document:{createElement:()=>frame},location:{origin:'https://app.example'},
  pauseMonitor:()=>messages.push('pause'),resumeMonitor:()=>messages.push('resume'),refreshJourneySettings:()=>messages.push('settings')
 });
 open.dispatchEvent(new Event('click'));
 assert.equal(dialog.open,true);
 assert.equal(frame.src,'./?settings=journey');
 assert.equal(frame.hidden,true);
 const notify=(data,origin='https://app.example')=>window.dispatchEvent(Object.assign(new Event('message'),{source:frame.contentWindow,origin,data}));
 notify('foama-journey-settings-close','https://unrelated.example');
 assert.equal(dialog.open,true);
 notify('foama-journey-settings-ready');
 assert.equal(frame.hidden,false);
 assert.equal(frame.focused,true);
 assert.equal(loading.hidden,true);
 notify('foama-journey-settings-close');
 assert.equal(dialog.open,false);
 assert.equal(frame.removed,true);
 assert.equal(loading.hidden,false);
 assert.deepEqual(messages,['pause','settings','resume']);
});
