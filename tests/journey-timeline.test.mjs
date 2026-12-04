import test from 'node:test';
import assert from 'node:assert/strict';
import {JOURNEY_DISPLAY_KEY, mountJourneyDisplay} from '../pwa/src/journey-display.mjs';
import {buildJourneyTimeline, journeyTimelineMarkup, updateJourneyTimelineNow} from '../pwa/src/journey-timeline.mjs';

const start = Date.parse('2026-12-03T22:50:00Z');
const minute = 60_000;
const time = offset => new Date(start + offset * minute).toISOString();
const leg = (mode, route, from, to, extra) => ({mode, route, startTime: time(from), endTime: time(to), ...extra});
const journey = (...legs) => ({startTime: legs[0].startTime, endTime: legs.at(-1).endTime, legs});

test('the timeline aligns all ranked alternatives to one clock and fills known gaps', () => {
  const first = journey(leg('walk', '', 0, 3), leg('metro', 'U4', 6, 14), leg('walk', '', 14, 17));
  const second = journey(leg('tram', '18', 5, 14), leg('metro', 'U6', 19, 28));
  const timeline = buildJourneyTimeline([first, second], [1, 0]);

  assert.equal(timeline.start, start);
  assert.equal(timeline.end, start + 30 * minute);
  assert.equal(timeline.ticks.length, 7);
  assert.deepEqual(timeline.lanes.map(lane => lane.index), [1, 0]);
  assert.deepEqual(timeline.lanes.map(lane => lane.segments.map(segment => [
    segment.kind, (segment.start - start) / minute, (segment.end - start) / minute,
  ])), [
    [['ride', 5, 14], ['wait', 14, 19], ['ride', 19, 28]],
    [['walk', 0, 3], ['wait', 3, 6], ['ride', 6, 14], ['walk', 14, 17]],
  ]);
});

test('a pause in the same vehicle stays on board and missing or overlapping times cannot be plotted', () => {
  const interlined = journey(leg('sbahn', 'S1', 0, 8), leg('sbahn', 'S2', 10, 20, {staySeated: true}));
  const zeroLength = journey(leg('walk', '', 5, 5));
  const overlap = journey(leg('walk', '', 0, 8), leg('metro', 'U3', 7, 23));
  const {lanes} = buildJourneyTimeline([interlined, zeroLength], [0, 1]);

  assert.equal(lanes[0].segments[1].kind, 'ride');
  assert.equal(lanes[0].segments[1].label, 'Im Fahrzeug bleiben');
  assert.equal(lanes[1].segments.length, 0);
  assert.equal(buildJourneyTimeline([interlined, overlap], [0, 1]), null);
  assert.equal(buildJourneyTimeline([{legs: interlined.legs}], [0]), null);
  assert.equal(buildJourneyTimeline([], []), null);
});

test('the selectable lanes show Vienna dates across midnight and retain the journey indices', () => {
  const clock = new Intl.DateTimeFormat('de-AT', {timeZone: 'Europe/Vienna', hour: '2-digit', minute: '2-digit'}).format;
  const date = new Intl.DateTimeFormat('de-AT', {timeZone: 'Europe/Vienna', day: '2-digit', month: '2-digit'}).format;
  const escape = value => String(value).replaceAll('<', '&lt;');
  const afterMidnight = journey(leg('walk', '', 0, 4), leg('metro', 'U4', 6, 20, {quality: 'live'}));
  const later = journey(leg('bus', '13A', 15, 25));
  const markup = journeyTimelineMarkup([afterMidnight, later], [1, 0], {clock, date, escape, summary: () => 'Direkt'});

  assert.deepEqual([...markup.matchAll(/data-journey="(\d+)"/g)].map(match => match[1]), ['1', '0']);
  assert.match(markup, /23:50<\/span><small>03\.12\.<\/small>/);
  assert.match(markup, /00:00<\/span><small>04\.12\.<\/small>/);
  assert.match(markup, /23:50–00:10 · 03\.12\. → 04\.12\./);
  assert.match(markup, /data-kind="walk"/);
  assert.match(markup, /data-kind="wait"/);
  assert.match(markup, /data-kind="ride"/);
  assert.match(markup, /Mit Echtzeitangaben/);
  assert.match(markup, /Fahrplan/);
  assert.doesNotMatch(markup, /journey-timeline-point/);
});

test('very short and instantaneous rides retain their line and mode without overlapping labels', () => {
  const shortRides = journey(
    leg('walk', '', 0, 2),
    leg('sbahn', 'S1', 2, 2.1),
    leg('bus', '29B', 2.1, 2.3),
    leg('tram', '18', 2.3, 2.3),
    leg('walk', '', 2.3, 6),
  );
  const later = journey(leg('metro', 'U6', 90, 110));
  const markup = journeyTimelineMarkup([shortRides, later], [0, 1], {
    clock: () => '08:00', date: () => '04.12.', escape: String, summary: () => '',
  });
  const labels = [...markup.matchAll(/class="journey-timeline-label" data-kind="ride" data-callout="true" style="--at:([\d.]+)%;--label-height:[\d.]+rem" title="([^"]+)"/g)];
  const plotHeight = Number(markup.match(/--plot-height:([\d.]+)rem/)[1]) * 16;

  assert.deepEqual(labels.map(label => label[2].split(' · ').slice(0, 2)), [
    ['S-Bahn', 'S1'], ['Bus', '29B'], ['Tram', '18'],
  ]);
  for (let index = 1; index < labels.length; index++) {
    assert.ok((Number(labels[index][1]) - Number(labels[index - 1][1])) / 100 * plotHeight >= 20.9);
  }
  assert.match(markup, /S-Bahn S1 unter 1 Min\. → Bus 29B unter 1 Min\. → Tram 18 0 Min\./);
  assert.match(markup, /data-instant style="--at:[\d.]+%;--length:0\.0000%"/);
  assert.match(markup, /journey-timeline-leader route-pill (?:sbahn|tram)/);
});

