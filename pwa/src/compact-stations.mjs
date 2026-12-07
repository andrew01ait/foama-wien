import {getCatalogue, putCatalogue} from './storage.mjs?v=0.12.18';
import {countdownMinutes, favoriteMatches} from './core.mjs?v=0.12.18';
import {boardRouteName, tripIdentity} from './board-identity.mjs?v=0.18.14';
import {boardFilters, matchesBoardFilters} from './board-filters.mjs?v=0.18.14';
import {clock, escape, intercityRows} from './board-cards.mjs?v=0.18.14';
import {nearRailStations, linkedRailStations} from './nearby-rail.mjs?v=0.18.14';
import {BOARD_REFRESH_MS, BOARD_REQUEST_TIMEOUT_MS, fetchIntercityBoard, fetchIntercitySchedule} from './intercity-board.mjs?v=0.18.14';
import {departureAtStation} from './connection-detail.mjs?v=0.12.18';

const railModes = ['sbahn', 'regional'];
const sourceStop = stop => stop?.kind === 'rail' || stop?.kind === 'coach';

export function compactNearby(localStops, catalogue, city, position, settings) {
 const cards = new Map(localStops.map(stop => [stop.id, {stop, local:stop}]));
 const regionalSettings = {...settings, modes:{...settings.modes, long:false}};
 const nearby = nearRailStations(catalogue, city, position, regionalSettings);
 const byRail = new Map([...linkedRailStations(nearby, localStops)].map(([id, station]) => [station.id, id]));
 for (const station of nearby) {
  const id = byRail.get(station.id) || station.id;
  const card = cards.get(id) || {stop:station};
  card.remote = station;
  card.filters = {...boardFilters(), railClasses:railModes.filter(mode => settings.modes[mode] && station.services.includes(mode))};
  cards.set(id, card);
 }
 return [...cards.values()];
}

export function compactFavorites(groups, linkedRail, settings) {
 return groups.map(({stop, stopId, entries}) => {
  const local = stop && !sourceStop(stop) ? stop : null;
  const localFavorites = entries.filter(entry => entry.stop && !sourceStop(entry.stop)).map(entry => entry.favorite);
  const remoteEntries = entries.filter(entry => sourceStop(entry.stop));
  const wholeLocal = localFavorites.some(f => !f.route);
  const linked = local && linkedRail(stopId);
  const localRailFavorites = linked ? localFavorites.filter(f => f.route &&
   railModes.includes(f.mode || tripIdentity({mode:'rail', route:f.route}).mode)) : [];
  const remoteFavorites = [...remoteEntries.map(entry => entry.favorite), ...localRailFavorites];
  const remote = remoteEntries[0]?.stop || ((wholeLocal || localRailFavorites.length) && linked) || null;
  const lines = remoteFavorites.map(f => f.route);
  const onlyLines = !wholeLocal && lines.length && lines.every(Boolean);
  const unique = [...new Set(lines)];
  const filters = boardFilters(onlyLines && unique.length <= 5 ? unique : '');
  if (onlyLines && remoteFavorites.length === 1 && remoteFavorites[0].towards) filters.headsign = remoteFavorites[0].towards.slice(0,100);
  const enabledRail = railModes.filter(mode => settings.modes[mode]);
  if (remote?.kind === 'rail' && !remoteFavorites.length) filters.railClasses = enabledRail;
  return {stop:stop || {id:stopId, name:entries[0].favorite.stopName || stopId}, local,
   remote:remoteFavorites.length || enabledRail.length ? remote : null, filters, localFavorites, remoteFavorites, wholeLocal, enabledRail};
 });
}

export function compactTripId({station, departure:d}) {
 return JSON.stringify([station.id, d.mode, d.scheduled || d.actual, d.scheduledRoute || d.route, d.towards]);
}

