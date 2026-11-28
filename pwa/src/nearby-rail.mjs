import {haversineMeters, withinRadius} from './core.mjs?v=0.12.18';
import {stationWords} from './board-filters.mjs?v=0.17.2';
import {boardRouteName, tripIdentity} from './board-identity.mjs?v=0.17.2';
import {clock, escape, intercityRows} from './board-cards.mjs?v=0.17.2';
import {BOARD_REFRESH_MS, BOARD_REQUEST_TIMEOUT_MS, fetchIntercityBoard, loadIntercityCatalogue} from './intercity-board.mjs?v=0.17.2';

const regionalModes = ['sbahn', 'regional'];
const maxRequests = 3;
const pageSize = 3;
const viennaStationName = name => stationWords(name).replace(/\b(?:wien|bhf)\b/g, ' ').trim()
 .replace(/(?: [su])+$/, '').split(/\s+/).sort().join(' ');

export function railLocalId(station, nearby) {
 const ifopt = station.id.slice('rail:'.length);
 const viennaCode = station.city === 'wien' && /^at:49:(\d{1,5})$/.exec(ifopt)?.[1];
 const viennaId = viennaCode && 'wl:602' + viennaCode.padStart(5, '0');
 const railwayName = viennaStationName(station.name);
 const ids = new Set(nearby.filter(stop => stop.ifopt === ifopt || viennaId && stop.id === viennaId &&
  viennaStationName(stop.name) === railwayName && haversineMeters(stop, station) <= 600).map(stop => stop.id));
 return ids.size === 1 ? [...ids][0] : undefined;
}

// An urban stop can represent a railway station only when the link is unique in both directions.
export function linkedRailStations(stations, localStops) {
 const candidates = new Map();
 for (const station of stations) {
  if (station.kind !== 'rail') continue;
  const id = railLocalId(station, localStops);
  if (id) candidates.set(id, candidates.has(id) ? null : station);
 }
 return new Map([...candidates].filter(([, station]) => station));
}

export function nearRailStations(catalogue, city, position, settings) {
 const enabled = [...regionalModes, 'long'].filter(mode => settings.modes?.[mode] === true);
 if (!position || !enabled.length) return [];
 return withinRadius(catalogue.filter(station => station.kind === 'rail' && station.city === city &&
  station.services?.some(mode => enabled.includes(mode))), position, settings.radius)
  .sort((a, b) => a.airMeters - b.airMeters);
}

export function railPreview(board, railClasses, now) {
 return intercityRows(board, now).filter(row => railClasses.includes(tripIdentity(row.departure).mode));
}

export function railPreviewPage(rows, index = 0) {
 const total = rows?.length || 0;
 const last = Math.max(0, Math.ceil(total / pageSize) - 1);
 const page = Math.max(0, Math.min(index, last));
 const start = page * pageSize;
 return {rows:rows?.slice(start, start + pageSize), page, last, total, start};
}

export function nearbyRailMarkup(station, {railClasses, failed, walk, badge, standalone, preview, favoriteButton}) {
 const {rows, page, last, total, start} = preview;
 const link = './?' + new URLSearchParams({tafel:'1',verkehr:'bahn',station:station.id});
 const stationId = escape(station.id);
 const boardLink = `href="${escape(link)}" data-rail-board="${stationId}"`;
 const rowsMarkup = rows?.map(({departure, label, when}) => {
  const route = boardRouteName(departure), mode = tripIdentity(departure).mode, towards = departure.towards;
  const focus = station.id+'|'+departure.scheduled+'|'+route;
  const star = favoriteButton?.(station, {route,towards,mode}, focus+'|favorite') || '';
  return `<li class="nearby-rail-entry"><a class="nearby-rail-row" ${boardLink} data-nearby-focus="${escape(focus)}">
   <span class="transit-row-label">${badge(route,mode)}<span class="transit-destination">${escape(towards)}</span></span>
   <span class="nearby-rail-time"><strong>${clock.format(when)}</strong><small>${label === 'LIVE' ? 'Live' : label === 'FAHRPLAN' ? 'Sollzeit' : escape(label)}</small></span></a>${star}</li>`;
 }).join('');
 const summary = rowsMarkup ? `<ol aria-label="Nächste Bahnabfahrten">${rowsMarkup}</ol>` :
  railClasses.length ? `<p>${failed ? 'Bahnabfahrten sind gerade nicht verfügbar.' :
   rows ? 'Derzeit keine passenden Bahnabfahrten.' : 'Bahnabfahrten werden geladen …'}</p>` : '';
 const arrow = (step, title, glyph, disabled) => `<button type="button" aria-label="${title}" aria-disabled="${disabled}"
  data-rail-page="${step}" data-rail-station="${stationId}" data-nearby-focus="${stationId}|page|${step}"><span aria-hidden="true">${glyph}</span></button>`;
 const pager = last ? `<div class="nearby-rail-pager" role="group" aria-label="Abfahrten durchblättern">
  ${arrow(-1,'Frühere Abfahrten','‹',page === 0)}<span>${start + 1}–${start + rows.length} von ${total}</span>
  ${arrow(1,'Spätere Abfahrten','›',page === last)}</div>` : '';
 return `<section class="nearby-rail${standalone ? ' nearby-rail-standalone stop-card' : ''}" aria-label="Bahnabfahrten ${escape(station.name)}">
  ${standalone ? `<h3>${escape(station.name)}</h3><p>${escape(walk)}</p>` : ''}
  ${railClasses.length ? '<h4>Bahn</h4>' : ''}${summary}
  <div class="nearby-rail-actions">${pager}<a class="small-btn" ${boardLink} data-nearby-focus="${stationId}|board">Bahnhofstafel öffnen <span aria-hidden="true">↗</span></a></div>
 </section>`;
}

