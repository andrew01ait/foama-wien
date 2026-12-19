import test from 'node:test';
import assert from 'node:assert/strict';
import { vehicleScene, mountVehicleScene } from '../pwa/welcome-vehicles-demo.mjs';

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
 const button = { addEventListener(_type, fn) { this.click = fn; } };
 const controls = { querySelector: () => button };
 const track = {
  querySelector(q) {
   const styles = markers[q.includes(':not') ? 0 : 1];
   return { style: { setProperty: (name, value) => styles.set(name, value) } };
  },
  classList: { toggle(_class, value) { track.active = value; } }
 };
 let record;
 const doc = { hidden: false, addEventListener(_type, fn) { this.change = fn; } };
 let nextId = 0;
 const queue = new Map();
 const media = { matches: reduced, addEventListener(_type, fn) { this.change = fn; } };
 const view = {
  matchMedia: () => media,
  IntersectionObserver: class { constructor(fn) { record = fn; } observe() {} },
  requestAnimationFrame(fn) { queue.set(++nextId, fn); return nextId; },
  cancelAnimationFrame(id) { queue.delete(id); }
 };
 mountVehicleScene({track,controls,doc,view});
 return { button, controls, track, markers, doc, media, queue,
  intersect: ratio => record([{ isIntersecting: !!ratio, intersectionRatio: ratio }]),
  frame(t) { for (const [id, fn] of [...queue]) { queue.delete(id); fn(t); } }
 };
}

test('plays automatically when visible, pauses offscreen or in another tab, and offers pause/replay', () => {
 const h = dom();
 const first = () => h.markers[0].get('--bus-position');
 h.intersect(.2);
 assert.equal(h.queue.size, 0);
 h.intersect(.75); h.frame(0); h.frame(1000);
 assert.notEqual(first(), '43.75%');
 const before = first();
 h.intersect(0);
 assert.equal(h.queue.size, 0);
 h.intersect(.9); h.frame(4900);
 assert.equal(first(), before);
 h.doc.hidden = true; h.doc.change();
 assert.equal(h.queue.size, 0);
 h.doc.hidden = false; h.doc.change();
 h.button.click();
 assert.equal(h.queue.size, 0);
 assert.equal(h.button.textContent, 'Animation fortsetzen');
 h.button.click(); h.frame(5100); h.frame(12100);
 assert.equal(h.button.textContent, 'Beispiel wiederholen');
 assert.equal(h.queue.size, 0);
 h.button.click();
 assert.equal(first(), '43.75%');
 assert.equal(h.queue.size, 1);
});
test('reduced motion is static, including switching the preference during playback', () => {
 const h = dom({reduced:true});
 h.intersect(1);
 assert.equal(h.controls.hidden, true);
 assert.equal(h.queue.size, 0);
 assert.equal(h.track.active, false);
 h.media.matches = false; h.media.change();
 assert.equal(h.queue.size, 1);
 h.media.matches = true; h.media.change();
 assert.equal(h.queue.size, 0);
 assert.equal(h.controls.hidden, true);
});
