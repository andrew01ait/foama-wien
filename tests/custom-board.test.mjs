import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {matchesBoardFilters, boardFilters, intercityBoardUrl} from '../pwa/src/board-filters.mjs';
import {boardPoint, boardQueryKey, boardStationsForCity, readCustomBoards, sanitizeCustomBoard, writeCustomBoards} from '../pwa/src/custom-board-model.mjs';
import {providerLink} from '../pwa/src/board-cards.mjs';
import {mergeCustomBoardDepartures} from '../pwa/src/custom-board.mjs';

test('a custom work board retains a station with both bus directions, multi-destination train filters and a map point', () => {
 const board = sanitizeCustomBoard({id:'work',name:' In der Arbeit ',origin:{name:'Kartenpunkt',lat:48.26,lon:16.42},stations:[
  {id:'wl:60201917',kind:'local',city:'wien',name:'Paukerwerkstraße',line:'29B'},
  {id:'rail:at:49:1248',kind:'rail',city:'wien',name:'Wien Siemensstraße',destinations:['Wien Praterstern','Gänserndorf Bahnhof']},
 ]});
 const memory = new Map();
 const store = {getItem:key=>memory.get(key), setItem:(key,value)=>memory.set(key,value)};
 writeCustomBoards(store,[board],board.id);
 assert.deepEqual(readCustomBoards(store),{boards:[board],selected:board.id});
 assert.equal(board.name,'In der Arbeit');
 assert.equal(boardPoint({lat:900,lon:16}),null);
 for (const towards of ['Floridsdorf S U','Großfeldsiedlung U']) assert.ok(matchesBoardFilters({route:'29B',towards},board.stations[0]));
 assert.ok(!matchesBoardFilters({route:'29A',towards:'Floridsdorf'},board.stations[0]));
 assert.ok(matchesBoardFilters({mode:'coach',route:'919'},boardFilters('919','')));
 assert.ok(!matchesBoardFilters({mode:'coach',route:'N919',number:'919'},boardFilters('919','')));
 assert.ok(matchesBoardFilters({route:'S2',towards:'Mödling',calls:['Wien Praterstern','Wien Hauptbahnhof']},board.stations[1]));
 assert.ok(matchesBoardFilters({route:'S1',towards:'Gänserndorf'},board.stations[1]));
 assert.ok(!matchesBoardFilters({route:'S1',towards:'Stadlau'},board.stations[1]));
 assert.ok(matchesBoardFilters({mode:'rail',route:'S2',scheduledRoute:'S 23997',towards:'Mödling'},boardFilters('23997','')));
 assert.ok(matchesBoardFilters({route:'S 23939',lineName:'S1',towards:'Praterstern'},boardFilters('S1','')));
 assert.ok(!matchesBoardFilters({mode:'rail',route:'S2',scheduledRoute:'S 23997',towards:'Mödling'},boardFilters('S1','')));
});

test('the detail links distinguish FlixBus, Westbahn and an ÖBB station board', () => {
 const {stations} = JSON.parse(readFileSync(new URL('../pwa/data/intercity/stations.json',import.meta.url)));
 const linkAt = name => providerLink({mode:'rail'},stations.find(station => station.name === name && station.kind === 'rail'))[1];
 assert.equal(new URL(providerLink({mode:'coach'}, {})[1]).hostname,'global.flixbus.com');
 assert.equal(new URL(providerLink({mode:'rail',operator:'WESTbahn Management GmbH'}, {})[1]).hostname,'westbahn.at');
 assert.equal(linkAt('Wien Meidling'),'https://infotogo.oebb.at/de/~8103107~');
 assert.equal(linkAt('Wien Hauptbahnhof'),'https://infotogo.oebb.at/de/~8101003~');
 assert.equal(linkAt('Wien Siemensstraße'),'https://infotogo.oebb.at/de/~8102807~');
 assert.equal(linkAt('Wien Rennweg'),'https://bahnhof.oebb.at/bahnhof/wien/rennweg');
 assert.equal(providerLink({mode:'rail'}, {providerId:'8100514'})[1],'https://bahnhof.oebb.at/de/suche');
});

test('older multi-city boards keep their entries while active-city filters accept several lines and destinations', () => {
 const board = sanitizeCustomBoard({id:'cities',name:'Pendeln',stations:[
  {id:'rail:at:49:1248',kind:'rail',city:'wien',name:'Wien Siemensstraße',line:'S1, S2, s 1',destinations:['Wien Praterstern','Mistelbach']},
  {id:'rail:at:44:41164',kind:'rail',city:'linz',name:'Linz Hauptbahnhof',line:'S1'},
 ]});
 const [entry] = boardStationsForCity(board,'wien');
 assert.deepEqual(boardStationsForCity(board,'linz'),[board.stations[1]]);
 assert.equal(board.stations.length,2);
 assert.deepEqual(sanitizeCustomBoard(JSON.parse(JSON.stringify(board))),board);
 const url = new URL(intercityBoardUrl(entry.id,entry),'https://board.example/');
 assert.deepEqual(url.searchParams.getAll('linie'),['S1','S2']);
 assert.deepEqual(url.searchParams.getAll('ziel'),['Wien Praterstern','Mistelbach']);
 assert.equal(boardQueryKey(entry),boardQueryKey({...entry,line:'s2, s1'}));
 assert.ok(matchesBoardFilters({mode:'rail',route:'S1',towards:'Wien Praterstern'},entry));
 assert.ok(matchesBoardFilters({mode:'rail',route:'S2',towards:'Mistelbach'},entry));
 assert.ok(!matchesBoardFilters({mode:'rail',route:'S3',towards:'Mistelbach'},entry));
 assert.ok(!matchesBoardFilters({mode:'rail',route:'S2',towards:'Laa/Thaya'},entry));
});

