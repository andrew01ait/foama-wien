import {haversineMeters} from './core.mjs?v=0.12.18';
import {coordinate} from './journey-geometry.mjs?v=0.12.18';
import {departureAtStation} from './connection-detail.mjs?v=0.12.18';
import {loadWalkingRoute} from './walking-map.mjs?v=0.13.6';
import {mountCustomBoardMap, walkingHint} from './custom-board-map.mjs?v=0.13.7';
import {createCustomBoardEditor} from './custom-board-editor.mjs?v=0.13.5';
import {boardQueryKey, MAX_BOARDS, readCustomBoards, writeCustomBoards} from './custom-board-model.mjs?v=0.13.4';
import {matchesBoardFilters} from './board-filters.mjs?v=0.13.6';
import {intercityRows, option} from './board-cards.mjs?v=0.13.6';
import {addFilterSummary, BOARD_REFRESH_MS, fetchIntercityBoard, loadIntercityCatalogue} from './intercity-board.mjs?v=0.13.6';

export function createCustomBoard({dialog, getCity, loadUrban, loadConnections, getDepartures, getError, getSettings,
 quality, onTargets, renderCards, setTitle, setSettings, store = globalThis.localStorage}) {
 const document = dialog.ownerDocument, $ = id => document.getElementById(id);
 const panel = $('customBoardTools'), picker = $('customBoardChoice'), originText = $('customBoardOrigin');
 const mapToggle = $('customBoardMapToggle'), mapPanel = $('customBoardMapPanel'), mapStatus = $('customBoardMapStatus');
 let visible = false, current, local = new Map(), intercity = new Map(), stats = new Map(), walks = new Map();
 let needsWalk, mapStops, mapView, mapEnabled = false;
 let boards = [], generation = 0, requests;
 const editor = createCustomBoardEditor({
  document, getCity, loadUrban, loadConnections,
  onSave(board) {
   const saved = readCustomBoards(store).boards;
   const exists = saved.some(item => item.id === board.id);
   if (!exists && saved.length >= MAX_BOARDS) throw Error('Tafellimit erreicht');
   const next = exists ? saved.map(item => item.id === board.id ? board : item) : [...saved, board];
   writeCustomBoards(store, next, board.id);
   boards = next;
   activate(board);
  },
  onDelete(id) {
   const next = readCustomBoards(store).boards.filter(board => board.id !== id);
   writeCustomBoards(store, next, next[0]?.id || null);
   boards = next;
   activate(next[0]);
  },
 });
 $('customBoardNew').addEventListener('click', () => editor.open(null));
 $('customBoardEdit').addEventListener('click', () => { if (current) editor.open(current); });
 mapToggle.addEventListener('click', () => {
  mapEnabled = !mapEnabled;
  syncMap();
 });
 picker.addEventListener('change', () => {
  const selected = boards.find(board => board.id === picker.value);
  try { writeCustomBoards(store, readCustomBoards(store).boards, selected?.id || null); } catch {}
  activate(selected);
 });

 function targets() {
  return current ? [...new Set(current.stations.map(entry => local.get(entry.id)).filter(Boolean))] : [];
 }

 function syncMap() {
  mapToggle.hidden = !visible || !current;
  mapPanel.hidden = mapToggle.hidden || !mapEnabled;
  mapToggle.setAttribute('aria-pressed', String(!mapPanel.hidden));
  if (mapPanel.hidden) {
   mapView?.destroy();
   mapView = null;
  } else if (!mapStops) mapStatus.textContent = 'Stationspunkte werden geladen …';
  else if (!mapView) mapView = mountCustomBoardMap({
   holder: $('customBoardMap'), status: mapStatus, origin: current.origin, stops: mapStops, walks, speed: getSettings().speed,
   showStation(id) {
    const card = [...dialog.querySelectorAll('[data-board-station-card]')].find(item => item.dataset.boardStationCard === id);
    if (!card) return;
    card.scrollIntoView({block:'nearest'});
    (card.querySelector('.board-trip-link') || card).focus({preventScroll:true});
   },
  });
 }

 function loadWalks() {
  const origin = current.origin;
  if (!origin || !mapStops || document.hidden || !needsWalk.size) return;
  const revision = generation, signal = requests.signal, base = getSettings().routingBase;
  for (const stop of needsWalk) {
   void loadWalkingRoute(origin, stop, {base, signal}).then(result => {
    const route = result?.routes?.[0];
    if (generation !== revision || !Number.isFinite(route?.distance) || route.distance < 0) return;
    walks.set(stop.id, route);
    mapView?.updateWalk(stop.id);
    render(Date.now());
   }).catch(() => {});
  }
  needsWalk.clear();
 }

 function activate(board) {
  requests?.abort();
  requests = new AbortController();
  current = board;
  local = new Map();
  intercity = new Map();
  stats = new Map();
  walks = new Map();
  needsWalk = new Set();
  mapStops = null;
  mapView?.destroy();
  mapView = null;
  const revision = ++generation;
  picker.innerHTML = boards.map(item => option(item.name, item.id)).join('');
  picker.closest('label').hidden = !boards.length;
  $('customBoardEdit').hidden = !board;
  $('customBoardNew').disabled = boards.length >= MAX_BOARDS;
  originText.textContent = board?.origin?.name || '';
  setTitle(board?.name || 'Eigene Tafeln');
  const count = board?.stations.length;
  setSettings(count ? count+(count === 1 ? ' Station' : ' Stationen') : '', !board);
  syncMap();
  if (board) {
   picker.value = board.id;
   const groups = [...new Set(board.stations.filter(item => item.kind === 'local').map(item => item.city))]
    .map(city => loadUrban(city).then(items => { if (revision === generation) for (const item of items) local.set(item.id, item); }));
   if (board.stations.some(item => item.kind !== 'local')) {
    groups.push(loadIntercityCatalogue().then(items => { if (revision === generation) intercity = new Map(items.map(item => [item.id, item])); }));
   }
   void Promise.allSettled(groups).then(() => {
    if (!visible || generation !== revision) return;
    mapStops = [...new Map(board.stations.map(entry => [entry.id, {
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
  const timer = setTimeout(abort, 13_000);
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
  const departures = getDepartures();
  renderCards(current.stations.map(entry => {
   const isLocal = entry.kind === 'local';
   const station = (isLocal ? local : intercity).get(entry.id) || entry;
   const hint = [addFilterSummary(entry), walkingHint(current.origin, station, getSettings().speed, walks.get(entry.id)?.distance)].filter(Boolean).join(' · ');
   if (isLocal) {
    const rows = departures.filter(row => Date.parse(row.actual) >= now && departureAtStation(station,row) && matchesBoardFilters(row,entry))
     .map(departure => ({departure, when:Date.parse(departure.actual), label:quality(departure,now)}))
     .sort((a,b) => a.when-b.when).slice(0,4);
    return {station, rows, hint, now, empty:getError(station) ?
     'Aktuelle Abfahrten sind gerade nicht verfügbar.' : 'Keine passenden Abfahrten im verfügbaren Fahrplan.'};
   }
   const key = boardQueryKey(entry);
   let feed = stats.get(key);
   if (!feed) { feed = {nextCheck:0, data:null, pending:false, failed:false}; stats.set(key,feed); }
   if (!document.hidden && !feed.pending && now >= feed.nextCheck) void refresh(entry,feed,now);
   const rows = intercityRows(feed.data,now).slice(0,4);
   return {station, rows, hint, now, scheduleSource:feed.data?.scheduleSource, empty:feed.failed && !feed.data ? 'Abfahrten konnten gerade nicht geladen werden.' :
    feed.pending && !feed.data ? 'Abfahrten werden geladen …' : 'Keine passenden Abfahrten in den nächsten Stunden.'};
  }));
 }
 return {
  show() {
   visible = true;
   panel.hidden = false;
   const saved = readCustomBoards(store);
   boards = saved.boards;
   activate(boards.find(board => board.id === saved.selected) || boards[0]);
  },
  close() {
   generation++;
   visible = false;
   current = null;
   panel.hidden = true;
   syncMap();
   requests?.abort();
   editor.close();
  },
  targets, render,
 };
}