test('a short S-Bahn label that fits stays within its exact ride interval', () => {
  const shortS2 = journey(leg('walk', '', 0, 3), leg('sbahn', 'S2', 4, 7), leg('walk', '', 7, 12));
  const later = journey(leg('metro', 'U6', 85, 90));
  const markup = journeyTimelineMarkup([shortS2, later], [0, 1], {
    clock: () => '08:00', date: () => '04.12.', escape: String, summary: () => '',
  });
  const label = markup.match(/data-kind="ride" data-callout="false" style="--at:([\d.]+)%;--label-height:([\d.]+)rem" title="S-Bahn · S2/);
  const band = markup.match(/data-kind="ride" style="--at:([\d.]+)%;--length:([\d.]+)%" title="[^"]* · S2/);
  assert.ok(label && band);
  const height = Number(markup.match(/--plot-height:([\d.]+)rem/)[1]);
  const labelHalf = Number(label[2]) / height * 50;
  assert.ok(Number(label[1]) - labelHalf >= Number(band[1]) - .001);
  assert.ok(Number(label[1]) + labelHalf <= Number(band[1]) + Number(band[2]) + .001);
  assert.match(markup, /data-kind="wait"[^>]+title="Warten · 1 Min\./);
  assert.match(markup, /journey-timeline-duration">1′/);
  assert.match(markup, /journey-timeline-duration">3′/);
  assert.match(markup, /journey-timeline-duration">5′/);
});

test('a now search can show the current time before the first departure on the shared scale', () => {
  const route=journey(leg('metro','U6',11,30));
  assert.ok(buildJourneyTimeline([route],[0]).start > start);
  assert.equal(buildJourneyTimeline([route],[0],{referenceTime:start}).start,start);
  assert.ok(buildJourneyTimeline([route],[0],{referenceTime:start-3_600_000}).start > start);

  const line={},timeLabel={},legend={},properties=new Map(),covered=[];
  const grid={
    dataset:{start:String(start),end:String(start+30*minute),plotPixels:'304'},
    style:{setProperty:(name,value)=>properties.set(name,value)},
    querySelector:selector=>selector.endsWith('-time')?timeLabel:line,
    querySelectorAll:()=>[{dataset:{time:String(start)},toggleAttribute:(_name,value)=>covered.push(value)}],
  };
  const holder={querySelector:()=>({querySelector:selector=>selector.endsWith('-grid')?grid:legend})};
  assert.equal(updateJourneyTimelineNow(holder,()=> '23:50',start+minute),true);
  assert.equal(timeLabel.textContent,'23:50');
  assert.equal(Number(properties.get('--now-progress')),1/30);
  assert.equal(line.hidden,false);
  assert.equal(legend.hidden,false);
  assert.equal(covered[0],true);
  updateJourneyTimelineNow(holder,()=> '00:20',start+31*minute);
  assert.equal(line.hidden,true);
  assert.equal(covered[1],false);
});

test('the result and settings controls default to Standard and share the saved choice', () => {
  const previousWindow = globalThis.window;
  globalThis.window = new EventTarget();
  const values = new Map(), changes = [];
  const storage = {getItem: key => values.get(key), setItem: (key, value) => values.set(key, value)};
  function control() {
    const buttons = ['standard', 'timeline'].map(value => Object.assign(new EventTarget(), {
      dataset: {journeyDisplayChoice: value},
      setAttribute(name, state) { this[name] = state; },
    }));
    return {buttons, querySelectorAll: () => buttons};
  }
  try {
    const result = control();
    const choice = mountJourneyDisplay(result, {storage, onChange: value => changes.push(value)});
    assert.equal(choice.value, 'standard');
    assert.equal(result.buttons[0]['aria-pressed'], 'true');

    assert.equal(values.has(JOURNEY_DISPLAY_KEY), false);

    result.buttons[1].dispatchEvent(new Event('click'));
    assert.equal(values.get(JOURNEY_DISPLAY_KEY), 'timeline');
    const settings = control();
    const saved = mountJourneyDisplay(settings, {storage});
    assert.equal(saved.value, 'timeline');
    assert.equal(settings.buttons[1]['aria-pressed'], 'true');

    settings.buttons[0].dispatchEvent(new Event('click'));
    globalThis.window.dispatchEvent(Object.assign(new Event('storage'), {key: JOURNEY_DISPLAY_KEY}));
    assert.equal(choice.value, 'standard');
    assert.deepEqual(changes, ['timeline', 'standard']);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});
