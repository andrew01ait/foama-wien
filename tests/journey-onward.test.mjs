import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {journeyBranch,journeyTransfers} from '../pwa/src/journey-variants.mjs';
import {mountOnwardSearch,onwardOptions,onwardRequest} from '../pwa/src/journey-onward.mjs';
import {journeyWalkHeading,journeyWalkPosition} from '../pwa/src/journey-overview.mjs';
import {journeyTripStopsDisclosure} from '../pwa/src/journey-trip-stops.mjs';

const time=min=>new Date(Date.UTC(2026,10,19,8,min)).toISOString();
const point=name=>({name,stopId:name});
const section=(route,from,to,start,end)=>({
 mode:route?'metro':'walk',route,towards:to,from:point(from),to:point(to),startTime:time(start),endTime:time(end),durationSeconds:(end-start)*60
});
const route=(...legs)=>({legs,startTime:legs[0].startTime,endTime:legs.at(-1).endTime,transfers:Math.max(0,legs.filter(l=>l.route&&!l.staySeated).length-1),walkSeconds:0});
const walk=section('','A','Einstieg',0,3),first=section('U6','Einstieg','Umstieg 1',4,10);
const across=section('','Umstieg 1','Bahnsteig B',10,12),second=section('U4','Bahnsteig B','Umstieg 2',13,19);
const across2=section('','Umstieg 2','Bahnsteig C',19,21),last=section('U1','Bahnsteig C','Ziel',22,30);
const selected=route(walk,first,across,second,across2,last);
const atStart=route(walk,section('U3','Einstieg','Ziel',4,33));
const atFirst=route(walk,first,across,section('31','Bahnsteig B','Ziel',13,31));
const atSecond=route(walk,first,across,second,across2,section('5','Bahnsteig C','Ziel',22,35));
const source=readFileSync(new URL('../pwa/src/journey-page.mjs',import.meta.url),'utf8');

