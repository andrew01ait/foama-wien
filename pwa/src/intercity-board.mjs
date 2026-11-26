import {CITY_PROFILES} from './city-profiles.mjs?v=0.13.0';
import {countdownMinutes} from './core.mjs?v=0.12.18';

const clock = new Intl.DateTimeFormat('de-AT', {timeZone: 'Europe/Vienna', hour: '2-digit', minute: '2-digit'});
const viennaDate = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Europe/Vienna', year: 'numeric', month: '2-digit', day: '2-digit'});
const sourceNames = {'flix-rt': 'FlixBus', trainboard: 'Trainboard'};
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);
const option = (label, value) => '<option value="'+escape(value)+'">'+escape(label)+'</option>';
const storageKey = 'foama.fernverkehr.tafel.v1.';
const defaultRail = /Hauptbahnhof$/;
const defaultCoach = /Erdberg|Girardigasse|Südbahnstraße|Wissensturm|Salzburg Süd/;
const refreshMs = 60_000;

export function boardKind(value) {
 if (value === 'rail' || value === 'bahn') return 'rail';
 if (value === 'coach' || value === 'fernbus') return 'coach';
 return 'favorites';
}

export function createIntercityBoard({dialog, getCity, onSelection, store = globalThis.localStorage, fetcher = globalThis.fetch}) {
 const document = dialog.ownerDocument;
 const filters = dialog.querySelector('#intercityFilter');
 const cityPicker = dialog.querySelector('#intercityCity');
 const stationPicker = dialog.querySelector('#intercityStation');
 const grid = dialog.querySelector('#boardCards');
 const status = dialog.querySelector('#intercityStatus');
 let kind = 'favorites', city, catalogue, results, controller, stationId, station, nextCheck = 0, pendingCatalog, failed = false;
 cityPicker.innerHTML = Object.values(CITY_PROFILES).map(profile => option(profile.name, profile.id)).join('');

 function savedStation() {
  try { return store.getItem(storageKey + kind + '.' + city); }
  catch { return null; }
 }
 function remember() {
  try { store.setItem(storageKey + kind + '.' + city, stationId); }
  catch {}
 }
 function updateStations(preferred) {
  const stations = (catalogue?.stations || []).filter(item => item.kind === kind && item.city === city);
  const chosen = [preferred, savedStation()].map(id => stations.find(item => item.id === id)).find(Boolean);
  station = chosen || stations.find(item => (kind === 'rail' ? defaultRail : defaultCoach).test(item.name)) || stations[0];
  stationId = station?.id;
  stationPicker.innerHTML = stations.map(item => option(item.name, item.id)).join('');
  stationPicker.disabled = !station;
  if (stationId) stationPicker.value = stationId;
  newQuery();
 }
 function newQuery() {
  controller?.abort();
  controller = null;
  results = null;
  failed = false;
  nextCheck = 0;
  if (station) remember();
  onSelection({kind, city, station: stationId});
  render(Date.now());
 }
 async function loadCatalog(preferred) {
  if (!pendingCatalog) pendingCatalog = (async () => {
   const response = await fetcher('./data/intercity/stations.json?v=0.13.0', {credentials: 'omit'});
   if (!response.ok) throw Error('Stationsliste konnte nicht geladen werden.');
   const data = await response.json();
   if (!Array.isArray(data.stations)) throw Error('Stationsliste unvollständig.');
   catalogue = data;
  })().finally(() => { pendingCatalog = null; });
  const selectedKind = kind, selectedCity = city;
  try {
   await pendingCatalog;
   if (dialog.open && kind === selectedKind && city === selectedCity) updateStations(preferred);
  } catch {
   if (dialog.open && kind === selectedKind && city === selectedCity) {
    failed = true;
    nextCheck = Date.now() + refreshMs;
    render(Date.now());
   }
  }
 }
 async function refresh() {
  const current = new AbortController(), id = stationId;
  let timedOut = false;
  const timeout = setTimeout(() => { timedOut = true; current.abort(); }, 13_000);
  controller = current;
  nextCheck = Date.now() + refreshMs;
  try {
   const response = await fetcher('./api/intercity/board?' + new URLSearchParams({station: id}), {
    credentials: 'omit', cache: 'no-store', signal: current.signal,
   });
   const data = await response.json();
   if (!response.ok || data.station !== id || !Array.isArray(data.departures)) throw Error('Abfahrtsdaten fehlen.');
   if (current.signal.aborted) return;
   results = data;
   failed = false;
  } catch {
   if (current.signal.aborted && !timedOut) return;
   failed = true;
  } finally {
   clearTimeout(timeout);
   if (controller === current) {
    controller = null;
    render(Date.now());
   }
  }
 }
 function render(now) {
  if (kind === 'favorites' || !dialog.open) return;
  if (!document.hidden && !catalogue && !pendingCatalog && nextCheck <= now) void loadCatalog(stationId);
  if (!document.hidden && station && !controller && nextCheck <= now) void refresh();
  let message = '';
  if (!catalogue) message = failed ? 'Die Stationsliste ist gerade nicht verfügbar.' : 'Stationen werden geladen …';
  else if (!station) message = 'Für diese Stadt ist keine Station hinterlegt.';
  else if (failed) message = 'Aktualisierung gerade nicht möglich.';
  else if (!results) message = 'Abfahrten werden geladen …';
  if (status.textContent !== message) status.textContent = message;
  if (!results || !station) {
   grid.replaceChildren();
   return;
  }
  const today = viennaDate.format(now).replaceAll('-', '');
  const outdated = results.validUntil && results.validUntil < today;
  const departures = results.departures.flatMap(row => {
   const live = (row.realtime || row.cancelled) && now - Date.parse(row.fetchedAt) <= 180_000;
   if (row.cancelled && !live || outdated && !live) return [];
   const actual = live ? row.actual : row.scheduled;
   if (Date.parse(actual) < now - 15_000) return [];
   return [{...row, actual, quality: live ? row.cancelled ? 'Fällt aus' : 'LIVE' : 'Fahrplan', provider: live ? sourceNames[row.source] : null}];
  }).sort((a, b) => Date.parse(a.actual) - Date.parse(b.actual)).slice(0, 12);
  const sources = [...new Set(departures.map(row => row.provider).filter(Boolean))];
  const values = departures.map(row => {
   const planned = Date.parse(row.scheduled), actual = Date.parse(row.actual);
   const when = row.cancelled && row.quality === 'Fällt aus' ? '—' : Math.max(0, countdownMinutes(row.actual, now)) + ' min';
   const platform = row.platform ? (kind === 'rail' ? 'Gleis ' : 'Bussteig ') + row.platform : '';
   const scheduledTime = row.quality === 'LIVE' && Math.abs(actual - planned) >= 60_000 ? '<small>Plan ' + clock.format(planned) + '</small>' : '';
   return `<li><strong class="intercity-line">${escape(row.route)}</strong><div class="departure-board-destination"><strong>${escape(row.towards)}</strong>${platform ? '<small>'+escape(platform)+'</small>' : ''}</div><span class="departure-board-source"><time datetime="${escape(row.actual)}">${clock.format(actual)}</time>${scheduledTime}<span class="departure-board-quality" data-quality="${escape(row.quality)}">${escape(row.quality)}</span></span><strong class="intercity-in">${when}</strong></li>`;
  }).join('');
  const none = outdated ? 'Für heute fehlt ein gültiger Fahrplan.' : 'Keine weiteren Abfahrten in den nächsten Stunden.';
  const source = [results.scheduleSource, ...sources].filter(Boolean).join(' · ');
  grid.innerHTML = `<section class="departure-board-card intercity-card"><header><h2>${escape(station.name)}</h2></header>${values ? '<div class="departure-board-columns" aria-hidden="true"><span>'+ (kind === 'rail' ? 'Zug' : 'Linie') +'</span><span>Richtung</span><span>Abfahrt</span><span>In</span></div><ul class="departure-board-rows" role="list">'+values+'</ul>' : '<p class="departure-board-empty">'+none+'</p>'}<p class="departure-board-updated">${escape(source)}</p></section>`;
 }
 cityPicker.addEventListener('change', () => {
  city = cityPicker.value;
  if (catalogue) updateStations();
  else void loadCatalog();
 });
 stationPicker.addEventListener('change', () => {
  station = catalogue?.stations.find(item => item.kind === kind && item.city === city && item.id === stationPicker.value);
  stationId = station?.id;
  newQuery();
 });
 function close() {
  controller?.abort();
  controller = null;
  nextCheck = 0;
  station = null;
  results = null;
 }
 return {render, close, get kind() { return kind; }, show(value, options = {}) {
  close();
  kind = boardKind(value);
  filters.hidden = kind === 'favorites';
  if (kind === 'favorites') return;
  city = Object.hasOwn(CITY_PROFILES, options.city) ? options.city : city || getCity();
  cityPicker.value = city;
  failed = false;
  if (catalogue) updateStations(options.station);
  else {
   stationPicker.replaceChildren();
   stationPicker.disabled = true;
   void loadCatalog(options.station);
   render(Date.now());
  }
 }};
}
