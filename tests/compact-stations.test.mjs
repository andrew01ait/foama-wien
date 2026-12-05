import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {compactNearby, compactFavorites, compactRows, compactPreview, compactTripMarkup, compactCardMarkup, createCompactFeed} from '../pwa/src/compact-stations.mjs';
import {buildFavoriteCatalog} from '../pwa/src/favorite-transit.mjs';
import {favoriteEntries, groupFavoriteEntries} from '../pwa/src/favorite-state.mjs';

const data = async file => JSON.parse(await readFile(new URL('../pwa/data/'+file,import.meta.url)));
const stations = (await data('intercity/stations.json')).stations;
const urban = (await data('stops.json')).stops;
const rail = stations.find(s=>s.name==='Wien Siemensstraße');
const local = urban.find(s=>s.name==='Siemensstraße S');
const settings = {modes:{bus:true,sbahn:true,regional:true},radius:300};
const now = Date.parse('2026-11-27T08:08:00+01:00');
const iso = minutes => new Date(now+minutes*60_000).toISOString();
const train = (route,min,towards='Wien Praterstern',extra={}) => ({mode:'rail',route,towards,scheduled:iso(min),actual:iso(min),source:'gtfs',platform:'1',...extra});
const bus = (min,extra={}) => ({mode:'bus',route:'31A',towards:'Kagraner Platz',source:'gtfs',stopId:local.id,provider:'wl',scheduled:iso(min),actual:iso(min),...extra});
const options = {now,modes:settings.modes,quality:d=>d.quality||'FAHRPLAN'};
const board = departures => ({station:rail.id,departures,validUntil:'20261212'});
const [station] = compactNearby([local],stations,'wien',rail,settings);
const context = {now,walk:()=> '2 Min. Fußweg',badge:route=>route,reach:()=>({status:'tight'}),calls:d=>d.calls,saved:false};

test('Siemensstraße combines the actual stop IDs, picks one of each source and keeps the station list chronological',()=>{
 assert.equal(station.stop.id,local.id);
 assert.equal(station.remote.id,rail.id);
 const rows = compactRows(station,[bus(2),bus(4),bus(2)],board([train('S1',7),train('REX 23057',8),train('RJ 79',3)]),options);
 assert.deepEqual(rows.map(r=>r.departure.route),['31A','31A','S1','REX 23057']);
 assert.deepEqual(compactPreview(rows).map(r=>r.departure.route),['31A','S1']);
 const markup=compactCardMarkup(station,rows,context);
 assert.equal((markup.match(/data-compact-trip=/g)||[]).length,2);
 assert.match(markup,/Gleis 1 · Fahrplan · Knapp/);
 assert.match(markup,/Siemensstraße S/);
 assert.equal(compactNearby([local],stations,'wien',rail,{...settings,modes:{bus:true}})[0].remote,undefined);
 const separate = compactNearby([{...local,name:'Anderer Halt'}],stations,'wien',rail,settings);
 assert.deepEqual(separate.map(c=>c.stop.id),[local.id,rail.id]);
 assert.deepEqual(compactPreview(rows.slice(2)),rows.slice(2));
});

test('a saved railway direction is matched by its own station, line and destination even if the nearby mode is off',()=>{
 const catalogue=buildFavoriteCatalog([local],stations,'wien');
 const favorites=[{stopId:rail.id,route:'S1',mode:'sbahn',towards:'Wien Praterstern'}];
 const groups=groupFavoriteEntries(favoriteEntries(favorites,catalogue.stations).map(entry=>({...entry,groupStop:catalogue.representative(entry.favorite.stopId)})));
 const [saved]=compactFavorites(groups,catalogue.linkedRail,{modes:{sbahn:false}});
 assert.equal(saved.stop.id,local.id);assert.equal(saved.remote.id,rail.id);
 assert.equal(saved.filters.headsign,'Wien Praterstern');
 const rows=compactRows(saved,[bus(3)],board([train('S1',2,'Wien Leopoldau'),train('S2',3),train('S1',4)]),options);
 assert.deepEqual(rows.map(r=>[r.departure.route,r.departure.towards]),[['S1','Wien Praterstern']]);
});

test('live, stale, missing predictions, cancellations and expired timetables are evaluated per departure',()=>{
 const live=train('S1',6,'Wien Praterstern',{actual:iso(7),realtime:iso(7),fetchedAt:iso(0),calls:['Wien Floridsdorf']});
 const cancelled=train('REX 23057',8,'Mistelbach',{cancelled:true,fetchedAt:iso(-1),calls:['Wien Floridsdorf']});
 const stale=train('S2',9,'Wien Leopoldau',{actual:iso(12),realtime:iso(12),fetchedAt:iso(-4)});
 const rows=compactRows(station,[],board([live,cancelled,stale,train('R 9',1,'Baden',{cancelled:true,fetchedAt:iso(-4)})]),options);
 assert.deepEqual(rows.map(r=>[r.label,r.when]),[['LIVE',now+7*60_000],['Fällt aus',now+8*60_000],['FAHRPLAN',now+9*60_000]]);
 const detail=compactTripMarkup(rows[0],context);
 for(const part of ['08:15','Gleis 1','+1 Min.','Plan 08:14','Nächster Halt','Wien Floridsdorf','Als Favorit speichern'])assert.ok(detail.includes(part),part);
 assert.doesNotMatch(compactTripMarkup(rows[1],context),/Nächster Halt|Knapp/);
 assert.deepEqual(compactRows(station,[],{...board([stale]),validUntil:'20261126'},options),[]);
 const localStale=compactRows(station,[bus(2,{quality:'ÄLTER',actual:iso(9)})],null,options);
 assert.deepEqual(localStale.map(r=>[r.label,r.when]),[['FAHRPLAN',now+2*60_000]]);
});

