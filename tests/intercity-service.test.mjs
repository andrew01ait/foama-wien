import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {intercityApi, timetableRows} from '../cloudflare/src/intercity-service.mjs';
import {fallbackBoard, mergeBoardRows, realtimeBoard, regionalStationId, salzburgObus} from '../cloudflare/src/board-providers.mjs';
import {normalizeRegionalBoard} from '../pwa/src/regional-departures.mjs';
import {overlayFlix, parseFlixRealtime} from '../cloudflare/src/flix-realtime.mjs';
import {localD1} from '../site/local-d1.mjs';
import {CITY_PROFILES} from '../pwa/src/city-profiles.mjs';

const dataPath = name => new URL('../pwa/data/intercity/' + name, import.meta.url);
const timetable = async name => JSON.parse(gunzipSync(await readFile(dataPath(name + '.json.gz'))));
const catalogue = JSON.parse(await readFile(dataPath('stations.json')));
const now = Date.parse('2026-11-26T22:17:00Z');
const time = (offset = 0) => new Date(now + offset * 60_000).toISOString();
const urban = (route, operator, extra = {}) => ({
 line: route, operator, stationId: '455000203', metadata: {parentStationId: '455000200'},
 vehicleType: 'BUS', scheduledTime: time(3), estimatedTime: time(5),
 realtime: true, destination: 'Salzburg Zentrum', ...extra,
});

test('operator filtering uses the station timetable before limiting the board and accepts multiple operators', async () => {
 const id = 'rail:at:49:1248';
 const strings = ['REX 1','Wien Praterstern','','rail','ÖBB-Personenverkehr AG','WESTbahn Management GmbH','Raaberbahn'];
 const slice = {
  days: [['20261126', (now-3600_000)/1000]], calendar:['1'], strings,
  stations:{[id]: [
   ...Array.from({length:18},(_, i) => [0,3600+i*60,0,1,2,2,2,0,3,4]),
   [0,4800,0,1,2,2,2,0,3,5],
   [0,4900,0,1,2,2,2,0,3,6],
  ]},
 };
 const env = {INTERCITY_CATALOG:catalogue,INTERCITY_DATA:async () => [slice]};
 const query = async params => {
  const url = new URL('https://board.example/api/intercity/board');
  url.search = new URLSearchParams({station:id,ansicht:'fahrplan'});
  for (const [key,value] of params) url.searchParams.append(key,value);
  const response = await intercityApi(new Request(url),env,{now});
  return [response.status,await response.json()];
 };
 const [,all] = await query([]);
 assert.deepEqual(all.operators, ['ÖBB','Raaberbahn','WESTbahn']);
 assert.equal(all.departures.length, 16);
 assert.ok(all.departures.every(row => row.operator === strings[4]));
 const [,selected] = await query([['betreiber','WESTbahn'],['betreiber','Raaberbahn'],['ziel','Praterstern']]);
 assert.deepEqual(selected.departures.map(row => row.operator), [strings[5],strings[6]]);
 assert.deepEqual(selected.operators,all.operators);
 assert.equal((await query([['betreiber','']]))[0],400);
});

test('all cities have both station board types and Siemensstraße has departures across the December changeover', async () => {
 for (const city of Object.keys(CITY_PROFILES)) {
  assert.ok(catalogue.stations.some(station => station.kind === 'rail' && station.city === city), city);
  assert.ok(catalogue.stations.some(station => station.kind === 'coach' && station.city === city), city);
 }
 const siemens = catalogue.stations.find(station => station.name === 'Wien Siemensstraße');
 assert.equal(siemens.providerId, '8100796');
 const tables = await Promise.all(['rail-wien-2026','rail-wien-2027'].map(timetable));
 const before = timetableRows(tables, siemens.id, Date.parse('2026-12-12T10:00:00+01:00'));
 const after = timetableRows(tables, siemens.id, Date.parse('2026-12-13T10:00:00+01:00'));
 assert.ok(before.rows.some(row => row.serviceDay === '20261212'));
 assert.ok(after.rows.some(row => row.serviceDay === '20261213'));
 assert.ok(before.rows.some(row => /^\d+$/.test(row.platform)));
});

test('a failed live source leaves scheduled railway departures and an unknown station cannot trigger an upstream call', async () => {
 const env = {INTERCITY_CATALOG: catalogue, INTERCITY_DATA: async () => [await timetable('rail-wien-2026')]};
 const options = {now, cache: null, fetcher: async () => assert.fail('No database or known live station')};
 const request = id => new Request('https://rail-test.example/api/intercity/board?' + new URLSearchParams({station: id}));
 assert.equal((await intercityApi(request('https://example.net/'), env, options)).status, 404);
 const response = await intercityApi(request('rail:at:49:1248'), env, options);
 assert.equal(response.status, 200);
 const board = await response.json();
 assert.ok(board.departures.length >= 4);
 assert.ok(board.departures.every(row => row.source === 'gtfs' && !row.realtime));
});

