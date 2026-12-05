import {reserveJourneyRequest} from './journey-service.mjs';
import {cachedBoard, providerBytes} from './board-providers.mjs';

const UPSTREAM = 'https://global.api.flixbus.com/gis/v1/gtfs-rt/flavour/generic/region/eu/agency/bus_train/trip-update';
const decoder = new TextDecoder();

// Fields used by the GTFS Realtime FeedMessage, TripUpdate and StopTimeUpdate.
function* fields(bytes) {
 let offset = 0;
 function varint() {
  let result = 0n;
  for (let shift = 0n; shift < 70n && offset < bytes.length; shift += 7n) {
   const b = bytes[offset++];
   result |= BigInt(b & 127) << shift;
   if (b < 128) return result;
  }
  throw Error('Ungültiger GTFS-RT-Datensatz');
 }
 while (offset < bytes.length) {
  const tag = Number(varint()), id = tag >>> 3, wire = tag & 7;
  if (wire === 0) {
   yield [id, varint()];
   continue;
  }
  const length = wire === 2 ? Number(varint()) : wire === 1 ? 8 : wire === 5 ? 4 : -1;
  if (length < 0 || length > bytes.length - offset) throw Error('Ungültiges GTFS-RT-Feld');
  if (wire === 2) yield [id, bytes.subarray(offset, offset + length)];
  offset += length;
 }
}
const mapFields = bytes => new Map(fields(bytes));
const gtfsString = value => value instanceof Uint8Array ? decoder.decode(value) : '';
const gtfsTime = value => typeof value === 'bigint' ? Number(BigInt.asIntN(32, value)) : null;

export function parseFlixRealtime(bytes) {
 let seconds = 0;
 const updates = [];
 for (const [field, data] of fields(bytes)) {
  if (!(data instanceof Uint8Array)) continue;
  if (field === 1) seconds = Number(mapFields(data).get(3) || 0);
  if (field !== 2) continue;
  const entity = mapFields(data);
  if (entity.get(2) === 1n || !entity.has(3)) continue;
  const update = [...fields(entity.get(3))];
  const descriptor = update.find(([id]) => id === 1)?.[1];
  if (!(descriptor instanceof Uint8Array)) continue;
  const trip = mapFields(descriptor), id = gtfsString(trip.get(1)), day = gtfsString(trip.get(3));
  if (!id) continue;
  const cancelled = trip.get(4) === 3n || trip.get(4) === 7n;
  const tripDelay = gtfsTime(update.find(([key]) => key === 5)?.[1]);
  const stops = [];
  for (const [key, value] of update) {
   if (key !== 2 || !(value instanceof Uint8Array)) continue;
   const stop = mapFields(value);
   const departure = stop.get(3);
   const when = departure instanceof Uint8Array ? mapFields(departure) : new Map();
   stops.push([
    Number(stop.get(1) || 0), gtfsString(stop.get(4)), Number(when.get(2) || 0),
    gtfsTime(when.get(1)), Number(stop.get(5) || 0),
   ]);
  }
  if (cancelled || stops.length || tripDelay !== null) updates.push({id, day, cancelled, tripDelay, stops});
 }
 return {at: seconds * 1000, updates};
}

export async function flixRealtime(options) {
 const {cache, origin, now, env, fetcher} = options;
 const key = new URL('/_cache/flixbus-eu-trip-updates-v1', origin).href;
 const snapshot = await cachedBoard(cache, key, now, 50, async () => {
  if (!await reserveJourneyRequest(env.DB, {kind: 'flix-rt', now})) return null;
  return parseFlixRealtime(await providerBytes(UPSTREAM, fetcher, {accept: 'application/x-protobuf', maxBytes: 3_000_000}));
 });
 return snapshot && snapshot.at >= now - 180_000 && snapshot.at <= now + 60_000 ? snapshot : null;
}

export function overlayFlix(rows, snapshot) {
 if (!snapshot) return rows;
 const trips = new Map();
 for (const update of snapshot.updates) {
  const current = trips.get(update.id) || [];
  current.push(update);
  trips.set(update.id, current);
 }
 return rows.map(row => {
  const candidates = trips.get(row.tripId)?.filter(update => !update.day || update.day === row.serviceDay) || [];
  if (candidates.length !== 1) return row;
  const update = candidates[0];
  const stop = update.stops.find(([sequence, id]) => (!id || id === row.stopId) && (!sequence || sequence === row.sequence) && (id || sequence));
  if (stop?.[4] === 2 && !update.cancelled) return row; // GTFS-RT NO_DATA at this stop.
  const cancelled = update.cancelled || stop?.[4] === 1;
  const [,, absolute, stopDelay] = stop || [];
  const delay = stopDelay ?? (update.stops.length ? null : update.tripDelay), planned = Date.parse(row.scheduled);
  const actual = absolute ? absolute * 1000 : delay != null ? planned + delay * 1000 : NaN;
  if (!cancelled && (!Number.isFinite(actual) || Math.abs(actual - planned) > 24 * 3600_000)) return row;
  const realtime = cancelled ? null : new Date(actual).toISOString();
  return {...row, realtime, actual: realtime || row.scheduled, cancelled, source: 'flix-rt', fetchedAt: new Date(snapshot.at).toISOString()};
 });
}
