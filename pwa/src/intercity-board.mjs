import {CITY_PROFILES} from './city-profiles.mjs?v=0.13.0';
import {boardFilters, intercityBoardUrl} from './board-filters.mjs?v=0.13.4';
import {intercityRows, option, providerSources} from './board-cards.mjs?v=0.13.4';

const storageKey = 'foama.fernverkehr.tafel.v1.';
const typicalStation = {rail: /Hauptbahnhof$/, coach: /Erdberg|Girardigasse|Südbahnstraße|Wissensturm|Salzburg Süd/};
export const BOARD_REFRESH_MS = 60_000;
let catalogueRequest;

export function boardKind(value) {
 if (value === 'rail' || value === 'bahn') return 'rail';
 if (value === 'coach' || value === 'fernbus') return 'coach';
 if (value === 'custom' || value === 'eigen') return 'custom';
 return 'favorites';
}

export function loadIntercityCatalogue() {
 return catalogueRequest ||= (async () => {
  const response = await fetch('./data/intercity/stations.json?v=0.13.0', {credentials: 'omit'});
  if (!response.ok) throw Error('Stationsliste konnte nicht geladen werden.');
  const data = await response.json();
  if (!Array.isArray(data.stations)) throw Error('Stationsliste unvollständig.');
  return data.stations;
 })().catch(error => { catalogueRequest = null; throw error; });
}

async function requestBoard(id, filters, view, signal, fetcher) {
 const response = await fetcher(intercityBoardUrl(id, filters, view), {credentials: 'omit', cache: 'no-store', signal});
 const data = await response.json();
 const valid = data.station === id && (view === 'auswahl'
  ? Array.isArray(data.lines) && Array.isArray(data.destinations) : Array.isArray(data.departures));
 if (!response.ok || !valid) throw Error('Abfahrtsdaten fehlen.');
 return data;
}

export function fetchBoardChoices(id, line, signal) {
 return requestBoard(id, boardFilters(line), 'auswahl', signal, globalThis.fetch);
}

export async function fetchIntercityBoard(id, filters, signal, {onSchedule, fetcher = globalThis.fetch} = {}) {
 let complete = false;
 const timetable = onSchedule && requestBoard(id, filters, 'fahrplan', signal, fetcher).then(data => {
  if (!complete && !signal.aborted) onSchedule(data);
  return data;
 }, () => null);
 try {
  const data = await requestBoard(id, filters, '', AbortSignal.any([signal, AbortSignal.timeout(9500)]), fetcher);
  return data;
 } catch (error) {
  const data = !signal.aborted && (timetable ? await timetable : await requestBoard(id, filters, 'fahrplan', signal, fetcher).catch(() => null));
  if (data && !signal.aborted) return {...data, liveUnavailable: true};
  throw error;
 } finally { complete = true; }
}

export function addFilterSummary(filters) {
 return [filters.line, filters.destinations.join(' · ')].filter(Boolean).join(' → ');
}

