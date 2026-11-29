import {boardCache, fallbackBoard, mergeBoardRows, railRealtimeBoard, TRAINBOARD_WINDOW_MINUTES} from './board-providers.mjs';
import {flixRealtime, overlayFlix} from './flix-realtime.mjs';
import {blaBlaCarRealtime, overlayBlaBlaCar} from './blablacar-realtime.mjs';
import {boardFilters, boardOperators, matchesBoardFilters, MAX_BOARD_LINE_LENGTH, MAX_BOARD_LINES, MAX_BOARD_OPERATORS, stationWords} from '../../pwa/src/board-filters.mjs';
import {boardChoiceLine, boardOperator, tripIdentity} from '../../pwa/src/board-identity.mjs';

const DAY = 86_400_000;
const LIVE_BUDGET_MS = 12_500;
const active = (mask, index) => (parseInt(mask?.[index >>> 2], 16) & 1 << (index % 4)) !== 0;

export function timetableRows(slices, stationId, now, duration = 18 * 3600_000) {
 const result = [], seen = new Set();
 let validUntil = null;
 for (const {days, calendar, strings, stations, paths} of slices) {
  const rows = stations[stationId];
  if (!rows || !days.length) continue;
  if (!validUntil || days.at(-1)[0] > validUntil) validUntil = days.at(-1)[0];
  for (const [index, [serviceDay, midnight]] of days.entries()) {
   const start = midnight * 1000;
   if (start < now - 3 * DAY || start > now + duration) continue;
   for (const [service, seconds, line, destination, track, trip, stop, sequence, mode, agency, path, lineName] of rows) {
    const when = start + seconds * 1000;
    if (when < now - 8 * 3600_000 || when > now + duration || !active(calendar[service], index)) continue;
    const scheduled = new Date(when).toISOString();
    const route = strings[line], towards = strings[destination], platform = strings[track], tripId = strings[trip];
    const key = [route, towards, scheduled, tripId].join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({
     route, towards, platform, scheduled, actual: scheduled, realtime: null, cancelled: false,
     mode: strings[mode], operator: strings[agency], source: 'gtfs',
     tripId, serviceDay, stopId: strings[stop], sequence,
     ...(paths?.[path]?.length ? {calls: paths[path].map(index => strings[index])} : {}),
     ...(strings[lineName] ? {lineName: strings[lineName]} : {}),
    });
   }
  }
 }
 return {rows: result, validUntil};
}

export function visibleRows(rows, now, limit = 16) {
 return rows.filter(row => Date.parse(row.actual) >= now - 30_000 && Date.parse(row.actual) <= now + DAY)
  .sort((a, b) => Date.parse(a.actual) - Date.parse(b.actual)).slice(0, limit);
}

async function realtimeRows(station, planned, options, onPartial) {
 const {now} = options;
 if (station.kind === 'coach') {
  if (station.source === 'blablacar') {
   const snapshot = await blaBlaCarRealtime(station.providerId, options);
   return snapshot ? overlayBlaBlaCar(planned, snapshot) : null;
  }
  const rows = overlayFlix(planned, await flixRealtime(options));
  onPartial(rows);
  const hasUpcoming = rows.some(row => Date.parse(row.actual) >= now - 30_000);
  const hasGap = rows.some(row => {
   const when = Date.parse(row.actual);
   return row.source !== 'flix-rt' && when >= now - 30_000 && when <= now + TRAINBOARD_WINDOW_MINUTES * 60_000;
  });
  if (hasUpcoming && !hasGap) return rows;
  return mergeBoardRows(rows, await fallbackBoard('coach', station.providerId, options));
 }
 const predictions = await railRealtimeBoard(station, options, partial => onPartial(mergeBoardRows(planned, partial)));
 return predictions.length ? mergeBoardRows(planned, predictions) : null;
}

async function withinLiveBudget(load) {
 let timer;
 const controller = new AbortController();
 try {
  return await Promise.race([
   load(controller.signal).catch(() => null),
   new Promise(resolve => { timer = setTimeout(() => { controller.abort(); resolve(null); }, LIVE_BUDGET_MS); }),
  ]);
 } finally { clearTimeout(timer); }
}

