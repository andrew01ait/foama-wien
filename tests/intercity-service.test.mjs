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
import {overlayBlaBlaCar, parseBlaBlaCarRealtime} from '../cloudflare/src/blablacar-realtime.mjs';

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
 assert.equal(board.liveUnavailable,true);
 assert.ok(board.departures.every(row => row.source === 'gtfs' && !row.realtime));
});

test('mapped rail stations include their platform groups and reject wrong stops and schedule-only rows', async () => {
 const station = catalogue.stations.find(item => item.name === 'Wien Hauptbahnhof' && item.kind === 'rail');
 const floridsdorf = catalogue.stations.find(item => item.name === 'Wien Floridsdorf');
 const mitte = catalogue.stations.find(item => item.name === 'Wien Mitte-Landstraße');
 const huetteldorf = catalogue.stations.find(item => item.name === 'Wien Hütteldorf');
 assert.equal(floridsdorf.providerId,'8100236');
 assert.equal(mitte.providerId,'8100449');
 assert.equal(huetteldorf.providerId,'8100447');
 const db = localD1();
 const env = {DB:db, INTERCITY_CATALOG:catalogue, INTERCITY_DATA:async () => []};
 const updates = [
  {line:'REX 6',stationId:station.providerId,stationName:'Wien Hbf (Bahnsteige 3-12)'},
  {line:'S2',stationId:'8101590',stationName:'Wien Hbf (Bahnsteige 1-2)'},
  {line:'S4',stationId:station.providerId,stationName:'Gänserndorf Bahnhof'},
  {line:'S3',stationId:'8101590',stationName:'Wien Hbf (Bahnsteige 1-2)',realtime:false,estimatedTime:time(10)},
 ].map(row => ({
  operator:'ÖBB', destination:'Wien Meidling', vehicleType:'SUBURBAN',
  realtime:true, scheduledTime:time(10), estimatedTime:time(11), ...row,
 }));
 const fetcher = async url => {
  const {pathname,searchParams} = new URL(url);
  assert.equal(pathname,'/api/at/departures');
  assert.equal(searchParams.get('stationId'),station.providerId);
  return Response.json({success:true,meta:{timestamp:time()},data:updates});
 };
 const query = new URLSearchParams({station:station.id});
 try {
  const url = 'https://platforms-test.example/api/intercity/board?';
  const options = {now,cache:null,fetcher};
  const board = await (await intercityApi(new Request(url+query),env,options)).json();
  assert.deepEqual(board.departures.map(row => row.route),['REX 6','S2']);
  assert.equal(board.liveUnavailable,undefined);
  query.set('linie','S3');
  const filtered = await (await intercityApi(new Request(url+query),env,options)).json();
  assert.deepEqual(filtered.departures,[]);
  assert.equal(filtered.liveUnavailable,true);
 } finally { db.close(); }
});

test('rail boards resolve a station alias and only accept its named platform groups', async () => {
 const station = catalogue.stations.find(item => item.name === 'Wien Handelskai');
 const db = localD1();
 const env = {DB:db, INTERCITY_CATALOG:catalogue, INTERCITY_DATA:async () => []};
 const fetcher = async url => {
  const {pathname,searchParams} = new URL(url);
  if (pathname === '/api/at/stations') return Response.json({success:true,data:[
   {id:'1292001',name:'Wien Handelskai Bahnhst (U)',type:'train_station',location:{latitude:station.lat,longitude:station.lon}},
   {id:'8100000',name:'Wien Handelskai',type:'train_station',location:{latitude:station.lat+0.1,longitude:station.lon}},
  ]});
  assert.equal(pathname,'/api/at/departures');
  assert.equal(searchParams.get('stationId'),'1292001');
  const departure = (line,stationId,stationName) => ({
   line, stationId, stationName, operator:'ÖBB', destination:'Wien Floridsdorf', vehicleType:'SUBURBAN',
   realtime:true, scheduledTime:time(10), estimatedTime:time(11),
  });
  return Response.json({success:true,meta:{timestamp:time()},data:[
   departure('S2','8101934','Wien Handelskai Bahnhst (Bahnsteige 1-2)'),
   departure('S45','8101947','Wien Handelskai Bahnhst (Bahnsteige 11-12)'),
   departure('S1','8100001','Wien Traisengasse Bahnhst (Bahnsteige 1-2)'),
  ]});
 };
 try {
  const query = new URLSearchParams({station:station.id});
  const response = await intercityApi(new Request('https://alias-test.example/api/intercity/board?' + query),env,{now,cache:null,fetcher});
  assert.equal(response.status,200);
  const {departures} = await response.json();
  assert.deepEqual(departures.map(({route,source}) => [route,source]),[['S2','trainboard'],['S45','trainboard']]);
 } finally { db.close(); }
});

