import test from 'node:test';
import assert from 'node:assert/strict';
import {createDepartureBoard, departuresForBoard} from '../pwa/src/departure-board.mjs';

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
 const row = {...departure(1), actual: new Date(Date.now() + 30_000).toISOString()};
 const elements = new Map();
 const dialog = Object.assign(new EventTarget(), {
  open: false, ownerDocument: doc, dataset: {},
  showModal() { this.open = true; },
  querySelector(selector) {
   if (!elements.has(selector)) {
    elements.set(selector, Object.assign(new EventTarget(), {classList: {toggle() {}}, querySelectorAll: () => [], querySelector: this.querySelector.bind(this)}));
   }
   return elements.get(selector);
  }
 });
 const board = createDepartureBoard({dialog, getEntries: () => [selection], getCity: () => 'wien', getDepartures: () => [row],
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
 const button = new EventTarget(), status = {textContent: ''};
 const elements = new Map([['#boardFullscreen', button], ['#boardStatus', status]]);
 const dialog = Object.assign(new EventTarget(), {open: true, ownerDocument: document, querySelector(selector) {
  if (!elements.has(selector)) elements.set(selector, new EventTarget());
  return elements.get(selector);
 }});
 const board = createDepartureBoard({dialog, onVisibility() {}});
 button.dispatchEvent(new Event('click'));
 await new Promise(setImmediate);
 assert.equal(board.open, true);
 assert.match(status.textContent, /füllt das Browserfenster/);

 denied = false;
 button.dispatchEvent(new Event('click'));
 await new Promise(setImmediate);
 assert.equal(document.fullscreenElement, page);
 assert.equal(button.textContent, 'Vollbild beenden');
 assert.equal(status.textContent, '');

 dialog.open = false;
 dialog.dispatchEvent(new Event('close'));
 assert.equal(document.fullscreenElement, null);
 assert.equal(button.textContent, 'Vollbild');
});
