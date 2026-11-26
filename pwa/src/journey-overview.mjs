import {journeyTransfers} from './journey-variants.mjs?v=0.12.18';

export function journeyOverviewMarkup(journey, {stationName, badge, escape, date, minutes}) {
 const rides = journey.legs.filter(leg => leg.mode !== 'walk');
 const stops = [];
 if (rides.length) {
  stops.push({label: 'Einstieg', place: stationName(rides[0].from), ride: rides[0]});
  for (let index = 1; index < rides.length; index++) {
   const previous = rides[index - 1], next = rides[index];
   if (next.staySeated && previous.route === next.route && previous.mode === next.mode) continue;
   const arrival = stationName(previous.to), departure = stationName(next.from);
   const place = arrival && departure && arrival !== departure ? arrival + ' → ' + departure : departure || arrival;
   stops.push({label: next.staySeated ? 'Im Fahrzeug bleiben' : 'Umstieg', place, ride: next});
  }
  stops.push({label: 'Ausstieg', place: stationName(rides.at(-1).to)});
 }
 const path = stops.length
  ? `<ol class="journey-schematic" role="list" aria-label="Linien und Haltestellen">${stops.map(({label, place, ride}) => `<li><span class="journey-schematic-stop"><small>${label}</small><strong>${escape(place)}</strong></span>${ride ? badge(ride) : ''}</li>`).join('')}</ol>`
  : '';
 const transfers = journeyTransfers(journey).length;
 const changes = rides.length === 0 ? 'Ohne Öffis' : transfers === 0 ? 'Ohne Umstieg' : `${transfers} Umstieg${transfers === 1 ? '' : 'e'}`;
 if (journey.savedPath) {
  return `<div class="journey-summary-head"><h2 id="journeySummaryTitle">Reiseübersicht</h2><span class="journey-summary-saved">Gespeicherter Weg</span></div>
  <p class="journey-summary-meta">${changes}</p>${path}<p class="journey-summary-note">Aktuelle Reisezeit mit „Neu planen“ berechnen.</p>`;
 }
 const startDate = date(journey.startTime), endDate = date(journey.endTime);
 const dates = startDate === endDate ? startDate : startDate + ' – ' + endDate;
 return `<div class="journey-summary-head"><h2 id="journeySummaryTitle">Reiseübersicht</h2><strong class="journey-summary-duration">${minutes(journey.durationSeconds)} Min.</strong></div>
 <p class="journey-summary-meta">${changes} · ${escape(dates)}</p>${path}`;
}