function serviceChoices(rows, now, line) {
 const lines = new Set(), destinations = new Map(), connections = new Map();
 for (const row of rows) {
  if (Date.parse(row.scheduled) < now - 30_000) continue;
  const route = boardChoiceLine(row);
  if (route) lines.add(route);
  if (line && !matchesBoardFilters(row, {line, destinations: []})) continue;
  if (route && row.towards) {
   const mode = tripIdentity(row).mode, key = JSON.stringify([route, stationWords(row.towards), mode]);
   const existing = connections.get(key);
   const at = Date.parse(row.scheduled);
   if (!existing || existing.at > at) connections.set(key, {route,towards:row.towards,mode,at});
  }
  for (const [i, name] of [row.towards, ...(row.calls || [])].entries()) {
   const key = stationWords(name);
   if (!key) continue;
   const entry = destinations.get(key) || {name, count: 0, headsign: false};
   entry.count++;
   entry.headsign ||= i === 0;
   destinations.set(key, entry);
  }
 }
 const collator = new Intl.Collator('de-AT', {numeric: true});
 return {lines: [...lines].sort(collator.compare).slice(0, 150),
  connections:[...connections.values()].sort((a,b)=>a.at-b.at).slice(0,160).map(({route,towards,mode})=>({route,towards,mode})),
  destinations: [...destinations.values()].sort((a, b) =>
   Number(b.headsign) - Number(a.headsign) || b.count - a.count || collator.compare(a.name,b.name)).slice(0, 200).map(row => row.name)};
}

function operatorsAtStation(rows, now, station) {
 const names = new Set();
 for (const row of rows) {
  if (Date.parse(row.actual) < now - 30_000) continue;
  const operator = boardOperator(row, station);
  if (operator) names.add(operator);
 }
 return boardOperators(names);
}

export async function intercityApi(request, env, {fetcher = globalThis.fetch, now = Date.now(), cache} = {}) {
 const answer = (body, status = 200) => Response.json(body, {status, headers: {
  'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
 }});
 if (request.method !== 'GET') return answer({error: 'Methode nicht erlaubt.'}, 405);
 const url = new URL(request.url);
 const ids = url.searchParams.getAll('station'), destinations = url.searchParams.getAll('ziel');
 const operators = url.searchParams.getAll('betreiber');
 const headsigns = url.searchParams.getAll('richtung');
 const lines = url.searchParams.getAll('linie'), views = url.searchParams.getAll('ansicht');
 const railClasses = url.searchParams.getAll('zugart');
 const view = views[0] || '';
 if (ids.length !== 1 || destinations.length > 5 || destinations.some(name => name.length > 90) ||
  headsigns.length > 1 || headsigns.some(name => name.length > 100 || !stationWords(name)) ||
  operators.length > MAX_BOARD_OPERATORS || operators.some(name => !name.trim() || name.length > 90 || !boardOperator({operator:name})) ||
  lines.length > MAX_BOARD_LINES || lines.some(line => line.length > MAX_BOARD_LINE_LENGTH) || views.length > 1 ||
  !['', 'fahrplan', 'auswahl'].includes(view) ||
  railClasses.length > 2 || railClasses.some(mode => !['sbahn','regional'].includes(mode)) ||
  [...url.searchParams.keys()].some(key => !['station', 'ziel', 'richtung', 'linie', 'betreiber', 'ansicht', 'zugart'].includes(key))) {
  return answer({error: 'Ungültige Station oder Filter.'}, 400);
 }
 const filters = boardFilters(lines, destinations, operators);
 if (headsigns.length) filters.headsign = headsigns[0];
 const station = env.INTERCITY_CATALOG?.stations.find(item => item.id === ids[0]);
 if (!station) return answer({error: 'Unbekannte Station.'}, 404);
 if (railClasses.length && (station.kind !== 'rail' || view === 'auswahl')) return answer({error: 'Ungültige Zugart.'}, 400);
 let timetable;
 try {
  const data = await env.INTERCITY_DATA(station.kind, station.city, station.id);
  timetable = timetableRows(data, station.id, now, view === 'auswahl' ? 7 * DAY : undefined);
 } catch {
  return answer({error: 'Der Fahrplan ist gerade nicht erreichbar.'}, 503);
 }
 const {rows: planned, validUntil} = timetable;
 if (view === 'auswahl') return answer({station: station.id, operators:operatorsAtStation(planned, now, station), ...serviceChoices(planned, now, filters.line)});
 let bestRows = planned;
 const live = view === 'fahrplan' ? null : await withinLiveBudget(async signal => {
  const liveCache = cache === undefined ? await boardCache() : cache;
  return realtimeRows(station, planned, {env, fetcher, origin:url.origin, now, cache:liveCache, timeoutMs:8500, signal},
   partial => { bestRows = partial; });
 });
 const rows = live ?? bestRows;
 const departures = visibleRows(rows.filter(row => matchesBoardFilters(row, filters, station) &&
  (!railClasses.length || railClasses.includes(tripIdentity(row, station).mode))), now)
  .map(({tripId, serviceDay, stopId, sequence, ...row}) => row);
 return answer({station: station.id, checkedAt: now, validUntil, scheduleSource: station.scheduleSource || env.INTERCITY_CATALOG.sources[station.kind],
  ...(view !== 'fahrplan' && (station.kind === 'rail' || !live) &&
   !departures.some(row => row.realtime || row.cancelled) ? {liveUnavailable:true} : {}),
  operators:operatorsAtStation(rows, now, station), departures});
}
