import {DEFAULTS,walkingMinutes,withinRadius} from './core.mjs?v=0.12.18';
import {coordinate} from './journey-geometry.mjs?v=0.12.18';
import {googleMapsWalk,openStreetMapWalk} from './map-links.mjs?v=0.12.18';
import {createWalkingMap,loadWalkingRoute} from './walking-map.mjs?v=0.12.18';

const KINDS = {
 wc: {setting:'publicToilets', label:'Öffentliche WCs', singular:'Öffentliches WC', short:'WC'},
 water: {setting:'drinkingWater', label:'Trinkwasserspender', singular:'Trinkwasserspender', short:'Trinkwasser'}
};
let catalogueRequest;

export function publicPlaceKinds(settings) {
 return Object.keys(KINDS).filter(kind => settings[KINDS[kind].setting] === true);
}

export function publicPlaceLabel(kinds) {
 return kinds.map(kind => KINDS[kind].short).join(' & ');
}

async function loadPublicPlaces() {
 if (!catalogueRequest) catalogueRequest = (async () => {
  const response = await fetch('./data/public-places.json?v=0.12.18', {credentials:'omit', signal:AbortSignal.timeout(8000)});
  if (!response.ok) throw Error('Standortdaten fehlen.');
  const data = await response.json();
  if (data?.format !== 1 || !Array.isArray(data.sources) || !Array.isArray(data.places)) throw Error('Ungültige Standortdaten.');
  return data;
 })().catch(error => { catalogueRequest = null; throw error; });
 return catalogueRequest;
}

export function publicPlacesNear(places, kinds, origin, radius, limit, includes = () => true) {
 return kinds.flatMap(kind => withinRadius(places.filter(place => place.kind === kind && includes(place)), origin, radius).slice(0,limit));
}

function element(tag, className, text) {
 const node = document.createElement(tag);
 if (className) node.className = className;
 if (text) node.textContent = text;
 return node;
}

function externalLink(label, href, className) {
 const anchor = element('a',className,label);
 anchor.href = href;
 anchor.target = '_blank';
 anchor.rel = 'noopener noreferrer';
 return anchor;
}

function placeIcon(kind) {
 const icon = element('span','public-place-icon '+kind,kind === 'wc' ? 'WC' : '');
 icon.setAttribute('aria-hidden','true');
 return icon;
}

function placeCard(place,catalogue,onWalk) {
 const article = element('article','public-place-card');
 const heading = element('strong','public-place-name');
 heading.append(placeIcon(place.kind),element('span','',place.name || KINDS[place.kind].singular));
 article.append(heading);
 if (Number.isFinite(place.airMeters)) article.append(element('small','public-place-meta',Math.round(place.airMeters)+' m Luftlinie'));
 const source = catalogue.sources[place.source];
 if (place.address) article.append(element('p','',place.address));
 if (place.hours) article.append(element('p','',(place.kind === 'wc' ? 'Öffnungszeiten · ' : 'Betriebszeit · ')+place.hours));
 if (place.note) article.append(element('p','',place.note));
 const access = [place.accessible && 'Barrierefrei laut Quelle',place.eurokey && 'Eurokey'].filter(Boolean);
 if (access.length) article.append(element('p','',access.join(' · ')));
 const actions = element('div','public-place-actions');
 const walk = element('button','small-btn','Fußweg anzeigen');
 walk.type = 'button';
 walk.setAttribute('aria-describedby','publicPlaceRoutingNote');
 walk.addEventListener('click',onWalk);
 actions.append(walk);
 if (source) actions.append(externalLink(source.label,source.url,'public-place-meta'));
 article.append(actions);
 return article;
}

