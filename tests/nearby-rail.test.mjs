import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {createNearbyRail, nearbyRailMarkup, nearRailStations, railLocalId, railPreview, railPreviewPage} from '../pwa/src/nearby-rail.mjs';

const catalog = JSON.parse(await readFile(new URL('../pwa/data/intercity/stations.json', import.meta.url))).stations;
const siemens = catalog.find(row => row.name === 'Wien Siemensstraße');

test('nearby rail stays in the city and radius and matches the Wiener-Linien station by code and name', () => {
 assert.deepEqual(nearRailStations(catalog,'wien',siemens,{modes:{sbahn:true},radius:100}).map(row=>row.id),[siemens.id]);
 assert.deepEqual(nearRailStations(catalog,'graz',siemens,{modes:{sbahn:true},radius:2000}),[]);
 assert.deepEqual(nearRailStations(catalog,'wien',siemens,{modes:{long:true},radius:100}),[]);
 const local = {...siemens, id:'wl:60201248', name:'Siemensstraße S', lon:16.42117};
 assert.equal(railLocalId(siemens,[{...local,id:'wl:60200495'},local]),local.id);
 assert.equal(railLocalId(siemens,[{...local,name:'Anderer Halt'}]),undefined);
 const huetteldorf=catalog.find(row=>row.name==='Wien Hütteldorf');
 assert.equal(railLocalId(huetteldorf,[{...huetteldorf,id:'wl:60200560',name:'Bhf. Hütteldorf'}]),'wl:60200560');
 const linz = catalog.find(row=>row.name==='Linz Hauptbahnhof'&&row.kind==='rail');
 assert.equal(railLocalId(linz,[{ifopt:'at:44:41164',id:'linz:at:44:41164'}]),'linz:at:44:41164');
});

test('nearby rail shows up to three ordered local departures and queries zero timetables in long-distance mode', async () => {
 const now = Date.now();
 const departures = ['RJ 50','S1','R 501','S2','S3'].map((route,index) => {
  const time = new Date(now+(index+1)*60_000).toISOString();
  return {route,mode:'rail',towards:'Wien',scheduled:time,actual:time,source:'gtfs'};
 });
 departures.push({...departures[0],route:'WB',operator:'WESTbahn',serviceClass:'regional'});
 const rows = railPreview({departures},['regional','sbahn'],now);
 assert.deepEqual(railPreviewPage(rows).rows.map(row=>row.departure.route),['S1','R 501','S2']);
 assert.deepEqual(railPreviewPage(rows,2).rows.map(row=>row.departure.route),['S3']);
 const hbf = catalog.find(row=>row.name==='Wien Hauptbahnhof'&&row.kind==='rail');
 const queries = [];
 const rail = createNearbyRail({onChange(){},loadCatalogue:async()=>catalog,
  fetchBoard:async (id, filters)=>{queries.push([id,filters]);return {departures};}});
 const input = {city:'wien',position:hbf,settings:{modes:{long:true},radius:100},active:true};
 rail.renderData(input);
 await new Promise(setImmediate);
 const [entry] = rail.renderData(input);
 assert.equal(entry.station.id,hbf.id);
 assert.equal(queries.length,0);
 const markup = nearbyRailMarkup(hbf,{...entry,standalone:true,badge:route=>route});
 assert.match(markup,/Bahnhofstafel öffnen/);
 assert.doesNotMatch(markup,/Bahnabfahrten werden geladen/);
 rail.renderData({...input,settings:{modes:{sbahn:true},radius:100}});
 await new Promise(setImmediate);
 assert.deepEqual(queries.map(([id,f])=>[id,f.railClasses]),[[hbf.id,['sbahn']]]);
 rail.pause();
});

test('rail preview paging stays with its station and rows link to the exact rail board', async () => {
 const now = Date.now();
 const departures = Array.from({length:7},(_,index)=>{
  const time = new Date(now+(index+1)*60_000).toISOString();
  return {route:index===4?'REX 23753':'S'+(index+1),towards:'Ziel '+(index+1),mode:'rail',scheduled:time,actual:time};
 });
 const input = {city:'wien',position:siemens,settings:{modes:{sbahn:true,regional:true},radius:100},active:true};
 const rail = createNearbyRail({onChange(){},loadCatalogue:async()=>catalog,fetchBoard:async()=>({departures})});
 rail.renderData(input,now);
 await new Promise(setImmediate);
 rail.renderData(input,now);
 await new Promise(setImmediate);
 const [first] = rail.renderData(input,now);
 assert.equal(first.preview.page,0);
 rail.movePage(siemens.id,1);
 const [second] = rail.renderData(input,now);
 assert.deepEqual(second.preview.rows.map(row=>row.departure.route),['S4','REX 23753','S6']);
 const stars=[];
 const markup = nearbyRailMarkup(siemens,{...second,badge:route=>route,favoriteButton:(station,connection,focus)=>{
  stars.push({id:station.id,connection,focus});
  return '<button type="button">☆</button>';
 }});
 assert.deepEqual(stars[1].connection,{route:'REX 23753',towards:'Ziel 5',mode:'regional'});
 assert.equal(stars[1].id,siemens.id);
 assert.match(stars[1].focus,/\|REX 23753\|favorite$/);
 assert.match(markup,/<\/a><button type="button">☆<\/button><\/li>/);
 assert.match(markup,/4–6 von 7/);
 assert.match(markup,/<div class="nearby-rail-actions"><div class="nearby-rail-pager"[\s\S]*?<\/div><a[^>]+>Bahnhofstafel öffnen/);
 assert.match(markup,/<a class="nearby-rail-row" href="[^"]+verkehr=bahn&amp;station=rail%3Aat%3A49%3A1248"/);
 rail.movePage(siemens.id,1);
 const [last] = rail.renderData(input,now);
 assert.deepEqual(last.preview.rows.map(row=>row.departure.route),['S7']);
 rail.movePage(siemens.id,1);
 assert.equal(rail.renderData(input,now)[0].preview.page,2);
 rail.movePage(siemens.id,-1);
 assert.equal(rail.renderData(input,now)[0].preview.page,1);
 rail.pause();
});

test('station rail previews keep countdown, clock and source together and omit the countdown for cancellations', () => {
 const now = Date.parse('2026-11-30T07:43:00Z');
 const time = offset => new Date(now + offset * 60_000).toISOString();
 const schedule = {route:'S2',mode:'rail',towards:'Wien Praterstern',scheduled:time(4),actual:time(4)};
 const live = {...schedule,route:'S1',scheduled:time(5),actual:time(6),realtime:time(6),fetchedAt:time(0)};
 const cancelled = {...schedule,route:'S7',scheduled:time(7),actual:time(7),cancelled:true,fetchedAt:time(0)};
 const preview = railPreviewPage(railPreview({departures:[schedule,live,cancelled]},['sbahn'],now));
 const markup = nearbyRailMarkup(siemens,{preview,now,railClasses:['sbahn'],badge:route=>route});
 assert.match(markup,/transit-preview-countdown"><span aria-hidden="true">4′<\/span>.*In 4 Minuten.*<time datetime="2026-11-30T07:47:00.000Z">08:47<\/time><small data-quality="FAHRPLAN">Fahrplan<\/small>/s);
 assert.match(markup,/transit-preview-countdown"><span aria-hidden="true">6′<\/span>.*<time datetime="2026-11-30T07:49:00.000Z">08:49<\/time><small data-quality="LIVE">Live<\/small>/s);
 assert.match(markup,/transit-preview-countdown">—<\/strong>.*<small data-quality="Fällt aus">Fällt aus<\/small>/s);
});
