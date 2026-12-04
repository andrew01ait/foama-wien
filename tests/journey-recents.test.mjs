import test from 'node:test';
import assert from 'node:assert/strict';
import {createRecentDestinations} from '../pwa/src/journey-recents.mjs';

const point = (name, lon, extra = {}) => ({kind: 'address', name, lat: 48.21, lon, ...extra});

test('destination history keeps three distinct recent places, survives reload and matches typed street names', () => {
  const contents = new Map();
  const storage = {
    getItem: key => contents.get(key) ?? null,
    setItem: (key, value) => contents.set(key, value),
    removeItem: key => contents.delete(key),
  };
  const history = createRecentDestinations(storage);
  const address = point('Beispielstraße 14', 16.30, {detail: '1010 Wien', geometry: 'UNNEEDED'});
  const older = point('Andere Straße 2', 16.31);
  const third = point('Karlsplatz U', 16.32);
  const fourth = point('Westbahnhof S U', 16.33);
  for (const destination of [address, older, third, fourth, address]) history.remember(destination);
  const reopened = createRecentDestinations(storage);
  assert.deepEqual(reopened.matching().map(dest => dest.name), [address.name, fourth.name, third.name]);
  const [detail] = reopened.matching('beispielstrasse 14');
  assert.equal(detail.detail, '1010 Wien');
  assert.equal(detail.lon, address.lon);
  assert.equal(detail.geometry, undefined);
  assert.deepEqual(reopened.matching('Kein Treffer'), []);
  reopened.clear();
  assert.deepEqual(history.matching(), []);
});

test('the history skips unresolved points and live GPS positions and stays usable without storage', () => {
  const history = createRecentDestinations({
    getItem() { throw Error('unavailable'); },
    setItem() { throw Error('unavailable'); },
  });
  history.remember({name: 'Unresolved'});
  history.remember(point('GPS', 16.33, {kind: 'current'}));
  history.remember(point('GPS fix', 16.33, {fixedAt: 123}));
  assert.deepEqual(history.matching(), []);
  history.remember(point('Hauptbahnhof S U', 16.37));
  assert.equal(history.matching().length, 1);
  history.clear();
  assert.deepEqual(history.matching(), []);
});
