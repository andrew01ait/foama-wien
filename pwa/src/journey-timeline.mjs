const MINUTE = 60_000;
const TICK_MINUTES = [5, 10, 15, 20, 30, 60, 120, 240, 480, 720];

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
      const onBoard = previous && previous.mode !== 'walk' && leg.mode !== 'walk' && leg.staySeated;
      segments.push({
        kind: onBoard ? 'ride' : 'wait',
        start: previousEnd, end: from,
        label: onBoard ? 'Im Fahrzeug bleiben' : 'Warten',
        leg: onBoard ? previous : null,
      });
    }
    const walking = leg.mode === 'walk';
    if (to > from) segments.push({kind: walking ? 'walk' : 'ride', start: from, end: to, label: walking ? 'Fußweg' : leg.route, leg});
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

export function journeyTimelineMarkup(journeys, indices, {escape, clock, date, summary}) {
  const timeline = buildJourneyTimeline(journeys, indices);
  if (!timeline) return '';

  const {start, end, ticks, lanes} = timeline;
  const range = end - start;
  const percent = value => (value / range * 100).toFixed(4) + '%';
  const position = time => percent(time - start);
  const plotPixels = Math.min(544, Math.max(320, range / MINUTE * 8));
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
    const live = rides.some(leg => leg.quality === 'live');
    const quality = !rides.length ? '' : live ? 'Mit Echtzeitangaben' : 'Fahrplan';
    const accessible = [timeLabel, day, duration, lines || 'Zu Fuß', summary(journey), quality, 'Reise ansehen'].filter(Boolean).join(' · ');
    const stages = segments.map(segment => {
      const length = segment.end - segment.start;
      const style = `--at:${position(segment.start)};--length:${percent(length)}`;
      const label = length / range * plotPixels >= 24 ? `<span class="journey-timeline-stage-label">${escape(segment.label)}</span>` : '';
      const leg = segment.leg;
      const color = segment.kind === 'ride'
        ? `<span class="journey-timeline-route-color route-pill ${escape(leg.mode)}" data-route="${escape(leg.route)}"></span>`
        : '';
      const title = [clock(segment.start) + '–' + clock(segment.end), segment.label, leg?.to?.name].filter(Boolean).join(' · ');
      return `<span class="journey-timeline-stage" data-kind="${segment.kind}" style="${style}" title="${escape(title)}">${color}${label}</span>`;
    }).join('');

    return `<button type="button" class="journey-timeline-route" data-journey="${index}" aria-label="${escape(accessible)}">
      <span class="journey-timeline-header"><strong>${duration}</strong><span>${timeLabel}</span></span>
      <span class="journey-timeline-plot" aria-hidden="true">${gridLines}${stages}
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
