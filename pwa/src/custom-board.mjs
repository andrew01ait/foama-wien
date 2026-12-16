import {haversineMeters} from './core.mjs?v=0.12.18';
import {coordinate} from './journey-geometry.mjs?v=0.12.18';
import {departureAtStation} from './connection-detail.mjs?v=0.12.18';
import {loadWalkingRoute} from './walking-map.mjs?v=0.13.6';
import {mountCustomBoardMap, walkingHint} from './custom-board-map.mjs?v=0.13.8';
import {createCustomBoardEditor} from './custom-board-editor.mjs?v=0.18.19';
import {boardQueryKey, boardStationsForCity, MAX_BOARDS, readCustomBoards, writeCustomBoards} from './custom-board-model.mjs?v=0.18.19';
import {boardOperator} from './board-identity.mjs?v=0.18.19';
import {matchesBoardFilters} from './board-filters.mjs?v=0.18.19';
import {intercityRows, option} from './board-cards.mjs?v=0.18.19';
import {addFilterSummary, BOARD_REFRESH_MS, BOARD_REQUEST_TIMEOUT_MS, fetchIntercityBoard, loadIntercityCatalogue} from './intercity-board.mjs?v=0.18.19';

const MAX_COMBINED_DEPARTURES = 60;

export function mergeCustomBoardDepartures(cards) {
 const rows = new Map();
 const priority = label => label === 'Fällt aus' ? 3 : label === 'LIVE' ? 2 : label === 'FAHRPLAN' ? 1 : 0;
 for (const {station, scheduleSource, rows:departures} of cards) {
  for (const row of departures) {
   const d = row.departure;
   const key = JSON.stringify([station.id, d.scheduledRoute || d.route, d.mode, d.towards, d.scheduled || d.actual, boardOperator(d, station)]);
   const previous = rows.get(key);
   if (!previous || priority(row.label) > priority(previous.label)) rows.set(key, {...row, station, scheduleSource});
  }
 }
 return [...rows.values()].sort((a,b) => a.when - b.when).slice(0, MAX_COMBINED_DEPARTURES);
}

