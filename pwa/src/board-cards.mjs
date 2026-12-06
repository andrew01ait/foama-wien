import {boardOperator, boardRouteName, boardSymbol, tripIdentity} from './board-identity.mjs?v=0.18.10';
import {countdownMinutes} from './core.mjs?v=0.12.18';
import {stopCity} from './city-profiles.mjs?v=0.13.0';

export const clock = new Intl.DateTimeFormat('de-AT', {timeZone: 'Europe/Vienna', hour: '2-digit', minute: '2-digit'});
export const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);
export const option = (label, value) => `<option value="${escape(value)}">${escape(label)}</option>`;
const providerSources = {'flix-rt': 'FlixBus', 'blablacar-rt':'BlaBlaCar Bus', trainboard: 'Trainboard', wl: 'Wiener Linien', 'linz-efa': 'LINZ AG EFA', transitous: 'Transitous'};

function departureSource(row, station, scheduleSource) {
 if (row.source === 'gtfs') {
  if (scheduleSource) return scheduleSource;
  if (row.provider === 'wl' || station.provider === 'wl') return providerSources.wl;
  if (stopCity(station) === 'innsbruck') return 'Verkehrsverbund Tirol';
  return 'Sollfahrplan';
 }
 return providerSources[row.source] || providerSources[row.provider] || '';
}

const viennaDate = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Europe/Vienna', year: 'numeric', month: '2-digit', day: '2-digit'});

export function intercityRows(board, now) {
 if (!board) return [];
 const today = viennaDate.format(now).replaceAll('-', '');
 return board.departures.flatMap(row => {
  const age = now - Date.parse(row.fetchedAt);
  const live = Boolean(row.realtime || row.cancelled) && age >= -60_000 && age <= 180_000;
  if (!live && (row.cancelled || board.validUntil && board.validUntil < today)) return [];
  const actual = live ? row.actual : row.scheduled;
  if (Date.parse(actual) < now - 15_000) return [];
  return [{departure: {...row, actual, realtime: live ? row.realtime : null}, when: Date.parse(actual),
   label: live ? row.cancelled ? 'Fällt aus' : 'LIVE' : 'FAHRPLAN'}];
 }).sort((a, b) => a.when - b.when);
}

export function intercityPreviewTime({departure, when, label}, now = Date.now()) {
 const cancelled = label === 'Fällt aus';
 const minutes = countdownMinutes(departure.actual, now);
 const status = label === 'LIVE' ? 'Live' : label === 'FAHRPLAN' ? 'Fahrplan' : label;
 const countdown = cancelled ? '—' : `<span aria-hidden="true">${minutes}′</span><span class="departure-board-sr-only">In ${minutes} ${minutes === 1 ? 'Minute' : 'Minuten'}</span>`;
 return `<span class="nearby-rail-time"><strong class="transit-preview-countdown">${countdown}</strong>
  <time datetime="${escape(departure.actual)}">${clock.format(when)}</time><small data-quality="${escape(label)}">${escape(status)}</small></span>`;
}

