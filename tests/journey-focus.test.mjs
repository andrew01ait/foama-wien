import {monitorAllowedAt,claimMonitorAttempt,recordMonitorSource} from '../pwa/src/monitor-timing.mjs';
const tick=()=>new Promise(setImmediate);
import {updateTrafficCache,readTrafficCache,saveTrafficCache,mergeTrafficCaches} from '../pwa/src/traffic-info.mjs';
import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
import {focusedJourneyBoardings,journeyWarningTargets,journeyMonitorIds} from '../pwa/src/journey-client.mjs';
import {journeyStationMarkup} from '../pwa/src/journey-station.mjs';
import {journeyLineDepartures} from '../pwa/src/journey-planning.mjs';
import {countdownMinutes} from '../pwa/src/core.mjs';
const source=readFileSync(new URL('../pwa/src/journey-page.mjs',import.meta.url),'utf8');
function vehicleMonitorHarness(){
 let now=100000,release,ingested=0;const calls=[],timers=new Map();let serial=0;const station={id:'wl:s',provider:'wl',rbl:['2'],platforms:[{id:'2',modes:['bus']}]};
 const state={station,stationConnection:{route:'48A',mode:'bus',towards:'Klinik Penzing'},selected:null,stops:[station],departures:[],monitor:null,monitorRevision:0,lastAttempt:0,retryAt:0,stationCycle:0,vehicleStrip:{ids:()=>Array.from({length:28},(_,i)=>String(i+1)),ingest(){ingested++;},fail(){}}};
 const ctx=vm.createContext({state,document:{hidden:false},Date:class extends Date{static now(){return now;}},loadPlanned(){},loadRegional(){},journeyMonitorIds,selectStopIds:()=>['2'],localStorage:{getItem:()=>null,setItem(){}},AbortController,URLSearchParams,retainDepartures:()=>[],parseWlMonitors:()=>[],updateTrafficCache,renderCurrent(){},setTimeout(fn,ms){const id=++serial;timers.set(id,{fn,ms});return id;},clearTimeout:id=>timers.delete(id),fetch(url,opts){calls.push({url,opts});return new Promise(resolve=>release=resolve);}});
 ctx.readTrafficCache=()=>readTrafficCache({storage:ctx.localStorage,now:ctx.Date.now()});ctx.saveTrafficCache=cache=>saveTrafficCache(cache,{storage:ctx.localStorage,now:ctx.Date.now()});ctx.mergeTrafficCaches=(a,b)=>mergeTrafficCaches(a,b,ctx.Date.now());ctx.journeyWarningTargets=journeyWarningTargets;
 ctx.monitorAllowedAt=(ids,options)=>monitorAllowedAt(ids,{...options,now:ctx.Date.now(),storage:ctx.localStorage});ctx.claimMonitorAttempt=(ids,options)=>claimMonitorAttempt(ids,{...options,now:()=>ctx.Date.now(),storage:ctx.localStorage,locks:null});ctx.recordMonitorSource=(raw,ids)=>recordMonitorSource(raw,ids,{now:ctx.Date.now(),storage:ctx.localStorage});
 vm.runInContext(source.slice(source.indexOf('async function monitor('),source.indexOf('function resumeMonitor(')),ctx);return {state,calls,timers,monitor:ctx.monitor,release(){release(new Response(JSON.stringify({data:{monitors:[]}})));},get ingested(){return ingested;},advance(ms){now+=ms;}};
}
test('A-to-B station vehicles reuse one bounded boarding-monitor request and closing drops the extra scope',async()=>{
 const h=vehicleMonitorHarness();let pending=h.monitor();await tick();await tick();assert.equal(h.calls.length,1);let ids=new URL(h.calls[0].url,'https://example.test').searchParams.getAll('stopId');assert.equal(ids.length,24);assert.equal(ids[0],'2');h.release();await pending;assert.equal(h.ingested,1);await h.monitor();assert.equal(h.calls.length,1);
 h.state.vehicleStrip.ids=()=>[];h.advance(30100);pending=h.monitor();await tick();ids=new URL(h.calls[1].url,'https://example.test').searchParams.getAll('stopId');assert.deepEqual(ids,['2']);h.release();await pending;
});
test('a late A-to-B boarding response cannot feed a vehicle strip after the station changes',async()=>{
 const h=vehicleMonitorHarness(),pending=h.monitor();await tick();await tick();h.state.monitorRevision++;h.state.monitor.abort();h.release();await pending;assert.equal(h.ingested,0);assert.equal(h.state.departures.length,0);
});
const walk={mode:'walk',from:{name:'A'},to:{name:'B'},durationSeconds:480,geometry:'selected-walk'};
const ride=(stopId,route,towards)=>({mode:'metro',route,towards,from:{stopId,name:stopId},to:{name:'Exit'},endTime:'2099-01-01T00:00:00Z'});
test('third-stage focus selects its own boarding station and next transfer within the shared 24-platform budget',()=>{
 const legs=[walk,ride('wl:1','U1','A'),walk,ride('wl:2','U2','B'),walk,ride('wl:3','U3','C')],journey={legs,savedPath:true};
 assert.deepEqual(focusedJourneyBoardings(journey,5).map(t=>t.stopId),['wl:3']);assert.deepEqual(focusedJourneyBoardings(journey,3).map(t=>t.stopId),['wl:2','wl:3']);assert.deepEqual(focusedJourneyBoardings(journey,null).map(t=>t.stopId),['wl:1','wl:2']);
 const stops=[1,2,3].map(i=>({id:'wl:'+i,provider:'wl',rbl:[String(i)],platforms:[{id:String(i),modes:['metro']}]}));assert.deepEqual(journeyMonitorIds(focusedJourneyBoardings(journey,5),stops),['3']);
});
test('focused station shows only the selected line, mode and direction, while explicit all departures keeps the opposite direction',()=>{
 const now=Date.now(),stop={id:'wl:s',provider:'wl',name:'Thaliastraße U',rbl:['1']},first={provider:'wl',rbl:'1',mode:'metro',route:'U6',towards:'Floridsdorf',actual:new Date(now+240000).toISOString(),fetchedAt:new Date(now).toISOString(),quality:'live'};
 const rows=[first,{...first,towards:'Siebenhirten'},{...first,route:'U4'},{...first,mode:'tram'},{...first,rbl:'9'}],opts={now,escape:String,badge:g=>'<b>'+g.route+'</b>'};
 const html=journeyStationMarkup(stop,rows,{...opts,connection:{mode:'metro',route:'U6',towards:'Wien Floridsdorf'}});assert.ok(html.includes('Floridsdorf'));assert.ok(!html.includes('Siebenhirten'));assert.ok(!html.includes('U4'));assert.ok(html.indexOf('Thaliastraße U')<html.indexOf('U6'));assert.ok(journeyStationMarkup(stop,rows,opts).includes('Siebenhirten'));
});
test('the real 29B planner/monitor headsign difference retains current times in both route and focused station',()=>{
 const now=Date.now(),stop={id:'wl:s',provider:'wl',name:'Floridsdorf S U',rbl:['1']},connection={mode:'bus',route:'29B',towards:'Wien Großfeldsiedlung'},first={provider:'wl',rbl:'1',mode:'bus',route:'29B',towards:'Großfeldsiedlung U (über Leopoldau S U)',actual:new Date(now+240000).toISOString(),fetchedAt:new Date(now).toISOString(),quality:'live'};
 const rows=[first,{...first,towards:'Floridsdorf S U',actual:new Date(now+60000).toISOString()},{...first,route:'29A'}],options={now,escape:String,badge:g=>'<b>'+g.route+'</b>',connection};
 assert.deepEqual(journeyLineDepartures({stopId:stop.id,...connection},rows,[stop],{now,earliest:now}),[first]);
 const html=journeyStationMarkup(stop,rows,options);assert.ok(html.includes('>4′<'));assert.ok(html.includes('>LIVE<'));assert.ok(html.includes('über Leopoldau'));assert.ok(!html.includes('29A'));assert.ok(!html.includes('>1′<'));
});
test('route detail shows departure clock times from the planned boarding time',()=>{
 const now=Date.parse('2026-12-04T10:43:00Z');
 const at=minute=>new Date(Date.UTC(2026,11,4,11,minute)).toISOString();
 const stop={id:'wl:floridsdorf',name:'Floridsdorf S U',rbl:['1']};
 const leg={mode:'metro',route:'U6',towards:'Wien Siebenhirten',from:{stopId:stop.id,name:stop.name},startTime:at(3),endTime:at(20)};
 const state={selected:{legs:[leg],savedPath:false},stops:[stop],focusedLeg:0};
 const departures=[1,3,7,11].map(minute=>({
  rbl:'1',mode:leg.mode,route:leg.route,towards:leg.towards,actual:at(minute),fetchedAt:now,quality:'live'
 }));
 const clock=value=>new Date(value).toLocaleTimeString('de-AT',{timeZone:'Europe/Vienna',hour:'2-digit',minute:'2-digit'});
 const ctx=vm.createContext({
  state,Date:class extends Date{static now(){return now;}},
  escape:String,clock,countdownMinutes,focusedJourneyBoardings,journeyLineDepartures,
  displayDepartures:()=>departures,vehicleAccessibilityMarkup:()=>'',departureCorrectionMarkup:()=>''
 });
 vm.runInContext(source.slice(source.indexOf('function liveMarkup('),source.indexOf('function variantChoices(')),ctx);
 const planned=ctx.liveMarkup(leg,0);
 assert.match(planned,/aria-haspopup="dialog">Abfahrten dieser Richtung ab 12:03<\/button>/);
 assert.deepEqual([...planned.matchAll(/<strong>(\d{2}:\d{2})<\/strong>/g)].map(match=>match[1]),['12:03','12:07','12:11']);
 assert.doesNotMatch(planned,/20′|in 20 Min\./);
 state.selected.savedPath=true;
 const saved=ctx.liveMarkup(leg,0);
 assert.match(saved,/aria-haspopup="dialog">Aktuelle Abfahrten dieser Richtung<\/button>/);
 assert.match(saved,/<strong>12:01<\/strong>/);
 assert.match(saved,/<strong>12:03<\/strong>\s*<span>LIVE<br><small>in 20 Min\.<\/small>/);
});
test('journey previews resolve the exact boarding station and place it before its line and direction',async()=>{
 const {journeyOverviewMarkup}=await import('../pwa/src/journey-overview.mjs');
 const ctx=vm.createContext({state:{stops:[{id:'wl:s',name:'Thaliastraße U'}]}});
 vm.runInContext(source.slice(source.indexOf('function stationName('),source.indexOf('function renderRouteOverview(')),ctx);
 const leg={mode:'metro',from:{stopId:'wl:s',name:'A street address'},to:{name:'Exit'},route:'U6',towards:'Floridsdorf'};
 const html=journeyOverviewMarkup({legs:[leg]},{stationName:ctx.stationName,escape:String,badge:l=>l.route,preview:true});
 assert.doesNotMatch(html,/A street address/);
 assert.match(html,/Thaliastraße U.*U6.*Richtung Floridsdorf/s);
});
test('removal undo expires at sixty seconds, replaces its previous timer and cannot restore after background delay',()=>{
 let now=1000,seq=0,saves=0;const timers=new Map(),toast={hidden:true},state={favorites:[{id:'a'},{id:'b'}],undoTimer:null,undoUntil:0};
 const ctx=vm.createContext({state,Date:class extends Date{static now(){return now;}},$:()=>toast,persistFavorites:()=>{saves++;return true;},status(){},setTimeout:(fn,ms)=>{const id=++seq;timers.set(id,{fn,ms});return id;},clearTimeout:id=>timers.delete(id)});
 vm.runInContext(source.slice(source.indexOf('function expireUndo('),source.indexOf("$('journeyForm')",source.indexOf('function expireUndo('))),ctx);ctx.removeFavorite('a');assert.equal(toast.hidden,false);assert.equal([...timers.values()][0].ms,60000);now+=100;ctx.removeFavorite('b');assert.equal(timers.size,1);assert.equal(state.undoUntil,now+60000);now+=59999;ctx.undoRemoval();assert.deepEqual(state.favorites,[{id:'b'}]);assert.equal(toast.hidden,true);
 ctx.removeFavorite('b');now+=60000;ctx.undoRemoval();assert.equal(state.favorites.length,0);assert.equal(toast.hidden,true);assert.equal(state.deletedFavorite,null);assert.equal(saves,4);
});
test('the full map draws every leg and leaves public place layers out of the route view',async()=>{
 const journey={legs:[ride('wl:1','29B','Floridsdorf'),ride('wl:2','U6','Siebenhirten')]};
 const state={selected:journey,stops:[]},elements=new Map();
 const $=id=>{if(!elements.has(id))elements.set(id,{setAttribute(){}});return elements.get(id);};
 let options,plotted,stationId;
 const ctx=vm.createContext({
  state,$,settings:{publicToilets:true,drinkingWater:true},
  openSharedStation:id=>{stationId=id;},
  createJourneyMap:async input=>{
   options=input;
   return {draw(value){plotted=value;return {hasGeometry:true,schematic:false};}};
  }
 });
 vm.runInContext(source.slice(source.indexOf('async function setRouteView('),source.indexOf('function clearWalkMaps(')),ctx);
 await ctx.setRouteView('map');
 assert.equal($('journeyRouteMapPanel').hidden,false);
 assert.equal(plotted,journey);
 assert.equal(options.publicPlaceSettings,undefined);
 assert.equal(options.getPublicPlaceStart,undefined);
 options.onStation({id:'wl:2'});
 assert.equal(stationId,'wl:2');
});
test('a walking map draws exactly its selected section and does not plan or request another route',async()=>{
 const journey={legs:[{...walk,geometry:'first'},ride('wl:1','U1','A'),{...walk,geometry:'second'}]},state={selected:journey,stops:[],walkMaps:new Map()},elements=new Map();let plotted=null,destroyed=0;
 for(let index of [0,2]){const attrs={};elements.set('button'+index,{dataset:{walkToggle:String(index)},setAttribute:(k,v)=>attrs[k]=v,getAttribute:k=>attrs[k]});elements.set('journeyWalkPanel-'+index,{hidden:true});elements.set('journeyWalkMap-'+index,{});elements.set('journeyWalkMapStatus-'+index,{});}
 const steps={querySelector:selector=>elements.get('button'+selector.match(/\d+/)[0]),querySelectorAll:()=>[elements.get('button0'),elements.get('button2')]};
 const ctx=vm.createContext({state,settings:{},document:{hidden:false},$:id=>id==='journeySteps'?steps:elements.get(id),openStation(){},createJourneyMap:async()=>({draw:value=>{plotted=value;return {hasGeometry:true,schematic:false};},destroy(){destroyed++;}})});
 vm.runInContext(source.slice(source.indexOf('function clearWalkMaps('),source.indexOf('function closePicker(')),ctx);await ctx.toggleWalkMap(2);assert.equal(plotted.legs.length,1);assert.equal(plotted.legs[0].geometry,'second');assert.equal(elements.get('journeyWalkPanel-2').hidden,false);await ctx.toggleWalkMap(2);assert.equal(destroyed,1);assert.equal(state.walkMaps.size,0);
});
test('routine departure updates preserve expanded walking maps and update only the current time slots',()=>{
 const journey={legs:[walk,ride('wl:1','U1','A')]},state={selected:journey,station:null,favorites:[],renderedJourney:journey,renderedWalk:null,walk:null,renderedName:'Gespeicherte Route',from:{},walkMaps:new Map([[0,{map:{}}]])},slot={dataset:{liveLeg:'1'},innerHTML:'old'};let rebuilt=0,cleared=0;
 const ui=new Map(),steps={querySelectorAll:()=>[slot],set innerHTML(value){rebuilt++;}};const $=id=>{if(id==='journeySteps')return steps;if(!ui.has(id))ui.set(id,{setAttribute(){}});return ui.get(id);};
 const ctx=vm.createContext({state,$,clearWalkMaps:()=>cleared++,journeyTrafficNotices:()=>[],journeyNoticeMarkup:()=>'',journeyPathKey:()=>'',escape:String,badge:()=>'',liveMarkup:()=>'<span>new LIVE</span>'});vm.runInContext(source.slice(source.indexOf('function showSteps('),source.indexOf('function renderCurrent(')),ctx);ctx.showSteps();assert.equal(rebuilt,0);assert.equal(cleared,0);assert.equal(state.walkMaps.size,1);assert.ok(slot.innerHTML.includes('new LIVE'));
});

