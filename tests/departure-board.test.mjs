import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createDepartureBoard, departuresForBoard} from '../pwa/src/departure-board.mjs';
import {createBoardCalls, sharedLineCalls} from '../pwa/src/board-calls.mjs';
import {createBoardCards, createTripDetails} from '../pwa/src/board-cards.mjs';
import {createIntercityBoard} from '../pwa/src/intercity-board.mjs';
import {walkingHint, walkingReferenceRings} from '../pwa/src/custom-board-map.mjs';
import {favoriteKey} from '../pwa/src/core.mjs';

const now = Date.parse('2026-11-23T12:00:00+01:00');
const stop = {id: 'wl:60205201', provider: 'wl', rbl: ['5909', '5933']};
const favorite = {stopId: stop.id, route: 'WLB', towards: 'Baden Josefsplatz', mode: 'tram'};
const departure = (offset, extra = {}) => ({
 provider: 'wl', rbl: '5909', route: 'LB', mode: 'tram', towards: 'Baden Josefspl.',
 actual: new Date(now+offset*60_000).toISOString(), label: 'LIVE', ...extra
});
const base = {walking: 5, reserve: 2, reachableOnly: true, now, quality: row => row.label};

test('a board favorite respects its exact halt, direction, walking time and reserve', () => {
 const missed = departure(6), reached = departure(7), planned = departure(8, {label:'FAHRPLAN'});
 const stale = departure(10, {label:'ÄLTER'});
 const wrongWay = departure(9, {rbl:'5933', towards:'Wien Oper'});
 const differentStop = departure(9, {rbl:'5907'});
 const result = departuresForBoard({stop, favorite}, [planned, stale, missed, reached, wrongWay, differentStop], base);
 assert.deepEqual(result.map(row => row.departure), [reached, planned]);
 assert.deepEqual(result.map(row => row.label), ['LIVE', 'FAHRPLAN']);
 assert.deepEqual(departuresForBoard({stop, favorite}, [reached], {...base, walking:null}), []);
});

test('a station board shows the next four departures in time order and keeps status labels', () => {
 const past = departure(-1), stale = departure(1, {label:'ÄLTER'});
 const rows = [departure(60), departure(12), departure(8), departure(2), stale, past];
 const board = departuresForBoard({stop, favorite:{stopId:stop.id}}, rows, {...base, reachableOnly:false});
 assert.deepEqual(board.map(r => (r.when-now)/60_000), [1, 2, 8, 12]);
 assert.equal(board[0].label, 'ÄLTER');
});

test('the rendered board includes a station clock, a compact countdown, and the source quality', () => {
 const doc = new EventTarget(), selection = {favorite: {stopId: stop.id}, stop: {...stop, name: 'Baden <Josefsplatz>'}};
 doc.documentElement = {};
 const row = {...departure(1), actual: new Date(Date.now() + 30_000).toISOString(),
  calls:['Erster Halt', 'Zweiter <Halt>', 'Dritter Halt', 'Vierter Halt']};
 const rail = {id:'rail:at:49:123',kind:'rail',name:'Baden Bahnhof'};
 const railRow = {departure:{mode:'rail',route:'S2',towards:'Wien',actual:row.actual},when:Date.parse(row.actual),label:'FAHRPLAN'};
 const elements = new Map();
 const dialog = Object.assign(new EventTarget(), {
  open: false, ownerDocument: doc, dataset: {},
  show() { this.open = true; },
  querySelector(selector) {
   if (!elements.has(selector)) {
    elements.set(selector, Object.assign(new EventTarget(), {
     classList: {toggle() {}}, querySelectorAll: () => [], querySelector: this.querySelector.bind(this),
     setAttribute() {}, removeAttribute() {},
    }));
   }
   return elements.get(selector);
  }
 });
 const board = createDepartureBoard({dialog, getEntries: () => [selection], getCity: () => 'wien', getDepartures: () => [row],
  getFavoriteTransit: () => new Map([[favoriteKey(selection.favorite), {station:rail,rows:[railRow]}]]),
  getReserve: () => 1, getError: () => '', quality: item => item.label, badge: route => '<b>'+route+'</b>', onVisibility() {}});
 board.show();
 const clock = elements.get('#boardClock');
 assert.match(clock.textContent, /^\d{2}:\d{2}$/);
 assert.ok(Number.isFinite(Date.parse(clock.dateTime)));
 const markup = elements.get('#boardCards').innerHTML;
 assert.match(markup, /Baden &lt;Josefsplatz&gt;.*<b>LB<\/b>/);
 assert.match(markup, /data-quality="LIVE">LIVE/);
 assert.match(markup, /aria-hidden="true">1<span class="departure-board-minute-unit"> min/);
 assert.match(markup, /class="departure-board-sr-only">In 1 Minute</);
 assert.doesNotMatch(markup, /Nächste Halte|Erster Halt|Vierter Halt/);
 assert.match(markup, /Datenquelle Wiener Linien/);
 assert.match(markup, /Baden Bahnhof.*class="board-service">S2<\/strong>/);
});

