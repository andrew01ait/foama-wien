import {boardCache, cachedBoard, fallbackBoard, mergeBoardRows, resolveRailId} from './board-providers.mjs';
import {flixRealtime, overlayFlix} from './flix-realtime.mjs';
import {boardFilters, matchesBoardFilters} from '../../pwa/src/board-filters.mjs';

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

async function stationBoard(station, options) {
 const {env, origin, now, cache} = options;
 const key = new URL('/_cache/intercity-board-v2/' + encodeURIComponent(station.id), origin).href;
 return cachedBoard(cache, key, now, 45, async () => {
  const datasets = await env.INTERCITY_DATA(station.kind, station.city, station.id);
  const {rows: planned, validUntil} = timetableRows(datasets, station.id, now);
  let rows = planned;
  if (station.kind === 'coach') {
   rows = overlayFlix(planned, await flixRealtime(options));
   // Use the fallback for a station if the current operator feed cannot confirm an upcoming departure.
   if (!rows.some(row => row.source === 'flix-rt' && Date.parse(row.actual) >= now - 30_000)) {
    rows = mergeBoardRows(rows, await fallbackBoard('coach', station.providerId, options));
   }
  } else {
   const id = await resolveRailId(station, options).catch(() => null);
   rows = mergeBoardRows(planned, await fallbackBoard('rail', id, options));
  }
  const departures = rows.map(({tripId, serviceDay, stopId, sequence, ...row}) => row);
  return {station: station.id, checkedAt: now, validUntil, scheduleSource: env.INTERCITY_CATALOG.sources[station.kind], departures};
 });
}

export async function intercityApi(request, env, {fetcher = globalThis.fetch, now = Date.now(), cache} = {}) {
 const answer = (body, status = 200) => Response.json(body, {status, headers: {
  'cache-control': 'no-store', 'x-content-type-options': 'nosniff',
 }});
 if (request.method !== 'GET') return answer({error: 'Methode nicht erlaubt.'}, 405);
 const url = new URL(request.url);
 const ids = url.searchParams.getAll('station'), destinations = url.searchParams.getAll('ziel');
 const lines = url.searchParams.getAll('linie');
 if (ids.length !== 1 || destinations.length > 5 || destinations.some(name => name.length > 90) ||
  lines.length > 1 || lines.some(line => line.length > 40) ||
  [...url.searchParams.keys()].some(key => !['station', 'ziel', 'linie'].includes(key))) {
  return answer({error: 'Ungültige Station oder Filter.'}, 400);
 }
 const filters = boardFilters(lines[0], destinations);
 const station = env.INTERCITY_CATALOG?.stations.find(item => item.id === ids[0]);
 if (!station) return answer({error: 'Unbekannte Station.'}, 404);
 if (cache === undefined) cache = await boardCache();
 const body = await stationBoard(station, {env, fetcher, origin: url.origin, now, cache});
 if (!body) return answer({error: 'Die Abfahrtstafel ist gerade nicht erreichbar.'}, 503);
 return answer({...body, departures: visibleRows(body.departures.filter(row => matchesBoardFilters(row, filters)), now)});
}
