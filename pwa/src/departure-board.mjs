import {favoriteKey, favoriteMatches, reachability} from './core.mjs?v=0.12.18';
import {boardKind, createIntercityBoard} from './intercity-board.mjs?v=0.18.19';
import {clock, createBoardCards, createTripDetails, escape} from './board-cards.mjs?v=0.18.19';
import {createCustomBoard} from './custom-board.mjs?v=0.18.19';
import {createBoardCalls} from './board-calls.mjs?v=0.13.6';
import {departureAtStation} from './connection-detail.mjs?v=0.12.18';
import {isIntercityFavoriteStop} from './favorite-transit.mjs?v=0.18.19';

const MAX_FAVORITES = 3;
const MAX_DEPARTURES = 4;
const STORAGE_KEY = 'foama.abfahrtstafel.v1.';
const minutes = (value, maximum) => Number.isInteger(value) && value >= 0 && value <= maximum ? value : null;

export function departuresForBoard(entry, departures, {walking, reserve, reachableOnly, quality, now = Date.now(), limit = MAX_DEPARTURES}) {
 if (reachableOnly && walking === null) return [];
 const rows = [];
 for (const departure of departures) {
  const when = Date.parse(departure.actual);
  if (!(when >= now) || !departureAtStation(entry.stop, departure) || !favoriteMatches(entry.favorite, departure)) continue;
  const label = quality(departure, now);
  if (reachableOnly) {
   const reachable = reachability(departure.actual, walking, reserve, now).status;
   if (label === 'ÄLTER' || (reachable !== 'good' && reachable !== 'tight')) continue;
  }
  rows.push({departure, when, label});
 }
 return rows.sort((a, b) => a.when - b.when).slice(0, limit);
}

function favoriteTitle(entry) {
 const {route, towards} = entry.favorite;
 return [route, towards].filter(Boolean).join(' → ');
}

function readPreferences(storageKey, entries, store) {
 let saved;
 try { saved = JSON.parse(store.getItem(storageKey)); } catch {}
 const keys = entries.map(entry => favoriteKey(entry.favorite));
 const selected = Array.isArray(saved?.selected)
  ? [...new Set(saved.selected.filter(key => keys.includes(key)))].slice(0, MAX_FAVORITES)
  : keys.slice(0, MAX_FAVORITES);
 const timings = {};
 for (const {stop} of entries) {
  const values = saved?.timings?.[stop.id];
  if (values) timings[stop.id] = {walking: minutes(values.walking, 90), reserve: minutes(values.reserve, 15)};
 }
 return {selected, timings, reachableOnly: saved?.reachableOnly === true};
}

