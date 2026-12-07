import {CITY_PROFILES} from './city-profiles.mjs?v=0.13.0';
import {boardFilters, boardOperators, intercityBoardUrl} from './board-filters.mjs?v=0.18.15';
import {boardOperator} from './board-identity.mjs?v=0.18.15';
import {createOperatorPicker} from './board-operator-picker.mjs?v=0.18.15';
import {escape, intercityRows} from './board-cards.mjs?v=0.18.15';
import {normalizedStationName, searchStations} from './station-search.mjs?v=0.18.15';
import {createNearbyStationPicker} from './board-nearby.mjs?v=0.18.15';

const storageKey = 'foama.fernverkehr.tafel.v1.';
const typicalStation = {rail: /Hauptbahnhof$/, coach: /Erdberg|Girardigasse|Südbahnstraße|Wissensturm|Salzburg Süd/};
export const BOARD_REFRESH_MS = 60_000;
export const BOARD_REQUEST_TIMEOUT_MS = 16_000;
let catalogueRequest;

export function boardKind(value) {
 if (value === 'rail' || value === 'bahn') return 'rail';
 if (value === 'coach' || value === 'fernbus') return 'coach';
 if (value === 'local' || value === 'stadtverkehr') return 'local';
 if (value === 'custom' || value === 'eigen') return 'custom';
 return 'favorites';
}

