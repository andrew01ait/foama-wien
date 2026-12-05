import {cachedBoard, providerBytes} from './board-providers.mjs';
import {reserveJourneyRequest} from './journey-service.mjs';

const upstream = 'https://open-data.bus.blablacar.com/api/siri-lite/estimated-timetable';
const timestamp = value => typeof value === 'string' && /(?:Z|[+-]\d\d:\d\d)$/.test(value) ? Date.parse(value) : NaN;
const key = (number, day, station, order, at) => JSON.stringify([number, day, station, order, at]);

export function parseBlaBlaCarRealtime(payload, stopId, now) {
 const at = timestamp(payload?.responseTimestamp), validUntil = timestamp(payload?.validUntil);
 if (payload?.status !== true || !(at <= now + 60_000 && at >= now - 180_000 && validUntil >= now) ||
  !Array.isArray(payload.estimatedJourneyVersionFrame)) return null;
 const updates = new Map();
 for (const frame of payload.estimatedJourneyVersionFrame) {
  const recorded = timestamp(frame?.recordedAtTime);
  if (!(recorded <= now + 60_000 && recorded >= now - 180_000) || !Array.isArray(frame.estimatedVehicleJourney)) continue;
  for (const journey of frame.estimatedVehicleJourney) {
   const reference = /^([a-z0-9-]{1,20}):(\d{4}-\d\d-\d\d)$/i.exec(journey?.datedVehicleJourneyRef?.value);
   const calls = journey?.estimatedCalls?.estimatedCall;
   if (!reference || !Array.isArray(calls)) continue;
   const [, number, date] = reference;
   for (const call of calls) {
    if (call?.stopPointRef?.value !== stopId || call.extraCall || !Number.isInteger(call.order) || call.order < 1) continue;
    const planned = timestamp(call.aimedDepartureTime);
    const forecast = timestamp(call.expectedDepartureTime);
    const cancelled = journey.cancellation === true || call.cancellation === true || call.departureStatus === 'CANCELLED';
    if (!Number.isFinite(planned) || !cancelled && (call.departureStatus === 'NO_REPORT' || !Number.isFinite(forecast) ||
     Math.abs(forecast - planned) > 24 * 3600_000)) continue;
    const id = key(number, date.replaceAll('-', ''), stopId, call.order, planned);
    const previous = updates.get(id);
    if (previous && previous.recorded > recorded) continue;
    const update = {recorded, cancelled, forecast:cancelled ? null : forecast};
    updates.set(id, previous?.recorded === recorded && (previous.forecast !== update.forecast || previous.cancelled !== cancelled)
     ? {recorded, ambiguous:true} : update);
   }
  }
 }
 return {at, updates};
}

export function overlayBlaBlaCar(planned, snapshot) {
 if (!snapshot) return planned;
 const fetchedAt = new Date(snapshot.at).toISOString();
 return planned.map(row => {
  const update = snapshot.updates.get(key(row.route, row.serviceDay, row.stopId, row.sequence, timestamp(row.scheduled)));
  if (!update || update.ambiguous) return row;
  const realtime = update.cancelled ? null : new Date(update.forecast).toISOString();
  return {...row, actual:realtime || row.scheduled, realtime, cancelled:update.cancelled, fetchedAt, source:'blablacar-rt'};
 });
}

export async function blaBlaCarRealtime(stopId, {cache, origin, now, env, fetcher}) {
 const url = new URL('/_cache/blablacar-siri-v1', origin).href;
 const payload = await cachedBoard(cache, url, now, 45, async () => {
  if (!await reserveJourneyRequest(env.DB, {kind:'blablacar-rt', now})) return null;
  return JSON.parse(new TextDecoder().decode(await providerBytes(upstream, fetcher, {maxBytes:2_700_000,timeoutMs:8500})));
 });
 return parseBlaBlaCarRealtime(payload, stopId, now);
}
