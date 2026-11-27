import {CITY_PROFILES} from './city-profiles.mjs?v=0.13.0';
import {uniqueJourneyPlaces} from './journey-planning.mjs?v=0.13.0';
import {createJourneyClient} from './journey-client.mjs?v=0.13.0';
import {createJourneyMap} from './journey-map.mjs?v=0.12.18';
import {boardFilters, matchesBoardFilters} from './board-filters.mjs?v=0.13.3';
import {escape, option} from './board-cards.mjs?v=0.13.1';
import {boardPoint, MAX_STATIONS, sanitizeCustomBoard} from './custom-board-model.mjs?v=0.13.3';
import {addFilterSummary, loadIntercityCatalogue} from './intercity-board.mjs?v=0.13.3';

export function createCustomBoardEditor({document, getCity, loadUrban, onSave, onDelete}) {
 const $ = id => document.getElementById(id);
 const dialog = $('boardEditor'), mapDialog = $('boardOriginMap');
 const name = $('boardName'), kind = $('boardStationKind'), city = $('boardStationCity');
 const station = $('boardStationChoice'), search = $('boardStationSearch'), line = $('boardEntryLine'), directions = $('boardEntryDirections');
 const client = createJourneyClient({timeoutMs: 12_000});
 const feedback = $('boardEditorStatus'), addressStatus = $('boardAddressStatus');
 let draft, editing, stationIndex, stations = [], matches = [], revision = 0, map, mapRevision = 0;
 city.innerHTML = Object.values(CITY_PROFILES).map(profile => option(profile.name, profile.id)).join('');

 function showOrigin(point) {
  draft.origin = boardPoint(point);
  $('boardOriginName').textContent = draft.origin?.name || '';
  $('boardRemoveOrigin').hidden = !draft.origin;
 }

 function showEntries() {
  $('boardEditorStations').innerHTML = draft.stations.map((entry, index) =>
   `<li><div><strong>${escape(entry.name)}</strong><small>${escape(addFilterSummary(entry) || 'Alle Abfahrten')}</small></div>
   <button class="small-btn" type="button" data-edit-station="${index}" aria-label="${escape(entry.name+' bearbeiten')}">Bearbeiten</button>
   <button class="small-btn" type="button" data-remove-station="${index}" aria-label="${escape(entry.name+' entfernen')}">Entfernen</button></li>`).join('');
  $('boardAddStation').textContent = stationIndex == null ? 'Zur Tafel hinzufügen' : 'Eintrag übernehmen';
  $('boardAddStation').disabled = !station.value || stationIndex == null && draft.stations.length >= MAX_STATIONS;
  $('boardEditStationCancel').hidden = stationIndex == null;
 }
 function displayOptions(preferred) {
  const before = preferred || station.value;
  const words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const results = stations.filter(stop => {
   const name = stop.name.toLowerCase();
   return words.every(word => name.includes(word) || stop.lines?.some(known => matchesBoardFilters(known, {line:word, destinations:[]})));
  });
  const current = results.find(item => item.id === before);
  const visible = results.slice(0, 40);
  if (current && !visible.includes(current)) visible.unshift(current);
  station.innerHTML = option('Station wählen', '') + visible.map(item => option(item.name, item.id)).join('');
  station.disabled = !visible.length;
  if (current) station.value = current.id;
  $('boardStationStatus').textContent = results.length > 40 ? 'Suche nach Name oder Linie, um die Liste einzugrenzen.' : results.length ? '' : 'Keine passenden Stationen gefunden.';
  showEntries();
 }
 async function loadStations(preferred) {
  const current = ++revision, mode = kind.value, selectedCity = city.value;
  stations = [];
  station.innerHTML = option('Stationen werden geladen …', '');
  station.disabled = true;
  $('boardStationStatus').textContent = '';
  showEntries();
  try {
   const catalogue = mode === 'local' ? await loadUrban(selectedCity) : await loadIntercityCatalogue();
   if (current !== revision || !dialog.open) return;
   stations = catalogue.filter(item => mode === 'local' ? item.provider !== 'rail' : item.kind === mode && item.city === selectedCity);
   displayOptions(preferred);
  } catch {
   if (current !== revision || !dialog.open) return;
   station.innerHTML = option('Station wählen', '');
   $('boardStationStatus').textContent = 'Stationsliste konnte nicht geladen werden.';
  }
 }
 function resetStation() {
  stationIndex = null;
  search.value = line.value = directions.value = station.value = '';
 }
 function open(board) {
  editing = board;
  draft = board ? structuredClone(board) : {id: crypto.randomUUID(), name: '', stations: [], origin: null};
  name.value = draft.name;
  resetStation();
  kind.value = 'local';
  city.value = draft.stations[0]?.city || getCity();
  feedback.textContent = '';
  addressStatus.textContent = '';
  $('boardOriginDetails').open = Boolean(draft.origin);
  $('boardAddress').value = '';
  $('boardAddressMatches').replaceChildren();
  $('boardDelete').hidden = !editing;
  $('boardEditorTitle').textContent = editing ? 'Tafel bearbeiten' : 'Neue Tafel';
  showOrigin(draft.origin);
  dialog.showModal();
  void loadStations();
 }
 $('closeBoardEditor').addEventListener('click', () => dialog.close());
 dialog.addEventListener('close', () => { revision++; client.abort(); });
 for (const picker of [kind, city]) picker.addEventListener('change', () => { search.value = ''; void loadStations(); });
 station.addEventListener('change', showEntries);
 search.addEventListener('input', () => displayOptions());
 $('boardEditStationCancel').addEventListener('click', () => { resetStation(); displayOptions(); });
 function saveEntry() {
  const stop = stations.find(item => item.id === station.value);
  if (!stop || stationIndex == null && draft.stations.length >= MAX_STATIONS) return;
  const item = {kind: kind.value, city: city.value, id: stop.id, name: stop.name, ...boardFilters(line.value, directions.value)};
  const entries = draft.stations.slice();
  entries[stationIndex ?? entries.length] = item;
  const sanitized = sanitizeCustomBoard({...draft, name: 'Tafel', stations: entries});
  draft.stations = sanitized.stations;
  resetStation();
  displayOptions();
  feedback.textContent = stop.name + ' übernommen.';
 }
 $('boardAddStation').addEventListener('click', saveEntry);
 $('boardEditorStations').addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.removeStation !== undefined) {
   draft.stations.splice(Number(button.dataset.removeStation), 1);
   resetStation();
   displayOptions();
   return;
  }
  stationIndex = Number(button.dataset.editStation);
  const entry = draft.stations[stationIndex];
  if (!entry) return;
  kind.value = entry.kind;
  city.value = entry.city;
  search.value = '';
  line.value = entry.line;
  directions.value = entry.destinations.join(', ');
  void loadStations(entry.id);
  search.focus();
 });
 $('boardEditorForm').addEventListener('submit', event => {
  event.preventDefault();
  draft.name = name.value;
  if (station.value) saveEntry();
  const data = sanitizeCustomBoard(draft);
  if (!data) {
   feedback.textContent = 'Gib der Tafel einen Namen und füge mindestens eine Station hinzu.';
   return;
  }
  try { onSave(data); dialog.close(); }
  catch { feedback.textContent = 'Die Tafel konnte auf diesem Gerät nicht gespeichert werden.'; }
 });
 $('boardDelete').addEventListener('click', () => {
  if (!editing || !document.defaultView.confirm('„'+editing.name+'“ löschen?')) return;
  try { onDelete(editing.id); dialog.close(); }
  catch { feedback.textContent = 'Die Tafel konnte nicht gelöscht werden.'; }
 });

 $('boardAddress').addEventListener('input', () => {
  client.abort();
  $('boardAddressMatches').replaceChildren();
  addressStatus.textContent = '';
 });
 $('boardFindAddress').addEventListener('click', async () => {
  const query = $('boardAddress').value.trim();
  if (query.length < 3) { addressStatus.textContent = 'Gib mindestens drei Zeichen ein.'; return; }
  addressStatus.textContent = 'Adresse wird gesucht …';
  try {
   const result = await client.places(query, city.value);
   if (!dialog.open || $('boardAddress').value.trim() !== query) return;
   matches = uniqueJourneyPlaces(result.places.filter(point => point.kind === 'address')).slice(0, 6);
   $('boardAddressMatches').innerHTML = matches.map((point, index) =>
    `<button type="button" class="small-btn" data-address-match="${index}">${escape([point.name, point.detail].filter(Boolean).join(' · '))}</button>`).join('');
   addressStatus.textContent = matches.length ? 'Wähle eine Adresse.' : 'Keine passende Adresse gefunden.';
  } catch (error) {
   if (dialog.open && error.name !== 'AbortError') addressStatus.textContent = 'Adresssuche derzeit nicht erreichbar.';
  }
 });
 $('boardAddressMatches').addEventListener('click', event => {
  const button = event.target.closest('button[data-address-match]');
  if (!button) return;
  const point = matches[Number(button.dataset.addressMatch)];
  if (!point) return;
  showOrigin(point);
  $('boardAddress').value = '';
  $('boardAddressMatches').replaceChildren();
  addressStatus.textContent = '';
 });
 $('boardRemoveOrigin').addEventListener('click', () => showOrigin(null));
 $('closeBoardOriginMap').addEventListener('click', () => mapDialog.close());
 mapDialog.addEventListener('close', () => { mapRevision++; map?.destroy(); map = null; });
 $('boardPickOrigin').addEventListener('click', async () => {
  const current = ++mapRevision;
  const holder = $('boardOriginMapHolder');
  holder.textContent = 'Karte wird geladen …';
  mapDialog.showModal();
  try {
   const view = await createJourneyMap({holder, stops: [], picker: 'from', center: draft.origin || CITY_PROFILES[city.value].center,
    destination: draft.origin, isCurrent: () => mapDialog.open && current === mapRevision,
    onPoint(point) { showOrigin(point); mapDialog.close(); }});
   if (!mapDialog.open || current !== mapRevision) { view?.destroy(); return; }
   map = view;
   map.invalidate();
  } catch {
   if (mapDialog.open && current === mapRevision) holder.textContent = 'Karte nicht erreichbar. Du kannst eine Adresse suchen.';
  }
 });
 return {open, close() {
  if (mapDialog.open) mapDialog.close();
  if (dialog.open) dialog.close();
 }};
}
