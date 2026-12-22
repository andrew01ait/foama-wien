import {favoriteKey} from './core.mjs?v=0.12.18';
import {favoriteStopLabel} from './favorite-transit.mjs?v=0.18.25';
import {escape} from './board-cards.mjs?v=0.18.25';
import {searchStations} from './station-search.mjs?v=0.18.25';

const previewCount = 6;

export function openStationFavoritePicker({dialog, root, stops, nearby = [], initialStop = null, getSources = stop => [stop],
 getFavorites, onSave, loadConnections, routeBadge}) {
 let selected, source, connections = [], request;
 function toFavorite(connection) {
  const stop = connection ? source : selected;
  return {stopId:stop.id, stopName:stop.name, route:connection?.route || '', towards:connection?.towards || '',
   ...(stop.city ? {city:stop.city} : {}), ...(connection?.mode ? {mode:connection.mode} : {})};
 }
 const isSaved = connection => getFavorites().some(saved => favoriteKey(saved) === favoriteKey(toFavorite(connection)));
 root.innerHTML = `<div class="station-picker">
  <label for="favoriteSearch">Haltestelle oder Bahnhof suchen</label>
  <input id="favoriteSearch" type="search" placeholder="z. B. Siemensstraße oder Erdberg" autocomplete="off">
  <div id="favoriteSearchResults" class="station-results"></div>
  <section id="favoriteSelection" hidden>
   <h3 id="favoriteSelectedName"></h3>
   <button id="saveWholeStation" class="primary-btn" type="button">☆ Ganze Station speichern</button>
   <p id="favoriteIncludedSources" class="fineprint"></p>
   <h4>Einzelne Verbindung speichern</h4>
   <div id="favoriteSources" class="favorite-sort" role="group" aria-label="Abfahrtsart auswählen" hidden></div>
   <p id="favoriteConnectionStatus" class="fineprint" role="status"></p>
   <div id="favoriteConnections" class="connection-options"></div>
   <details id="favoriteMore" class="manual-connection" hidden>
    <summary id="favoriteMoreLabel">Weitere Verbindungen</summary><div id="favoriteMoreConnections" class="connection-options"></div>
   </details>
   <button id="reloadFavoriteConnections" class="outline-btn" type="button">Linien &amp; Richtungen laden</button>
   <details id="favoriteManual" class="manual-connection">
    <summary>Andere Linie oder Richtung eingeben</summary>
    <p class="fineprint">Du kannst eine Verbindung speichern, die gerade in der Liste fehlt. Gib die Linie an. Wenn du das Ziel leer lässt, siehst du alle Richtungen.</p>
    <label id="favoriteRouteLabel" for="favoriteRoute">Linie</label>
    <input id="favoriteRoute" maxlength="30" autocomplete="off">
    <label for="favoriteTowards">Ziel (optional)</label>
    <input id="favoriteTowards" maxlength="90" autocomplete="off">
    <button id="saveManualConnection" type="button" class="outline-btn">Diese Verbindung speichern</button>
   </details>
  </section>
  <p id="favoritePickerFeedback" class="fineprint" role="status"></p>
 </div>`;
 const $ = id => root.querySelector('#' + id);

 function renderSearch() {
  const query = $('favoriteSearch').value.trim();
  const matches = query ? searchStations(stops, query) : nearby.slice(0,8);
  $('favoriteSearchResults').innerHTML = matches.map(stop => `<button type="button" class="station-result" data-select-station="${escape(stop.id)}">
   <strong>${escape(stop.name)}</strong><span>${getSources(stop).map(favoriteStopLabel).join(' · ')}</span></button>`).join('') ||
   `<p class="fineprint">${query ? 'Keine passende Station gefunden.' : 'Suche nach einer Haltestelle, einem Bahnhof oder einem Fernbushalt.'}</p>`;
 }

 function renderConnections() {
  const saved = isSaved(null);
  $('saveWholeStation').textContent = saved ? '✓ Station gespeichert' : '☆ Ganze Station speichern';
  $('saveWholeStation').disabled = saved;
  const buttons = connections.map((connection,index) => {
   const exists = isSaved(connection);
   return `<button type="button" class="connection-option" data-save-connection="${index}"${exists?' disabled':''}>
    ${routeBadge(connection.route,connection.mode)}<span>→ ${escape(connection.towards)}</span><b>${exists?'✓':'☆'}</b></button>`;
  });
  $('favoriteConnections').innerHTML = buttons.slice(0,previewCount).join('');
  $('favoriteMore').hidden = buttons.length <= previewCount;
  $('favoriteMoreLabel').textContent = 'Weitere Verbindungen (' + Math.max(0, buttons.length-previewCount) + ')';
  $('favoriteMoreConnections').innerHTML = buttons.slice(previewCount).join('');
 }

 async function load() {
  request?.abort();
  const current = request = new AbortController();
  const reload = $('reloadFavoriteConnections'), status = $('favoriteConnectionStatus');
  reload.disabled = true;
  status.textContent = 'Verbindungen werden geladen …';
  try {
   const result = await loadConnections(source, {signal:current.signal});
   if (current.signal.aborted) return;
   connections = result.connections || [];
   renderConnections();
   status.textContent = result.notice || (connections.length ? 'Wähle eine Linie und ihr Ziel.' : 'Derzeit sind keine Verbindungen in der Liste verfügbar.');
  } catch {
   if (!current.signal.aborted) status.textContent = 'Verbindungen konnten gerade nicht geladen werden.';
  } finally {
   if (!current.signal.aborted) reload.disabled = false;
  }
 }

 function chooseSource(stop) {
  source = stop;
  connections = [];
  for (const button of $('favoriteSources').querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.favoriteSource === source.id));
  $('favoriteRoute').value = $('favoriteTowards').value = '';
  $('favoriteMore').open = $('favoriteManual').open = false;
  $('favoritePickerFeedback').textContent = '';
  const rail = favoriteStopLabel(source) === 'Bahn';
  $('favoriteRouteLabel').textContent = rail ? 'Linie oder Zugnummer' : 'Linie';
  $('favoriteRoute').placeholder = rail ? 'z. B. S1' : '';
  $('favoriteTowards').placeholder = '';
  renderConnections();
  void load();
 }

 function choose(stop) {
  selected = stop;
  $('favoriteSelection').hidden = false;
  $('favoriteSearch').value = stop.name;
  $('favoriteSearchResults').replaceChildren();
  $('favoriteSelectedName').textContent = stop.name;
  const sources = getSources(stop);
  const labels = sources.map(favoriteStopLabel);
  $('favoriteIncludedSources').textContent = labels.length > 1 ? labels.join(' und ') + ' gemeinsam speichern' : labels[0];
  $('favoriteSources').hidden = sources.length < 2;
  $('favoriteSources').innerHTML = sources.length < 2 ? '' : sources.map(item =>
   `<button type="button" data-favorite-source="${escape(item.id)}" aria-pressed="false">${favoriteStopLabel(item)}</button>`).join('');
  chooseSource(sources[0]);
 }

 function save(connection,trustedAction) {
  if (!selected || isSaved(connection)) return;
  onSave(toFavorite(connection),trustedAction);
  renderConnections();
  $('favoritePickerFeedback').textContent = connection ? 'Verbindung gespeichert.' : 'Station gespeichert.';
 }

 root.oninput = event => {
  if (event.target.id !== 'favoriteSearch') return;
  request?.abort();
  selected = source = null;
  connections = [];
  $('favoriteSelection').hidden = true;
  $('favoritePickerFeedback').textContent = '';
  renderSearch();
 };
 root.onclick = event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.selectStation) {
   const stop = stops.find(item => item.id === button.dataset.selectStation);
   if (stop) choose(stop);
   return;
  }
  if (button.dataset.favoriteSource && selected) {
   const stop = getSources(selected).find(item => item.id === button.dataset.favoriteSource);
   if (stop && stop.id !== source.id) chooseSource(stop);
   return;
  }
  if (button.dataset.saveConnection !== undefined) {
   const connection = connections[Number(button.dataset.saveConnection)];
   if (connection) save(connection,event.isTrusted);
  } else if (button.id === 'saveWholeStation') save(null,event.isTrusted);
  else if (button.id === 'reloadFavoriteConnections' && source) void load();
  else if (button.id === 'saveManualConnection') {
   const route = $('favoriteRoute').value.trim(), towards = $('favoriteTowards').value.trim();
   if (route) save({route,towards},event.isTrusted);
   else $('favoritePickerFeedback').textContent = 'Bitte gib die Linie an.';
  }
 };
 dialog.addEventListener('close', () => request?.abort(), {once:true});
 renderSearch();
 dialog.showModal();
 if (initialStop) choose(initialStop);
 else $('favoriteSearch').focus();
}