test('custom station operator selections survive saving and match canonical operators independently of line and destination', () => {
 const station = {id:'rail:at:49:1248',kind:'rail',city:'wien',name:'Wien Siemensstraße'};
 const input = {id:'operators',name:'Betreiberwahl',stations:[
  {...station, operators:['OEBB Personenverkehr AG', 'ÖBB', 'WESTbahn Management GmbH'], destinations:['Wien Praterstern']},
  {...station, operators:['WESTbahn'], destinations:['Wien Praterstern']},
 ]};
 const board = sanitizeCustomBoard(input), filters = board.stations[0];
 assert.equal(board.stations.length, 2);
 assert.deepEqual(filters.operators, ['ÖBB','WESTbahn']);
 assert.deepEqual(sanitizeCustomBoard(JSON.parse(JSON.stringify(board))), board);
 const train = {mode:'rail', route:'S1', towards:'Wien Praterstern'};
 assert.ok(matchesBoardFilters({...train,operator:'ÖBB-Personenverkehr AG'},filters));
 assert.ok(matchesBoardFilters({...train,operator:'Westbahn'},filters));
 assert.ok(!matchesBoardFilters({...train,operator:'Raaberbahn'},filters));
 assert.ok(!matchesBoardFilters({...train,operator:'ÖBB',towards:'Wien Floridsdorf'},filters));
 const url = new URL(intercityBoardUrl(station.id, filters), 'https://board.example/');
 assert.deepEqual(url.searchParams.getAll('betreiber'), ['ÖBB','WESTbahn']);
});

test('the combined board orders all stations by departure and keeps only one copy of a matching trip at each station', () => {
 const train = {route:'S 23939', mode:'rail', towards:'Wien Praterstern', operator:'ÖBB-Personenverkehr AG', scheduled:'2026-11-27T12:30:00Z'};
 const planned = {departure:train, label:'FAHRPLAN', when:Date.parse(train.scheduled)};
 const live = {departure:{...train,operator:'ÖBB',route:'S1',scheduledRoute:train.route}, label:'LIVE', when:planned.when+60_000};
 const bus = {departure:{route:'29B',mode:'bus',towards:'Floridsdorf',scheduled:'2026-11-27T12:25:00Z'}, label:'LIVE', when:planned.when-300_000};
 const rail = {id:'rail:at:49:1248',name:'Wien Siemensstraße'}, local = {id:'wl:60201917',name:'Paukerwerkstraße'};
 const next = mergeCustomBoardDepartures([
  {station:rail, scheduleSource:'Mobilitätsverbünde Österreich', rows:[planned]},
  {station:local, rows:[bus]},
  {station:rail, scheduleSource:'Mobilitätsverbünde Österreich', rows:[live]},
  {station:{id:'rail:other',name:'Anderer Bahnhof'},rows:[planned]},
 ]);
 assert.deepEqual(next.map(row => [row.station.name,row.label]), [['Paukerwerkstraße','LIVE'],['Anderer Bahnhof','FAHRPLAN'],['Wien Siemensstraße','LIVE']]);
 assert.equal(next.at(-1).scheduleSource,'Mobilitätsverbünde Österreich');
});

test('an intercity board paints the available timetable even when live data fails', async () => {
 const {fetchIntercityBoard} = await import('../pwa/src/intercity-board.mjs');
 const station = 'rail:at:49:1248';
 const observed = [];
 const timetable = {station,departures:[{route:'S1',towards:'Gänserndorf'}]};
 const result = await fetchIntercityBoard(station,boardFilters('S1',['Gänserndorf']),new AbortController().signal,{
  onSchedule:data=>observed.push(data),
  fetcher:async url=>{
   const query = new URL(url,'https://board-test.example').searchParams;
   assert.equal(query.get('linie'),'S1');
   assert.equal(query.get('ziel'),'Gänserndorf');
   return query.get('ansicht')==='fahrplan' ? Response.json(timetable) : new Response(null,{status:503});
  },
 });
 assert.deepEqual(observed,[timetable]);
 assert.deepEqual(result,{...timetable,liveUnavailable:true});
});

test('departure labels distinguish providers and classes without treating the data source as the operator', async () => {
 const {tripIdentity} = await import('../pwa/src/board-identity.mjs');
 assert.deepEqual(tripIdentity({mode:'rail',lineName:'S1',operator:'OEBB Personenverkehr AG Kundenservice',source:'trainboard'}),
  {mode:'sbahn',operator:'ÖBB',label:'S-Bahn'});
 assert.equal(tripIdentity({mode:'rail',route:'REX 1901'}).mode,'regional');
 assert.equal(tripIdentity({mode:'rail',route:'NJ 205'}).mode,'long');
 assert.equal(tripIdentity({mode:'rail',route:'Zug',operator:'Nahreisezug',source:'trainboard'}).operator,undefined);
 assert.equal(tripIdentity({mode:'bus',route:'29B'},{provider:'wl'}).operator,'Wiener Linien');
 assert.equal(tripIdentity({mode:'coach',route:'919'}).operator,'FlixBus');
});