test('an unchanged compact board still opens newly available stops in the trip details', () => {
 let click, opened, calls = [];
 const grid = {addEventListener(type,handler) { click = handler; }};
 const cards = createBoardCards(grid, route => route, trip => { opened = trip; }, () => calls);
 const card = {station:{...stop,name:'Badner Bahn'},now,
  rows:[{departure:departure(1),when:now+60_000,label:'LIVE'}]};
 cards([card]);
 const compact = grid.innerHTML;
 calls = ['Nächster Halt', 'Weiterer Halt'];
 cards([card]);
 assert.equal(grid.innerHTML,compact);
 click({target:{closest: () => ({dataset:{boardTrip:'0'}})}});
 assert.deepEqual(opened.calls,calls);
});

test('the local departure board targets only the requested station without changing stored favorites', () => {
 const document = Object.assign(new EventTarget(),{documentElement:{}});
 const nodes = new Map();
 const get = selector => {
  if (!nodes.has(selector)) nodes.set(selector,Object.assign(new EventTarget(),{
   classList:{toggle(){}},querySelectorAll:()=>[],querySelector:get,setAttribute(){},removeAttribute(){},
  }));
  return nodes.get(selector);
 };
 const dialog = Object.assign(new EventTarget(),{
  open:false,ownerDocument:document,dataset:{},querySelector:get,
  show(){this.open=true;},
  close(){this.open=false;this.dispatchEvent(new Event('close'));},
 });
 const localStation={...stop,name:'Stadtbushalt'};
 const actual = new Date(Date.now()+60_000).toISOString();
 const selections=[];
 const board=createDepartureBoard({dialog,getEntries:()=>[],getCity:()=>'wien',
  getLocalStation:id=>id===stop.id?localStation:null,
  getDepartures:()=>[departure(1,{route:'13A',mode:'bus',actual}),departure(1,{rbl:'other',route:'14A',actual})],
  quality:row=>row.label,badge:route=>route,getError:()=>'',onVisibility(){},
  onBoardSelection:value=>selections.push(value),store:{getItem(){},setItem(){assert.fail('Temporary station must not be stored');}},
 });
 board.show('stadtverkehr',{station:stop.id});
 assert.deepEqual(board.targets(),[localStation]);
 assert.deepEqual(selections.at(-1),{kind:'local',city:'wien',station:stop.id});
 assert.match(get('#boardCards').innerHTML,/Stadtbushalt.*13A/);
 assert.doesNotMatch(get('#boardCards').innerHTML,/14A/);
 board.close();
 assert.equal(get('#boardLocalView').hidden,true);
 board.show('stadtverkehr',{station:'wrong'});
 assert.deepEqual(selections.at(-1),{kind:'favorites'});
});

test('Wiener Linien use the forward sequence at the actual station and stop at an uncertain branch', async () => {
 const load = filename => JSON.parse(readFileSync(new URL('../pwa/data/line-maps/wien/'+filename, import.meta.url)));
 const index = load('index.json'), line = index.lines.find(item => item.route === '29B' && item.mode === 'bus');
 const data = load(line.file), station = {id:'wl:60201917', provider:'wl'};
 const row = {provider:'wl', mode:'bus', route:'29B', towards:'Floridsdorf S U', actual:'2026-11-27T08:00:00Z'};
 const names = sharedLineCalls(data, row, station);
 assert.equal(names.at(-1), 'Floridsdorf S U');
 assert.ok(names.length >= 3);
 assert.ok(!names.includes('Paukerwerkstraße'));
 const matching = data.patterns.find(pattern => pattern.towards === 'Floridsdorf');
 const start = matching.stops.findIndex(stop => stop.id === station.id);
 const divergent = {...matching, stops: [...matching.stops.slice(0,start+2), {id:'extra', name:'Anderer Verlauf'}]};
 assert.deepEqual(sharedLineCalls({patterns:[matching, divergent]}, row, station), names.slice(0,1));
 assert.deepEqual(sharedLineCalls(data, {...row, towards:'Anderes Ziel'}, station), []);
 let requests = 0;
 const calls = createBoardCalls({metadata:async () => ({})}, {index:async () => index, line:async () => {
  requests++;
  return {data};
 }});
 assert.deepEqual(calls(row, station), []);
 assert.deepEqual(calls(row, station), []);
 await new Promise(setImmediate);
 assert.deepEqual(calls(row, station), names);
 assert.deepEqual(calls({...row, via:['Nur ein gemeldeter Zwischenhalt'], provider:'rail'}, station), []);
 assert.equal(requests, 1);
});