export function loadIntercityCatalogue() {
 return catalogueRequest ||= (async () => {
  const response = await fetch('./data/intercity/stations.json?v=0.18.15', {credentials: 'omit'});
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

export function fetchIntercitySchedule(id, filters, signal, fetcher = globalThis.fetch) {
 return requestBoard(id, filters, 'fahrplan', signal, fetcher);
}

export function fetchBoardChoices(id, line, signal) {
 return requestBoard(id, boardFilters(line), 'auswahl', signal, globalThis.fetch);
}

export async function fetchIntercityBoard(id, filters, signal, {onSchedule, fetcher = globalThis.fetch} = {}) {
 let complete = false;
 const timetable = onSchedule && fetchIntercitySchedule(id, filters, signal, fetcher).then(data => {
  if (!complete && !signal.aborted) onSchedule(data);
  return data;
 }, () => null);
 try {
  const data = await requestBoard(id, filters, '', AbortSignal.any([signal, AbortSignal.timeout(14_500)]), fetcher);
  return data;
 } catch (error) {
  const data = !signal.aborted && (timetable ? await timetable : await fetchIntercitySchedule(id, filters, signal, fetcher).catch(() => null));
  if (data && !signal.aborted) return {...data, liveUnavailable: true};
  throw error;
 } finally { complete = true; }
}

export function addFilterSummary(filters) {
 const route = [filters.line, filters.destinations.join(' · ')].filter(Boolean).join(' → ');
 return [route, filters.operators?.join(' / ')].filter(Boolean).join(' · ');
}

export function createIntercityBoard({dialog, getCity, onSelection, setSettings, renderCards, store = globalThis.localStorage}) {
 const document = dialog.ownerDocument;
 const panel = dialog.querySelector('#intercityFilter');
 const stationSearch = dialog.querySelector('#intercityStationSearch');
 const stationList = dialog.querySelector('#intercityStationResults');
 const stationMatches = dialog.querySelector('#intercityStationMatches');
 const nearbyButton = dialog.querySelector('#intercityNearby');
 const feedback = dialog.querySelector('#intercityFeedback');
 const status = dialog.querySelector('#intercityStatus');
 const retry = dialog.querySelector('#intercityRetry');
 const form = dialog.querySelector('#intercitySearch');
 const line = dialog.querySelector('#intercityLine');
 const destination = dialog.querySelector('#intercityDestination');
 const operatorPicker = createOperatorPicker(dialog.querySelector('#intercityOperators'));
 const filterPanel = dialog.querySelector('#intercityFilterDetails');
 let kind, city, catalogue, results, controller, station, nextCheck = 0, loading = 0, failed = false;
 let stations = [], matches = [], operators = [];
 let activeStation = -1;
 let filters = boardFilters();
 const nearby = createNearbyStationPicker({
  button:nearbyButton,
  panel:dialog.querySelector('#intercityNearbyResults'),
  getStations:() => stations,
  onOpen:expanded => { if (expanded) closeStationSearch(); },
  onSelect:stop => {
   chooseStation(stop);
   nearbyButton.focus({preventScroll:true});
  },
 });

 function savedStation() {
  try { return store.getItem(storageKey + kind + '.' + city); }
  catch { return null; }
 }
 function closeStationSearch() {
  stationSearch.value = station?.name || '';
  stationSearch.setAttribute('aria-expanded', 'false');
  stationSearch.removeAttribute('aria-activedescendant');
  stationList.hidden = true;
  stationList.innerHTML = '';
  stationMatches.textContent = '';
  matches = [];
  activeStation = -1;
 }
 function highlightStation(index, scroll = false) {
  stationList.children[activeStation]?.setAttribute('aria-selected', 'false');
  activeStation = index;
  const option = stationList.children[index];
  if (index < 0) {
   stationSearch.removeAttribute('aria-activedescendant');
   return;
  }
  stationSearch.setAttribute('aria-activedescendant', 'intercityStationOption-'+index);
  option?.setAttribute('aria-selected', 'true');
  if (scroll) option?.scrollIntoView({block:'nearest'});
 }
 function showStationMatches() {
  nearby.close();
  const value = stationSearch.value;
  const query = value === station?.name ? '' : normalizedStationName(value).replace(/\bhbf\b/g, 'hauptbahnhof');
  matches = query ? searchStations(stations, query, stations.length) : stations;
  stationList.innerHTML = matches.map((item, index) =>
   '<li class="board-station-choice" role="option" aria-selected="false" id="intercityStationOption-'+index+'" data-station-index="'+index+'">'+escape(item.name)+'</li>'
  ).join('');
  stationList.hidden = matches.length === 0;
  stationSearch.setAttribute('aria-expanded', String(!stationList.hidden));
  highlightStation(query && matches.length ? 0 : matches.indexOf(station));
  stationMatches.textContent = query ? matches.length === 0 ? 'Keine passende Station gefunden.'
   : matches.length === 1 ? 'Eine Station gefunden.' : matches.length+' Stationen gefunden.' : '';
 }
 function chooseStation(stop) {
  if (!stop) return;
  const changed = station !== stop;
  station = stop;
  closeStationSearch();
  if (changed) selectStation();
 }
 function updateStations(preferred) {
  stations = catalogue.filter(item => item.kind === kind && item.city === city);
  station = stations.find(item => item.id === preferred) ||
   stations.find(item => item.id === savedStation()) ||
   stations.find(item => typicalStation[kind].test(item.name)) || stations[0];
  stationSearch.disabled = stations.length === 0;
  nearby.setAvailable(stations.length > 0);
  closeStationSearch();
  selectStation();
 }
 function selectStation() {
  if (form) {
   line.value = destination.value = '';
   filterPanel.open = false;
  }
  filters = boardFilters();
  operators = [];
  operatorPicker.set([], []);
  if (station) {
   try { store.setItem(storageKey + kind + '.' + city, station.id); } catch {}
  }
  onSelection({kind, city, station: station?.id});
  newQuery();
 }
 function setResults(data) {
  results = data;
  operators = boardOperators(Array.isArray(data.operators) ? data.operators : data.departures.map(row => boardOperator(row, station)));
  operatorPicker.set(operators);
 }
 function newQuery() {
  controller?.abort();
  controller = null;
  results = null;
  failed = false;
  nextCheck = 0;
  setSettings([station?.name || CITY_PROFILES[city].name, addFilterSummary(filters)].filter(Boolean).join(' · '), !station);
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
  const timeout = setTimeout(() => current.abort(), BOARD_REQUEST_TIMEOUT_MS);
  nextCheck = now + BOARD_REFRESH_MS;
  try {
   const onSchedule = results ? undefined : data => {
    if (controller !== current) return;
    setResults(data);
    render(Date.now());
   };
   const data = await fetchIntercityBoard(station.id, filters, current.signal, {onSchedule});
   if (controller !== current || current.signal.aborted) return;
   setResults(data);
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
  else if (failed || results?.liveUnavailable) message = 'Fahrplan wird angezeigt. Derzeit liegen keine Live-Prognosen vor.';
  else if (!results) message = 'Abfahrten werden geladen …';
  if (status.textContent !== message) status.textContent = message;
  if (retry) retry.hidden = Boolean(controller) || (!failed && !results?.liveUnavailable);
  const applied = addFilterSummary(filters);
  const summary = filterPanel?.querySelector('summary');
  if (summary) summary.textContent = applied ? 'Filter aktiv' : 'Abfahrten filtern';
  if (!results) { renderCards([]); return; }
  const rows = intercityRows(results, now).slice(0, 12);
  renderCards([{station, rows, hint: applied, now, scheduleSource: results.scheduleSource, empty: applied
   ? 'Keine passenden Abfahrten in den nächsten Stunden.'
   : 'Keine weiteren Abfahrten im verfügbaren Fahrplan.'}]);
 }
 retry?.addEventListener('click', () => {
  nextCheck = 0;
  failed = false;
  if (!catalogue) void loadCatalog();
  else render(Date.now());
 });
 stationSearch.addEventListener('focus', () => {
  stationSearch.select();
  showStationMatches();
 });
 stationSearch.addEventListener('click', () => { if (stationList.hidden) showStationMatches(); });
 stationSearch.addEventListener('input', showStationMatches);
 stationSearch.addEventListener('blur', closeStationSearch);
 stationList.addEventListener('mousedown', event => event.preventDefault());
 stationList.addEventListener('click', event => {
  const index = Number(event.target.closest('[data-station-index]')?.dataset.stationIndex);
  chooseStation(matches[index]);
 });
 stationSearch.addEventListener('keydown', event => {
  if (event.isComposing) return;
  if (event.key === 'Escape' && (!stationList.hidden || stationSearch.value !== station?.name)) {
   event.preventDefault();
   event.stopPropagation();
   closeStationSearch();
  }
  if (event.key === 'Enter' && matches.length) {
   event.preventDefault();
   chooseStation(matches[Math.max(0, activeStation)]);
  }
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
   event.preventDefault();
   if (stationList.hidden) { showStationMatches(); return; }
   const next = activeStation + (event.key === 'ArrowDown' ? 1 : -1);
   highlightStation(Math.max(0, Math.min(matches.length-1, next)), true);
  }
 });
 form?.addEventListener('submit', event => {
  event.preventDefault();
  filters = boardFilters(line.value, destination.value, operatorPicker.selected());
  filterPanel.open = false;
  newQuery();
 });
 dialog.querySelector('#intercityReset')?.addEventListener('click', () => {
  line.value = destination.value = '';
  filters = boardFilters();
  operatorPicker.set(operators, []);
  newQuery();
 });
 function close() {
  loading++;
  nearby.setAvailable(false);
  controller?.abort();
  controller = null;
  nextCheck = 0;
  station = null;
  closeStationSearch();
  results = null;
  kind = null;
  panel.hidden = true;
  feedback.hidden = true;
 }
 return {render, close, show(value, options = {}) {
  close();
  kind = value;
  panel.hidden = false;
  feedback.hidden = false;
  city = getCity();
  failed = false;
  if (catalogue) updateStations(options.station);
  else {
   stationSearch.disabled = true;
   void loadCatalog(options.station);
   render(Date.now());
  }
 }};
}