test('tapping an A-to-B boarding stop opens the planned direction; non-boarding stops still open all departures',()=>{
 const opera={id:'wl:oper',name:'Oper, Karlsplatz U'},brunnenmarkt={id:'wl:brunnenmarkt',name:'Brunnenmarkt'};
 const from={stopId:opera.id,name:opera.name},to={stopId:brunnenmarkt.id,name:brunnenmarkt.name};
 const tram={from,to,mode:'tram',route:'2',towards:'Wien Dornbach'};
 const bus={from,to,mode:'bus',route:'N46',towards:'Dr.-Karl-Renner-Ring'};
 const state={stops:[opera,brunnenmarkt],selected:{legs:[walk,tram,bus,{...tram,towards:''}]}};
 const calls=[];let click;
 const context=vm.createContext({state,escape:String,stationName:p=>p.name,openSharedStation:(...args)=>calls.push(args),$:()=>({addEventListener:(type,fn)=>{if(type==='click')click=fn;}})});
 const between=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
 vm.runInContext(between('function stopName(', 'function liveMarkup(')+between("$('journeySteps').addEventListener('click'", "$('journeyStationBack').addEventListener"),context);
 const open=html=>{
  const [,type,value]=html.match(/data-journey-(leg|station)="([^"]+)"/);
  const control={dataset:{[type==='leg'?'journeyLeg':'journeyStation']:value}};
  click({target:{closest:()=>control}});return calls.at(-1);
 };
 const boarding=context.stopName(from,1);
 assert.match(boarding,/data-journey-leg="1".*Oper, Karlsplatz U/);
 assert.match(source,/journey-leg-station journey-schematic-stop">\$\{stopName\(leg\.from,index\)\}/);
 assert.deepEqual(JSON.parse(JSON.stringify(open(boarding).slice(0,2))),[opera.id,{route:'2',mode:'tram',towards:'Wien Dornbach'}]);
 assert.deepEqual(JSON.parse(JSON.stringify(open(context.stopName(from,2)).slice(0,2))),[opera.id,{route:'N46',mode:'bus',towards:bus.towards}]);
 assert.match(context.stopName(to),/data-journey-station="wl:brunnenmarkt"/);
 assert.deepEqual(open(context.stopName(to)).slice(0,2),[brunnenmarkt.id,null]);
 assert.deepEqual(open(context.stopName(from,3)).slice(0,2),[opera.id,null]);
});