test('intercity typing narrows station options without querying departures until selection', async t => {
 const catalogue = JSON.parse(readFileSync(new URL('../pwa/data/intercity/stations.json', import.meta.url)));
 const original = globalThis.fetch, requests = [];
 globalThis.fetch = async path => {
  requests.push(path);
  if (path.startsWith('./data/')) return Response.json(catalogue);
  const id = new URL(path, 'https://foama.example').searchParams.get('station');
  return Response.json({station:id,departures:[]});
 };
 t.after(() => { globalThis.fetch = original; });
 const nodes = new Map(), selections = [];
 const get = selector => {
  if (!nodes.has(selector)) nodes.set(selector, Object.assign(new EventTarget(), {
   children:[], querySelector:get, querySelectorAll:() => [], select() {},
   setAttribute(key, value) { this[key] = value; }, removeAttribute(key) { delete this[key]; },
  }));
  return nodes.get(selector);
 };
 const board = createIntercityBoard({
  dialog:{ownerDocument:{}, open:true, querySelector:get}, getCity:()=>'wien',
  renderCards() {}, setSettings() {}, onSelection:chosen=>selections.push(chosen),
 });
 board.show('rail',{city:'linz', station:'rail:at:44:41164'});
 await new Promise(setImmediate);
 const search = get('#intercityStationSearch'), station = get('#intercityStationResults');
 const initial = requests.length;
 assert.match(search.value, /Wien Hauptbahnhof/);
 assert.equal(station.hidden, true);
 search.dispatchEvent(new Event('focus'));
 assert.equal(search['aria-expanded'], 'true');
 assert.match(station.innerHTML, /Wien Hauptbahnhof/);
 assert.doesNotMatch(station.innerHTML, /Linz Hauptbahnhof/);
 assert.equal(selections[0].city,'wien');
 assert.ok(requests.slice(1).every(path => !path.includes('41164')));
 search.value = 'siemensstrasse';
 search.dispatchEvent(new Event('input'));
 assert.match(station.innerHTML, /Wien Siemensstraße/);
 assert.doesNotMatch(station.innerHTML, /Wien Hauptbahnhof/);
 assert.equal(requests.length, initial);
 assert.equal(selections.length, 1);
 search.dispatchEvent(Object.assign(new Event('keydown', {cancelable:true}), {key:'Enter'}));
 assert.equal(selections.at(-1).station, 'rail:at:49:1248');
 assert.ok(requests.length > initial);
 assert.equal(search.value, 'Wien Siemensstraße');
 assert.equal(station.hidden, true);
 await new Promise(setImmediate);
 search.value = 'nicht-vorhanden';
 search.dispatchEvent(new Event('input'));
 assert.equal(station.hidden, true);
 assert.equal(get('#intercityStationMatches').textContent, 'Keine passende Station gefunden.');
 search.dispatchEvent(Object.assign(new Event('keydown', {cancelable:true}), {key:'Escape'}));
 assert.equal(search.value, 'Wien Siemensstraße');
 assert.equal(selections.length, 2);
 search.value = 'westbahnhof';
 search.dispatchEvent(new Event('input'));
 assert.match(station.innerHTML, /Wien Westbahnhof/);
 station.closest = () => ({dataset:{stationIndex:'0'}});
 station.dispatchEvent(new Event('click'));
 assert.equal(search.value, 'Wien Westbahnhof');
 assert.equal(selections.length, 3);
 board.close();
});