export function compactRows(card, departures, board, {now, modes, quality}) {
 const rows = [];
 if (card.local) for (const departure of departures) {
  if (!departureAtStation(card.local, departure)) continue;
  if (card.remote && railModes.includes(departure.mode)) continue;
  if (card.localFavorites ? !card.localFavorites.some(f => favoriteMatches(f, departure)) : modes && !modes[departure.mode]) continue;
  const label = quality(departure, now);
  // A stale prediction may still have a valid published time for this very trip.
  const actual = label === 'ÄLTER' ? departure.scheduled : departure.actual;
  const when = Date.parse(actual);
  if (!Number.isFinite(when) || when < now - 15_000 || departure.cancelled && label === 'ÄLTER') continue;
  rows.push({station:card.local, departure:label === 'ÄLTER' ? {...departure, actual, realtime:null} : departure,
   label:label === 'ÄLTER' ? 'FAHRPLAN' : label, when});
 }
 if (card.remote) for (const row of intercityRows(board, now)) {
  const {departure} = row, mode = tripIdentity(departure).mode;
  if (!Number.isFinite(row.when) || card.filters?.railClasses && !card.filters.railClasses.includes(mode)) continue;
  if (card.remoteFavorites) {
   const match = card.remoteFavorites.some(f => (!f.mode || f.mode === mode || f.mode === 'rail') &&
    matchesBoardFilters(departure, {...boardFilters(f.route), headsign:f.towards}, card.remote));
   if (!match && !(card.wholeLocal && card.enabledRail.includes(mode))) continue;
  }
  rows.push({...row, station:card.remote, scheduleSource:board.scheduleSource});
 }
 return [...new Map(rows.map(row => [compactTripId(row), row])).values()].sort((a,b) => a.when - b.when);
}

export function compactPreview(rows) {
 const first = rows[0];
 if (!first) return [];
 const isRail = row => row.station.kind === 'rail' || railModes.includes(row.departure.mode);
 const other = rows.find(row => isRail(row) !== isRail(first));
 return other ? [first, other] : rows.slice(0,2);
}

const qualityLabel = label => label === 'LIVE' ? 'Live' : label === 'Fällt aus' ? 'Fällt aus' : 'Fahrplan';
const track = (row, value) => value ? (row.station.kind === 'rail' ? 'Gleis ' : 'Steig ') + value : '';
const tripRoute = row => boardRouteName(row.departure);
const tripMode = row => tripIdentity(row.departure, row.station).mode;

export function compactRowMarkup(row, {badge, reach, now}) {
 const {departure, label} = row, route = tripRoute(row), cancelled = label === 'Fällt aus';
 const status = qualityLabel(label), minutes = countdownMinutes(departure.actual, now);
 const tight = !cancelled && reach(row.station, departure).status === 'tight';
 const meta = [track(row, departure.platform), status, tight ? 'Knapp' : ''].filter(Boolean).map(escape).join(' · ');
 const key = escape(compactTripId(row));
 return `<button type="button" class="compact-trip" data-compact-trip="${key}" data-nearby-focus="${key}">
  ${badge(route,tripMode(row))}<span class="compact-trip-words"><strong>${escape(departure.towards)}</strong>
  <small data-quality="${escape(label)}">${meta}</small></span>
  <span class="compact-minutes">${cancelled?'—':`${minutes}<small> min</small>`}</span></button>`;
}

export function compactCardMarkup(card, rows, context) {
 const stop = card.stop, id = escape(stop.id);
 const walking = context.walk(stop);
 const summary = compactPreview(rows).map(row => compactRowMarkup(row, context)).join('');
 return `<article class="stop-card compact-station" data-station-id="${id}">
  <h3><button type="button" class="compact-station-title" data-compact-station="${id}" data-nearby-focus="compact|${id}">
   <span><strong>${escape(stop.name)}</strong>${walking?`<small>${escape(walking)}</small>`:''}</span>
   <span aria-hidden="true">›</span><span class="departure-board-sr-only">Alle Abfahrten</span></button></h3>
  ${summary || `<p class="compact-empty">${escape(context.empty)}</p>`}</article>`;
}

export function compactTripMarkup(row, {badge, calls, saved, reach}) {
 const {departure, label, when} = row, planned = Date.parse(departure.scheduled);
 const cancelled = label === 'Fällt aus', live = label === 'LIVE';
 const delay = live && Number.isFinite(planned) ? Math.round((when - planned)/60_000) : 0;
 const next = !cancelled && calls(departure, row.station)?.[0];
 const platform = track(row, departure.platform), tight = !cancelled && reach(row.station, departure).status === 'tight';
 return `<div class="compact-journey">
  ${badge(tripRoute(row),tripMode(row))}<h3>${escape(departure.towards)}</h3>
  <time datetime="${escape(departure.actual)}">${clock.format(when)}</time>
  ${platform?`<strong class="compact-track">${escape(platform)}</strong>`:''}
  <p class="compact-trip-state" data-quality="${escape(label)}">${escape(qualityLabel(label))}${delay?' · '+(delay>0?'+':'−')+Math.abs(delay)+' Min.':''}${tight?' · Knapp':''}</p>
  ${(delay || cancelled) && Number.isFinite(planned)?`<small>Plan ${clock.format(planned)}</small>`:''}
  ${next?`<p class="compact-next"><small>Nächster Halt</small><strong>${escape(next)}</strong></p>`:''}
  </div><button type="button" class="outline-btn compact-favorite" data-compact-save data-nearby-focus="save" aria-pressed="${saved}">${saved?'★ Favorit entfernen':'☆ Als Favorit speichern'}</button>`;
}