let placeDialog;
function publicPlacesDialog() {
 if (placeDialog) return placeDialog;
 const dialog = element('dialog','public-places-dialog');
 dialog.setAttribute('aria-labelledby','publicPlacesTitle');
 const header = element('div','dialog-title');
 const title = element('h2');
 title.id = 'publicPlacesTitle';
 title.tabIndex = -1;
 const close = element('button','icon-btn','×');
 close.type = 'button';
 close.setAttribute('aria-label','Schließen');
 close.addEventListener('click',() => dialog.close());
 header.append(title,close);
 const body = element('div','public-places-content');
 const back = element('button','small-btn public-place-back','Zurück');
 back.type = 'button';
 back.hidden = true;
 dialog.append(header,back,body);
 document.body.append(dialog);
 let revision = 0;
 let walkingMap,returnTo;
 function disposeWalkingMap() {
  walkingMap?.dispose();
  walkingMap = null;
 }
 const show = (label,onBack = null) => {
  disposeWalkingMap();
  title.textContent = label;
  returnTo = onBack;
  back.hidden = !returnTo;
  body.replaceChildren();
  dialog.scrollTop = 0;
  if (dialog.open) title.focus({preventScroll:true});
  else dialog.showModal();
  return ++revision;
 };
 back.addEventListener('click',() => returnTo?.());
 dialog.addEventListener('close',() => {
  if (dialog.open) return;
  revision++;
  returnTo = null;
  disposeWalkingMap();
 });
 function addRoutingNote() {
  const note=element('p','public-place-meta','Beim Anzeigen des Fußwegs gehen Start und Ziel an den OpenStreetMap-Routingdienst.');
  note.id='publicPlaceRoutingNote';
  body.append(note);
 }
 function showRoute(place,{settings,loadMap,getStart},onBack) {
  const token = show('Fußweg',onBack);
  const start = getStart?.(), from = coordinate(start);
  const destination = {...place,name:place.name || KINDS[place.kind].singular};
  const heading = element('strong','public-place-name');
  heading.append(placeIcon(place.kind),element('span','',destination.name));
  const info = element('div','public-place-route-info');
  info.append(heading);
  if (from) info.append(element('p','public-place-meta','Start: '+start.name));
  const status = element('p','public-place-route-status',from ? 'Fußweg wird geladen …' : 'Für einen Fußweg fehlt eine Startposition.');
  status.setAttribute('role','status');
  info.append(status);
  const holder = element('div','map-frame public-place-route-map');
  holder.setAttribute('role','region');
  holder.setAttribute('aria-label','Fußwegkarte');
  const tileStatus = element('p','public-place-meta');
  tileStatus.hidden = true;
  const fallback = element('details','public-place-external');
  const links = element('div','public-place-actions');
  links.append(externalLink('OpenStreetMap öffnen',openStreetMapWalk(place,from),'small-btn'),
   externalLink('Google Maps öffnen',googleMapsWalk(place,start?.manual?from:null),'small-btn'));
  fallback.append(element('summary','','Externe Karten'),links);
  body.append(info,holder,tileStatus,fallback);
  walkingMap = createWalkingMap({holder,stop:destination,from,manual:start?.manual,loadMap,label:'Karte',locateWithManualStart:true,
   targetIcon:L=>L.divIcon({className:'public-place-marker',html:placeIcon(place.kind).outerHTML,iconSize:[44,44],iconAnchor:[22,22]}),
   loadRoute:signal=>loadWalkingRoute(from,place,{base:settings.routingBase || DEFAULTS.routingBase,signal}),
   isCurrent:()=>dialog.open && token===revision,
   onStatus(text,reason) {
    status.textContent=text;
    if (reason!=='loading') fallback.open=true;
    if (reason==='map-unavailable') holder.hidden=true;
   },
   onTileError(text) {
    tileStatus.textContent=text;
    tileStatus.hidden=false;
    fallback.open=true;
   },
   onRoute(route) {
    const meters=route.distance;
    status.textContent=Number.isFinite(meters)&&meters>=0
     ? Math.round(meters)+' m Fußweg · ca. '+Math.ceil(walkingMinutes(meters,settings.speed || DEFAULTS.speed))+' Min.'
     : 'Fußweg auf der Karte';
   }
  });
 }
 placeDialog = {
  showPlace(place,catalogue,context) {
   show(KINDS[place.kind].singular);
   const notice = catalogue.sources[place.source]?.notice;
   if (notice) body.append(element('p','public-place-meta',notice));
   body.append(placeCard(place,catalogue,() => showRoute(place,context,() => placeDialog.showPlace(place,catalogue,context))));
   addRoutingNote();
  },
  async showNearby(position,context) {
   const {settings}=context,kinds=publicPlaceKinds(settings),radius=settings.radius;
   const token = show(publicPlaceLabel(kinds)+' in der Nähe');
   const status = element('p','public-place-meta','Standorte werden geladen …');
   status.setAttribute('role','status');
   body.append(status);
   const current = () => dialog.open && token === revision;
   try {
    const catalogue = await loadPublicPlaces();
    if (!current()) return;
    const places = publicPlacesNear(catalogue.places,kinds,position,radius,3);
    status.textContent = places.length ? 'Suchradius '+radius+' m' : 'Im Suchradius von '+radius+' m sind keine passenden Standorte verzeichnet.';
    if (!places.length) return;
    for (const kind of kinds) {
     const entries = places.filter(place => place.kind === kind);
     const section = element('section','public-place-section');
     section.append(element('h3','',KINDS[kind].label));
     if (!entries.length) section.append(element('p','public-place-meta','Keine Standorte im Suchradius verzeichnet.'));
     const notes = new Set(entries.map(place => catalogue.sources[place.source]?.notice).filter(Boolean));
     for (const notice of notes) section.append(element('p','public-place-meta',notice));
     for (const place of entries) section.append(placeCard(place,catalogue,() => showRoute(place,context,() => placeDialog.showNearby(position,context))));
     body.append(section);
    }
    addRoutingNote();
   } catch {
    if (current()) status.textContent = 'Standorte gerade nicht verfügbar. Bitte versuche es erneut.';
   }
  }
 };
 return placeDialog;
}

