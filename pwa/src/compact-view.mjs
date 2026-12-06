import {boardFilters} from './board-filters.mjs?v=0.18.11';
import {boardRouteName, tripIdentity} from './board-identity.mjs?v=0.18.11';
import {escape} from './board-cards.mjs?v=0.18.11';
import {visibleStationIds} from './station-viewport.mjs?v=0.12.18';
import {compactCardMarkup, compactRowMarkup, compactRows, compactTripId, compactTripMarkup, createCompactFeed} from './compact-stations.mjs?v=0.18.11';

export function createCompactView({root, dialog, badge, walk, reach, quality, calls, favorite, toggle, linkedRail, onChange, onSelect, canLoad}) {
 const feed = createCompactFeed({onChange});
 const title = dialog.querySelector('h2'), body = dialog.querySelector('.compact-dialog-body');
 const close = dialog.querySelector('[data-compact-close]');
 let cards = [], departures = [], settings, selection, active = false, openerKey;
 let visibleRows = new Map(), detailRows = new Map();
 const rendered = new WeakMap();
 const findFocus = (element, key) => [...element.querySelectorAll('[data-nearby-focus]')].find(item => item.dataset.nearbyFocus === key);
 function replace(element, html) {
  if (rendered.get(element) === html && element.firstElementChild) return;
  const focus = element.contains(document.activeElement) && document.activeElement.dataset.nearbyFocus;
  element.innerHTML = html;
  rendered.set(element, html);
  if (focus) findFocus(element, focus)?.focus({preventScroll:true});
 }
 function context(card, now) {
  const entry = feed.entry(card);
  const empty = !navigator.onLine ? 'Offline · keine gespeicherte passende Abfahrt.' : entry?.failed ? 'Abfahrten derzeit nicht verfügbar.' : card.remote && !entry?.board ? 'Bahnfahrplan wird geladen …' : 'Keine passenden Abfahrten.';
  return {badge, walk, reach, now, empty};
 }
 function rows(card, now, all = false) {
  return compactRows(card, departures, feed.entry(card)?.board, {now, quality, modes:all ? null : settings.modes});
 }
 function favoriteFor(card, row) {
  if (!row) return {stopId:card.stop.id, stopName:card.stop.name, route:'', towards:'', city:card.stop.city};
  return {stopId:row.station.id, stopName:row.station.name, city:row.station.city, route:boardRouteName(row.departure),
   towards:row.departure.towards, mode:tripIdentity(row.departure, row.station).mode};
 }
 function fullCard(card) {
  return {stop:card.stop, local:card.local, remote:card.remote || linkedRail(card.stop.id), filters:boardFilters()};
 }
 function renderDetail(now) {
  if (!selection) return;
  const {card, trip, list} = selection, options = context(card, now);
  const all = rows(card, now, list);
  title.textContent = card.stop.name;
  detailRows = new Map(all.map(row => [compactTripId(row), row]));
  if (!trip) {
   const stationFavorite = favorite(favoriteFor(card));
   const html = all.map(row => compactRowMarkup(row, options)).join('');
   replace(body, (html || '<p class="compact-empty">'+escape(options.empty)+'</p>') +
    '<button class="outline-btn compact-favorite" type="button" data-compact-save data-nearby-focus="save" aria-pressed="'+Boolean(stationFavorite)+'">'+
    (stationFavorite?'★ Stationsfavorit entfernen':'☆ Station als Favorit speichern')+'</button>');
   return;
  }
  const row = detailRows.get(compactTripId(trip));
  const html = row ? compactTripMarkup(row, {badge, calls, reach, saved:Boolean(favorite(favoriteFor(card,row)))}) :
   '<p class="compact-empty">'+(trip.when < now ? 'Diese Abfahrt liegt bereits zurück.' : 'Für diese Fahrt liegt derzeit keine aktuelle Angabe vor.')+'</p>';
  replace(body, html + (list?'<button type="button" class="link-btn compact-back" data-compact-list>Alle Abfahrten</button>':''));
 }
 function sync() {
  if (!active || !canLoad()) {feed.pause();return;}
  const visible = visibleStationIds(root);
  feed.update(selection ? [selection.card] : cards.filter(card => visible.has(card.stop.id)), {saving:settings.motionBatterySaving === true});
 }
 function render(nextCards, currentDepartures, config, extra = '') {
  active = true;
  cards = nextCards;
  departures = currentDepartures;
  settings = config;
  visibleRows = new Map();
  const now = Date.now();
  const html = cards.map(card => {
   const items = rows(card, now);
   for (const row of items) visibleRows.set(compactTripId(row), {card, row});
   return compactCardMarkup(card, items, context(card, now));
  }).join('');
  replace(root, html + extra);
  renderDetail(now);
  sync();
  return visibleRows.size;
 }
 function open(card, row, list, button) {
  if (!card) return;
  openerKey = button.dataset.nearbyFocus;
  selection = {card:list ? fullCard(card) : card, trip:row, list};
  renderDetail(Date.now());
  dialog.showModal();
  dialog.scrollTop = 0;
  close.focus({preventScroll:true});
  sync();
  onSelect();
 }
 root.addEventListener('click', event => {
  if (!active) return;
  const button = event.target.closest('button');
  if (button?.dataset.compactStation) open(cards.find(card => card.stop.id === button.dataset.compactStation), null, true, button);
  else if (button?.dataset.compactTrip) {
   const item = visibleRows.get(button.dataset.compactTrip);
   if (item) open(item.card, item.row, false, button);
  }
 });
 close.addEventListener('click', () => dialog.close());
 dialog.addEventListener('close', () => {
  selection = null;
  if (!active) return;
  onChange();
  findFocus(root, openerKey)?.focus({preventScroll:true});
 });
 body.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!selection || !button) return;
  if (button.hasAttribute('data-compact-save')) {
   const value = favoriteFor(selection.card, selection.trip);
   toggle(favorite(value) || value);
   body.querySelector('[data-compact-save]')?.focus({preventScroll:true});
  } else if (button.dataset.compactTrip || button.hasAttribute('data-compact-list')) {
   const old = selection.trip;
   selection.trip = detailRows.get(button.dataset.compactTrip) || null;
   renderDetail(Date.now());
   dialog.scrollTop = 0;
   (old ? findFocus(body, compactTripId(old)) : close)?.focus({preventScroll:true});
  }
 });
 return {render, sync, pause:feed.pause, selectedLocal:() => selection?.card.local,
  leave() {active = false;feed.pause();rendered.delete(root);if (dialog.open) dialog.close();selection = null;}};
}
