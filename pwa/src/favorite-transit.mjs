import {favoriteKey} from './core.mjs?v=0.12.18';
import {stopCity} from './city-profiles.mjs?v=0.13.0';
import {boardFilters, stationWords} from './board-filters.mjs?v=0.16.0';
import {intercityRows} from './board-cards.mjs?v=0.16.0';
import {BOARD_REFRESH_MS, BOARD_REQUEST_TIMEOUT_MS, fetchIntercityBoard} from './intercity-board.mjs?v=0.16.0';
import {railLocalId} from './nearby-rail.mjs?v=0.16.0';

export function isIntercityFavoriteStop(stop) {
 return stop?.kind === 'rail' || stop?.kind === 'coach';
}

export function favoriteStopLabel(stop) {
 if (stop.kind === 'coach') return 'Fernbus';
 if (stop.kind === 'rail' || stop.provider === 'rail') return 'Bahn';
 return 'Stadtverkehr';
}

export function buildFavoriteCatalog(local, intercity, city) {
 const localStops = local.filter(stop => stopCity(stop) === city);
 const remoteStops = intercity.filter(stop => stop.city === city);
 const stations = [...new Map([...localStops,...remoteStops].map(stop => [stop.id,stop])).values()];
 const byId = new Map(stations.map(stop => [stop.id,stop]));
 const railByLocal = new Map(), localByRail = new Map();
 const urban = localStops.filter(stop => stop.provider !== 'rail');
 for (const remote of remoteStops) {
  if (remote.kind !== 'rail') continue;
  const id = railLocalId(remote, urban);
  if (!id || railByLocal.has(id)) continue;
  railByLocal.set(id, remote);
  localByRail.set(remote.id, byId.get(id));
 }
 const representative = id => localByRail.get(id) || byId.get(id);
 const sources = stop => [stop, railByLocal.get(stop.id)].filter(Boolean);
 const searchStops = stations.filter(stop => !localByRail.has(stop.id)).map(stop => {
  const linked = railByLocal.get(stop.id);
  return linked ? {...stop, aliases:[linked.name]} : stop;
 });
 return {stations, byId, representative, sources, searchStops, linkedRail:id => railByLocal.get(id)};
}

const maxRequests = 3;

export function createFavoriteTransit({onChange, fetchBoard = fetchIntercityBoard}) {
 const feeds = new Map(), requests = new Map();
 function cancelExcept(keys = new Set()) {
  for (const [key, controller] of requests) {
   if (keys.has(key)) continue;
   requests.delete(key);
   controller.abort();
  }
 }
 function update(entries, getLinkedRail, {now = Date.now(), active = true} = {}) {
  const items = entries.flatMap(entry => {
   if (!entry.stop) return [];
   const station = isIntercityFavoriteStop(entry.stop) ? entry.stop : !entry.favorite.route ? getLinkedRail(entry.stop.id) : null;
   if (!station) return [];
   const filters = boardFilters(station === entry.stop ? entry.favorite.route : '');
   const headsign = entry.favorite.towards?.slice(0,100);
   if (station === entry.stop && stationWords(headsign)) filters.headsign = headsign;
   const key = JSON.stringify([station.id, filters.line, filters.headsign]);
   return [{key, entryKey:favoriteKey(entry.favorite), station, filters}];
  });
  const keys = new Set(items.map(item => item.key));
  cancelExcept(active ? keys : undefined);
  if (active) for (const {key, station, filters} of items) {
   if (requests.size >= maxRequests) break;
   const known = feeds.get(key);
   if (requests.has(key) || known && now < known.nextCheck) continue;
   const controller = new AbortController();
   requests.set(key, controller);
   const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(BOARD_REQUEST_TIMEOUT_MS)]);
   const nextCheck = now + BOARD_REFRESH_MS;
   const accept = (data, failed = false) => {
    if (requests.get(key) !== controller) return;
    feeds.set(key, {data, failed, nextCheck});
   };
   void fetchBoard(station.id, filters, signal, {onSchedule:known?.data ? undefined : data => {
    if (requests.get(key) !== controller) return;
    accept(data);
    onChange();
   }}).then(data => accept(data), () => accept(known?.data || null, true)).finally(() => {
    if (requests.get(key) !== controller) return;
    requests.delete(key);
    onChange();
   });
  }
  for (const [key, feed] of feeds) if (!keys.has(key) && now - feed.nextCheck > 180_000) feeds.delete(key);
  return new Map(items.map(({key, entryKey, station, filters}) => {
   const feed = feeds.get(key);
   return [entryKey, {station, filters, rows:intercityRows(feed?.data, now), scheduleSource:feed?.data?.scheduleSource,
    empty:feed?.failed && !feed.data ? 'Abfahrten gerade nicht verfügbar.' :
     feed?.data ? 'Derzeit keine passenden Abfahrten.' : 'Abfahrten werden geladen …'}];
  }));
 }
 return {update, pause:cancelExcept};
}
