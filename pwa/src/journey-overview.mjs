import {journeyTransfers} from './journey-variants.mjs?v=0.12.18';
import {sectionDuration, timedJourneySections} from './journey-timeline.mjs?v=0.18.13';

const walkLabels = {
 start: 'Fußweg zum Einstieg',
 transfer: 'Fußweg beim Umstieg',
 end: 'Fußweg zum Ziel',
 direct: 'Fußweg'
};

function walkingDistance(meters) {
 if (!Number.isFinite(meters) || meters <= 0) return '';
 return meters < 1000 ? Math.max(1, Math.round(meters)) + ' m' : (meters / 1000).toFixed(1).replace('.', ',') + ' km';
}

export function journeyWalkPosition(index, total) {
 return total === 1 ? 'direct' : index === 0 ? 'start' : index === total - 1 ? 'end' : 'transfer';
}

export function journeyWalkHeading(position, duration, distance, escape) {
 const measures = [duration, walkingDistance(distance)].filter(Boolean).join(' · ');
 return `<span class="journey-schematic-walk-head"><span class="journey-walk-label"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="13" cy="4" r="2"/><path d="m7 21 3-5m6 5-2-5-3-3 1-5m-6 6 3-4 3-2 3 3h4"/></svg>${walkLabels[position]}</span><span class="journey-schematic-walk-measures">${escape(measures)}</span></span>`;
}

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
   } else {
    const distance = section.kind === 'walk' ? walkingDistance(section.leg.distanceMeters) : '';
    if (durationMs > 0 || distance) betweenRides.push({...section, duration, distance});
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
   const hasWalk = timingByRide.get(next)?.leadIn.some(section => section.kind === 'walk');
   const place = arrival && departure && arrival !== departure && !hasWalk ? arrival + ' → ' + departure : departure || arrival;
   stops.push({label: next.staySeated ? 'Im Fahrzeug bleiben' : 'Umstieg', place, ride: next});
  }
  stops.push({label: 'Ausstieg', place: stationName(rides.at(-1).to)});
 }
 const list = preview ? 'span' : 'ol';
 const item = preview ? 'span' : 'li';
 const segmentsMarkup = (segments, position) => {
  if (!segments.length) return '';
  const rows = segments.map(section => {
   if (section.kind !== 'walk') {
    const label = section.kind === 'wait' ? 'Wartezeit' : section.label;
    return `<span class="journey-schematic-wait">${escape(label)} · ${escape(section.duration)}</span>`;
   }
   const from = position === 'transfer' ? stationName(section.leg.from) : '';
   const to = position === 'transfer' ? stationName(section.leg.to) : '';
   const distinctStops = from && to && from !== to;
   return `<span class="journey-schematic-walk">${journeyWalkHeading(position, section.duration, section.leg.distanceMeters, escape)}${distinctStops ? `<span class="journey-schematic-walk-points">${escape(from)} → ${escape(to)}</span>` : ''}</span>`;
  }).join('');
  return `<span class="journey-schematic-segments"${position === 'transfer' ? ' data-transfer' : ''}>${rows}</span>`;
 };
 const path = stops.length
  ? `<${list} class="journey-schematic"${preview ? '' : ' role="list" aria-label="Linien und Haltestellen"'}>${stops.map(({label, place, ride}, index) => {
    const direction = ride?.towards?.trim();
    const timing = timingByRide.get(ride);
    const duration = timing?.duration;
    const line = ride ? `<span class="journey-schematic-line">${badge(ride)}${duration ? `<span class="journey-schematic-duration">${escape(duration)}</span>` : ''}</span>` : '';
    const directionText = direction ? `<span class="journey-schematic-direction">Richtung ${escape(direction)}</span>` : '';
    const terminal = index === 0 ? 'start' : index === stops.length - 1 ? 'end' : '';
    const leadIn = segmentsMarkup(timing?.leadIn ?? [], index === 0 ? 'start' : 'transfer');
    return `${leadIn}<${item} class="journey-schematic-node"${terminal ? ` data-terminal="${terminal}"` : ''}><span class="journey-schematic-kind">${label}</span><strong class="journey-schematic-stop">${escape(place)}</strong>${line}${directionText}</${item}>`;
  }).join('')}${segmentsMarkup(betweenRides, 'end')}</${list}>`
  : '';
 if (preview) return path || segmentsMarkup(betweenRides, 'direct') || '<span>Zu Fuß</span>';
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