export function createIntercityBoard({dialog, getCity, onSelection, renderCards, store = globalThis.localStorage}) {
 const document = dialog.ownerDocument;
 const panel = dialog.querySelector('#intercityFilter');
 const cityPicker = dialog.querySelector('#intercityCity');
 const stationPicker = dialog.querySelector('#intercityStation');
 const status = dialog.querySelector('#intercityStatus');
 const retry = dialog.querySelector('#intercityRetry');
 const form = dialog.querySelector('#intercitySearch');
 const line = dialog.querySelector('#intercityLine');
 const destination = dialog.querySelector('#intercityDestination');
 const filterPanel = dialog.querySelector('#intercityFilterDetails');
 let kind, city, catalogue, results, controller, station, nextCheck = 0, loading = 0, failed = false;
 let filters = boardFilters();
 cityPicker.innerHTML = Object.values(CITY_PROFILES).map(profile => option(profile.name, profile.id)).join('');

 function savedStation() {
  try { return store.getItem(storageKey + kind + '.' + city); }
  catch { return null; }
 }
 function updateStations(preferred) {
  const stations = catalogue.filter(item => item.kind === kind && item.city === city);
  station = stations.find(item => item.id === preferred) ||
   stations.find(item => item.id === savedStation()) ||
   stations.find(item => typicalStation[kind].test(item.name)) || stations[0];
  stationPicker.innerHTML = stations.map(item => option(item.name, item.id)).join('');
  stationPicker.disabled = !station;
  if (station) stationPicker.value = station.id;
  selectStation();
 }
 function selectStation() {
  if (form) {
   line.value = destination.value = '';
   filterPanel.open = false;
  }
  filters = boardFilters();
  if (station) {
   try { store.setItem(storageKey + kind + '.' + city, station.id); } catch {}
  }
  onSelection({kind, city, station: station?.id});
  newQuery();
 }
 function newQuery() {
  controller?.abort();
  controller = null;
  results = null;
  failed = false;
  nextCheck = 0;
  render(Date.now());
 }
 async function loadCatalog(preferred) {
  const selected = ++loading;
  try {
   catalogue = await loadIntercityCatalogue();
   if (dialog.open && kind && selected === loading) updateStations(preferred);
  } catch {
   if (!dialog.open || !kind || selected !== loading) return;
   failed = true;
   nextCheck = Date.now() + BOARD_REFRESH_MS;
   render(Date.now());
  }
 }
 async function refresh(now) {
  const current = controller = new AbortController();
  const timeout = setTimeout(() => current.abort(), 13_000);
  nextCheck = now + BOARD_REFRESH_MS;
  try {
   const onSchedule = results ? undefined : data => {
    if (controller !== current) return;
    results = data;
    render(Date.now());
   };
   const data = await fetchIntercityBoard(station.id, filters, current.signal, {onSchedule});
   if (controller !== current || current.signal.aborted) return;
   results = data;
   failed = false;
  } catch {
   if (controller === current) failed = true;
  } finally {
   clearTimeout(timeout);
   if (controller === current) {
    controller = null;
    render(Date.now());
   }
  }
 }
 function render(now) {
  if (!kind || !dialog.open) return;
  if (!document.hidden && station && !controller && nextCheck <= now) void refresh(now);
  let message = '';
  if (!catalogue) message = failed ? 'Die Stationsliste ist gerade nicht verfügbar.' : 'Stationen werden geladen …';
  else if (!station) message = 'Für diese Stadt ist keine Station hinterlegt.';
  else if (failed && !results) message = 'Abfahrten konnten gerade nicht geladen werden.';
  else if (failed || results?.liveUnavailable) message = 'Fahrplan wird angezeigt. Live-Daten sind gerade nicht erreichbar.';
  else if (!results) message = 'Abfahrten werden geladen …';
  if (status.textContent !== message) status.textContent = message;
  if (retry) retry.hidden = Boolean(controller) || (!failed && !results?.liveUnavailable);
  const applied = addFilterSummary(filters);
  const summary = filterPanel?.querySelector('summary');
  if (summary) summary.textContent = applied ? 'Filter aktiv' : 'Abfahrten filtern';
  if (!results) { renderCards([]); return; }
  const rows = intercityRows(results, now).slice(0, 12);
  const foot = [...new Set([results.scheduleSource, ...rows.filter(row => row.label === 'LIVE' || row.label === 'Fällt aus')
   .map(row => providerSources[row.departure.source])])].filter(Boolean).join(' · ');
  renderCards([{station, rows, hint: applied, now, foot, empty: applied
   ? 'Keine passenden Abfahrten in den nächsten Stunden.'
   : 'Keine weiteren Abfahrten im verfügbaren Fahrplan.'}]);
 }
 retry?.addEventListener('click', () => {
  nextCheck = 0;
  failed = false;
  if (!catalogue) void loadCatalog();
  else render(Date.now());
 });
 cityPicker.addEventListener('change', () => {
  city = cityPicker.value;
  if (catalogue) updateStations();
  else void loadCatalog();
 });
 stationPicker.addEventListener('change', () => {
  station = catalogue.find(item => item.id === stationPicker.value);
  selectStation();
 });
 form?.addEventListener('submit', event => {
  event.preventDefault();
  filters = boardFilters(line.value, destination.value);
  filterPanel.open = false;
  newQuery();
 });
 dialog.querySelector('#intercityReset')?.addEventListener('click', () => {
  line.value = destination.value = '';
  filters = boardFilters();
  newQuery();
 });
 function close() {
  loading++;
  controller?.abort();
  controller = null;
  nextCheck = 0;
  station = null;
  results = null;
  kind = null;
  panel.hidden = true;
 }
 return {render, close, show(value, options = {}) {
  close();
  kind = value;
  panel.hidden = false;
  city = Object.hasOwn(CITY_PROFILES, options.city) ? options.city : city || getCity();
  cityPicker.value = city;
  failed = false;
  if (catalogue) updateStations(options.station);
  else {
   stationPicker.innerHTML = '';
   stationPicker.disabled = true;
   void loadCatalog(options.station);
   render(Date.now());
  }
 }};
}
