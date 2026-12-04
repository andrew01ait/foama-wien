import {journeyTransfers} from './journey-variants.mjs?v=0.12.18';
import {sectionDuration, timedJourneySections} from './journey-timeline.mjs?v=0.18.8';

export function journeyOverviewMarkup(journey, {stationName, badge, escape, date, minutes, preview = false}) {
 const rides = journey.legs.filter(leg => leg.mode !== 'walk');
 const timingByRide = new Map();
 let betweenRides = [];
 if (preview) {
  const sections = timedJourneySections(journey)?.segments ?? journey.legs.map(leg => ({
   kind: leg.mode === 'walk' ? 'walk' : 'ride',
   label: 'Fußweg',
   leg
  }));
  for (const section of sections) {
   const elapsed = section.end - section.start;
   const durationMs = Number.isFinite(elapsed) ? elapsed : section.leg?.durationSeconds * 1000;
   const duration = Number.isFinite(durationMs) && durationMs >= 0 ? sectionDuration(durationMs).full : '';
   if (section.kind === 'ride' && !section.onBoard) {
    timingByRide.set(section.leg, {duration, leadIn: betweenRides});
    betweenRides = [];
   } else if (duration && durationMs > 0) {
    const label = section.kind === 'wait' ? 'Wartezeit' : section.label;
    betweenRides.push(label + ' ' + duration);
   }
  }
 }
 const stops = [];
 if (rides.length) {
  stops.push({label: 'Einstieg', place: stationName(rides[0].from), ride: rides[0]});
  for (let index = 1; index < rides.length; index++) {
   const previous = rides[index - 1], next = rides[index];
   if (!preview && next.staySeated && previous.route === next.route && previous.mode === next.mode && previous.towards === next.towards) continue;
   const arrival = stationName(previous.to), departure = stationName(next.from);
   const place = arrival && departure && arrival !== departure ? arrival + ' → ' + departure : departure || arrival;
   stops.push({label: next.staySeated ? 'Im Fahrzeug bleiben' : 'Umstieg', place, ride: next});
  }
  stops.push({label: 'Ausstieg', place: stationName(rides.at(-1).to)});
 }
 const list = preview ? 'span' : 'ol';
 const item = preview ? 'span' : 'li';
 const segmentsMarkup = segments => segments.length
  ? `<span class="journey-schematic-segments">${escape(segments.join(' · '))}</span>`
  : '';
 const path = stops.length
  ? `<${list} class="journey-schematic"${preview ? '' : ' role="list" aria-label="Linien und Haltestellen"'}>${stops.map(({label, place, ride}) => {
    const direction = ride?.towards?.trim();
    const timing = timingByRide.get(ride);
    const duration = timing?.duration;
    const line = ride ? `<span class="journey-schematic-line">${badge(ride)}${duration ? `<span class="journey-schematic-duration">${escape(duration)}</span>` : ''}</span>` : '';
    const directionText = direction ? `<span class="journey-schematic-direction">Richtung ${escape(direction)}</span>` : '';
    const segments = ride ? timing?.leadIn ?? [] : betweenRides;
    return `<${item} class="journey-schematic-node"><span class="journey-schematic-kind">${label}</span><strong class="journey-schematic-stop">${escape(place)}</strong>${line}${directionText}${segmentsMarkup(segments)}</${item}>`;
  }).join('')}</${list}>`
  : '';
 if (preview) return path || segmentsMarkup(betweenRides) || '<span>Zu Fuß</span>';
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
