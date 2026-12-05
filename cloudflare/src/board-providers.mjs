import {reserveJourneyRequest} from './journey-service.mjs';

const TRAINBOARD = 'https://prod.cuzimmartin.dev/api';
const USER_AGENT = 'foama-wien (+https://foama-wien.endruuu.chatgpt.site)';
const pending = new Map();
export const TRAINBOARD_WINDOW_MINUTES = 180;
const RAIL_TRIP_WINDOW_MS = 20 * 60_000;
const MAX_RAIL_TRIPS = 3;

export async function boardCache() {
 try { return await caches.open('foama-provider-boards-v1'); }
 catch { return null; }
}

export async function cachedBoard(cache, key, now, seconds, load) {
 const request = new Request(key);
 try {
  const entry = await (await cache?.match(request))?.json();
  if (entry && now >= entry.at && now - entry.at < seconds * 1000) return entry.data;
 } catch {}
 if (pending.has(key)) return pending.get(key);
 if (pending.size >= 32) return null;
 const result = (async () => {
  const data = await load().catch(() => null);
  if (cache) {
   const ttl = data == null ? Math.min(30, seconds) : seconds;
   await cache.put(request, Response.json({at: now, data}, {headers: {'cache-control': 'public,max-age=' + ttl}})).catch(() => {});
  }
  return data;
 })();
 pending.set(key, result);
 try { return await result; }
 finally { if (pending.get(key) === result) pending.delete(key); }
}

export async function providerBytes(url, fetcher, {accept = 'application/json', maxBytes = 1_500_000, timeoutMs = 5000} = {}) {
 const signal = AbortSignal.timeout(timeoutMs);
 const reply = await fetcher(url, {headers: {Accept: accept, 'User-Agent': USER_AGENT}, redirect: 'manual', signal});
 if (!reply.ok || !reply.body) {
  await reply.body?.cancel().catch(() => {});
  throw Error('Abfahrtsquelle HTTP ' + reply.status);
 }
 const reader = reply.body.getReader(), chunks = [];
 let size = 0;
 try {
  for (;;) {
   const {done, value} = await reader.read();
   if (done) break;
   size += value.length;
   if (size > maxBytes) throw Error('Abfahrtsantwort zu groß');
   chunks.push(value);
  }
 } catch (error) {
  await reader.cancel().catch(() => {});
  throw error;
 }
 signal.throwIfAborted();
 const bytes = new Uint8Array(size);
 let offset = 0;
 for (const chunk of chunks) {
  bytes.set(chunk, offset);
  offset += chunk.length;
 }
 return bytes;
}

async function trainboard(path, params, {fetcher, env, now, timeoutMs, maxBytes, signal, supplemental = false}) {
 if (signal?.aborted || !await reserveJourneyRequest(env.DB, {kind: 'trainboard', now, supplemental}) || signal?.aborted) return null;
 const url = TRAINBOARD + path + '?' + new URLSearchParams(params);
 const data = JSON.parse(new TextDecoder().decode(await providerBytes(url, fetcher, {timeoutMs, maxBytes})));
 if (data?.success !== true || data.meta?.maintenance) return null;
 return data;
}

const str = (value, limit = 180) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
export const normalizedLine = value => str(value).toLowerCase().replace(/^(flixbus|stadtbus|regionalbus)\s+/, '').replace(/\s+/g, '');
export const normalizedName = value => str(value, 250).toLowerCase().replace(/ß/g, 'ss').normalize('NFKD').replace(/\p{Diacritic}/gu, '')
 .replace(/\b(vienna|salzburg south)\b/g, match => match === 'vienna' ? 'wien' : 'salzburg sud')
 .replace(/\b(hbf|central station)\b/g, 'hauptbahnhof')
 .replace(/\b(bahnhof|bahnhst|bahnhaltestelle|oebb|obbbf)\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const railStationName = value => normalizedName(str(value, 250)
 .replace(/\s*(?:\((?:[su](?:\s+[su])*|bahnsteige?\b[^)]*)\)|s-bahn)\s*$/i, ''))
 .replace(/^linz donau\b/, 'linz').replace(/^wien mitte landstrasse$/, 'wien mitte');

