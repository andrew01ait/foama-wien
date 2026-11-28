import {mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync} from 'node:fs';
import {gunzipSync, gzipSync} from 'node:zlib';
import {linkedRailStations} from '../pwa/src/nearby-rail.mjs';
import {boardOperator, boardRouteName, tripIdentity} from '../pwa/src/board-identity.mjs';

const data = new URL('../pwa/data/', import.meta.url);
const assets = new URL('../wear/app/src/main/assets/', import.meta.url);
const boards = new URL('rail-boards/', assets);
const read = path => JSON.parse(readFileSync(new URL(path, data)));
const cities = ['wien', 'graz', 'linz', 'salzburg'];
const railModes = ['sbahn', 'regional'];
const catalogue = read('intercity/stations.json').stations;
const sources = readdirSync(new URL('intercity/', data));
const output = [];
const written = new Set();

mkdirSync(boards, {recursive:true});
for (const city of cities) {
 const stations = catalogue.filter(stop => stop.kind === 'rail' && stop.city === city &&
  stop.services?.some(mode => railModes.includes(mode)));
 const urban = read(city === 'wien' ? 'stops.json' : 'cities/'+city+'.json').stops;
 const links = new Map([...linkedRailStations(stations, urban.filter(stop => stop.provider !== 'rail'))]
  .map(([id, station]) => [station.id, id]));
 const slices = sources.filter(name => name.startsWith('rail-'+city+'-') && name.endsWith('.json.gz'))
  .map(name => JSON.parse(gunzipSync(readFileSync(new URL('intercity/'+name, data)))));
 for (const {id, name, lat, lon, services} of stations) {
  output.push({id,name,lat,lon,city,provider:'rail-board',modes:services.filter(mode => railModes.includes(mode)),
   ...(links.has(id) ? {urban:links.get(id)} : {})});
  const periods = slices.filter(part => part.stations[id]).map(({days, calendar, strings, stations, paths}) => {
   const rows = [];
   for (const [service, seconds, line, destination, track,,,, type, agency, path, lineName] of stations[id]) {
    const trip = {mode:strings[type],route:strings[line],lineName:strings[lineName],operator:strings[agency]};
    const {mode} = tripIdentity(trip);
    if (railModes.includes(mode)) rows.push([calendar[service], seconds, boardRouteName(trip), strings[destination],
     strings[track], (paths?.[path] || []).map(index => strings[index]), mode, trip.route, boardOperator(trip)]);
   }
   return {days, rows};
  }).filter(part => part.rows.length);
  if (periods.length) {
   const filename = id.replaceAll(':','_')+'.json.gz';
   writeFileSync(new URL(filename, boards), gzipSync(JSON.stringify(periods)));
   written.add(filename);
  }
 }
}
for (const filename of readdirSync(boards)) {
 if (/^rail_at_[0-9]+_[0-9]+\.json\.gz$/.test(filename) && !written.has(filename)) unlinkSync(new URL(filename, boards));
}
writeFileSync(new URL('station-rail.json', assets), JSON.stringify({stops:output}));
console.log('Wear: '+output.length+' Bahnhalte, davon '+output.filter(stop => stop.urban).length+' zusammengefasst');
