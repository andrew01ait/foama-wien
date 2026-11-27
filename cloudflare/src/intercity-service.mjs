import {boardCache, fallbackBoard, mergeBoardRows, resolveRailId} from './board-providers.mjs';
import {flixRealtime, overlayFlix} from './flix-realtime.mjs';
import {boardFilters, boardOperators, matchesBoardFilters, MAX_BOARD_OPERATORS, stationWords} from '../../pwa/src/board-filters.mjs';
import {boardChoiceLine, boardOperator} from '../../pwa/src/board-identity.mjs';

const DAY = 86_400_000;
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

async function realtimeRows(station, planned, options) {
 const {now} = options;
 if (station.kind === 'coach') {
  const rows = overlayFlix(planned, await flixRealtime(options));
  if (rows.some(row => row.source === 'flix-rt' && Date.parse(row.actual) >= now - 30_000)) return rows;
  return mergeBoardRows(rows, await fallbackBoard('coach', station.providerId, options));
 }
 const id = await resolveRailId(station, options);
 return mergeBoardRows(planned, await fallbackBoard('rail', id, options));
}

async function withinLiveBudget(load, fallback) {
 let timer;
 try {
  return await Promise.race([
   load().catch(() => fallback),
   new Promise(resolve => { timer = setTimeout(() => resolve(fallback), 6500); }),
  ]);
 } finally { clearTimeout(timer); }
}

function serviceChoices(rows, now, line) {
 const lines = new Set(), destinations = new Map();
 for (const row of rows) {
  if (Date.parse(row.scheduled) < now - 30_000) continue;
  const route = boardChoiceLine(row);
  if (route) lines.add(route);
  if (line && !matchesBoardFilters(row, {line, destinations: []})) continue;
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
 const lines = url.searchParams.getAll('linie'), views = url.searchParams.getAll('ansicht');
 const view = views[0] || '';
 if (ids.length !== 1 || destinations.length > 5 || destinations.some(name => name.length > 90) ||
  operators.length > MAX_BOARD_OPERATORS || operators.some(name => !name.trim() || name.length > 90 || !boardOperator({operator:name})) ||
  lines.length > 1 || lines.some(line => line.length > 40) || views.length > 1 ||
  !['', 'fahrplan', 'auswahl'].includes(view) ||
  [...url.searchParams.keys()].some(key => !['station', 'ziel', 'linie', 'betreiber', 'ansicht'].includes(key))) {
  return answer({error: 'Ungültige Station oder Filter.'}, 400);
 }
 const filters = boardFilters(lines[0], destinations, operators);
 const station = env.INTERCITY_CATALOG?.stations.find(item => item.id === ids[0]);
 if (!station) return answer({error: 'Unbekannte Station.'}, 404);
 let timetable;
 try {
  const data = await env.INTERCITY_DATA(station.kind, station.city, station.id);
  timetable = timetableRows(data, station.id, now, view === 'auswahl' ? 7 * DAY : undefined);
 } catch {
  return answer({error: 'Der Fahrplan ist gerade nicht erreichbar.'}, 503);
 }
 const {rows: planned, validUntil} = timetable;
 if (view === 'auswahl') return answer({station: station.id, operators:operatorsAtStation(planned, now, station), ...serviceChoices(planned, now, filters.line)});
 const rows = view === 'fahrplan' ? planned : await withinLiveBudget(async () => {
  const liveCache = cache === undefined ? await boardCache() : cache;
  return realtimeRows(station, planned, {env, fetcher, origin: url.origin, now, cache: liveCache});
 }, planned);
 const departures = visibleRows(rows.filter(row => matchesBoardFilters(row, filters, station)), now)
  .map(({tripId, serviceDay, stopId, sequence, ...row}) => row);
 return answer({station: station.id, checkedAt: now, validUntil, scheduleSource: env.INTERCITY_CATALOG.sources[station.kind],
  operators:operatorsAtStation(rows, now, station), departures});
}