export function createDepartureBoard({dialog, getEntries, getCity, getDepartures, getReserve, getError,
 badge, quality, onVisibility, onTargets, loadUrban, loadConnections, getSettings, timetable,
 getLocalStation = () => null, getFavoriteTransit = () => new Map(), onBoardSelection = () => {}, store = globalThis.localStorage}) {
 const details = dialog.querySelector('#boardSettings');
 const settingsContext = dialog.querySelector('#boardSettingsContext');
 const favoriteSettings = dialog.querySelector('#boardFavoriteSettings');
 const list = dialog.querySelector('#boardChoices');
 const times = dialog.querySelector('#boardWalkingTimes');
 const grid = dialog.querySelector('#boardCards');
 const filter = dialog.querySelector('#boardReachableOnly');
 const fullScreen = dialog.querySelector('#boardFullscreen');
 const fullScreenLabel = dialog.querySelector('#boardFullscreenLabel');
 const fullscreenStatus = dialog.querySelector('#boardStatus');
 const boardClock = dialog.querySelector('#boardClock');
 const views = dialog.querySelector('#boardViews');
 const localTab = dialog.querySelector('#boardLocalView');
 const subtitle = dialog.querySelector('#boardSubtitle');
 const document = dialog.ownerDocument;
 const calls = createBoardCalls(timetable);
 const renderCards = createBoardCards(grid, badge, createTripDetails(document.getElementById?.('boardTripDetails'), badge), calls);
 let kind = 'favorites', localStop = null;
 const settingsOpen = new Map();
 function setSettings(context, needsSetup = false) {
  settingsContext.textContent = context;
  if (needsSetup && !settingsOpen.has(kind)) details.open = true;
 }
 function setBoardName(value) {
  subtitle.textContent = value;
  subtitle.hidden = !value;
 }
 const intercity = createIntercityBoard({dialog, getCity, onSelection: onBoardSelection, setSettings, renderCards, store});
 const custom = document.getElementById?.('customBoardTools') && createCustomBoard({
  dialog, getCity, getDepartures, getError, getSettings, loadUrban, loadConnections, quality, onTargets, renderCards, store,
  setBoardName, setSettings,
 });
 function selectView(value, options) {
  kind = boardKind(value);
  if (kind === 'local' && !localStop) kind = 'favorites';
  dialog.dataset.boardView = kind;
  for (const button of views.querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.boardView === kind));
  details.open = settingsOpen.get(kind) ?? false;
  details.hidden = kind === 'local';
  favoriteSettings.hidden = kind !== 'favorites';
  setSettings('');
  setBoardName('');
  grid.classList.toggle('departure-board-intercity', kind === 'rail' || kind === 'coach');
  intercity.close();
  custom?.close();
  if (kind === 'rail' || kind === 'coach') intercity.show(kind, options);
  else {
   onBoardSelection(kind === 'local' ? {kind, city:getCity(), station:localStop.id} : {kind});
   if (kind === 'favorites') updateFavoriteSummary();
   if (kind === 'custom') custom?.show();
  }
 }
 views.addEventListener('click', event => {
  const tab = event.target.closest('button[data-board-view]');
  if (!tab || tab.dataset.boardView === kind) return;
  settingsOpen.set(kind, details.open);
  selectView(tab.dataset.boardView);
  render();
  onTargets();
 });
 let entries = [], config, storageKey;
 const selected = () => config?.selected.map(key => entries.find(entry => favoriteKey(entry.favorite) === key)).filter(Boolean) || [];
 const targets = () => {
  if (kind === 'local' && localStop) return [localStop];
  if (kind === 'custom') return custom?.targets() || [];
  return kind === 'favorites' ? favoriteTargets() : [];
 };
 const favoriteTargets = () => [...new Map(selected().map(({stop}) => [stop.id, stop])).values()];
 const save = () => { try { store.setItem(storageKey, JSON.stringify(config)); } catch {} };
 const timing = stop => ({walking: config.timings[stop.id]?.walking ?? null, reserve: config.timings[stop.id]?.reserve ?? Math.round(getReserve())});

 function render() {
  if (!dialog.open) return;
  const now = Date.now();
  boardClock.dateTime = new Date(now).toISOString();
  boardClock.textContent = clock.format(now);
  if (kind === 'custom') { custom?.render(now); return; }
  if (kind === 'local') {
   const rows = departuresForBoard({stop:localStop, favorite:{stopId:localStop.id}}, getDepartures(), {quality,now,limit:12});
   renderCards([{station:localStop, rows, now,
    empty:getError(localStop) ? 'Aktuelle Abfahrten sind gerade nicht verfügbar.' : 'Derzeit keine Abfahrt verfügbar.'}]);
   return;
  }
  if (kind !== 'favorites') { intercity.render(now); return; }
  const choices = selected();
  if (!choices.length) {
   renderCards(entries.length ? 'Wähle oben bis zu drei Favoriten aus.' : 'Speichere zuerst eine Haltestelle oder Linie als Favorit.');
   return;
  }
  const departures = getDepartures();
  const intercityFavorites = getFavoriteTransit(choices,now);
  renderCards(choices.flatMap(entry => {
   const walk = timing(entry.stop);
   const network = intercityFavorites.get(favoriteKey(entry.favorite));
   const keep = row => {
    if (!config.reachableOnly) return true;
    if (row.departure.cancelled || walk.walking === null) return false;
    return ['good','tight'].includes(reachability(row.departure.actual,walk.walking,walk.reserve,now).status);
   };
   const title = favoriteTitle(entry);
   const beyondLocal = network ? [{...network, rows:network.rows.filter(keep).slice(0,MAX_DEPARTURES), now, hint:title,
    empty:config.reachableOnly && walk.walking === null ? 'Gehzeit in den Tafel-Einstellungen eintragen.' : network.empty}] : [];
   if (isIntercityFavoriteStop(entry.stop)) return beyondLocal;
   const rows = departuresForBoard(entry, departures, {...walk, reachableOnly: config.reachableOnly, quality, now});
   const sourceTime = Math.max(...rows.map(({departure}) => Date.parse(departure.fetchedAt)).filter(Number.isFinite));
   const status = config.reachableOnly && walk.walking === null ? 'Gehzeit in den Tafel-Einstellungen eintragen.'
    : getError(entry.stop) ? 'Aktuelle Abfahrten sind gerade nicht verfügbar.'
    : config.reachableOnly ? 'Derzeit keine erreichbare Abfahrt verfügbar.' : 'Derzeit keine Abfahrt verfügbar.';
   return [{station:entry.stop, rows, hint:title, empty:status, now,
    foot:Number.isFinite(sourceTime) ? 'Datenstand '+clock.format(sourceTime) : ''},...beyondLocal];
  }));
 }

 function updateFavoriteSummary() {
  const count = config.selected.length, only = config.reachableOnly ? ' · Nur erreichbare' : '';
  setSettings(count+' von '+MAX_FAVORITES+' ausgewählt'+only, count === 0);
 }

 function syncChoices() {
  const limit = config.selected.length >= MAX_FAVORITES;
  for (const input of list.querySelectorAll('input')) {
   input.checked = config.selected.includes(input.value);
   input.disabled = !input.checked && limit;
  }
  if (kind === 'favorites') updateFavoriteSummary();
  times.hidden = !config.reachableOnly || favoriteTargets().length === 0;
  times.querySelector('.departure-board-timings').innerHTML = favoriteTargets().map(stop => {
   const {walking, reserve} = timing(stop);
   return `<div class="departure-board-timing"><strong>${escape(stop.name)}</strong><label>Gehzeit (Min.) <input type="number" inputmode="numeric" min="0" max="90" step="1" data-board-stop="${escape(stop.id)}" data-board-time="walking" value="${walking ?? ''}"></label><label>Reserve (Min.) <input type="number" inputmode="numeric" min="0" max="15" step="1" data-board-stop="${escape(stop.id)}" data-board-time="reserve" value="${reserve}"></label></div>`;
  }).join('');
 }

 list.addEventListener('change', event => {
  const input = event.target;
  if (!input.matches('input[type="checkbox"]')) return;
  if (input.checked && config.selected.length < MAX_FAVORITES) config.selected.push(input.value);
  if (!input.checked) config.selected = config.selected.filter(key => key !== input.value);
  syncChoices();
  save();
  render();
  onTargets();
 });
 filter.addEventListener('change', () => {
  config.reachableOnly = filter.checked;
  syncChoices();
  save();
  render();
 });
 times.addEventListener('change', event => {
  const input = event.target;
  if (!input.matches('input[data-board-time]')) return;
  const {boardStop, boardTime} = input.dataset;
  const value = minutes(input.valueAsNumber, Number(input.max));
  input.value = value ?? (boardTime === 'reserve' ? Math.round(getReserve()) : '');
  (config.timings[boardStop] ||= {})[boardTime] = value;
  save();
  render();
 });

 const page = document.documentElement;
 fullScreen.hidden = !document.fullscreenEnabled || typeof page.requestFullscreen !== 'function';
 fullScreen.addEventListener('click', async () => {
  fullscreenStatus.textContent = '';
  try {
   if (document.fullscreenElement === page) {
    await document.exitFullscreen();
   } else {
    await page.requestFullscreen();
    if (!dialog.open && document.fullscreenElement === page) await document.exitFullscreen();
   }
  } catch {
   fullscreenStatus.textContent = 'Der Browser hat den Vollbildwechsel abgelehnt.';
  }
 });
 document.addEventListener('fullscreenchange', () => {
  const label = document.fullscreenElement === page ? 'Vollbild beenden' : 'Vollbild';
  fullScreenLabel.textContent = label;
  fullScreen.title = label;
 });
 dialog.querySelector('#boardClose').addEventListener('click', () => dialog.close());
 dialog.addEventListener('close', () => {
  intercity.close();
  custom?.close();
  localStop = null;
  localTab.hidden = true;
  if (kind === 'local') kind = 'favorites';
  if (document.fullscreenElement === page) void document.exitFullscreen().catch(() => {});
  onVisibility(false);
 });

 function refreshFavorites() {
  entries = getEntries();
  storageKey = STORAGE_KEY+getCity();
  config = readPreferences(storageKey, entries, store);
  list.innerHTML = entries.map(entry => `<label><input type="checkbox" value="${escape(favoriteKey(entry.favorite))}"><span>${escape(entry.stop.name)}${favoriteTitle(entry)?'<small>'+escape(favoriteTitle(entry))+'</small>':''}</span></label>`).join('');
  filter.checked = config.reachableOnly;
  filter.disabled = entries.length === 0;
  syncChoices();
 }

 return {get open() { return dialog.open; }, targets, render, close: () => dialog.close(),
 changeCity() {
  if (!dialog.open) return;
  if (localStop) {
   localStop = getLocalStation(localStop.id);
   localTab.hidden = !localStop;
  }
  settingsOpen.clear();
  refreshFavorites();
  selectView(kind);
  render();
  onTargets();
 },
 reloadCustom() {
  if (!dialog.open) return;
  if (kind === 'custom') {custom?.show();render();onTargets();}
  else if (kind === 'favorites') {refreshFavorites();render();onTargets();}
 },
 refreshFavorites() {
  if (dialog.open && kind === 'favorites') { refreshFavorites(); render(); }
 },
 show(view = kind, options) {
  if (dialog.open) return;
  settingsOpen.clear();
  localStop = boardKind(view) === 'local' ? getLocalStation(options?.station) : null;
  localTab.hidden = !localStop;
  refreshFavorites();
  fullscreenStatus.textContent = '';
  dialog.show();
  selectView(view, options);
  if (entries.length && kind !== 'local') save();
  render();
  onVisibility(true);
 }};
}
