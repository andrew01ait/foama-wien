import {readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gunzipSync} from 'node:zlib';
import {tripIdentity} from '../pwa/src/board-identity.mjs';

const root = process.argv[2] || fileURLToPath(new URL('../pwa/data/intercity', import.meta.url));
const catalogueFile = resolve(root, 'stations.json');
const catalogue = JSON.parse(readFileSync(catalogueFile, 'utf8'));
const services = new Map(catalogue.stations.filter(station => station.kind === 'rail').map(station => [station.id, new Set()]));
const modes = ['sbahn', 'regional', 'long'];
for (const filename of readdirSync(root).filter(name => /^rail-.*\.json\.gz$/.test(name))) {
 const data = JSON.parse(gunzipSync(readFileSync(resolve(root, filename))));
 for (const [id, rows] of Object.entries(data.stations)) {
  const stationModes = services.get(id);
  if (!stationModes) continue;
  for (const row of rows) {
   const mode = tripIdentity({
    mode:'rail', route:data.strings[row[2]], lineName:data.strings[row[11]], operator:data.strings[row[9]],
   }).mode;
   if (modes.includes(mode)) stationModes.add(mode);
  }
 }
}
for (const station of catalogue.stations) {
 if (station.kind === 'rail') station.services = modes.filter(mode => services.get(station.id).has(mode));
}
writeFileSync(catalogueFile, JSON.stringify(catalogue) + '\n');
