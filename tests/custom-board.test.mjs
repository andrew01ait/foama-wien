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