export function createBoardCards(grid, badge, openTrip, getCalls = row => row.calls || []) {
 let trips = [], markup;
 grid.addEventListener('click', event => {
  const button = event.target.closest('button[data-board-trip]');
  const trip = button && trips[Number(button.dataset.boardTrip)];
  if (trip) openTrip(trip);
 });
 return cards => {
  const next = [];
  const html = typeof cards === 'string' ? `<p class="departure-board-empty">${escape(cards)}</p>` : cards.map(card => {
   const {station:cardStation, rows, hint, foot, scheduleSource:cardSource, combined, empty = 'Derzeit keine Abfahrt verfügbar.'} = card;
   const sources = [...new Set([cardSource, ...rows.flatMap(({departure, station = cardStation, scheduleSource = cardSource}) =>
    [scheduleSource, departureSource(departure, station, scheduleSource)])])].filter(Boolean);
   if (!sources.length && cardStation.provider === 'wl') sources.push(providerSources.wl);
   const updated = [sources.length ? 'Datenquelle '+sources.join(' · ') : '', foot].filter(Boolean).join(' · ');
   const headings = '<div class="departure-board-columns" aria-hidden="true"><span>Linie</span><span>Richtung</span><span>Abfahrt</span><span>In</span></div>';
   const content = rows.length ? headings + '<ul class="departure-board-rows" role="list">'+rows.map(({
    departure, when, label, station = cardStation, scheduleSource = cardSource,
   }) => {
    const mode = departure.mode, isCancelled = label === 'Fällt aus';
    const count = Math.max(0, countdownMinutes(departure.actual, card.now));
    const route = ['rail','coach'].includes(mode) ? `<strong class="board-service">${escape(boardRouteName(departure))}</strong>` : badge(departure.route, mode);
    const platform = departure.platform ? (mode === 'rail' ? 'Gleis ' : 'Steig ') + departure.platform : '';
    const identity = tripIdentity(departure, station);
    const service = [identity.operator, identity.label].filter(Boolean).join(' · ');
    const context = [service, platform].filter(Boolean).join(' · ');
    const planned = departure.scheduled ? Date.parse(departure.scheduled) : NaN;
    const delta = label === 'LIVE' && Math.abs(when - planned) >= 60_000 ? `<small>Plan ${clock.format(planned)}</small>` : '';
    const index = openTrip ? next.push({departure, label, station, scheduleSource,
     calls: isCancelled ? [] : getCalls(departure, station)}) - 1 : null;
    const boarding = combined ? 'ab '+station.name : '';
    const open = index === null ? '' : `<button class="board-trip-link" type="button" data-board-trip="${index}" aria-label="${escape(['Fahrtdetails: '+boardRouteName(departure)+' nach '+departure.towards, boarding, clock.format(when)].filter(Boolean).join(', '))}"></button>`;
    return `<li${combined ? ' data-board-station-row="'+escape(station.id)+'"' : ''}><span class="departure-board-line">${route}</span><div class="departure-board-destination"><strong>${escape(departure.towards)}</strong>${boarding ? '<small class="board-boarding-stop">'+escape(boarding)+'</small>' : ''}${context ? '<small class="board-service-meta" data-service="'+escape(identity.mode)+'">'+boardSymbol(identity.mode)+'<span>'+escape(context)+'</span></small>' : ''}</div><span class="departure-board-source"><time datetime="${escape(departure.actual)}">${clock.format(when)}</time>${delta}<span class="departure-board-quality" data-quality="${escape(label)}">${escape(label)}</span></span><strong class="departure-board-minutes">${isCancelled ? '—' : `<span aria-hidden="true">${count}<span class="departure-board-minute-unit"> min</span></span><span class="departure-board-sr-only">In ${count} ${count === 1 ? 'Minute' : 'Minuten'}</span>`}</strong>${open}</li>`;
   }).join('')+'</ul>' : `<p class="departure-board-empty">${escape(empty)}</p>`;
   return `<section class="departure-board-card" tabindex="-1"${combined ? '' : ' data-board-station-card="'+escape(cardStation.id)+'"'}><header><h2>${escape(cardStation.name)}</h2>${hint ? '<p>'+escape(hint)+'</p>' : ''}</header>${content}${updated ? '<p class="departure-board-updated">'+escape(updated)+'</p>' : ''}</section>`;
  }).join('');
  if (html === markup) {
   trips = next;
   return;
  }
  // Leave a keyboard-focused row in place across refreshes when the trip still exists.
  const focused = grid.ownerDocument?.activeElement;
  const previous = focused?.dataset.boardTrip;
  const trip = previous === undefined ? null : trips[Number(previous)];
  markup = html;
  const match = trip && next.findIndex(entry => entry.station.id===trip.station.id &&
   entry.departure.scheduled===trip.departure.scheduled && entry.departure.route===trip.departure.route &&
   entry.departure.towards===trip.departure.towards);
  trips = next;
  grid.innerHTML = html;
  if (match != null && match >= 0) grid.querySelector(`[data-board-trip="${match}"]`)?.focus({preventScroll: true});
 };
}

const areas = {
 wien: ['WienMobil', 'https://www.wienerlinien.at/wienmobil-app'],
 graz: ['Graz Linien', 'https://www.holding-graz.at/de/mobilitaet/fahrplaene/'],
 linz: ['LINZ AG Linien', 'https://www.linzag.at/portal/de/privatkunden/unterwegs/linien'],
 salzburg: ['Salzburg Verkehr', 'https://salzburg-verkehr.at/'],
 innsbruck: ['Verkehrsverbund Tirol', 'https://www.vvt.at/'],
};

export function providerLink(row, station) {
 if (row.mode === 'coach') return boardOperator(row, station) === 'BlaBlaCar Bus'
  ? ['BlaBlaCar Bus', 'https://www.blablacar.de/bus']
  : ['FlixBus-Fahrt verfolgen', 'https://global.flixbus.com/track'];
 if (row.mode === 'rail' || station.provider === 'rail' || ['sbahn', 'regional', 'long'].includes(row.mode)) {
  if (/westbahn/i.test(row.operator || '')) return ['WESTbahn-Fahrplan und ZugFinder', 'https://westbahn.at/fahrplan'];
  if (/^81\d{5}$/.test(station.infoToGoId || '')) {
   return ['ÖBB-Bahnhofstafel (InfoToGo)', 'https://infotogo.oebb.at/de/~'+station.infoToGoId+'~'];
  }
  if (/^\/bahnhof\/[a-z]+\/[a-z0-9-]+$/.test(station.oebbStationPath || '')) {
   return ['ÖBB-Station und Abfahrten', 'https://bahnhof.oebb.at'+station.oebbStationPath];
  }
  return ['ÖBB-Bahnhof suchen', 'https://bahnhof.oebb.at/de/suche'];
 }
 return areas[station.city] || areas.wien;
}

