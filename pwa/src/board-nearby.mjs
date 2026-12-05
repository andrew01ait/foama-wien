import {haversineMeters} from './core.mjs?v=0.12.18';
import {favoriteDistanceText} from './favorite-state.mjs?v=0.17.4';
import {locationEnvironment, locationMessage} from './location.mjs?v=0.12.18';
import {escape} from './board-cards.mjs?v=0.17.4';

const kindNames = {local:'Stadtverkehr', rail:'Bahn', coach:'Fernbus'};
const validPoint = point => Number.isFinite(point?.lat) && Math.abs(point.lat) <= 90
 && Number.isFinite(point?.lon) && Math.abs(point.lon) <= 180;
const distanceOrder = new Intl.Collator('de-AT', {numeric:true});

function requestPosition(document) {
 const nav = globalThis.navigator;
 const {supported, secureContext, policyAllowed} = locationEnvironment(nav, document, document.defaultView);
 const error = phase => new Error(locationMessage({phase}).title);
 if (!secureContext) throw error('insecure');
 if (!supported) throw error('unsupported');
 if (policyAllowed === false) throw error('policy');
 return new Promise((resolve, reject) => nav.geolocation.getCurrentPosition(({coords}) => {
  const point = {lat:coords.latitude, lon:coords.longitude, accuracy:coords.accuracy};
  if (validPoint(point)) resolve(point);
  else reject(error('unavailable'));
 }, issue => reject(error({1:'denied', 2:'unavailable', 3:'timeout'}[issue.code] || 'error')),
 {maximumAge:60_000, timeout:10_000, enableHighAccuracy:true}));
}

export function createNearbyStationPicker({button, panel, getStations, onSelect, onOpen = () => {}, showKind = false}) {
 const document = button.ownerDocument;
 const status = panel.querySelector('[role="status"]');
 const list = panel.querySelector('ul');
 let opened = false, generation = 0, choices = [];

 function close() {
  generation++;
  if (!opened) return;
  opened = false;
  choices = [];
  list.innerHTML = '';
  status.textContent = '';
  panel.hidden = true;
  button.setAttribute('aria-expanded', 'false');
  onOpen(false);
 }

 button.addEventListener('click', async () => {
  if (opened) { close(); return; }
  if (button.disabled || document.hidden) return;
  opened = true;
  panel.hidden = false;
  button.setAttribute('aria-expanded', 'true');
  onOpen(true);
  status.textContent = 'Standort wird ermittelt …';
  const revision = ++generation;
  try {
   const position = await requestPosition(document);
   if (revision !== generation) return;
   if (document.hidden) { close(); return; }
   choices = getStations().filter(validPoint).map(stop => ({stop, distance:haversineMeters(position, stop)}))
    .sort((a, b) => a.distance - b.distance || distanceOrder.compare(a.stop.name, b.stop.name))
    .slice(0, 6);
   status.textContent = !choices.length ? 'Keine Station mit Standortdaten gefunden.'
    : position.accuracy > 150 ? 'Entfernungen ab ungefährem Standort.' : '';
   list.innerHTML = choices.map(({stop, distance}) => {
    const details = [showKind ? kindNames[stop.kind] : '', favoriteDistanceText(distance)].filter(Boolean).join(' · ');
    return `<li><button type="button" class="board-station-choice" data-nearby-id="${escape(stop.id)}">
     <span><strong>${escape(stop.name)}</strong><small>${escape(details)}</small></span></button></li>`;
   }).join('');
  } catch (error) {
   if (revision !== generation) return;
   if (document.hidden) { close(); return; }
   status.textContent = error.message + '. Manuell suchen ist weiterhin möglich.';
  }
 });
 list.addEventListener('click', event => {
  const id = event.target.closest('[data-nearby-id]')?.dataset.nearbyId;
  const match = choices.find(({stop}) => stop.id === id);
  if (!match) return;
  close();
  onSelect(match.stop);
 });

 return {close, setAvailable(available) {
  button.disabled = !available;
  if (!available) close();
 }};
}
