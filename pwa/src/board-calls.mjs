import {badnerBahnRoute, directionEquivalent} from './core.mjs?v=0.12.18';
import {createLineMaps} from './line-maps.mjs?v=0.12.18';
import {timetableDate} from './timetable.mjs?v=0.12.18';

export function sharedLineCalls(data, departure, station) {
 const paths = [];
 for (const pattern of data.patterns) {
  if ((!directionEquivalent(departure.towards, pattern.towards) && !directionEquivalent(pattern.towards, departure.towards)) ||
      departure.directionId && String(departure.directionId) !== pattern.direction) continue;
  for (const [index, stop] of pattern.stops.entries()) {
   if (stop.id !== station.id || departure.providerStopId && stop.platformId !== departure.providerStopId) continue;
   paths.push(pattern.stops.slice(index + 1).filter((next, i) => next.id !== pattern.stops[index + i].id));
  }
 }
 const first = paths[0] || [];
 const different = first.findIndex((stop, index) => paths.some(path => path[index]?.id !== stop.id));
 return (different < 0 ? first : first.slice(0, different)).map(stop => stop.name);
}

export function createBoardCalls(timetable, maps = createLineMaps()) {
 const lines = new Map();
 let catalogue;
 function loadCatalogue() {
  return catalogue ||= (async () => {
   const manifest = await timetable.metadata();
   if (!manifest) throw Error('Linienfahrplan nicht verfügbar');
   return {manifest, index: await maps.index(manifest)};
  })().catch(error => { catalogue = null; throw error; });
 }
 return (departure, station) => {
  if (Array.isArray(departure.calls)) return departure.calls;
  if (!timetable || departure.provider !== 'wl' || station.provider !== 'wl') return [];
  const route = badnerBahnRoute(departure.route, departure.mode);
  const key = departure.mode+'|'+route;
  const saved = lines.get(key);
  if (saved?.data) {
   const at = Date.parse(departure.scheduled || departure.actual);
   if (!Number.isFinite(at)) return [];
   const day = departure.serviceDay || timetableDate(at);
   return day < saved.data.validFrom || day > saved.data.validThrough ? [] : sharedLineCalls(saved.data, departure, station);
  }
  if (saved?.retryAt > Date.now()) return [];
  const pending = {retryAt: Infinity};
  lines.set(key, pending);
  void loadCatalogue().then(async ({manifest, index}) => {
   const entry = index.lines.find(item => item.route === route && item.mode === departure.mode);
   if (entry) pending.data = (await maps.line(entry, manifest)).data;
  }).catch(() => { pending.retryAt = Date.now() + 60_000; });
  return [];
 };
}
