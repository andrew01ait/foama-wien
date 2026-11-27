import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {favoriteKey} from '../pwa/src/core.mjs';
import {buildFavoriteCatalog, createFavoriteTransit} from '../pwa/src/favorite-transit.mjs';
import {groupFavoriteEntries} from '../pwa/src/favorite-state.mjs';
import {intercityBoardUrl, matchesBoardFilters} from '../pwa/src/board-filters.mjs';
import {searchStations} from '../pwa/src/station-search.mjs';

const data = name => JSON.parse(readFileSync(new URL('../pwa/data/' + name, import.meta.url)));
const remote = data('intercity/stations.json').stations;
const catalog = city => buildFavoriteCatalog(data(city === 'wien' ? 'stops.json' : 'cities/' + city + '.json').stops, remote, city);
const localId = 'wl:60201248', railId = 'rail:at:49:1248';

test('the favorites catalogue includes all five cities and groups only matched urban and train stops', () => {
 for (const city of ['wien', 'graz', 'linz', 'salzburg', 'innsbruck']) {
  const {searchStops, sources} = catalog(city);
  assert.ok(searchStops.some(stop => sources(stop).length === 2), city);
  assert.ok(searchStops.some(stop => stop.city === city && stop.kind === 'coach'), city);
  assert.ok(searchStops.every(stop => !stop.city || stop.city === city));
  for (const stop of searchStops.filter(stop => stop.kind === 'coach')) assert.deepEqual(sources(stop), [stop]);
 }
 const vienna = catalog('wien');
 for (const query of ['Siemensstraße S', 'Wien Siemensstraße']) {
  const hits = searchStations(vienna.searchStops, query);
  assert.equal(hits[0].id, localId);
  assert.ok(hits.every(stop => stop.id !== railId));
  assert.deepEqual(vienna.sources(hits[0]).map(stop => stop.id), [localId, railId]);
 }
 assert.equal(vienna.representative(railId).id, localId);
 const entries = [localId, railId].map(stopId => ({favorite:{stopId}, stop:vienna.byId.get(stopId), groupStop:vienna.representative(stopId)}));
 assert.deepEqual(groupFavoriteEntries(entries).map(group => [group.stopId, group.entries.length]), [[localId,2]]);
});

test('whole-station favorites load their linked train board and a saved line uses the exact direction', async () => {
 const {byId, linkedRail} = catalog('wien');
 const local = {stopId:localId};
 const connection = {stopId:railId, route:'S1', towards:'Wien Praterstern'};
 const calls = [], now = Date.parse('2026-11-27T11:15:00+01:00');
 const scheduled = new Date(now + 60_000).toISOString();
 const controller = createFavoriteTransit({onChange(){}, fetchBoard:async (id,filters,signal) => {
  calls.push({id,filters,signal});
  return {departures:[{route:'S1',towards:'Wien Praterstern',scheduled}]};
 }});
 const favorites = [local,connection].map(favorite => ({favorite,stop:byId.get(favorite.stopId)}));
 controller.update(favorites, linkedRail, {now});
 assert.deepEqual(calls.map(({id,filters}) => [id,filters.line,filters.headsign]), [
  [railId,'',undefined], [railId,'S1','Wien Praterstern']
 ]);
 const url = new URL(intercityBoardUrl(railId,calls[1].filters), 'https://test.invalid');
 assert.equal(url.searchParams.get('richtung'), 'Wien Praterstern');
 assert.equal(matchesBoardFilters({route:'S1',towards:'Wien Meidling',calls:['Wien Praterstern']}, calls[1].filters), false);
 await new Promise(setImmediate);
 const rows = controller.update(favorites, linkedRail, {now});
 assert.equal(rows.get(favoriteKey(local)).rows[0].label, 'FAHRPLAN');
 assert.equal(rows.get(favoriteKey(connection)).rows[0].departure.route, 'S1');
 assert.equal(calls.length, 2);
});
