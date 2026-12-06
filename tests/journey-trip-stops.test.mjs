import test from 'node:test';
import assert from 'node:assert/strict';
import {journeyTripStopsDisclosure, journeyTripStopsList, mountJourneyTripStops} from '../pwa/src/journey-trip-stops.mjs';

const time = minute => `2026-12-06T15:${minute}:00.000Z`;
const call = (name, providerStopId, minute, fields = {}) => ({name, providerStopId, arrival: time(minute), departure: time(minute), ...fields});
const calls = [
 call('Start', 'start', '26'),
 call('Thaliastraße', 'thalia', '33'),
 call('Kreuzung', 'middle', '37'),
 call('Thaliastraße', 'thalia', '43', {platform: '2'}),
 call('Meidling', 'meidling', '48', {departure: time('49')}),
 call('Halt <gesperrt>', 'closed', '51', {cancelled: true}),
 call('Endstation', 'end', '57')
];
const leg = {tripId: 'trip', from: calls[3], to: calls[4], scheduledStartTime: time('43'), scheduledEndTime: time('48')};
const format = {
 stationName: ({name}) => name,
 clock: value => value.slice(11, 16),
 escape: value => value.replaceAll('<', '&lt;').replaceAll('>', '&gt;')
};

test('all calls appear in order with the matching boarding and alighting in a loop', () => {
 const html = journeyTripStopsList(calls, leg, format);
 const order = ['Vor dem Einstieg', 'Start', '15:33', 'Kreuzung', 'Deine Etappe', 'Einstieg · Steig 2', '15:43', 'Ausstieg', '15:48', 'Nach dem Ausstieg', 'Halt &lt;gesperrt&gt;', 'Entfällt', 'Endstation'];
 let cursor = 0;
 for (const mark of order) {
  const index = html.indexOf(mark, cursor);
  assert.ok(index >= cursor, mark);
  cursor = index + mark.length;
 }
 assert.equal((html.match(/data-journey-point/g) ?? []).length, 2);
 assert.doesNotMatch(html, /15:49|Halt <gesperrt>/);
 assert.match(journeyTripStopsDisclosure({}, 1, {savedPath: true}), /Plane die Route neu/);
});

test('a disclosure only fetches on open, shares an in-flight call and reuses it in the connection view', async () => {
 const root = () => ({
  handlers: {},
  addEventListener(type, handler) { this.handlers[type] = handler; }
 });
 const panel = open => ({
  dataset: {tripLeg: '1'}, open, isConnected: true,
  controls: {'[data-trip-status]': {}, '[data-trip-retry]': {}, '[data-trip-list]': {}},
  matches: selector => selector === 'details[data-trip-leg]',
  querySelector(selector) { return this.controls[selector]; }
 });
 const steps = root(), station = root();
 const detail = panel(false), focused = panel(true);
 let requests = 0, respond;
 mountJourneyTripStops([steps, station], {
  getLeg: index => index === 1 ? leg : null,
  createClient: () => ({trip(tripId) {
   assert.equal(tripId, leg.tripId);
   requests++;
   return new Promise(resolve => { respond = resolve; });
  }}),
  ...format
 });
 steps.handlers.toggle({target: detail});
 assert.equal(requests, 0);
 detail.open = true;
 steps.handlers.toggle({target: detail});
 station.handlers.toggle({target: focused});
 assert.equal(requests, 1);
 respond({stops: calls});
 await new Promise(setImmediate);
 assert.match(detail.controls['[data-trip-list]'].innerHTML, /Endstation/);
 assert.equal(focused.controls['[data-trip-list]'].innerHTML, detail.controls['[data-trip-list]'].innerHTML);
 const reopened = panel(true);
 station.handlers.toggle({target: reopened});
 await new Promise(setImmediate);
 assert.equal(reopened.dataset.tripState, 'ready');
 assert.equal(requests, 1);
});
