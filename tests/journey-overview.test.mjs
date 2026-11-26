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
 assert.match(markup, /Umstieg<\/small><strong>Halt &lt;A → Halt B/);
 assert.match(markup, /Im Fahrzeug bleiben.*Zwischenhalt.*<b>S3<\/b>/);
 assert.equal((markup.match(/<small>Umstieg<\/small>/g) || []).length, 1);
 assert.match(markup, /1 Umstieg/);
});

test('walking-only and untimed saved routes show only their available information', () => {
 const walking = journeyOverviewMarkup({...journey, legs: [leg('A', 'B', null)]}, format);
 assert.match(walking, /22 Min\./);
 assert.match(walking, /Ohne Öffis/);
 assert.doesNotMatch(walking, /journey-schematic|Umstieg|zu Fuß|5 Min\./i);
 const saved = journeyOverviewMarkup({savedPath: true, legs: [leg('A', 'B', 'U3')]}, format);
 assert.match(saved, /Gespeicherter Weg.*A.*U3.*B/s);
 assert.doesNotMatch(saved, /<time|Min\.|Invalid Date/);
});