function tripStops(calls, via) {
 const stops = calls.length ? calls : via || [];
 if (!stops.length) return '';
 const title = calls.length ? 'Nächste Halte' : 'Gemeldete Zwischenhalte';
 const items = stops.map(name => '<li>'+escape(name)+'</li>').join('');
 return '<details class="board-trip-path"><summary>'+title+' ('+stops.length+')</summary>'+
  '<ol class="board-trip-stops" role="list">'+items+'</ol></details>';
}

export function createTripDetails(dialog, badge) {
 if (!dialog) return null;
 const content = dialog.querySelector('#boardTripContent');
 const route = dialog.querySelector('#boardTripRoute');
 const title = dialog.querySelector('#boardTripTitle');
 const origin = dialog.querySelector('#boardTripOrigin');
 const close = dialog.querySelector('#boardCloseTrip');
 close.addEventListener('click', () => dialog.close());
 return ({departure, station, label, scheduleSource, calls = []}) => {
  const planned = Date.parse(departure.scheduled), actual = Date.parse(departure.actual);
  const state = label === 'Fällt aus' ? 'cancelled' : label === 'LIVE' && Number.isFinite(actual) ? 'live'
   : label === 'ÄLTER' && Number.isFinite(actual) ? 'stale' : 'schedule';
  const predicted = state === 'live' || state === 'stale';
  const when = predicted || !Number.isFinite(planned) ? actual : planned;
  const status = {live:'Live-Prognose', stale:'Ältere Daten', schedule:'Fahrplan', cancelled:'Fällt aus'}[state];
  const time = Number.isFinite(when) ? '<time class="board-trip-time" datetime="'+new Date(when).toISOString()+'">'+clock.format(when)+'</time>'
   : '<span class="board-trip-time">–</span>';
  const delay = Math.round((when-planned)/60_000);
  const plan = predicted && Number.isFinite(planned) && clock.format(when) !== clock.format(planned)
   ? 'Planmäßig '+clock.format(planned)+(delay ? ' · '+(delay > 0 ? '+' : '−')+Math.abs(delay)+' Min.' : '') : '';
  const [link, url] = providerLink(departure, station);
  const identity = tripIdentity(departure, station);
  const source = departureSource(departure, station, scheduleSource);
  const sameSource = source && source === identity.operator;
  const service = [sameSource ? '' : identity.operator, identity.label].filter(Boolean).join(' · ');
  const sourceText = source ? (sameSource ? 'Betreiber und Datenquelle ' : 'Datenquelle ')+source : '';
  const rail = departure.mode === 'rail';
  const number = departure.number || (rail && /\s+(\d+)$/.exec(departure.scheduledRoute || departure.route)?.[1]);
  const line = boardRouteName(departure);
  route.innerHTML = rail || departure.mode === 'coach' ? '<strong>'+escape(line)+'</strong>' : badge(line,departure.mode);
  title.innerHTML = '<span class="departure-board-sr-only">'+escape(line)+' nach </span>'+escape(departure.towards);
  origin.textContent = 'ab '+station.name;
  content.innerHTML = `<div class="board-trip-departure">
   <div><span class="board-trip-time-label">${state === 'cancelled' ? 'Geplante Abfahrt' : 'Abfahrt'}</span>
   ${time}${plan ? '<p class="board-trip-plan">'+escape(plan)+'</p>' : ''}</div>
   <div class="board-trip-side"><span class="board-trip-status" data-state="${state}">${status}</span>
   ${departure.platform ? '<span class="board-trip-platform">'+(rail ? 'Gleis ' : 'Steig ')+'<strong>'+escape(departure.platform)+'</strong></span>' : ''}</div>
  </div>
  <div class="board-trip-service">${service ? boardSymbol(identity.mode)+'<span>'+escape(service)+'</span>' : ''}
  ${number ? '<span class="board-trip-number">'+(rail ? 'Zugnummer ' : 'Fahrtnummer ')+escape(number)+'</span>' : ''}</div>
  ${tripStops(calls,departure.via)}
  <footer class="board-trip-footer">${sourceText ? '<small>'+escape(sourceText)+'</small>' : ''}
  <a class="outline-btn" href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(link)}</a></footer>`;
  dialog.scrollTop = 0;
  if (!dialog.open) dialog.showModal();
 };
}
