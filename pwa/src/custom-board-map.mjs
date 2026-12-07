import {haversineMeters, walkingMinutes} from './core.mjs?v=0.12.18';
import {coordinate} from './journey-geometry.mjs?v=0.12.18';
import {ensureJourneyMap} from './journey-map.mjs?v=0.13.5';
import {walkingRoutePoints} from './walking-map.mjs?v=0.13.6';
import {boardSymbol} from './board-identity.mjs?v=0.18.15';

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

export function walkingReferenceRings(speed) {
 return Number.isFinite(speed) && speed > 0 ? [5, 10].map(minutes => ({minutes, radius:speed*1000*minutes/60})) : [];
}

export function mountCustomBoardMap({holder, status, legend, origin, stops, walks, speed, showStation, onSelect}) {
 const document = holder.ownerDocument, mappedStops = stops.filter(coordinate);
 const markers = new Map();
 let leaflet, map, routeLayer, selected, disposed = false;
 const text = (tag, value) => {
  const element = document.createElement(tag);
  element.textContent = value;
  return element;
 };
 legend.hidden = true;
 status.textContent = mappedStops.length ? 'Karte wird geladen …' : 'Für diese Tafel sind gerade keine Stationspositionen verfügbar.';

 function updateMarker({stop, marker, hint}, route, active) {
  hint.hidden = !active || !origin;
  hint.textContent = walkingHint(origin, stop, speed, route?.distance);
  const point = marker.getElement();
  const distance = !hint.hidden && hint.textContent;
  point?.classList.toggle('custom-board-station-pin-selected', active);
  point?.setAttribute('aria-pressed', String(active));
  point?.setAttribute('aria-label', [stop.name, distance].filter(Boolean).join(' · '));
  marker.unbindTooltip();
  const label = distance ? walkingHint(origin, stop, speed, route?.distance, {compact:true}) : stop.name;
  marker.bindTooltip(text('span', label), {permanent:Boolean(distance), direction:'top', offset:[0,-18]});
 }
 function updateWalk(id) {
  if (disposed || id !== selected || !markers.has(id)) return;
  const route = walks.get(id);
  updateMarker(markers.get(id), route, true);
  routeLayer.clearLayers();
  const points = walkingRoutePoints(route);
  if (points.length) leaflet.polyline(points, {className:'custom-board-selected-walk', color:'#087d69', weight:4, opacity:.92, interactive:false}).addTo(routeLayer);
 }

 if (mappedStops.length || origin) void ensureJourneyMap().then(L => {
  if (disposed) return;
  leaflet = L;
  const start = origin || mappedStops[0];
  map = L.map(holder, {scrollWheelZoom:false, locateInManualMode:true, zoomSnap:.5}).setView([start.lat, start.lon], 15);
  status.textContent = !mappedStops.length ? 'Für diese Tafel sind gerade keine Stationspositionen verfügbar.'
   : mappedStops.length < stops.length ? 'Für einige Stationen fehlen Kartenpunkte.' : '';
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
   maxZoom: 19, referrerPolicy: 'strict-origin-when-cross-origin',
   attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap-Mitwirkende</a>',
  }).addTo(map).on('tileerror', () => { if (!disposed) status.textContent = 'Kartenhintergrund gerade nicht verfügbar.'; });
  const ringLayer = L.layerGroup().addTo(map);
  routeLayer = L.layerGroup().addTo(map);
  const overview = mappedStops.map(stop => [stop.lat, stop.lon]);
  const rings = origin ? walkingReferenceRings(speed) : [];
  if (origin) {
   overview.push([origin.lat, origin.lon]);
   for (const {minutes, radius} of rings.slice().reverse()) {
    const circle = L.circle([origin.lat,origin.lon], {radius, className:'custom-board-walk-ring', color:'#087d69',
     dashArray:minutes === 10 ? '6 5' : undefined, fillOpacity:.035, weight:2, interactive:false}).addTo(ringLayer);
    const bounds = circle.getBounds();
    overview.push(bounds.getSouthWest(), bounds.getNorthEast());
    L.tooltip({permanent:true, direction:'bottom', className:'custom-board-ring-label'})
     .setLatLng([bounds.getNorth(),origin.lon]).setContent(minutes+' Min.').addTo(ringLayer);
   }
   const icon = L.divIcon({className: 'custom-board-base-pin', html: '', iconSize: [16,16], iconAnchor: [8,8]});
   L.marker([origin.lat, origin.lon], {icon, title: origin.name, alt: 'Startpunkt '+origin.name}).addTo(map)
    .bindTooltip(text('span', origin.name), {permanent: true, direction: 'bottom', offset: [0,9]});
  }
  legend.hidden = rings.length === 0;
  const reset = text('button', 'Übersicht');
  reset.className = 'small-btn custom-board-map-reset';
  reset.type = 'button';
  reset.hidden = true;
  const control = L.control({position:'topright'});
  control.onAdd = () => { L.DomEvent.disableClickPropagation(reset); return reset; };
  control.addTo(map);

  function fit(points) {
   const labelPadding = Math.min(92, Math.round(holder.clientWidth * .23));
   map.fitBounds(points, {padding:[labelPadding,40], maxZoom:17, animate:false});
  }
  function select(id) {
   if (id === selected) return;
   if (markers.has(selected)) updateMarker(markers.get(selected), null, false);
   selected = id;
   const record = markers.get(id);
   reset.hidden = !record;
   legend.hidden = Boolean(record) || !rings.length;
   if (record) {
    map.removeLayer(ringLayer);
    updateWalk(id);
    if (origin) fit([[origin.lat,origin.lon], [record.stop.lat,record.stop.lon]]);
   } else {
    routeLayer.clearLayers();
    ringLayer.addTo(map);
    fit(overview);
   }
   onSelect(id);
  }
  map.on('click', () => { if (selected) select(null); });
  reset.addEventListener('click', () => {
   map.closePopup();
   select(null);
   holder.focus({preventScroll:true});
  });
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
   const marker = L.marker([stop.lat, stop.lon], {icon, title: stop.name, alt: stop.name}).addTo(map);
   marker.on('click', () => select(stop.id)).bindPopup(popup);
   const record = {stop, marker, hint};
   markers.set(stop.id, record);
   updateMarker(record, null, false);
  }
  map.invalidateSize();
  fit(overview);
 }).catch(() => {
  if (disposed) return;
  map?.remove();
  map = null;
  legend.hidden = true;
  status.textContent = 'Karte gerade nicht verfügbar. Die Abfahrten bleiben sichtbar.';
 });

 return {updateWalk, destroy() {
  disposed = true;
  map?.remove();
  legend.hidden = true;
  status.textContent = '';
 }};
}
