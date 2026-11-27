import {haversineMeters, walkingMinutes} from './core.mjs?v=0.12.18';
import {coordinate} from './journey-geometry.mjs?v=0.12.18';
import {ensureJourneyMap} from './journey-map.mjs?v=0.13.5';
import {walkingRoutePoints} from './walking-map.mjs?v=0.13.6';
import {boardSymbol} from './board-identity.mjs?v=0.13.4';

const kilometers = new Intl.NumberFormat('de-AT', {maximumFractionDigits: 1});

export function walkingHint(origin, stop, speed, walked, {compact = false} = {}) {
 if (!origin || !coordinate(stop)) return '';
 const meters = walked ?? haversineMeters(origin, stop);
 const length = meters >= 1000 ? kilometers.format(meters/1000)+' km' : Math.round(meters)+' m';
 if (walked == null) return length+' Luftlinie';
 const minutes = walkingMinutes(meters, speed);
 if (minutes == null) return length;
 return 'ca. '+Math.ceil(minutes)+' Min.'+(compact ? '' : ' zu Fuß')+' · '+length;
}

export function mountCustomBoardMap({holder, status, origin, stops, walks, speed, showStation}) {
 const document = holder.ownerDocument, mappedStops = stops.filter(coordinate);
 const markers = new Map(), paths = new Map();
 let leaflet, map, disposed = false;
 const text = (tag, value) => {
  const element = document.createElement(tag);
  element.textContent = value;
  return element;
 };
 status.textContent = mappedStops.length ? 'Karte wird geladen …' : 'Für diese Tafel sind gerade keine Stationspositionen verfügbar.';

 function updateWalk(id) {
  const record = markers.get(id);
  if (!record || disposed) return;
  const {stop, marker, hint} = record;
  const route = walks.get(id);
  hint.textContent = walkingHint(origin, stop, speed, route?.distance);
  const point = marker.getElement();
  point?.setAttribute('aria-label', [stop.name, hint.textContent].filter(Boolean).join(' · '));
  if (hint.textContent) {
   const label = text('span', walkingHint(origin, stop, speed, route?.distance, {compact:true}));
   if (marker.getTooltip()) marker.setTooltipContent(label);
   else marker.bindTooltip(label, {permanent: true, direction: 'top', offset: [0,-18]});
  } else marker.bindTooltip(text('span', stop.name), {direction: 'top', offset: [0,-18]});
  const points = walkingRoutePoints(route);
  if (points.length && !paths.has(id)) paths.set(id, leaflet.polyline(points, {color: '#087d69', weight: 4, opacity: .92}).addTo(map));
 }

 if (mappedStops.length || origin) void ensureJourneyMap().then(L => {
  if (disposed) return;
  leaflet = L;
  const start = origin || mappedStops[0];
  map = L.map(holder, {scrollWheelZoom: false, showCurrentPosition: false, zoomSnap: .5}).setView([start.lat, start.lon], 15);
  status.textContent = !mappedStops.length ? 'Für diese Tafel sind gerade keine Stationspositionen verfügbar.'
   : mappedStops.length < stops.length ? 'Für einige Stationen fehlen Kartenpunkte.' : '';
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
   maxZoom: 19, referrerPolicy: 'strict-origin-when-cross-origin',
   attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap-Mitwirkende</a>',
  }).addTo(map).on('tileerror', () => { if (!disposed) status.textContent = 'Kartenhintergrund gerade nicht verfügbar.'; });
  if (origin) {
   const icon = L.divIcon({className: 'custom-board-base-pin', html: '', iconSize: [16,16], iconAnchor: [8,8]});
   L.marker([origin.lat, origin.lon], {icon, title: origin.name, alt: 'Startpunkt '+origin.name}).addTo(map)
    .bindTooltip(text('span', origin.name), {permanent: true, direction: 'bottom', offset: [0,9]});
  }
  for (const stop of mappedStops) {
   const mode = stop.kind === 'local' && stop.modes?.length === 1 ? stop.modes[0] : stop.kind;
   const icon = L.divIcon({className: 'custom-board-station-pin', html: boardSymbol(mode),
    iconSize: [28,28], iconAnchor: [14,14]});
   const popup = document.createElement('div'), hint = text('p', '');
   popup.className = 'journey-map-popup';
   const button = text('button', 'Zu den Abfahrten');
   button.type = 'button';
   button.className = 'small-btn';
   button.addEventListener('click', () => { map.closePopup(); showStation(stop.id); });
   popup.append(text('strong', stop.name), hint, button);
   const marker = L.marker([stop.lat, stop.lon], {icon, title: stop.name, alt: stop.name}).addTo(map).bindPopup(popup);
   markers.set(stop.id, {stop, marker, hint});
   updateWalk(stop.id);
  }
  const points = (origin ? [origin, ...mappedStops] : mappedStops).map(stop => [stop.lat, stop.lon]);
  map.invalidateSize();
  const labelPadding = Math.min(92, Math.round(holder.clientWidth * .23));
  map.fitBounds(points, {padding: [labelPadding,40], maxZoom: 17, animate: false});
 }).catch(() => {
  if (disposed) return;
  map?.remove();
  map = null;
  status.textContent = 'Karte gerade nicht verfügbar. Die Abfahrten bleiben sichtbar.';
 });

 return {updateWalk, destroy() {
  disposed = true;
  map?.remove();
  status.textContent = '';
 }};
}