const queryKey = card => JSON.stringify([card.remote.id, card.filters]);
/** One visible station at a time. Cooldowns survive scrolling, tab switches and failed requests. */
export function createCompactFeed({onChange, fetchBoard = fetchIntercityBoard, fetchSchedule = fetchIntercitySchedule, time = Date.now,
 online = () => globalThis.navigator?.onLine !== false, readPlan = getCatalogue, writePlan = putCatalogue}) {
 const entries = new Map(), attempts = new Map(), restored = new Map();
 const planKey = id => 'compact-station-plan-v1|' + id;
 function restore(station) {
  if (restored.has(station)) return;
  restored.set(station, null);
  void readPlan(planKey(station)).then(board => {
   if (restored.get(station) || board?.station !== station || !Array.isArray(board.departures)) return;
   restored.set(station, board);
   onChange();
  }).catch(() => {});
 }
 let pending;
 function pause() {
  const request = pending;
  pending = null;
  request?.controller.abort();
 }
 function update(visible, {saving = false} = {}) {
  const candidates = visible.filter(card => card?.remote);
  for (const card of candidates) restore(card.remote.id);
  if (!online()) {pause();return;}
  if (pending && candidates.some(card => queryKey(card) === pending.key)) return;
  pause();
  const now = time(), interval = saving ? 2 * BOARD_REFRESH_MS : BOARD_REFRESH_MS;
  const liveDue = card => now - (attempts.get(card.remote.id) ?? -Infinity) >= interval;
  // A newly opened full list or direction can read its timetable during the live cooldown.
  const card = candidates.find(liveDue) || candidates.find(candidate => {
   const entry = entries.get(queryKey(candidate));
   return !entry?.board && now - (entry?.planAttempt ?? -Infinity) >= interval;
  });
  if (!card) return;
  const key = queryKey(card), station = card.remote.id, controller = new AbortController();
  const live = liveDue(card), request = {key, controller};
  pending = request;
  if (live) attempts.set(station, now);
  const entry = entries.get(key) || {};
  entry.planAttempt = now;
  entries.delete(key);
  entries.set(key, entry);
  while (entries.size > 24) entries.delete(entries.keys().next().value);
  const accept = board => {
   if (pending !== request || board?.station !== station || !Array.isArray(board.departures)) return;
   entry.board = board;
   entry.failed = false;
   onChange();
  };
  const schedule = !entry.board?.departures?.some(d => Date.parse(d.scheduled) >= now);
  function acceptSchedule(board) {
   if (pending !== request || board?.station !== station || !Array.isArray(board.departures)) return;
   // Only published timetable rows are kept for an offline restart, including a saved direction.
   const previous = restored.get(station);
   const retained = previous?.validUntil === board.validUntil ? previous?.departures || [] : [];
   const planRows = [...retained, ...board.departures].filter(d => d.source === 'gtfs' && !d.realtime && !d.cancelled && Date.parse(d.scheduled) >= now);
   const trips = new Map(planRows.map(departure => [compactTripId({station:card.remote, departure}), departure]));
   const plan = {...board, departures:[...trips.values()].sort((a,b) => Date.parse(a.scheduled) - Date.parse(b.scheduled)).slice(0,16)};
   restored.set(station, plan);
   void writePlan(planKey(station), plan).catch(() => {});
   accept(board);
  }
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(BOARD_REQUEST_TIMEOUT_MS)]);
  const result = live ? fetchBoard(station, card.filters, signal, {onSchedule:schedule ? acceptSchedule : undefined})
   : fetchSchedule(station, card.filters, signal);
  void result.then(live ? accept : acceptSchedule, () => {
    if (pending === request) entry.failed = true;
   }).finally(() => {
    if (pending !== request) return;
    pending = null;
    onChange();
   });
 }
 function entry(card) {
  if (!card?.remote) return;
  const current = entries.get(queryKey(card));
  if (current?.board) return current;
  // Show already known trips while a different filter waits for the same station's next turn.
  const previous = [...entries.values()].reverse().find(item => item.board?.station === card.remote.id);
  const saved = restored.get(card.remote.id);
  return previous || (saved ? {board:saved, failed:current?.failed} : current);
 }
 return {update, pause, entry};
}