test('Salzburg live data requires the OBus operator and exact stop; old and schedule-only data stay unlabelled', async () => {
 const db = localD1();
 const stationId = regionalStationId('at:45:50002');
 assert.equal(stationId, '455000200');
 const envelope = {success: true, meta: {timestamp: time()}, data: [
  urban('3','Salzburg AG (OBus)'),
  urban('25','Albus'),
  urban('4','Salzburg AG (OBus)', {stationId: '455999900', metadata: {}}),
  urban('5','Salzburg AG (OBus)', {realtime: false}),
 ]};
 try {
  const rows = await fallbackBoard('salzburg', stationId, {
   env: {DB: db}, cache: null, now, origin: 'https://salzburg-test.example',
   fetcher: async url => {
    assert.equal(new URL(url).pathname, '/api/at/salzburg/departures');
    assert.equal(new URL(url).searchParams.get('stationId'), stationId);
    return Response.json(envelope);
   },
  });
  assert.deepEqual(rows.map(row => row.route), ['3']);
  assert.deepEqual(realtimeBoard(envelope, {stationId, kind: 'salzburg', now: now + 181_000}), []);
  const transitous = {stopTimes: [
   {agencyName:'Salzburg AG (OBus)',mode:'BUS',routeShortName:'3',headsign:'Zentrum',realTime:true,place:{stopId:'at:45:50002:0:3',scheduledDeparture:time(4),departure:time(6)}},
   {agencyName:'Albus',mode:'BUS',routeShortName:'25',headsign:'Zoo',realTime:true,place:{stopId:'at:45:50002:0:3',scheduledDeparture:time(5),departure:time(7)}},
  ]};
  const regional = normalizeRegionalBoard(transitous,{id:'salzburg:at:45:50002',ifopt:'at:45:50002',city:'salzburg'},now,salzburgObus);
  assert.deepEqual(regional.map(row => [row.route, row.quality]).sort(), [['25','schedule'], ['3','live']]);
 } finally { db.close(); }
});

function varint(value) {
 const bytes = [];
 let n = BigInt.asUintN(64, BigInt(value));
 while (n > 127n) { bytes.push(Number(n & 127n) | 128); n >>= 7n; }
 return [...bytes, Number(n)];
}
const integer = (field, value) => [...varint(field << 3), ...varint(value)];
const message = (field, bytes) => [...varint((field << 3) | 2), ...varint(bytes.length), ...bytes];
const string = (field, value) => message(field, new TextEncoder().encode(value));

test('FlixBus matches the direct prediction by trip, service day and exact boarding stop and retains it when the fallback overlaps', () => {
 const descriptor = [...string(1,'trip'), ...string(3,'20261126')];
 const departure = integer(1,-120);
 const stop = [...integer(1,2), ...message(3,departure), ...string(4,'alpha')];
 const tripUpdate = [...message(1,descriptor), ...message(2,stop)];
 const bytes = Uint8Array.from([...message(1,integer(3,now/1000)), ...message(2,message(3,tripUpdate))]);
 const snapshot = parseFlixRealtime(bytes);
 const base = {tripId:'trip', stopId:'alpha', sequence:2, serviceDay:'20261126',
  route:'123', towards:'Wien', mode:'coach', scheduled:time(10), actual:time(10), source:'gtfs'};
 const merged = overlayFlix([base, {...base, stopId:'beta'}, {...base, serviceDay:'20261127'}],snapshot);
 assert.equal(merged[0].actual,time(8));
 assert.equal(merged[0].source,'flix-rt');
 assert.equal(merged[1].source,'gtfs');
 assert.equal(merged[2].source,'gtfs');
 assert.equal(mergeBoardRows([merged[0]], [{...base, source:'trainboard', realtime:time(12), actual:time(12)}])[0].source,'flix-rt');
});

test('destination filtering searches scheduled intermediate stops before trimming a busy board', async () => {
 const station = catalogue.stations.find(item => item.name === 'Wien Siemensstraße' && item.kind === 'rail');
 const tables = await Promise.all(['rail-wien-2026','rail-wien-2027'].map(timetable));
 const now = Date.parse('2026-11-27T08:00:00+01:00');
 const env = {INTERCITY_CATALOG: catalogue, INTERCITY_DATA: async () => tables};
 const query = new URLSearchParams({station: station.id, ziel: 'Wien Handelskai'});
 const request = new Request('https://board-test.example/api/intercity/board?' + query);
 const response = await intercityApi(request, env, {now, cache:null});
 assert.equal(response.status,200);
 const {departures} = await response.json();
 assert.ok(departures.length > 4);
 assert.ok(departures.some(row => !row.towards.includes('Handelskai') && row.calls.includes('Wien Handelskai')));
 assert.ok(departures.every(row => row.towards.includes('Handelskai') || row.calls.includes('Wien Handelskai')));
});

test('Siemensstraße serves timetable-only boards and choice lists independently of live data', async () => {
 const id = 'rail:at:49:1248';
 const tables = await Promise.all(['rail-wien-2026','rail-wien-2027'].map(timetable));
 const now = Date.parse('2026-11-27T11:15:00+01:00');
 const db = localD1();
 const env = {DB: db, INTERCITY_CATALOG: catalogue, INTERCITY_DATA: async () => tables};
 const options = {now, cache: null, fetcher: async () => assert.fail('Timetable and alternatives must be independent of providers')};
 function request(view, line = '') {
  const query = new URLSearchParams({station:id, ansicht:view, linie:line});
  return intercityApi(new Request('https://board-test.example/api/intercity/board?' + query),env,options);
 }
 try {
  const [scheduled, choices] = await Promise.all([request('fahrplan'),request('auswahl','S1')]);
  assert.equal(scheduled.status,200);
  assert.equal(choices.status,200);
  const {departures} = await scheduled.json();
  assert.ok(departures.length && departures.every(row=>row.source==='gtfs'));
  const names = await choices.json();
  assert.ok(names.lines.includes('S1'));
  assert.ok(names.destinations.includes('Wien Praterstern'));
  assert.ok(names.destinations.some(name=>name.startsWith('Gänserndorf')));
  assert.equal((await db.prepare("SELECT SUM(count) AS n FROM foama_journey_budget WHERE kind='trainboard'").first()).n,null);
 } finally { db.close(); }
});
