import {haversineMeters, withinRadius} from './core.mjs?v=0.12.18';
import {stationWords} from './board-filters.mjs?v=0.15.0';
import {boardRouteName, tripIdentity} from './board-identity.mjs?v=0.15.0';
import {clock, escape, intercityRows} from './board-cards.mjs?v=0.15.0';
import {BOARD_REFRESH_MS, BOARD_REQUEST_TIMEOUT_MS, fetchIntercityBoard, loadIntercityCatalogue} from './intercity-board.mjs?v=0.15.0';

const regionalModes = ['sbahn', 'regional'];
const maxRequests = 3;
const viennaStationName = name => stationWords(name).replace(/\b(?:wien|bhf)\b/g, ' ').trim()
 .replace(/(?: [su])+$/, '').split(/\s+/).sort().join(' ');

export function railLocalId(station, nearby) {
 const ifopt = station.id.slice('rail:'.length);
 const viennaCode = station.city === 'wien' && /^at:49:(\d{1,5})$/.exec(ifopt)?.[1];
 const viennaId = viennaCode && 'wl:602' + viennaCode.padStart(5, '0');
 const railwayName = viennaStationName(station.name);
 return nearby.find(stop => stop.ifopt === ifopt || viennaId && stop.id === viennaId &&
  viennaStationName(stop.name) === railwayName && haversineMeters(stop, station) <= 600)?.id;
}

export function nearRailStations(catalogue, city, position, settings) {
 const enabled = [...regionalModes, 'long'].filter(mode => settings.modes?.[mode] === true);
 if (!position || !enabled.length) return [];
 return withinRadius(catalogue.filter(station => station.kind === 'rail' && station.city === city &&
  station.services?.some(mode => enabled.includes(mode))), position, settings.radius)
  .sort((a, b) => a.airMeters - b.airMeters);
}

export function railPreview(board, railClasses, now) {
 return intercityRows(board, now).filter(row => railClasses.includes(tripIdentity(row.departure).mode)).slice(0, 3);
}

export function nearbyRailMarkup(station, {rows, railClasses, failed, walk, badge, standalone}) {
 const link = './?' + new URLSearchParams({tafel:'1',verkehr:'bahn',station:station.id});
 const rowsMarkup = rows?.map(({departure, label, when}) =>
  `<li>${badge(boardRouteName(departure),tripIdentity(departure).mode)}<span>${escape(departure.towards)}</span>
   <span class="nearby-rail-time"><strong>${clock.format(when)}</strong><small>${label === 'LIVE' ? 'Live' : label === 'FAHRPLAN' ? 'Sollzeit' : escape(label)}</small></span></li>`).join('');
 const summary = rowsMarkup ? `<ol aria-label="Nächste Bahnabfahrten">${rowsMarkup}</ol>` :
  railClasses.length ? `<p>${failed ? 'Bahnabfahrten sind gerade nicht verfügbar.' :
   rows ? 'Derzeit keine passenden Bahnabfahrten.' : 'Bahnabfahrten werden geladen …'}</p>` : '';
 return `<section class="nearby-rail${standalone ? ' nearby-rail-standalone stop-card' : ''}" aria-label="Bahnabfahrten ${escape(station.name)}">
  ${standalone ? `<h3>${escape(station.name)}</h3><p>${escape(walk)}</p>` : ''}
  ${summary}<a class="small-btn" href="${escape(link)}" data-rail-board="${escape(station.id)}">Bahnhofstafel öffnen <span aria-hidden="true">↗</span></a>
 </section>`;
}

export function createNearbyRail({onChange, loadCatalogue = loadIntercityCatalogue, fetchBoard = fetchIntercityBoard}) {
 let catalogue, loading, retryCatalogueAt = 0;
 const results = new Map(), requests = new Map();
 const pause = () => {
  for (const controller of requests.values()) controller.abort();
  requests.clear();
 };
 function renderData({city, position, settings, active}, now = Date.now()) {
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
   return {station, railClasses, failed:result?.data === null, rows:result ? railPreview(result.data, railClasses, now) : undefined};
  });
 }
 return {pause, renderData, get loading() { return Boolean(loading); }};
}