test('nearby railway and coach choices are sorted by location and only load a board after a choice', async t => {
 const {stations} = JSON.parse(readFileSync(new URL('../pwa/data/intercity/stations.json', import.meta.url)));
 const requests = [], fixes = [], selections = [];
 t.mock.method(globalThis, 'fetch', async path => {
  requests.push(path);
  if (path.startsWith('./data/')) return Response.json({stations});
  const id = new URL(path, 'https://foama.example').searchParams.get('station');
  return Response.json({station:id, departures:[]});
 });
 const geolocation = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
 Object.defineProperty(navigator, 'geolocation', {configurable:true, value:{
  getCurrentPosition(resolve, reject) { fixes.push({resolve, reject}); },
 }});
 t.after(() => {
  if (geolocation) Object.defineProperty(navigator, 'geolocation', geolocation);
  else delete navigator.geolocation;
 });
 const nodes = new Map(), document = {hidden:false, defaultView:{isSecureContext:true}};
 const get = selector => {
  if (!nodes.has(selector)) nodes.set(selector, Object.assign(new EventTarget(), {
   ownerDocument:document, children:[], querySelector:get, querySelectorAll:() => [],
   setAttribute() {}, removeAttribute() {}, focus() { this.focused = true; },
  }));
  return nodes.get(selector);
 };
 const board = createIntercityBoard({
  dialog:{ownerDocument:document, open:true, querySelector:get}, getCity:() => 'wien',
  renderCards() {}, setSettings() {}, onSelection:selection => selections.push(selection),
 });
 t.after(() => board.close());
 const click = element => element.dispatchEvent(new Event('click'));
 const yieldUi = () => new Promise(setImmediate);
 const nearestButton = get('#intercityNearby');
 const matches = get('#intercityStationResults'), panel = get('#intercityNearbyResults'), list = get('ul');
 const positionAt = stop => ({coords:{latitude:stop.lat, longitude:stop.lon, accuracy:20}});
 const ids = () => [...list.innerHTML.matchAll(/data-nearby-id="([^"]+)"/g)].map(match => match[1]);
 const rail = stations.find(stop => stop.id === 'rail:at:49:1248');
 const coach = stations.find(stop => stop.kind === 'coach' && stop.city === 'wien' && stop.name.includes('Erdberg'));

 board.show('rail'); await yieldUi();
 assert.equal(fixes.length, 0);
 assert.equal(nearestButton.disabled, false);
 const before = requests.length;
 click(nearestButton);
 assert.equal(matches.hidden, true);
 fixes.at(-1).resolve(positionAt(rail)); await yieldUi();
 assert.equal(ids()[0], rail.id);
 assert.equal(ids().length, 6);
 assert.ok(ids().every(id => id.startsWith('rail:')));
 assert.match(list.innerHTML, /Luftlinie/);
 assert.equal(selections.length, 1);
 assert.equal(requests.length, before);
 list.closest = () => ({dataset:{nearbyId:rail.id}});
 click(list);
 assert.equal(selections.at(-1).station, rail.id);
 assert.equal(get('#intercityStationSearch').value, rail.name);
 assert.equal(nearestButton.focused, true);
 assert.equal(panel.hidden, true);
 assert.ok(requests.some(path => path.includes(encodeURIComponent(rail.id))));

 click(nearestButton);
 const obsolete = fixes.at(-1);
 board.show('coach'); await yieldUi();
 obsolete.resolve(positionAt(rail)); await yieldUi();
 assert.equal(panel.hidden, true);
 click(nearestButton);
 fixes.at(-1).resolve(positionAt(coach)); await yieldUi();
 assert.equal(ids()[0], coach.id);
 assert.ok(ids().every(id => id.startsWith('coach:')));
 assert.equal(selections.at(-1).kind, 'coach');
 click(nearestButton);
 click(nearestButton);
 fixes.at(-1).reject({code:1}); await yieldUi();
 assert.match(get('[role="status"]').textContent, /Standortfreigabe blockiert/);
 const search = get('#intercityStationSearch');
 search.value = 'Erdberg';
 search.dispatchEvent(new Event('input'));
 assert.equal(matches.hidden, false);
 assert.equal(panel.hidden, true);
 assert.match(matches.innerHTML, /Erdberg/);
});

test('own board walking labels use the routed distance and identify the direct-distance fallback', () => {
 const origin = {lat:48.269, lon:16.427}, station = {lat:48.2695, lon:16.428};
 assert.equal(walkingHint(origin, station, 4.5, 435), 'ca. 6 Min. zu Fuß · 435 m');
 assert.equal(walkingHint(origin, station, 4.5, 435, {compact:true}), 'ca. 6 Min. · 435 m');
 assert.match(walkingHint(origin, station, 4.5), /^\d+ m Luftlinie$/);
 assert.equal(walkingHint(null, station, 4.5, 435), '');
 assert.deepEqual(walkingReferenceRings(4.5), [{minutes:5,radius:375},{minutes:10,radius:750}]);
 assert.deepEqual(walkingReferenceRings(6), [{minutes:5,radius:500},{minutes:10,radius:1000}]);
 assert.deepEqual(walkingReferenceRings(null), []);
});

