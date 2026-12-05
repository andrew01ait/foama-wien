import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {commuterPayload,commuterSelection,COMMUTER_FORMAT,watchImportMode,watchImportPayload,WATCH_IMPORT_FORMAT,WATCH_IMPORT_CAPABILITIES} from '../pwa/src/commuter-transfer.mjs';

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

test('the combined QR includes one table and both favorite types, and the individual QRs remain scoped',()=>{
 const {favorites,journeys}=JSON.parse(readFileSync(new URL('./fixtures/transfer-routes-webcrypto.json',import.meta.url))).value;
 for(const [mode,capability] of Object.entries(WATCH_IMPORT_CAPABILITIES))
  assert.equal(watchImportMode(['city-profiles-v1',capability]),mode);
 assert.equal(watchImportMode(['journey-alternatives-v1']),'legacy');
 const all=watchImportPayload('all',favorites,journeys,board);
 assert.equal(all.format,WATCH_IMPORT_FORMAT);
 assert.equal(all.favorites.length,1);
 assert.equal(all.journeys.length,1);
 assert.deepEqual(all.board,commuterPayload(board).board);
 assert.equal(all.board.origin,undefined);
 assert.equal(watchImportPayload('all',[],[],board).board.name,board.name);
 assert.equal(watchImportPayload('all',favorites,journeys,null).board,undefined);
 assert.equal(watchImportPayload('stations',favorites,journeys,board).journeys,undefined);
 assert.equal(watchImportPayload('routes',favorites,journeys,board).favorites.length,0);
 assert.deepEqual(watchImportPayload('commuter',favorites,journeys,board),commuterPayload(board));
 assert.equal(watchImportPayload('legacy',favorites,journeys,board).format,'foama-favorites-v2');
 assert.throws(()=>watchImportPayload('all',[],[],null),/Wähle Daten/);
});
