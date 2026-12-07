import {MODE_CHOICES, modeIconMarkup} from './transport-controls.mjs?v=0.18.15';

const MINUTE = 60_000;
const TICK_MINUTES = [5, 10, 15, 20, 30, 60, 120, 240, 480, 720];
const LABEL_HEIGHT = 18;
const LABEL_PITCH = 21;
const MIN_INLINE_LABEL_HEIGHT = 15;
const modeNames = new Map(MODE_CHOICES);

export function timedJourneySections(journey) {
  if (!journey) return null;
  const start = Date.parse(journey.startTime);
  const end = Date.parse(journey.endTime);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start || !journey.legs?.length) return null;

  const segments = [];
  let previous, previousEnd = start;
  for (const leg of journey.legs) {
    const from = Date.parse(leg.startTime);
    const to = Date.parse(leg.endTime);
    if (!Number.isFinite(from) || !Number.isFinite(to) || from < previousEnd || to < from || to > end) return null;
    if (from > previousEnd) {
      const onBoard = Boolean(previous && previous.mode !== 'walk' && leg.mode !== 'walk' && leg.staySeated);
      segments.push({
        kind: onBoard ? 'ride' : 'wait',
        start: previousEnd, end: from,
        label: onBoard ? 'Im Fahrzeug bleiben' : 'Warten',
        leg: onBoard ? previous : null,
        onBoard,
      });
    }
    const walking = leg.mode === 'walk';
    if (to > from || !walking) segments.push({kind: walking ? 'walk' : 'ride', start: from, end: to, label: walking ? 'Fußweg' : leg.route, leg});
    previous = leg;
    previousEnd = to;
  }
  if (previousEnd < end) segments.push({kind: 'wait', start: previousEnd, end, label: 'Warten'});

  return {start, end, segments};
}

export function buildJourneyTimeline(journeys, indices, {referenceTime} = {}) {
  const lanes = indices.map(index => {
    const journey = journeys[index];
    const timing = timedJourneySections(journey);
    return timing && {journey, index, ...timing};
  });
  if (!lanes.length || lanes.some(lane => !lane)) return null;

  const earliest = Math.min(...lanes.map(lane => lane.start));
  const latest = Math.max(...lanes.map(lane => lane.end));
  const origin = Number.isFinite(referenceTime) && referenceTime < earliest
    && earliest - referenceTime <= 30 * MINUTE ? referenceTime : earliest;
  const desiredStep = (latest - origin) / MINUTE / 6;
  const step = (TICK_MINUTES.find(value => value >= desiredStep) ?? Math.ceil(desiredStep)) * MINUTE;
  const start = Math.floor(origin / step) * step;
  const end = Math.max(start + 2 * step, Math.ceil(latest / step) * step);
  const ticks = Array.from({length: 1 + (end - start) / step}, (_, index) => start + index * step);
  return {start, end, ticks, lanes};
}

export function sectionDuration(ms) {
  if (ms > 0 && ms < MINUTE) return {short: '<1′', full: 'unter 1 Min.'};
  const minutes = Math.round(ms / MINUTE);
  return {short: minutes + '′', full: minutes + ' Min.'};
}

function placeLabels(segments, plotHeight, y) {
  const labels = segments.map(segment => {
    const top = y(segment.start), bottom = y(segment.end);
    return {segment, anchor: (top + bottom) / 2, height: bottom - top, duration: sectionDuration(segment.end - segment.start)};
  });
  const groups = [];
  for (const [index, label] of labels.entries()) {
    const weight = label.height >= MIN_INLINE_LABEL_HEIGHT && label.segment.kind === 'ride' ? 256 : 1;
    let group = {start: index, end: index, weight, sum: weight * (label.anchor - index * LABEL_PITCH)};
    // Merge overlapping groups in time order. Give labels that fit in a ride
    // more weight so a nearby short wait moves before the line name does.
    while (groups.length) {
      const previous = groups.at(-1);
      if (previous.sum / previous.weight <= group.sum / group.weight) break;
      groups.pop();
      group = {start: previous.start, end: group.end, weight: previous.weight + group.weight, sum: previous.sum + group.sum};
    }
    groups.push(group);
  }
  const minimum = LABEL_HEIGHT / 2;
  const maximum = plotHeight - minimum - (labels.length - 1) * LABEL_PITCH;
  for (const group of groups) {
    const origin = Math.max(minimum, Math.min(maximum, group.sum / group.weight));
    for (let index = group.start; index <= group.end; index++) labels[index].center = origin + index * LABEL_PITCH;
  }
  return labels;
}