test('trip details use one departure time for equal clocks and disclose the following stops on demand', () => {
 const elements = new Map();
 const dialog = {
  open: false,
  showModal() { this.open = true; },
  querySelector(selector) {
   if (!elements.has(selector)) elements.set(selector, new EventTarget());
   return elements.get(selector);
  },
 };
 const render = createTripDetails(dialog, route => '<b>'+route+'</b>');
 const station = {name:'Paukerwerkstraße',provider:'wl',city:'wien'};
 const departure = {mode:'bus',provider:'wl',route:'29B',towards:'Floridsdorf S U',platform:'2',
  scheduled:'2026-11-27T12:13:00Z',actual:'2026-11-27T12:13:00Z'};
 const calls = ['Franz-Sebek-Straße','Kaisergrund','Ferdinand-Platzer-Gasse','Großjedlersdorf','Floridsdorf S U'];
 render({departure, station, calls, label:'LIVE'});
 assert.equal(elements.get('#boardTripRoute').innerHTML,'<b>29B</b>');
 assert.equal(elements.get('#boardTripOrigin').textContent,'ab Paukerwerkstraße');
 const content = elements.get('#boardTripContent');
 assert.match(content.innerHTML,/data-state="live">Live-Prognose/);
 assert.match(content.innerHTML,/>13:13<\/time>/);
 assert.doesNotMatch(content.innerHTML,/Planmäßig/);
 assert.match(content.innerHTML,/Steig <strong>2<\/strong>/);
 assert.match(content.innerHTML,/<details class="board-trip-path"><summary>Nächste Halte \(5\)<\/summary><ol[^>]*><li>Franz-Sebek-Straße.*Kaisergrund.*Ferdinand-Platzer-Gasse.*Großjedlersdorf.*<\/ol><\/details>/s);
 assert.match(content.innerHTML,/Betreiber und Datenquelle Wiener Linien/);
 render({departure:{...departure,actual:'2026-11-27T12:17:00Z'}, station, calls, label:'LIVE'});
 assert.match(content.innerHTML,/Planmäßig 13:13 · \+4 Min\./);
});

test('the board stays open when fullscreen is denied and exits page fullscreen when closed', async () => {
 const document = new EventTarget();
 const setFullscreen = element => {
  document.fullscreenElement = element;
  document.dispatchEvent(new Event('fullscreenchange'));
 };
 let denied = true;
 const page = {async requestFullscreen() {
  if (denied) throw new TypeError('Fullscreen denied');
  setFullscreen(this);
 }};
 Object.assign(document, {documentElement: page, fullscreenEnabled: true, fullscreenElement: null,
  async exitFullscreen() { setFullscreen(null); }});
 const button = new EventTarget(), label = {textContent:'Vollbild'}, status = {textContent:''};
 const elements = new Map([['#boardFullscreen', button], ['#boardFullscreenLabel', label], ['#boardStatus', status]]);
 function querySelector(selector) {
  if (!elements.has(selector)) elements.set(selector, Object.assign(new EventTarget(), {querySelector,setAttribute(){},removeAttribute(){}}));
  return elements.get(selector);
 }
 const dialog = Object.assign(new EventTarget(), {open: true, ownerDocument: document, querySelector});
 const board = createDepartureBoard({dialog, onVisibility() {}});
 button.dispatchEvent(new Event('click'));
 await new Promise(setImmediate);
 assert.equal(board.open, true);
 assert.match(status.textContent, /Vollbildwechsel abgelehnt/);

 denied = false;
 button.dispatchEvent(new Event('click'));
 await new Promise(setImmediate);
 assert.equal(document.fullscreenElement, page);
 assert.equal(label.textContent, 'Vollbild beenden');
 assert.equal(button.title, label.textContent);
 assert.equal(status.textContent, '');

 dialog.open = false;
 dialog.dispatchEvent(new Event('close'));
 assert.equal(document.fullscreenElement, null);
 assert.equal(label.textContent, 'Vollbild');
 assert.equal(button.title, label.textContent);
});