test('only visible stations fetch, one live cycle per minute or two in saving mode; aborts and late responses cannot overwrite the board',async()=>{
 let at=now;const requests=[],saved=[];
 const feed=createCompactFeed({onChange(){},time:()=>at,readPlan:async()=>null,writePlan:async(_key,value)=>saved.push(value),
  fetchBoard:(id,filters,signal,{onSchedule})=>new Promise((done,fail)=>requests.push({id,filters,signal,onSchedule,done,fail}))});
 feed.update([]);assert.equal(requests.length,0);
 feed.update([station]);feed.update([station]);assert.equal(requests.length,1);
 requests[0].onSchedule(board([train('S1',7)]));
 assert.equal(feed.entry(station).board.departures.length,1);
 assert.equal(saved.length,1);
 feed.update([]);assert.ok(requests[0].signal.aborted);
 requests[0].done(board([]));await new Promise(setImmediate);
 assert.equal(feed.entry(station).board.departures.length,1);
 feed.update([station]);at+=59_999;feed.update([station]);assert.equal(requests.length,1);
 at++;feed.update([station]);assert.equal(requests.length,2);
 requests[1].fail(Error('offline'));await new Promise(setImmediate);
 assert.equal(feed.entry(station).board.departures.length,1);
 at+=60_000;feed.update([station],{saving:true});assert.equal(requests.length,2);
 at+=60_000;feed.update([station],{saving:true});assert.equal(requests.length,3);
 feed.pause();assert.ok(requests[2].signal.aborted);
});

test('an offline restart uses a stored station timetable and discards departed rows without scheduling a request',async()=>{
 let requests=0,reads=0;
 const feed=createCompactFeed({onChange(){},time:()=>now,online:()=>false,readPlan:async()=>{reads++;return board([train('S1',-2),train('S2',5)]);},
  fetchBoard:()=>{requests++;}});
 feed.update([station]);await new Promise(setImmediate);feed.update([station]);
 assert.equal(requests,0);assert.equal(reads,1);
 const rows=compactRows(station,[],feed.entry(station).board,options);
 assert.deepEqual(rows.map(row=>[row.departure.route,row.label]),[['S2','FAHRPLAN']]);
});


test('an ambiguous station identity keeps the bus and rail cards separate in both views',()=>{
 const similar = {...local, id:'urban:second', ifopt:rail.id.slice(5)};
 const ambiguous = [{...local, ifopt:similar.ifopt}, similar];
 const nearby = compactNearby(ambiguous,[rail],'wien',rail,settings);
 assert.deepEqual(nearby.map(card=>[card.stop.id,card.remote?.id]),[[local.id,undefined],[similar.id,undefined],[rail.id,rail.id]]);
 const catalogue = buildFavoriteCatalog(ambiguous,[rail],'wien');
 assert.equal(catalogue.linkedRail(local.id),undefined);
 assert.equal(catalogue.representative(rail.id).id,rail.id);
});

test('a railway direction previously saved under an urban stop still resolves to its rail timetable',()=>{
 const catalogue = buildFavoriteCatalog([local],[rail],'wien');
 const legacy = {stopId:local.id,route:'S1',towards:'Wien Leopoldau'};
 const groups = groupFavoriteEntries(favoriteEntries([legacy],catalogue.stations));
 const [card] = compactFavorites(groups,catalogue.linkedRail,{modes:{sbahn:false}});
 const rows = compactRows(card,[bus(2)],board([train('S1',5),train('S1',3,legacy.towards)]),options);
 assert.deepEqual(rows.map(row=>[row.station.id,row.departure.towards]),[[rail.id,legacy.towards]]);
});

test('opening the full station from a directional favorite obtains all planned directions inside the live cooldown',async()=>{
 const favorite = {...station, filters:{line:'S1',destinations:[],headsign:'Wien Praterstern'}};
 let live=0,plans=0;
 const calls=[train('S1',4),train('S2',6,'Wien Leopoldau')];
 const feed=createCompactFeed({onChange(){},time:()=>now,readPlan:async()=>null,writePlan:async()=>{},
  fetchBoard:async()=>{live++;return board(calls.slice(0,1));},
  fetchSchedule:async(_id,filters)=>{plans++;assert.equal(filters.line,'');return board(calls);}});
 feed.update([favorite]);await new Promise(setImmediate);
 feed.update([station]);await new Promise(setImmediate);feed.update([station]);
 assert.equal(live,1);assert.equal(plans,1);
 assert.deepEqual(feed.entry(station).board.departures,calls);
});
