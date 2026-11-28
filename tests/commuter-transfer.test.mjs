import test from 'node:test';
import assert from 'node:assert/strict';
import {commuterPayload,commuterSelection,COMMUTER_FORMAT} from '../pwa/src/commuter-transfer.mjs';

const entries = [
 {id:'wl:60201248',kind:'local',city:'wien',name:'Siemensstraße S',line:'31A, 30A',destinations:['Kagraner Platz']},
 {id:'rail:at:49:1248',kind:'rail',city:'wien',name:'Wien Siemensstraße',line:'S1',destinations:['Wien Praterstern'],operators:['ÖBB']},
 {id:'coach:unavailable',kind:'coach',city:'wien',name:'Fernbus',line:'N12'},
];
const board = {id:'meine-arbeit',name:'In der Arbeit',origin:{name:'Privat',lat:48.1,lon:16.3},stations:entries};

test('a commuter transfer carries the selected stations and filters while dropping the private walking origin',()=>{
 const bundle=commuterPayload(board);
 assert.equal(bundle.format,COMMUTER_FORMAT);
 assert.deepEqual(Object.keys(bundle.board),['id','name','stations']);
 assert.equal(bundle.board.name,'In der Arbeit');
 assert.equal(bundle.board.stations[0].line,'31A, 30A');
 assert.deepEqual(bundle.board.stations[1].destinations,['Wien Praterstern']);
 assert.deepEqual(bundle.board.stations[1].operators,['ÖBB']);
 assert.deepEqual(commuterSelection(board).available.map(x=>x.id),['wl:60201248','rail:at:49:1248']);
 assert.equal(commuterSelection(board).skipped,1);
 assert.equal(bundle.board.stations.length,3,'the watch can report unavailable entries in its preview');
 assert.equal(board.origin.name,'Privat');
 assert.throws(()=>commuterPayload({...board,stations:[entries[2]]}),/keine Stationen/);
 assert.throws(()=>commuterPayload(null),/gespeicherte Tafel/);
});