test('start and all transfer disclosures precede the relevant walks, also for a saved route',()=>{
 for(const savedPath of [false,true]){
  const journey={...selected,savedPath};
  const state={selected:journey,family:[journey,atStart,atFirst,atSecond],from:walk.from,to:last.to,stops:[],favorites:[],openNotices:new Set(),walk:null};
  const ui=new Map();
  function $(id){if(!ui.has(id))ui.set(id,{setAttribute(){},querySelectorAll(){return [];}});return ui.get(id);}
  const ctx=vm.createContext({state,$,journeyBranch,journeyTransfers,journeyTripStopsDisclosure,journeyWalkHeading,journeyWalkPosition,escape:String,stationName:p=>p.name,stopName:p=>p.name,badge:l=>l.route,
   rides:j=>j.legs.filter(l=>l.mode!=='walk'),minutes:s=>Math.ceil(s/60),clock:()=>'',date:()=>'',summary:()=>'',liveMarkup:()=>'',journeyPathKey:()=>'',journeyTrafficNotices:()=>[],journeyNoticeMarkup:()=>'',renderRouteOverview(){},comparisonMarkup:()=>'',clearWalkMaps(){}});
  vm.runInContext(source.slice(source.indexOf('function variantChoices('),source.indexOf('function renderCurrent(')),ctx);
  ctx.showSteps();
  const html=$('journeySteps').innerHTML;
  assert.match(html,/data-walk-toggle="0" aria-expanded="false" aria-controls="journeyWalkPanel-0".*?Fußweg zum Einstieg.*?3 Min\..*?id="journeyWalkPanel-0" class="journey-walk-panel" hidden/s);
  assert.match(html,/journey-detail-ride.*?Einstieg.*?U6.*?Richtung Umstieg 1/s);
  assert.match(html,/journey-detail-boarding"><span class="journey-schematic-kind">Einstieg<\/span>(?:<span class="journey-leg-meta">.*?<\/span>)?<\/div><h3 class="journey-leg-station.*?>Einstieg<\/h3><button[^>]+journey-connection-heading/s);
  assert.match(html,/journey-detail-ride-line">U6(?:<span class="journey-schematic-duration">6 Min\.<\/span>)?<\/span><span class="journey-schematic-direction">Richtung Umstieg 1<\/span>/);

  const order=['data-variant-slot="origin"','data-walk-toggle="0"','data-live-leg="1"','data-variant-slot="arrival-1"','data-walk-toggle="2"','data-live-leg="3"','data-variant-slot="arrival-3"','data-walk-toggle="4"'];
  let previous=-1;
  for(const marker of order){const position=html.indexOf(marker);assert.ok(position>previous,marker);previous=position;}
  assert.deepEqual([...html.matchAll(/data-journey-variant="(\d+)"/g)].map(m=>m[1]),['1','2','3','2','3']);
  assert.deepEqual([...html.matchAll(/data-onward-leg="(\d+)"/g)].map(m=>m[1]),['1','3']);
  assert.match(html,/3 Alternativen für die ganze Route/);
  assert.match(html,/Ab Umstieg 2 weiter mit 5/);
  assert.match(html,/1 Alternative ab Umstieg 2/);
  assert.equal(ctx.variantsMarkup([],'arrival-3',new Set(),3).includes('Weiterfahrt ab Umstieg 2 suchen'),true);
  assert.equal(journeyBranch(selected,atSecond).candidateLegIndex,4);
 }
});

test('transfer actions exclude through services, final walks and walking-only routes, and include changes without a walk',()=>{
 const through={...second,staySeated:true};
 assert.deepEqual(journeyTransfers(route(first,through,last,walk)),[1]);
 assert.deepEqual(journeyTransfers(route(walk)),[]);
 assert.deepEqual(journeyTransfers(route(walk,first,across)),[]);
 assert.deepEqual(journeyTransfers(selected),[1,3]);
 const missed=route(walk,{...first,startTime:time(2),endTime:time(7)},section('D','Umstieg 1','Ziel',8,35));
 assert.equal(journeyBranch(selected,missed).slot,'origin');
});

const context={journey:selected,index:1,destination:{name:'Ziel',lat:48.2,lon:16.4},stops:[{id:'Umstieg 1',lat:48.1,lon:16.3}],settings:{modes:{metro:true},speed:4.5,buffer:1},known:[selected.legs.slice(2),atFirst.legs.slice(2)]};
test('onward planning starts at the alighting platform and original target, never before arrival or now',()=>{
 const before=Date.parse(time(5)),request=onwardRequest(context,before);
 assert.deepEqual(request.from,{lat:48.1,lon:16.3});assert.deepEqual(request.to,{lat:48.2,lon:16.4});assert.equal(request.time,time(10));assert.equal(request.arriveBy,false);
 assert.deepEqual(request.modes,context.settings.modes);
 const incoming={...first,to:{...first.to,lat:48.11,lon:16.31}};
 assert.deepEqual(onwardRequest({...context,journey:route(walk,incoming,last)},before).from,{lat:48.11,lon:16.31});
 assert.equal(onwardRequest(context,Date.parse(time(15))).time,time(15));
 const saved={...selected,savedPath:true,legs:selected.legs.map(({startTime,endTime,...leg})=>leg)};
 assert.equal(onwardRequest({...context,journey:saved},before).time,time(5));
 assert.throws(()=>onwardRequest({...context,stops:[]},before),/Kartenpunkt/);
});

test('comparison keeps complete reachable onward itineraries and removes the known paths and repeated departures',()=>{
 const newPath=route(section('D','Umstieg 1','Ziel',11,28));
 const later=route(section('D','Umstieg 1','Ziel',21,38));
 const earlier=route(section('5','Umstieg 1','Ziel',9,17));
 const choices=onwardOptions([later,earlier,route(...context.known[0]),newPath,route(...context.known[1])],Date.parse(time(10)),context.known);
 assert.deepEqual(choices,[newPath]);
 assert.strictEqual(choices[0],newPath);
});

test('the transfer search loads on demand, survives failures and discards closed or paused responses',async()=>{
 const controls=new Map(),document={hidden:false};
 function element(){return {listeners:{},replaceChildren(){this.innerHTML='';},addEventListener(type,fn){this.listeners[type]=fn;}};}
 const dialog=Object.assign(element(),{open:false,ownerDocument:document,showModal(){this.open=true;},close(){this.open=false;this.listeners.close();},querySelector(key){if(!controls.has(key))controls.set(key,element());return controls.get(key);}});
 const pending=[],client={abort(){},plan(request){return new Promise((resolve,reject)=>pending.push({request,resolve,reject}));}};
 const view=mountOnwardSearch({dialog,client,stationName:p=>p.name,escape:String,badge:l=>l.route,clock:t=>t.slice(11,16),date:t=>t.slice(0,10),minutes:s=>Math.ceil(s/60)});
 const status=dialog.querySelector('[role="status"]'),results=dialog.querySelector('[data-onward-results]'),retry=dialog.querySelector('[data-onward-retry]');
 assert.equal(pending.length,0);
 const firstQuery=view.open(context);view.close();
 const nextQuery=view.open({...context,index:3,stops:[{id:'Umstieg 2',lat:48.12,lon:16.32}]});
 pending[0].resolve({journeys:[]});await firstQuery;assert.match(status.textContent,/gesucht/);
 pending[1].reject(new Error('Planer ausgelastet'));await nextQuery;assert.equal(retry.hidden,false);assert.equal(status.textContent,'Planer ausgelastet');
 retry.listeners.click();view.pause();pending[2].resolve({journeys:[]});await new Promise(resolve=>setImmediate(resolve));assert.equal(status.textContent,'Suche angehalten.');
 const finalQuery=view.open(context);
 const iso=pending[3].request.time;
 const leg={...last,route:'D',startTime:iso,endTime:new Date(Date.parse(iso)+600000).toISOString()};
 pending[3].resolve({journeys:[route(leg)]});await finalQuery;
 assert.match(results.innerHTML,/D Richtung Ziel/);assert.match(results.innerHTML,/Bahnsteig C/);assert.match(status.textContent,/Ein weiterer Weg/);
 const empty=view.open(context);pending[4].resolve({journeys:[]});await empty;assert.equal(results.innerHTML,'');assert.match(status.textContent,/keinen weiteren Weg/);
});