export function createCustomBoard({dialog, getCity, loadUrban, loadConnections, getDepartures, getError, getSettings,
 quality, onTargets, renderCards, setBoardName, setSettings, store = globalThis.localStorage}) {
 const document = dialog.ownerDocument, $ = id => document.getElementById(id);
 const panel = $('customBoardTools'), picker = $('customBoardChoice'), originText = $('customBoardOrigin');
 const settings = $('customBoardSettings'), selection = $('customBoardSelection'), empty = $('customBoardEmpty');
 const mapToggle = $('customBoardMapToggle'), mapPanel = $('customBoardMapPanel'), mapStatus = $('customBoardMapStatus');
 const aggregate = $('customBoardAggregate');
 let visible = false, current, local = new Map(), intercity = new Map(), stats = new Map(), walks = new Map();
 let needsWalk, mapStops, mapView, selectedStation, mapEnabled = false, combined = false;
 let boards = [], stations = [], savedCount = 0, generation = 0, requests;
 function setBoards(all) {
  savedCount = all.length;
  boards = all.filter(board => boardStationsForCity(board, getCity()).length);
 }
 const editor = createCustomBoardEditor({
  document, getCity, loadUrban, loadConnections,
  onSave(board) {
   const saved = readCustomBoards(store).boards;
   const exists = saved.some(item => item.id === board.id);
   if (!exists && saved.length >= MAX_BOARDS) throw Error('Tafellimit erreicht');
   const next = exists ? saved.map(item => item.id === board.id ? board : item) : [...saved, board];
   writeCustomBoards(store, next, board.id);
   document.defaultView?.dispatchEvent(new Event('foama-device-change'));
   setBoards(next);
   activate(boards.find(item => item.id === board.id) || boards[0]);
  },
  onDelete(id) {
   const next = readCustomBoards(store).boards.filter(board => board.id !== id);
   writeCustomBoards(store, next, next[0]?.id || null);
   document.defaultView?.dispatchEvent(new Event('foama-device-change'));
   setBoards(next);
   activate(boards[0]);
  },
 });
 $('customBoardNew').addEventListener('click', () => editor.open(null));
 $('customBoardEdit').addEventListener('click', () => { if (current) editor.open(current); });
 mapToggle.addEventListener('click', () => {
  mapEnabled = !mapEnabled;
  syncMap();
  render(Date.now());
 });
 aggregate.addEventListener('click', () => {
  combined = !combined;
  aggregate.setAttribute('aria-pressed', String(combined));
  render(Date.now());
 });
 picker.addEventListener('change', () => {
  const selected = boards.find(board => board.id === picker.value);
  try { writeCustomBoards(store, readCustomBoards(store).boards, selected?.id || null); } catch {}
  activate(selected);
 });

 function targets() {
  return [...new Set(stations.map(entry => local.get(entry.id)).filter(Boolean))];
 }

 function syncMap() {
  mapToggle.hidden = !visible || !current;
  aggregate.hidden = mapToggle.hidden;
  mapPanel.hidden = mapToggle.hidden || !mapEnabled;
  mapToggle.setAttribute('aria-pressed', String(!mapPanel.hidden));
  if (mapPanel.hidden) {
   mapView?.destroy();
   mapView = null;
   selectedStation = null;
  } else if (!mapStops) mapStatus.textContent = 'Stationspunkte werden geladen …';
  else if (!mapView) mapView = mountCustomBoardMap({
   holder: $('customBoardMap'), status: mapStatus, legend: $('customBoardMapLegend'),
   origin: current.origin, stops: mapStops, walks, speed: getSettings().speed,
   onSelect(id) {
    selectedStation = id;
    render(Date.now());
   },
   showStation(id) {
    const selector = combined ? '[data-board-station-row]' : '[data-board-station-card]';
    const match = [...dialog.querySelectorAll(selector)].find(item => (item.dataset.boardStationRow || item.dataset.boardStationCard) === id) ||
     (combined && dialog.querySelector('.departure-board-card'));
    if (!match) return;
    match.scrollIntoView({block:'nearest'});
    (match.querySelector('.board-trip-link') || match).focus({preventScroll:true});
   },
  });
 }

 function loadWalks() {
  const origin = current.origin;
  if (!origin || !mapStops || document.hidden || !needsWalk.size) return;
  const revision = generation, signal = requests.signal, base = getSettings().routingBase;
  for (const stop of needsWalk) {
   if (mapEnabled && stop.id !== selectedStation) continue;
   needsWalk.delete(stop);
   void loadWalkingRoute(origin, stop, {base, signal}).then(result => {
    const route = result?.routes?.[0];
    if (generation !== revision || !Number.isFinite(route?.distance) || route.distance < 0) return;
    walks.set(stop.id, route);
    mapView?.updateWalk(stop.id);
    render(Date.now());
   }).catch(() => {});
  }
 }

 function activate(board) {
  requests?.abort();
  requests = new AbortController();
  current = board;
  const city = getCity();
  stations = boardStationsForCity(board, city);
  local = new Map();
  intercity = new Map();
  stats = new Map();
  walks = new Map();
  needsWalk = new Set();
  selectedStation = null;
  mapStops = null;
  mapView?.destroy();
  mapView = null;
  const revision = ++generation;
  picker.innerHTML = boards.map(item => option(item.name, item.id)).join('');
  selection.hidden = !board;
  empty.hidden = Boolean(board);
  $('customBoardNew').disabled = savedCount >= MAX_BOARDS;
  $('customBoardLimit').hidden = savedCount < MAX_BOARDS;
  originText.textContent = board?.origin?.name || '';
  setSettings(board?.name || 'Noch keine Tafel');
  setBoardName(board?.name || '');
  syncMap();
  if (board) {
   picker.value = board.id;
   const groups = [];
   if (stations.some(item => item.kind === 'local')) {
    groups.push(loadUrban(city).then(items => { if (revision === generation) for (const item of items) local.set(item.id, item); }));
   }
   if (stations.some(item => item.kind !== 'local')) {
    groups.push(loadIntercityCatalogue().then(items => {
     if (revision === generation) intercity = new Map(items.filter(item => item.city === city).map(item => [item.id, item]));
    }));
   }
   void Promise.allSettled(groups).then(() => {
    if (!visible || generation !== revision) return;
    mapStops = [...new Map(stations.map(entry => [entry.id, {
     ...(local.get(entry.id) || intercity.get(entry.id) || entry), kind: entry.kind,
    }])).values()];
    if (board.origin) needsWalk = new Set(mapStops.filter(stop => coordinate(stop) && haversineMeters(board.origin, stop) <= 12_000));
    syncMap();
    onTargets();
    render(Date.now());
   });
  }
  onTargets();
  render(Date.now());
 }

 async function refresh(entry, feed, now) {
  feed.pending = true;
  feed.nextCheck = now + BOARD_REFRESH_MS;
  const revision = generation, request = new AbortController();
  const parent = requests.signal;
  const abort = () => request.abort();
  parent.addEventListener('abort', abort, {once: true});
  const timer = setTimeout(abort, BOARD_REQUEST_TIMEOUT_MS);
  try {
   const onSchedule = feed.data ? undefined : data => {
    if (revision !== generation) return;
    feed.data = data;
    render(Date.now());
   };
   const data = await fetchIntercityBoard(entry.id, entry, request.signal, {onSchedule});
   if (!request.signal.aborted) { feed.data = data; feed.failed = false; }
  } catch { feed.failed = true; }
  finally {
   clearTimeout(timer);
   parent.removeEventListener('abort', abort);
   feed.pending = false;
   if (visible && revision === generation) render(Date.now());
  }
 }

 function render(now) {
  if (!visible) return;
  if (!current) { renderCards('Erstelle eine Tafel für deine eigenen Stationen.'); return; }
  loadWalks();
  const departures = getDepartures(), limit = combined ? MAX_COMBINED_DEPARTURES : 4;
  const cards = stations.map(entry => {
   const isLocal = entry.kind === 'local';
   const station = (isLocal ? local : intercity).get(entry.id) || entry;
   const distance = !mapEnabled || entry.id === selectedStation ? walkingHint(current.origin, station, getSettings().speed, walks.get(entry.id)?.distance) : '';
   const hint = [addFilterSummary(entry), distance].filter(Boolean).join(' · ');
   if (isLocal) {
    const rows = departures.filter(row => Date.parse(row.actual) >= now && departureAtStation(station,row) && matchesBoardFilters(row,entry,station))
     .map(departure => ({departure, when:Date.parse(departure.actual), label:quality(departure,now)}))
     .sort((a,b) => a.when-b.when).slice(0,limit);
    return {station, rows, hint, now, empty:getError(station) ?
     'Aktuelle Abfahrten sind gerade nicht verfügbar.' : 'Keine passenden Abfahrten im verfügbaren Fahrplan.'};
   }
   const key = boardQueryKey(entry);
   let feed = stats.get(key);
   if (!feed) { feed = {nextCheck:0, data:null, pending:false, failed:false}; stats.set(key,feed); }
   if (!document.hidden && !feed.pending && now >= feed.nextCheck) void refresh(entry,feed,now);
   const rows = intercityRows(feed.data,now).slice(0,limit);
   const loading = feed.pending && !feed.data;
   return {station, rows, hint, now, loading, scheduleSource:feed.data?.scheduleSource, empty:feed.failed && !feed.data ? 'Abfahrten konnten gerade nicht geladen werden.' :
    loading ? 'Abfahrten werden geladen …' : 'Keine passenden Abfahrten in den nächsten Stunden.'};
  });
  if (!combined) { renderCards(cards); return; }
  renderCards([{station:{name:'Nächste Abfahrten'}, rows:mergeCustomBoardDepartures(cards), now, combined:true,
   empty:cards.some(card => card.loading) ? 'Abfahrten werden geladen …' : 'Keine passenden Abfahrten für diese Auswahl.'}]);
 }
 return {
  show() {
   visible = true;
   panel.hidden = false;
   settings.hidden = false;
   const saved = readCustomBoards(store);
   setBoards(saved.boards);
   activate(boards.find(board => board.id === saved.selected) || boards[0]);
  },
  close() {
   generation++;
   visible = false;
   current = null;
   stations = [];
   panel.hidden = true;
   settings.hidden = true;
   syncMap();
   requests?.abort();
   editor.close();
  },
  targets, render,
 };
}