export function regionalStationId(ifopt) {
 const match = /^at:(\d{2}):(\d{1,5})$/.exec(ifopt);
 return match ? match[1] + match[2].padStart(5, '0') + '00' : null;
}

export function salzburgObus(operator, mode) {
 const name = str(operator).toLowerCase();
 return /^salzburg ag\s*\(obus\)$/.test(name) || mode === 'TROLLEYBUS' && name.startsWith('salzburg ag');
}

function asDate(value) {
 if (!/(?:Z|[+-]\d\d:\d\d)$/.test(str(value))) return null;
 const time = Date.parse(value);
 return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

function exactStation(row, id) {
 return String(row.stationId) === id || String(row.metadata?.parentStationId) === id;
}

function atRailStation(row, stationId, alias) {
 const name = alias && railStationName(row.stationName);
 return name ? name === alias : exactStation(row, stationId);
}

function asMode(row, kind) {
 if (kind === 'coach') return ['BUS','NIGHT_BUS','COACH'].includes(row.vehicleType) ? 'coach' : null;
 if (kind === 'rail') {
  const type = row.vehicleType, product = row.metadata?.product;
  if (['SUBURBAN','REGIONAL_RAIL','LONG_DISTANCE','HIGHSPEED_RAIL','NIGHT_RAIL','REGIONAL','TRAIN'].includes(type) ||
   ['suburban','regional','interregional','national','nationalExpress','train-and-s-bahn'].includes(product)) return 'rail';
  return null;
 }
 if (kind === 'salzburg') return salzburgObus(row.operator, row.vehicleType) ? 'bus' : null;
 return ({BUS: 'bus', TROLLEYBUS: 'bus', TRAM: 'tram'})[row.vehicleType] || null;
}

function railClass(row) {
 const type = row.vehicleType, product = row.metadata?.product;
 if (type === 'SUBURBAN' || product === 'suburban') return 'sbahn';
 if (type === 'REGIONAL_RAIL' || type === 'REGIONAL' || product === 'regional') return 'regional';
 if (['LONG_DISTANCE','HIGHSPEED_RAIL','NIGHT_RAIL'].includes(type) ||
  ['interregional','national','nationalExpress'].includes(product)) return 'long';
 return '';
}

function snapshotTime(payload, now) {
 const at = Date.parse(payload?.meta?.timestamp);
 return Number.isFinite(at) && now - at <= 180_000 && at <= now + 60_000 ? at : null;
}

function predictedDeparture(row) {
 return row.realtime === true ? asDate(row.actualTime) || asDate(row.estimatedTime) : null;
}

export function realtimeBoard(payload, {stationId, stationName, kind, now}) {
 const at = snapshotTime(payload, now);
 if (at === null || !Array.isArray(payload?.data)) return [];
 const departures = [];
 const alias = kind === 'rail' ? railStationName(stationName) : '';
 for (const row of payload.data.slice(0, 180)) {
  const mode = asMode(row, kind);
  const cancelled = row.cancelled === true;
  if (!mode || row.realtime !== true && !cancelled) continue;
  if (!atRailStation(row, stationId, alias)) continue;
  const scheduled = asDate(row.scheduledTime);
  const realtime = !cancelled && predictedDeparture(row);
  const actual = realtime || scheduled;
  if (!scheduled || !cancelled && !realtime || Date.parse(actual) < now - 30_000 || Date.parse(actual) > now + 24 * 3600_000) continue;
  const route = str(row.line || row.category, 36), towards = str(row.destination?.name || row.destination || row.direction);
  if (!route || !towards) continue;
  departures.push({
   route, towards, mode, scheduled, actual, realtime: realtime || null, cancelled, source: 'trainboard',
   number: str(row.tripNumber, 32),
   ...(Array.isArray(row.via) && row.via.length ? {via: row.via.map(stop => str(stop?.name || stop)).filter(Boolean).slice(0, 40)} : {}),
   operator: str(row.operator, 100),
   ...(kind === 'rail' ? {serviceClass: railClass(row)} : {}),
   platform: str(row.platformNormalized || row.platform?.name || row.platform, 24),
   barrierFree: [true, 'ACCESSIBLE'].includes(row.vehicle?.wheelchairAccessible) ? true : null,
   fetchedAt: new Date(at).toISOString(),
  });
 }
 return departures;
}

function stationDepartures(path, stationId, options) {
 return trainboard(path + '/departures', {
  stationId, limit:'120', duration:String(TRAINBOARD_WINDOW_MINUTES),
 }, options);
}

export async function fallbackBoard(kind, stationId, options) {
 const paths = ({coach: ['/flixbus'], salzburg: ['/at/salzburg'], innsbruck: ['/at/vvt', '/at/innsbruck']})[kind];
 if (!paths || !stationId) return [];
 const {cache, origin, now, stationName} = options;
 const key = new URL('/_cache/trainboard-v4/' + kind + '/' + encodeURIComponent(stationId), origin).href;
 return await cachedBoard(cache, key, now, 45, async () => {
  for (const path of paths) {
   const payload = await stationDepartures(path, stationId, options).catch(() => null);
   const rows = realtimeBoard(payload, {stationId, stationName, kind, now});
   if (rows.length) return rows;
  }
  return [];
 }) || [];
}

function imminentRailTrips(rows, stationId, alias, now) {
 const candidates = rows.slice(0, 180).flatMap(row => {
  const tripId = str(row.tripId, 513), scheduled = asDate(row.scheduledTime);
  const at = Date.parse(scheduled);
  if (!tripId || tripId.length > 512 || !(at >= now && at <= now + RAIL_TRIP_WINDOW_MS) ||
   !asMode(row, 'rail') || !atRailStation(row, stationId, alias) || row.cancelled === true ||
   predictedDeparture(row) || ['departed','arrived'].includes(row.status)) return [];
  return [{tripId, scheduled, row}];
 }).sort((a, b) => a.scheduled.localeCompare(b.scheduled));
 const firstTrips = new Map();
 for (const candidate of candidates) {
  if (!firstTrips.has(candidate.tripId)) firstTrips.set(candidate.tripId, candidate);
  if (firstTrips.size === MAX_RAIL_TRIPS) break;
 }
 return [...firstTrips.values()];
}

function railTripUpdate(payload, candidate, boardAt, scope) {
 const at = snapshotTime(payload, scope.now);
 const trip = payload?.data;
 if (at === null || at < boardAt || trip?.id !== candidate.tripId || !Array.isArray(trip.stops)) return null;
 const alias = railStationName(scope.stationName);
 const matches = trip.stops.slice(0, 160).filter(stop =>
  asDate(stop.scheduledDeparture) === candidate.scheduled &&
  atRailStation(stop, String(candidate.row.stationId || scope.stationId), alias));
 if (matches.length !== 1) return null;
 const stop = matches[0], actual = asDate(stop.actualDeparture), estimate = asDate(stop.estimatedDeparture);
 // Trip-level realtime can refer to a different stop. An unchanged estimate alone is just the timetable.
 const expected = actual || (estimate !== candidate.scheduled ? estimate : null);
 if (!expected && stop.cancelled !== true) return null;
 const row = {...candidate.row, actualTime:actual, estimatedTime:expected, realtime:true, cancelled:stop.cancelled === true,
  platformNormalized:str(stop.actualPlatform || stop.platform, 24) || candidate.row.platformNormalized};
 return realtimeBoard({meta:payload.meta, data:[row]}, scope)[0] || null;
}

export async function railRealtimeBoard(station, options, onPartial) {
 const {cache, now, origin, signal} = options;
 const stationId = await resolveRailId(station, {...options, timeoutMs:3500});
 if (!stationId || signal?.aborted) return [];
 const scope = {stationId, stationName:station.name, kind:'rail', now};
 const url = path => new URL('/_cache/trainboard-rail-v5/' + path, origin).href;
 const board = await cachedBoard(cache, url('station/' + encodeURIComponent(station.id)), now, 45, async () => {
  const payload = await stationDepartures('/at', stationId, {...options, timeoutMs:5500});
  const at = snapshotTime(payload, now);
  if (at === null || !Array.isArray(payload?.data)) return null;
  return {at, updates:realtimeBoard(payload, scope),
   upcoming:imminentRailTrips(payload.data, stationId, railStationName(station.name), now)};
 });
 if (!board) return [];
 const updates = board.updates.slice();
 if (updates.length) onPartial(updates);
 for (const candidate of board.upcoming) {
  if (signal?.aborted) break;
  const at = Date.parse(candidate.scheduled);
  if (at < now || at > now + RAIL_TRIP_WINDOW_MS) continue;
  const payload = await cachedBoard(cache, url('trip/' + encodeURIComponent(candidate.tripId)), now, 60, () =>
   trainboard('/at/trip', {tripId:candidate.tripId}, {...options, supplemental:true, timeoutMs:2200, maxBytes:500_000}));
  const update = railTripUpdate(payload, candidate, board.at, scope);
  if (update) {
   updates.push(update);
   onPartial(updates);
  }
 }
 return updates;
}

function trainNumber(row) {
 const value = row.number || /(?:\s|^)(\d+)\s*$/.exec(row.route)?.[1];
 return /^0*\d+$/.test(value || '') ? String(Number(value)) : '';
}

export function mergeBoardRows(scheduledRows, updates) {
 const rows = scheduledRows.slice();
 const planned = scheduledRows.slice();
 for (const update of updates) {
  const sameTime = row => row.mode === update.mode && Math.abs(Date.parse(row.scheduled) - Date.parse(update.scheduled)) < 60_000;
  const candidates = planned.map((row, i) => ({row, i})).filter(({row}) => {
   if (!sameTime(row)) return false;
   if (row.mode === 'rail') return trainNumber(row) && trainNumber(row) === trainNumber(update);
   if (normalizedLine(row.route) !== normalizedLine(update.route)) return false;
   return normalizedName(row.towards) === normalizedName(update.towards) || row.mode === 'coach';
  });
  if (candidates.length === 1) {
   const {i} = candidates[0];
   const before = rows[i];
   if (before.source !== 'flix-rt') rows[i] = {...before, ...update, platform: update.platform || before.platform,
    scheduledRoute: before.route, scheduledTowards: before.towards,
    operator: before.operator || update.operator, calls: before.calls || update.calls};
  } else if (!rows.some(row => sameTime(row) && (row.mode === 'rail' && trainNumber(row) && trainNumber(row) === trainNumber(update) ||
     normalizedLine(row.route) === normalizedLine(update.route) && normalizedName(row.towards) === normalizedName(update.towards)))) {
   rows.push(update);
  }
 }
 return rows;
}

export async function resolveRailId(station, options) {
 if (station.providerId) return station.providerId;
 const {cache, origin, now} = options;
 const key = new URL('/_cache/trainboard-rail-identity-v3/' + encodeURIComponent(station.id), origin).href;
 return cachedBoard(cache, key, now, 86_400, async () => {
  const envelope = await trainboard('/at/stations', {query: station.name, limit: '40'}, options);
  if (!Array.isArray(envelope?.data)) return null;
  const name = railStationName(station.name);
  const candidates = envelope.data.filter(row => row.type === 'train_station' &&
   railStationName(row.name) === name && /^\d{5,9}$/.test(row.id) &&
   Math.hypot((row.location?.latitude - station.lat) * 111.2, (row.location?.longitude - station.lon) * 75) < .7);
  // The public station directory can return several aliases for a single stop.
  const evas = [...new Set(candidates.filter(row => /^81\d{5}$/.test(row.id)).map(row => row.id))];
  if (evas.length === 1) return evas[0];
  return candidates.length === 1 ? candidates[0].id : '';
 });
}
