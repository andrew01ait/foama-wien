import {MODE_CHOICES, modeIconMarkup} from './transport-controls.mjs?v=0.18.2';

const MINUTE = 60_000;
const TICK_MINUTES = [5, 10, 15, 20, 30, 60, 120, 240, 480, 720];
const LABEL_HEIGHT = 20;
const LABEL_PITCH = 24;
const MIN_INLINE_LABEL_HEIGHT = 15;
const modeNames = new Map(MODE_CHOICES);

function timedLane(journey, index) {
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

  return {journey, index, start, end, segments};
}

export function buildJourneyTimeline(journeys, indices) {
  const lanes = indices.map(index => timedLane(journeys[index], index));
  if (!lanes.length || lanes.some(lane => !lane)) return null;

  const earliest = Math.min(...lanes.map(lane => lane.start));
  const latest = Math.max(...lanes.map(lane => lane.end));
  const desiredStep = (latest - earliest) / MINUTE / 6;
  const step = (TICK_MINUTES.find(value => value >= desiredStep) ?? Math.ceil(desiredStep)) * MINUTE;
  const start = Math.floor(earliest / step) * step;
  const end = Math.max(start + 2 * step, Math.ceil(latest / step) * step);
  const ticks = Array.from({length: 1 + (end - start) / step}, (_, index) => start + index * step);
  return {start, end, ticks, lanes};
}

function isRideSegment(segment) {
  return segment.kind === 'ride' && !segment.onBoard;
}

function placeRideLabels(segments, plotHeight, y) {
  const rides = segments.filter(isRideSegment);
  let minimum = LABEL_HEIGHT / 2;
  return rides.map((segment, index) => {
    const anchor = (y(segment.start) + y(segment.end)) / 2;
    const maximum = plotHeight - LABEL_HEIGHT / 2 - (rides.length - index - 1) * LABEL_PITCH;
    const center = Math.min(maximum, Math.max(minimum, anchor));
    minimum = center + LABEL_PITCH;
    return {segment, center, anchor};
  });
}

export function journeyTimelineMarkup(journeys, indices, {escape, clock, date, summary}) {
  const timeline = buildJourneyTimeline(journeys, indices);
  if (!timeline) return '';

  const {start, end, ticks, lanes} = timeline;
  const range = end - start;
  const percent = value => (value / range * 100).toFixed(4) + '%';
  const position = time => percent(time - start);
  const maxRideCount = Math.max(...lanes.map(lane => lane.segments.filter(isRideSegment).length));
  const plotPixels = Math.max(maxRideCount * LABEL_PITCH, Math.min(544, Math.max(320, range / MINUTE * 8)));
  const y = time => (time - start) / range * plotPixels;
  const plotPercent = pixels => percent(pixels * range / plotPixels);
  const height = (plotPixels / 16).toFixed(2) + 'rem';
  const crossingDate = date(start) !== date(end);
  const axis = ticks.map((time, index) => {
    const showDate = crossingDate && (index === 0 || date(ticks[index - 1]) !== date(time));
    return `<span class="journey-timeline-tick" style="--at:${position(time)}">${clock(time)}${showDate ? '<small>' + date(time) + '</small>' : ''}</span>`;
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
    const modesAndLines = rides.map(leg => [modeNames.get(leg.mode), leg.route].filter(Boolean).join(' ')).join(' → ');
    const live = rides.some(leg => leg.quality === 'live');
    const quality = !rides.length ? '' : live ? 'Mit Echtzeitangaben' : 'Fahrplan';
    const accessible = [timeLabel, day, duration, modesAndLines || 'Zu Fuß', summary(journey), quality, 'Reise ansehen'].filter(Boolean).join(' · ');
    const rideLabels = placeRideLabels(segments, plotPixels, y);
    const stages = segments.map(segment => {
      const length = segment.end - segment.start;
      const style = `--at:${position(segment.start)};--length:${percent(length)}`;
      const center = (y(segment.start) + y(segment.end)) / 2;
      const fits = !isRideSegment(segment) && y(segment.end) - y(segment.start) >= LABEL_PITCH
        && rideLabels.every(label => Math.abs(label.center - center) >= LABEL_HEIGHT);
      const label = fits ? `<span class="journey-timeline-stage-label">${escape(segment.label)}</span>` : '';
      const leg = segment.leg;
      const color = segment.kind === 'ride'
        ? `<span class="journey-timeline-route-color route-pill ${escape(leg.mode)}" data-route="${escape(leg.route)}"></span>`
        : '';
      const title = [clock(segment.start) + '–' + clock(segment.end), segment.label, leg?.to?.name].filter(Boolean).join(' · ');
      return `<span class="journey-timeline-stage" data-kind="${segment.kind}"${length === 0 ? ' data-instant' : ''} style="${style}" title="${escape(title)}">${color}${label}</span>`;
    }).join('');
    const labels = rideLabels.map(({segment, anchor, center}) => {
      const {mode, route} = segment.leg;
      const offset = Math.abs(center - anchor);
      const stageHeight = y(segment.end) - y(segment.start);
      const callout = offset >= 1 || stageHeight < MIN_INLINE_LABEL_HEIGHT;
      const labelHeight = callout ? LABEL_HEIGHT : Math.min(LABEL_HEIGHT, stageHeight);
      const connector = offset >= 1
        ? `<span class="journey-timeline-leader route-pill ${escape(mode)}" data-route="${escape(route)}" style="--at:${plotPercent(Math.min(anchor, center))};--length:${plotPercent(offset)}"></span>`
        : '';
      const title = [modeNames.get(mode), route, clock(segment.start) + '–' + clock(segment.end)].filter(Boolean).join(' · ');
      return `${connector}<span class="journey-timeline-ride-label" data-callout="${callout}" style="--at:${plotPercent(center)};--label-height:${(labelHeight / 16).toFixed(4)}rem" title="${escape(title)}">
        ${modeIconMarkup(mode)}<span>${escape(route)}</span>
      </span>`;
    }).join('');

    return `<button type="button" class="journey-timeline-route" data-journey="${index}" aria-label="${escape(accessible)}">
      <span class="journey-timeline-header"><strong>${duration}</strong><span>${timeLabel}</span></span>
      <span class="journey-timeline-plot" aria-hidden="true">${gridLines}${stages}${labels}
        <span class="journey-timeline-point" style="--at:${position(departure)}"></span>
        <span class="journey-timeline-point" style="--at:${position(arrival)}"></span>
      </span>
      <span class="journey-timeline-links">${escape(lines || 'Zu Fuß')}</span>
      ${quality ? `<span class="journey-timeline-quality" data-live="${live}">${live ? 'Echtzeit' : quality}</span>` : ''}
    </button>`;
  }).join('');

  return `<section class="journey-timeline" aria-label="Zeitachse der Verbindungen">
    <ul class="journey-timeline-legend" aria-label="Abschnitte">
      <li data-kind="ride">Fahrt</li><li data-kind="walk">Fußweg</li><li data-kind="wait">Wartezeit</li>
    </ul>
    <div class="journey-timeline-scroll" tabindex="0" role="group" aria-label="Verbindungen auf gemeinsamer Uhrzeitskala">
      <div class="journey-timeline-grid" style="--lane-count:${lanes.length};--plot-height:${height}">
        <div class="journey-timeline-axis" aria-hidden="true">
          <span class="journey-timeline-header">Uhrzeit</span><div class="journey-timeline-plot">${axis}</div>
        </div>
        ${columns}
      </div>
    </div>
  </section>`;
}
