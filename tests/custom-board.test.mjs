import test from 'node:test';
import assert from 'node:assert/strict';
import {matchesBoardFilters, boardFilters} from '../pwa/src/board-filters.mjs';
import {boardPoint, readCustomBoards, sanitizeCustomBoard, writeCustomBoards} from '../pwa/src/custom-board-model.mjs';
import {providerLink} from '../pwa/src/board-cards.mjs';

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
 assert.equal(new URL(providerLink({mode:'coach'}, {})[1]).hostname,'global.flixbus.com');
 assert.equal(new URL(providerLink({mode:'rail',operator:'WESTbahn Management GmbH'}, {})[1]).hostname,'westbahn.at');
 assert.equal(new URL(providerLink({mode:'rail'}, {})[1]).hostname,'infotogo.oebb.at');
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