export function updateJourneyTimelineNow(holder, clock, now = Date.now()) {
  const timeline = holder.querySelector('.journey-timeline');
  if (!timeline) return false;
  const grid = timeline.querySelector('.journey-timeline-grid');
  const start = Number(grid.dataset.start), end = Number(grid.dataset.end);
  const progress = (now - start) / (end - start);
  const visible = progress >= 0 && progress <= 1;
  const time = grid.querySelector('.journey-timeline-now-time');
  time.hidden = !visible;
  grid.querySelector('.journey-timeline-now-line').hidden = !visible;
  timeline.querySelector('.journey-timeline-legend [data-kind=now]').hidden = !visible;
  if (visible) {
    grid.style.setProperty('--now-progress', String(progress));
    time.textContent = clock(now);
    time.title = 'Jetzt · ' + time.textContent;
  }
  const nearby = 12 * (end - start) / Number(grid.dataset.plotPixels);
  for (const tick of grid.querySelectorAll('.journey-timeline-tick')) {
    tick.toggleAttribute('data-covered', visible && Math.abs(Number(tick.dataset.time) - now) < nearby);
  }
  return true;
}

export function journeyTimelineMarkup(journeys, indices, {escape, clock, date, summary, referenceTime}) {
  const timeline = buildJourneyTimeline(journeys, indices, {referenceTime});
  if (!timeline) return '';

  const {start, end, ticks, lanes} = timeline;
  const range = end - start;
  const percent = value => (value / range * 100).toFixed(4) + '%';
  const position = time => percent(time - start);
  const maxSections = Math.max(...lanes.map(lane => lane.segments.length));
  const plotPixels = Math.max(maxSections * LABEL_PITCH, Math.min(544, Math.max(304, range / MINUTE * 8)));
  const y = time => (time - start) / range * plotPixels;
  const plotPercent = pixels => percent(pixels * range / plotPixels);
  const height = (plotPixels / 16).toFixed(2) + 'rem';
  const crossingDate = date(start) !== date(end);
  const axis = ticks.map((time, index) => {
    const showDate = crossingDate && (index === 0 || date(ticks[index - 1]) !== date(time));
    return `<span class="journey-timeline-tick" data-time="${time}" style="--at:${position(time)}"><span>${clock(time)}</span>${showDate ? '<small>' + date(time) + '</small>' : ''}</span>`;
  }).join('');
  const gridLines = ticks.map(time => `<span class="journey-timeline-gridline" style="--at:${position(time)}"></span>`).join('');

  const columns = lanes.map(({journey, index, start: departure, end: arrival, segments}) => {
    const departureDate = date(departure);
    const arrivalDate = date(arrival);
    const day = departureDate === arrivalDate ? departureDate : departureDate + ' → ' + arrivalDate;
    const timeLabel = clock(departure) + '–' + clock(arrival);
    const duration = Math.ceil((arrival - departure) / MINUTE) + ' Min.';
    const rides = journey.legs.filter(leg => leg.mode !== 'walk');
    const lines = rides.map(leg => leg.route).join(' → ');
    const live = rides.some(leg => leg.quality === 'live');
    const quality = !rides.length ? '' : live ? 'Mit Echtzeitangaben' : 'Fahrplan';
    const labels = placeLabels(segments, plotPixels, y);
    const stages = labels.map(({segment, duration}) => {
      const length = segment.end - segment.start;
      const style = `--at:${position(segment.start)};--length:${percent(length)}`;
      const leg = segment.leg;
      const color = segment.kind === 'ride'
        ? `<span class="journey-timeline-route-color route-pill ${escape(leg.mode)}" data-route="${escape(leg.route)}"></span>`
        : '';
      const title = [clock(segment.start) + '–' + clock(segment.end), segment.label, duration.full, leg?.to?.name].filter(Boolean).join(' · ');
      return `<span class="journey-timeline-stage" data-kind="${segment.kind}"${length === 0 ? ' data-instant' : ''} style="${style}" title="${escape(title)}">${color}</span>`;
    }).join('');
    const labelMarkup = labels.map(({segment, anchor, center, height, duration}) => {
      const {kind, leg, onBoard} = segment;
      const mode = leg?.mode, route = leg?.route;
      const offset = Math.abs(center - anchor);
      const available = height - 2 * offset;
      const callout = available < MIN_INLINE_LABEL_HEIGHT;
      const labelHeight = callout ? LABEL_HEIGHT : Math.min(LABEL_HEIGHT, available);
      const color = kind === 'ride' ? `class="journey-timeline-leader route-pill ${escape(mode)}" data-route="${escape(route)}"` : 'class="journey-timeline-leader"';
      const connector = callout && offset >= 1
        ? `<span ${color} data-kind="${kind}" style="--at:${plotPercent(Math.min(anchor, center))};--length:${plotPercent(offset)}"></span>`
        : '';
      const icon = modeIconMarkup(kind === 'ride' ? mode : kind);
      const name = kind === 'ride' ? `<span class="journey-timeline-label-name">${escape(onBoard ? 'Im Fahrzeug' : segment.label)}</span>` : '';
      const title = [kind === 'ride' && !onBoard ? modeNames.get(mode) : '', segment.label, duration.full, clock(segment.start) + '–' + clock(segment.end)].filter(Boolean).join(' · ');
      return `${connector}<span class="journey-timeline-label" data-kind="${kind}" data-callout="${callout}" style="--at:${plotPercent(center)};--label-height:${(labelHeight / 16).toFixed(4)}rem" title="${escape(title)}">
        ${onBoard ? '' : icon}${name}
        <span class="journey-timeline-duration">${escape(duration.short)}</span>
      </span>`;
    }).join('');
    const sections = labels.map(({segment, duration}) => [
      segment.kind === 'ride' && !segment.onBoard ? modeNames.get(segment.leg.mode) : '',
      segment.label, duration.full,
    ].filter(Boolean).join(' ')).join(' → ');
    const accessible = [timeLabel, day, duration, sections || 'Zu Fuß', summary(journey), quality, 'Reise ansehen'].filter(Boolean).join(' · ');

    return `<button type="button" class="journey-timeline-route" data-journey="${index}" aria-label="${escape(accessible)}">
      <span class="journey-timeline-header"><span class="journey-timeline-total">${duration}</span><span>${timeLabel}</span></span>
      <span class="journey-timeline-plot" aria-hidden="true">${gridLines}${stages}${labelMarkup}</span>
      <span class="journey-timeline-links">${escape(lines || 'Zu Fuß')}</span>
      ${quality ? `<span class="journey-timeline-quality" data-live="${live}">${live ? 'Echtzeit' : quality}</span>` : ''}
    </button>`;
  }).join('');

  return `<section class="journey-timeline" aria-label="Zeitachse der Verbindungen">
    <ul class="journey-timeline-legend" aria-label="Abschnitte">
      <li data-kind="ride">Fahrt</li><li data-kind="walk">Fußweg</li><li data-kind="wait">Wartezeit</li><li data-kind="now" hidden>Jetzt</li>
    </ul>
    <div class="journey-timeline-scroll" tabindex="0" role="group" aria-label="Verbindungen auf gemeinsamer Uhrzeitskala">
      <div class="journey-timeline-grid" style="--lane-count:${lanes.length};--plot-height:${height}" data-start="${start}" data-end="${end}" data-plot-pixels="${plotPixels}">
        <div class="journey-timeline-axis" aria-hidden="true">
          <span class="journey-timeline-header">Uhrzeit</span><div class="journey-timeline-plot">${axis}<span class="journey-timeline-now-time" hidden></span></div>
        </div>
        ${columns}
        <span class="journey-timeline-now-line" aria-hidden="true" hidden></span>
      </div>
    </div>
  </section>`;
}