export function createNearbyRail({onChange, loadCatalogue = loadIntercityCatalogue, fetchBoard = fetchIntercityBoard}) {
 let catalogue, loading, retryCatalogueAt = 0;
 const results = new Map(), requests = new Map(), pages = new Map(), visiblePages = new Map();
 const pause = () => {
  for (const controller of requests.values()) controller.abort();
  requests.clear();
 };
 function renderData({city, position, settings, active}, now = Date.now()) {
  visiblePages.clear();
  if (!active || !position || ![...regionalModes, 'long'].some(mode => settings.modes?.[mode] === true)) {
   pause();
   return [];
  }
  if (!catalogue && !loading && retryCatalogueAt <= now) {
   loading = loadCatalogue().then(stations => { catalogue = stations; }, () => {
    retryCatalogueAt = Date.now() + BOARD_REFRESH_MS;
   }).finally(() => { loading = null; onChange(); });
  }
  const selected = nearRailStations(catalogue || [], city, position, settings).map(station => {
   const railClasses = regionalModes.filter(mode => settings.modes[mode] && station.services.includes(mode));
   return {station, railClasses, key:[station.id,...railClasses].join('|')};
  });
  const keys = new Set(selected.map(item => item.key));
  for (const [key, request] of requests) {
   if (keys.has(key)) continue;
   requests.delete(key);
   request.abort();
  }
  for (const {station, railClasses, key} of selected) {
   if (requests.size >= maxRequests) break;
   const known = results.get(key);
   if (!railClasses.length || requests.has(key) || known && now - known.at < BOARD_REFRESH_MS) continue;
   const request = new AbortController();
   const signal = AbortSignal.any([request.signal, AbortSignal.timeout(BOARD_REQUEST_TIMEOUT_MS)]);
   requests.set(key, request);
   const accept = data => {
    if (requests.get(key) === request) results.set(key, {data, at:Date.now()});
   };
   void fetchBoard(station.id, {line:'', destinations:[], railClasses}, signal, {
    onSchedule(data) { accept(data); onChange(); },
   }).then(accept, () => accept(known?.data || null)).finally(() => {
    if (requests.get(key) !== request) return;
    requests.delete(key);
    onChange();
   });
  }
  return selected.map(({station, railClasses, key}) => {
   const result = results.get(key);
   const rows = result ? railPreview(result.data, railClasses, now) : undefined;
   const preview = railPreviewPage(rows, pages.get(key));
   if (result) pages.set(key, preview.page);
   visiblePages.set(station.id, {key, page:preview.page, last:preview.last});
   return {station, railClasses, failed:result?.data === null, preview};
  });
 }
 function movePage(station, step) {
  const view = visiblePages.get(station);
  if (!view || (step !== -1 && step !== 1)) return;
  const next = view.page + step;
  if (next < 0 || next > view.last) return;
  pages.set(view.key, next);
  onChange();
 }
 return {pause, renderData, movePage, get loading() { return Boolean(loading); }};
}
