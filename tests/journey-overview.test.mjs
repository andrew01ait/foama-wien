import test from 'node:test';
import assert from 'node:assert/strict';
import {journeyOverviewMarkup} from '../pwa/src/journey-overview.mjs';

const day = new Intl.DateTimeFormat('de-AT', {timeZone: 'Europe/Vienna', day: '2-digit', month: '2-digit'});
const format = {
 stationName: point => point.name,
 badge: leg => `<b>${leg.route}</b>`,
 escape: value => String(value).replaceAll('<', '&lt;'),
 date: value => day.format(new Date(value)),
 minutes: value => Math.ceil(value / 60)
};
const leg = (from, to, route, extra) => ({from: {name: from}, to: {name: to}, route, mode: route ? 'metro' : 'walk', ...extra});
const journey = {
 startTime: '2026-11-26T07:58:00Z', endTime: '2026-11-26T08:20:00Z',
 durationSeconds: 22 * 60, walkSeconds: 5 * 60
};

test('the overview shows the duration, lines and transfer without repeating departure, arrival or walking times', () => {
 const legs = [
  leg('Adresse A', 'Karlsplatz', null), leg('Karlsplatz', 'Schwedenplatz', 'U4'),
  leg('Schwedenplatz', 'Schwedenplatz', null), leg('Schwedenplatz', 'Stephansplatz', 'U1'), leg('Stephansplatz', 'Adresse B', null)
 ];
 const markup = journeyOverviewMarkup({...journey, legs}, format);
 assert.match(markup, /22 Min\./);
 assert.match(markup, /1 Umstieg · 26\.11\./);
 assert.doesNotMatch(markup, /08:58|09:20|<time/);
 assert.match(markup, /Einstieg.*Karlsplatz.*<b>U4<\/b>.*Umstieg.*Schwedenplatz.*<b>U1<\/b>.*Ausstieg.*Stephansplatz/s);
 assert.doesNotMatch(markup, /Direkt|zu Fuß|5 Min\.|Adresse [AB]/i);
});

test('a transfer between differently named stops and a through service remain distinguishable', () => {
 const legs = [
  leg('Start', 'Halt <A', 'S1'), leg('Halt <A', 'Halt B', null),
  leg('Halt B', 'Zwischenhalt', 'S2'), leg('Zwischenhalt', 'Ausstiegsstation', 'S3', {staySeated: true})
 ];
 const markup = journeyOverviewMarkup({...journey, legs}, format);
 assert.match(markup, /Umstieg<\/span><strong class="journey-schematic-stop">Halt &lt;A → Halt B/);
 assert.match(markup, /Im Fahrzeug bleiben.*Zwischenhalt.*<b>S3<\/b>/);
 assert.equal((markup.match(/class="journey-schematic-kind">Umstieg<\/span>/g) || []).length, 1);
 assert.match(markup, /1 Umstieg/);
});

test('walking-only and untimed saved routes show only their available information', () => {
 const walking = journeyOverviewMarkup({...journey, legs: [leg('A', 'B', null)]}, format);
 assert.match(walking, /22 Min\./);
 assert.match(walking, /Ohne Öffis/);
 assert.doesNotMatch(walking, /journey-schematic|Umstieg|zu Fuß|5 Min\./i);
 const direct = journeyOverviewMarkup({legs: [leg('A', 'B', null, {durationSeconds: 900, distanceMeters: 1400})]}, {...format, preview: true});
 assert.match(direct, /Fußweg.*15 Min\. · 1,4 km/s);
 assert.doesNotMatch(direct, /zum Einstieg|beim Umstieg|zum Ziel/);
 const saved = journeyOverviewMarkup({savedPath: true, legs: [leg('A', 'B', 'U3')]}, format);
 assert.match(saved, /Gespeicherter Weg.*A.*U3.*B/s);
 assert.doesNotMatch(saved, /<time|Min\.|Invalid Date/);
});

