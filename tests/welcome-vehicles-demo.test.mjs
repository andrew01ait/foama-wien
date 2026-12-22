import test from 'node:test';
import assert from 'node:assert/strict';
import { vehicleScene, mountVehicleScene, isVehicleDiagramVisible, vehicleRouteProgress } from '../pwa/welcome-vehicles-demo.mjs';

test('a second bus appears on the left, moves to this stop, and the lead bus clears the scene', () => {
 const [initial, arrival, approach, end] = [0, 2030, 5000, 7900].map(vehicleScene);
 assert.equal(initial.incoming.opacity, 0);
 assert.equal(initial.leading.position, 43.75);
 assert.equal(arrival.incoming.opacity, 1);
 assert.equal(arrival.incoming.position, 18.75);
 assert.ok(approach.incoming.position > arrival.incoming.position);
 assert.equal(end.incoming.position, 68.75);
 assert.equal(end.leading.opacity, 0);
});

function dom({ reduced = false } = {}) {
 const markers = [new Map(), new Map()];
 const trackStyles = new Map(), events = new Map();
 const layout = { sceneTop: 45, sceneHeight: 393, trackTop: 130, trackHeight: 98 };
 const rect = (top, height) => ({top, bottom: top + height, height});
 const diagram = { getBoundingClientRect: () => rect(layout.sceneTop, layout.sceneHeight) };
 const button = { addEventListener(_type, fn) { this.click = fn; } };
 const controls = { querySelector: () => button };
 const track = {
  closest: () => diagram,
  getBoundingClientRect: () => rect(layout.trackTop, layout.trackHeight),
  style: { setProperty: (name, value) => trackStyles.set(name, value) },
  querySelector(q) {
   const styles = markers[q.includes(':not') ? 0 : 1];
   return { style: { setProperty: (name, value) => styles.set(name, value) } };
  },
  classList: { toggle(_class, value) { track.active = value; } }
 };
 const doc = { hidden: false, addEventListener(_type, fn) { this.change = fn; } };
 let nextId = 0;
 const queue = new Map();
 const media = { matches: reduced, addEventListener(_type, fn) { this.change = fn; } };
 const view = {
  matchMedia: () => media,
  innerHeight: 695,
  addEventListener(type, fn) { events.set(type, fn); },
  requestAnimationFrame(fn) { queue.set(++nextId, fn); return nextId; },
  cancelAnimationFrame(id) { queue.delete(id); }
 };
 mountVehicleScene({track,controls,doc,view});
 return { button, controls, track, markers, doc, media, queue, trackStyles,
  place(sceneTop, trackTop = sceneTop + 85, height = view.innerHeight) {
   layout.sceneTop = sceneTop;
   layout.trackTop = trackTop;
   view.innerHeight = height;
   events.get('scroll')();
  },
  frame(t) { for (const [id, fn] of [...queue]) { queue.delete(id); fn(t); } }
 };
}

test('plays automatically when visible, pauses offscreen or in another tab, and offers pause/replay', () => {
 const h = dom();
 const first = () => h.markers[0].get('--bus-position');
 h.place(510);
 assert.equal(h.queue.size, 0);
 h.place(45); h.frame(0); h.frame(600);
 assert.notEqual(first(), '43.75%');
 const before = first();
 const trace = h.trackStyles.get('--route-progress');
 assert.ok(+trace > 0 && +trace < 1);
 h.place(-450);
 assert.equal(h.queue.size, 0);
 h.place(45); h.frame(4900);
 assert.equal(first(), before);
 assert.equal(h.trackStyles.get('--route-progress'), trace);
 h.doc.hidden = true; h.doc.change();
 assert.equal(h.queue.size, 0);
 h.doc.hidden = false; h.doc.change();
 h.button.click();
 assert.equal(h.queue.size, 0);
 assert.equal(h.button.textContent, 'Animation fortsetzen');
 h.button.click(); h.frame(5100); h.frame(12500);
 assert.equal(h.button.textContent, 'Beispiel wiederholen');
 assert.equal(h.queue.size, 0);
 h.button.click();
 assert.equal(first(), '43.75%');
 assert.equal(h.trackStyles.get('--route-progress'), '0');
 assert.equal(h.queue.size, 1);
});
test('reduced motion is static, including switching the preference during playback', () => {
 const h = dom({reduced:true});
 h.place(45);
 assert.equal(h.controls.hidden, true);
 assert.equal(h.queue.size, 0);
 assert.equal(h.track.active, false);
 h.media.matches = false; h.media.change();
 assert.equal(h.queue.size, 1);
 h.media.matches = true; h.media.change();
 assert.equal(h.queue.size, 0);
 assert.equal(h.controls.hidden, true);
});

test('desktop and ordinary phone viewports wait for the full illustration', () => {
 const rect = (top, height) => ({top, height, bottom: top + height});
 assert.equal(isVehicleDiagramVisible(rect(303, 393), rect(410, 98), 0, 695), true);
 assert.equal(isVehicleDiagramVisible(rect(306, 393), rect(411, 98), 0, 695), false);
 assert.equal(isVehicleDiagramVisible(rect(380, 370), rect(460, 98), 0, 740), false);
 assert.equal(isVehicleDiagramVisible(rect(340, 370), rect(420, 98), 0, 740), true);
 assert.equal(isVehicleDiagramVisible(rect(-4, 370), rect(100, 98), 0, 740), false);
});

test('short and zoomed viewports still play with the route in view', () => {
 const rect = (top, height) => ({top, height, bottom: top + height});
 assert.equal(isVehicleDiagramVisible(rect(30, 393), rect(45, 98), 60, 200), false);
 assert.equal(isVehicleDiagramVisible(rect(10, 393), rect(102, 98), 60, 200), true);
 assert.equal(isVehicleDiagramVisible(rect(145, 393), rect(155, 98), 60, 200), false);
});

test('route draw has a perceptible beginning, middle, and finish', () => {
 assert.equal(vehicleRouteProgress(0), 0);
 assert.equal(vehicleRouteProgress(160), 0);
 assert.ok(vehicleRouteProgress(430) > 0);
 assert.ok(vehicleRouteProgress(800) > vehicleRouteProgress(430));
 assert.equal(vehicleRouteProgress(1210), 1);
});