test('rail boards verify the three earliest unresolved trains at the boarding stop and retain the timetable otherwise', async () => {
 const station = catalogue.stations.find(item => item.name === 'Wien Meidling' && item.kind === 'rail');
 const db = localD1();
 const departure = (number, offset, extra = {}) => ({
  tripId:'trip-' + number, tripNumber:String(number), stationId:station.providerId, stationName:'Wien Meidling Bahnhof',
  vehicleType:'REGIONAL', line:'REX 1', operator:'ÖBB', destination:'Wien Hbf (Bahnsteige 1-2)',
  scheduledTime:time(offset), estimatedTime:time(offset), realtime:false, ...extra,
 });
 const board = [
  departure(429,29), departure(409,9), departure(418,18),
  departure(407,7), departure(405,5), departure(405,5),
  departure(406,6,{stationName:'Wien Hauptbahnhof'}), departure(399,-1),
  departure(403,3,{actualTime:time(4),estimatedTime:null,realtime:true}),
 ];
 const strings = ['ÖBB','Wien Hauptbahnhof','2','rail','',...board.map(row => 'REX '+row.tripNumber)];
 const slice = {days:[['20261126',now/1000]],calendar:['1'],strings,stations:{[station.id]:board
  .filter((row,index) => index !== 5 && index !== 6).map(row => [
   0,(Date.parse(row.scheduledTime)-now)/1000,strings.indexOf('REX '+row.tripNumber),1,2,4,4,0,3,0,
  ])}};
 const env = {DB:db, INTERCITY_CATALOG:catalogue, INTERCITY_DATA:async () => [slice]};
 const cached = new Map(), asked = [];
 const cache = {
  match:async request => cached.get(request.url)?.clone(),
  put:async (request,response) => cached.set(request.url, response.clone()),
 };
 const fetcher = async url => {
  const {pathname,searchParams} = new URL(url);
  if (pathname === '/api/at/departures') return Response.json({success:true,meta:{timestamp:time()},data:board});
  assert.equal(pathname,'/api/at/trip');
  const id = searchParams.get('tripId');
  asked.push(id);
  const row = board.find(item => item.tripId === id);
  const call = {stationId:station.providerId,stationName:station.name,scheduledDeparture:row.scheduledTime};
  const stops = id === 'trip-405' ? [{...call,estimatedDeparture:time(8),actualPlatform:'3'}] :
   id === 'trip-407' ? [{...call,estimatedDeparture:time(7)}, {...call,stationName:'Wien Hauptbahnhof',estimatedDeparture:time(8)}] :
    [{...call,cancelled:true}];
  return Response.json({success:true,meta:{timestamp:time()},data:{id,realtime:id !== 'trip-405',stops}});
 };
 const query = headsign => new Request('https://rail-trip.example/api/intercity/board?' + new URLSearchParams({
  station:station.id,...(headsign ? {richtung:headsign} : {}),
 }));
 try {
  const settings = {now,cache,fetcher};
  const data = await (await intercityApi(query(),env,settings)).json();
  assert.deepEqual(asked,['trip-405','trip-407','trip-409']);
  const byNumber = number => data.departures.find(row => (row.number || row.route.split(' ').at(-1)) === number);
  assert.equal(byNumber('403').actual,time(4));
  assert.equal(byNumber('405').actual,time(8));
  assert.equal(byNumber('405').platform,'3');
  assert.equal(byNumber('407').source,'gtfs');
  assert.equal(byNumber('409').cancelled,true);
  assert.equal(byNumber('418').source,'gtfs');
  const filtered = await (await intercityApi(query('Wien Hauptbahnhof'),env,settings)).json();
  assert.ok(filtered.departures.some(row => row.number === '405' && row.realtime === time(8)));
  assert.equal(asked.length,3);
 } finally { db.close(); }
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

test('a coach board supplements individual FlixBus forecasts with Trainboard and keeps uncovered trips on schedule', async () => {
 const station = catalogue.stations.find(item => item.kind === 'coach' && item.city === 'wien' && item.providerId);
 const strings = ['123','N456','789','Graz','','direct-trip','alpha','coach','FlixBus'];
 const slice = {days:[['20261126', now/1000]], calendar:['1'], strings,
  stations:{[station.id]:[0,1,2].map(i => [0,600+i*600,i,3,4,i === 0 ? 5 : 4,6,2,7,8])}};
 const descriptor = [...string(1,'direct-trip'), ...string(3,'20261126')];
 const stop = [...integer(1,2), ...message(3,integer(1,60)), ...string(4,'alpha')];
 const tripUpdate = [...message(1,descriptor), ...message(2,stop)];
 const bytes = Uint8Array.from([...message(1,integer(3,now/1000)), ...message(2,message(3,tripUpdate))]);
 const bus = (line, offset, vehicleType) => ({
  line, stationId:station.providerId, operator:'FlixBus', destination:'Graz', vehicleType, realtime:true,
  scheduledTime:time(offset), estimatedTime:time(offset+5),
 });
 const db = localD1(), requests = [];
 const env = {DB:db, INTERCITY_CATALOG:catalogue, INTERCITY_DATA:async () => [slice]};
 const fetcher = async url => {
  const path = new URL(url).pathname;
  requests.push(path);
  if (path.endsWith('/trip-update')) return new Response(bytes);
  assert.equal(path,'/api/flixbus/departures');
  return Response.json({success:true, meta:{timestamp:time()},
   data:[bus('123',10,'BUS'),bus('N456',20,'NIGHT_BUS')]});
 };
 try {
  const query = new URLSearchParams({station:station.id});
  const response = await intercityApi(new Request('https://coach-test.example/api/intercity/board?' + query),env,{now,cache:null,fetcher});
  assert.equal(response.status,200);
  assert.equal(requests.length,2);
  const {departures} = await response.json();
  assert.deepEqual(departures.map(({route,source,realtime}) => [route,source,realtime]), [
   ['123','flix-rt',time(11)], ['N456','trainboard',time(25)], ['789','gtfs',null],
  ]);
 } finally { db.close(); }
});

test('BlaBlaCar uses departure predictions from the exact dated trip, stop, order and scheduled time', () => {
 const call = {stopPointRef:{value:'VIE'},order:3,aimedDepartureTime:time(10),expectedDepartureTime:time(14),departureStatus:'DELAYED'};
 const payload = {status:true,responseTimestamp:time(),validUntil:time(1),estimatedJourneyVersionFrame:[
  {recordedAtTime:time(),estimatedVehicleJourney:[{datedVehicleJourneyRef:{value:'5130:2026-11-26'},
   estimatedCalls:{estimatedCall:[call,{...call,order:7,departureStatus:'NO_REPORT'}]}}],
  },
 ]};
 const snapshot = parseBlaBlaCarRealtime(payload,'VIE',now);
 const planned = {route:'5130',stopId:'VIE',sequence:3,serviceDay:'20261126',scheduled:time(10),source:'gtfs'};
 const rows = overlayBlaBlaCar([planned,{...planned,stopId:'GRZ'},{...planned,serviceDay:'20261127'},
  {...planned,sequence:7},{...planned,scheduled:time(11)}],snapshot);
 assert.deepEqual(rows.map(row=>row.source),['blablacar-rt','gtfs','gtfs','gtfs','gtfs']);
 assert.equal(rows[0].actual,time(14));
 assert.equal(parseBlaBlaCarRealtime(payload,'VIE',now+65_000),null);
});

test('nearby rail service filters run before the board limit', async () => {
 const station = catalogue.stations.find(row => row.name === 'Wien Hauptbahnhof' && row.kind === 'rail');
 const strings = ['RJ 45','REX 45','S 45','Ziel','','rail','ÖBB','S1'];
 const events = [...Array.from({length:17},(_,i)=>[0,600+i*30,0,3,4,4,4,0,5,6]),
  [0,1300,1,3,4,4,4,0,5,6],[0,1400,2,3,4,4,4,0,5,6,0,7]];
 const data = {days:[['20261126',now/1000]],calendar:['1'],strings,stations:{[station.id]:events}};
 const env = {INTERCITY_CATALOG:catalogue,INTERCITY_DATA:async () => [data]};
 const query = new URLSearchParams({station:station.id,ansicht:'fahrplan'});
 query.append('zugart','sbahn');
 query.append('zugart','regional');
 const url = 'https://near-rail.example/api/intercity/board?';
 const response = await intercityApi(new Request(url+query),env,{now});
 assert.deepEqual((await response.json()).departures.map(item=>item.route),['REX 45','S 45']);
 query.set('zugart','long');
 assert.equal((await intercityApi(new Request(url+query),env,{now})).status,400);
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
 function request(view, ...lines) {
  const query = new URLSearchParams({station:id, ansicht:view});
  for (const line of lines) query.append('linie', line);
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
  assert.ok(names.connections.some(({route,towards,mode})=>route==='S1'&&towards==='Wien Praterstern'&&mode==='sbahn'));
  assert.ok(names.connections.every(({route})=>route==='S1'));
  assert.ok(names.destinations.includes('Wien Praterstern'));
  assert.ok(names.destinations.some(name=>name.startsWith('Gänserndorf')));
  const multiple = await request('fahrplan','S1','S2');
  const multiRows = (await multiple.json()).departures;
  assert.deepEqual([...new Set(multiRows.map(row=>row.lineName))].sort(),['S1','S2']);
  const pair = await request('auswahl','S1','S2');
  const pairNames = (await pair.json()).destinations;
  assert.ok(pairNames.includes('Wien Praterstern'));
  assert.ok(pairNames.some(name=>name.startsWith('Mistelbach')));
  assert.equal((await request('fahrplan','S1','S2','S3','S4','S5','S6')).status,400);
  assert.equal((await db.prepare("SELECT SUM(count) AS n FROM foama_journey_budget WHERE kind='trainboard'").first()).n,null);
 } finally { db.close(); }
});