test('journey result cards reuse the overview schematic and both views show known directions', () => {
 const legs = [
  leg('Spittelau', 'Schottenring', 'U4', {towards: 'Hütteldorf'}),
  leg('Schottenring', 'Aspernstraße', 'U2', {towards: 'Aspernstraße'}),
 ];
 const overview = journeyOverviewMarkup({...journey, legs}, format);
 const preview = journeyOverviewMarkup({...journey, legs}, {...format, preview: true});
 for (const markup of [overview, preview]) {
  assert.match(markup, /Einstieg.*Spittelau.*U4.*Richtung Hütteldorf/s);
  assert.match(markup, /Umstieg.*Schottenring.*U2.*Richtung Aspernstraße.*Ausstieg/s);
 }
 assert.match(preview, /<span class="journey-schematic"><span class="journey-schematic-node" data-terminal="start">/);
 assert.doesNotMatch(preview, /<h2|<ol|Reiseübersicht|aria-label/);
});

test('standard cards place distances, walks and waits before their boarding points or after the final stop', () => {
 const at = minute => new Date(Date.UTC(2026, 11, 4, 8, minute)).toISOString();
 const timed = (from, to, route, start, end, towards) => leg(from, to, route, {
  startTime: at(start), endTime: at(end), towards
 });
 const legs = [
  {...timed('Adresse A', 'Spittelau', null, 0, 3), distanceMeters: 218},
  timed('Spittelau', 'Schottenring', 'U4', 5, 9, 'Hütteldorf'),
  {...timed('Schottenring', 'Schottenring', null, 9, 10),
   from: {name: 'Schottenring', platform: '2'}, to: {name: 'Schottenring', platform: '1'}, distanceMeters: 61},
  timed('Schottenring', 'Aspernstraße', 'U2', 13, 25, 'Aspernstraße'),
  {...timed('Aspernstraße', 'Adresse B', null, 25, 30), distanceMeters: 387}
 ];
 const preview = journeyOverviewMarkup({startTime: at(0), endTime: at(30), legs}, {...format, preview: true});
 assert.equal((preview.match(/class="journey-schematic-walk">/g)||[]).length,3);
 assert.doesNotMatch(preview,/journey-schematic-walk-points|Steig [12]/);
 const [approach, boarding, transfer, exit] = preview.split(/<span class="journey-schematic-node"[^>]*>/);
 assert.match(approach, /Fußweg zum Einstieg.*3 Min\. · 218 m.*Wartezeit · 2 Min\./s);
 assert.match(boarding, /Einstieg.*Spittelau.*<b>U4<\/b>.*4 Min\..*Richtung Hütteldorf/s);
 assert.match(boarding, /Fußweg beim Umstieg.*1 Min\. · 61 m.*Wartezeit · 3 Min\./s);
 assert.match(transfer, /Umstieg.*Schottenring.*<b>U2<\/b>.*12 Min\..*Richtung Aspernstraße/s);
 assert.match(exit, /Ausstieg.*Aspernstraße.*Fußweg zum Ziel.*5 Min\. · 387 m/s);
});

test('saved routes show their recorded walking and ride durations without scheduled times', () => {
 const legs = [
  leg('Adresse A','Karlsplatz',null,{durationSeconds:120,distanceMeters:150}),
  leg('Karlsplatz','Stephansplatz','U1',{durationSeconds:180,towards:'Leopoldau'}),
  leg('Stephansplatz','Adresse B',null,{durationSeconds:240})
 ];
 const preview = journeyOverviewMarkup({legs}, {...format,preview:true});
 assert.match(preview,/Fußweg zum Einstieg.*2 Min\. · 150 m.*Einstieg.*Karlsplatz.*U1.*3 Min\./s);
 assert.match(preview,/Ausstieg.*Stephansplatz.*Fußweg zum Ziel.*4 Min\./s);
 assert.doesNotMatch(preview,/Wartezeit|Invalid Date|<time|4 Min\. ·/);
});