export function showNearbyPublicPlaces(position,context) {
 return publicPlacesDialog().showNearby(position,context);
}

export function mountPublicPlaceMarkers(L,map,{settings,getCenter,getStart,active = () => !document.hidden}) {
 const kinds = publicPlaceKinds(settings);
 if (!kinds.length) return;
 const layer = L.layerGroup().addTo(map);
 const icons = Object.fromEntries(kinds.map(kind => [kind,L.divIcon({className:'public-place-marker',
  html:placeIcon(kind).outerHTML, iconSize:[44,44], iconAnchor:[22,22]})]));
 let catalogue, shown = '', removed = false;
 const attribution = '<a href="./licenses.html#public-places" aria-label="Quellen für WC und Trinkwasser">WC/Trinkwasser</a>';
 function render() {
  if (!catalogue || removed || !active()) return;
  const center = map.getCenter().wrap(), bounds = map.getBounds();
  const origin = getCenter?.() || {lat:center.lat,lon:center.lng};
  const places = publicPlacesNear(catalogue.places,kinds,origin,settings.radius ?? DEFAULTS.radius,6,
   place => bounds.contains([place.lat,place.lon]));
  const signature = places.map(place => place.id).sort().join('|');
  if (signature === shown) return;
  if (!shown) map.attributionControl?.addAttribution(attribution);
  if (!signature) map.attributionControl?.removeAttribution(attribution);
  shown = signature;
  layer.clearLayers();
  for (const place of places) {
   const title = KINDS[place.kind].singular+(place.name ? ' · '+place.name : '');
   const marker = L.marker([place.lat,place.lon],{icon:icons[place.kind],title,keyboard:true,
    autoPanOnFocus:false,bubblingMouseEvents:false,zIndexOffset:-150}).addTo(layer);
   const target = marker.getElement();
   const open = () => publicPlacesDialog().showPlace(place,catalogue,{settings,loadMap:async()=>L,getStart});
   target?.setAttribute('aria-label',title);
   target?.setAttribute('aria-haspopup','dialog');
   target?.addEventListener('keydown',event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) open();
   });
   marker.on('click',open);
  }
 }
 map.on('moveend',render);
 document.addEventListener('visibilitychange',render);
 map.once('unload',() => {
  removed = true;
  map.off('moveend',render);
  document.removeEventListener('visibilitychange',render);
 });
 void loadPublicPlaces().then(data => { catalogue = data; render(); }).catch(() => {});
 return render;
}
