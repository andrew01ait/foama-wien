import {CITY_PROFILES} from './city-profiles.mjs?v=0.13.0';
import {uniqueJourneyPlaces} from './journey-planning.mjs?v=0.13.0';
import {createJourneyClient} from './journey-client.mjs?v=0.18.12';
import {createJourneyMap} from './journey-map.mjs?v=0.13.5';
import {escape} from './board-cards.mjs?v=0.18.12';
import {boardSymbol} from './board-identity.mjs?v=0.18.12';
import {boardPoint, boardQueryKey, MAX_STATIONS, sanitizeCustomBoard} from './custom-board-model.mjs?v=0.18.12';
import {addFilterSummary} from './intercity-board.mjs?v=0.18.12';
import {createBoardStationPicker} from './board-station-picker.mjs?v=0.18.12';

export function createCustomBoardEditor({document, getCity, loadUrban, loadConnections, onSave, onDelete}) {
 const $ = id => document.getElementById(id);
 const dialog = $('boardEditor'), mapDialog = $('boardOriginMap'), name = $('boardName');
 const editorBody = dialog.querySelector('.board-flow-body');
 const stationList = $('boardEditorStations'), save = $('boardSave'), addStation = $('boardAddStation');
 const viewport = document.defaultView.visualViewport;
 const client = createJourneyClient({timeoutMs: 12_000});
 const picker = createBoardStationPicker({document,loadUrban,loadConnections});
 const feedback = $('boardEditorStatus'), addressStatus = $('boardAddressStatus');
 let draft, editing, matches = [], map, mapRevision = 0;

 const city = getCity;

 function fitKeyboard() {
  const reduced = viewport && viewport.scale <= 1 && document.defaultView.innerHeight - viewport.height > 100;
  for (const sheet of [dialog, $('boardStationPicker')]) {
   sheet.style.setProperty('--board-flow-height', reduced ? viewport.height + 'px' : '');
   sheet.style.setProperty('--board-flow-top', reduced ? viewport.offsetTop + 'px' : '');
  }
 }

 function showOrigin(point) {
  draft.origin = boardPoint(point);
  $('boardOriginName').textContent = draft.origin?.name || '';
  $('boardRemoveOrigin').hidden = !draft.origin;
 }

 function updateSaveState(message = '') {
  const hasName = Boolean(name.value.trim()), hasStations = draft.stations.length > 0;
  save.disabled = !hasName || !hasStations;
  feedback.textContent = message || (!hasStations ? 'Füge mindestens eine Station hinzu.' :
   !hasName ? 'Gib deiner Tafel einen Namen.' : '');
 }

 function showEntries() {
  stationList.innerHTML = draft.stations.map((entry, index) => {
   if (entry.city !== city()) return '';
   const summary = addFilterSummary(entry) || 'Alle Abfahrten';
   return `<li><button type="button" class="board-station-choice" data-edit-station="${index}"
    aria-label="${escape(entry.name + ' bearbeiten. ' + summary)}">
    ${boardSymbol(entry.kind)}<span><strong>${escape(entry.name)}</strong><small>${escape(summary)}</small></span>
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>
    </button><button class="small-btn board-remove-station" type="button" data-remove-station="${index}"
    aria-label="${escape(entry.name + ' entfernen')}">×</button></li>`;
  }).join('');
  addStation.disabled = draft.stations.length >= MAX_STATIONS;
  updateSaveState();
 }

 function openStation(index) {
  const entry = draft.stations[index];
  void picker.open({city:city(),origin:draft.origin,entry,onSelect(stop) {
   if (draft.stations.some((existing, position) => position !== index && boardQueryKey(existing) === boardQueryKey(stop))) {
    updateSaveState('Diese Station ist bereits mit denselben Filtern auf der Tafel.');
    return;
   }
   const entries = draft.stations.slice();
   entries[index ?? entries.length] = stop;
   draft.stations = sanitizeCustomBoard({...draft,name:'Tafel',stations:entries}).stations;
   showEntries();
  }});
 }

 function open(board) {
  editing = board;
  draft = board ? structuredClone(board) : {id: crypto.randomUUID(), name: '', stations: [], origin: null};
  name.value = draft.name;
  addressStatus.textContent = '';
  $('boardOriginDetails').open = false;
  $('boardAddress').value = '';
  $('boardAddressMatches').replaceChildren();
  $('boardDelete').hidden = !editing;
  $('boardEditorTitle').textContent = editing ? 'Tafel bearbeiten' : 'Neue Tafel';
  showOrigin(draft.origin);
  showEntries();
  dialog.showModal();
  editorBody.scrollTop = 0;
  fitKeyboard();
  viewport?.addEventListener('resize', fitKeyboard);
  viewport?.addEventListener('scroll', fitKeyboard);
 }
 $('closeBoardEditor').addEventListener('click', () => dialog.close());
 dialog.addEventListener('close', () => {
  viewport?.removeEventListener('resize', fitKeyboard);
  viewport?.removeEventListener('scroll', fitKeyboard);
  client.abort();
  picker.close();
 });
 name.addEventListener('input', () => updateSaveState());
 addStation.addEventListener('click', () => openStation());
 stationList.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.removeStation !== undefined) {
   draft.stations.splice(Number(button.dataset.removeStation), 1);
   showEntries();
   addStation.focus({preventScroll:true});
  } else openStation(Number(button.dataset.editStation));
 });
 $('boardEditorForm').addEventListener('submit', event => {
  event.preventDefault();
  draft.name = name.value;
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
 $('boardAddress').addEventListener('keydown', event => {
  if (event.key !== 'Enter' || event.isComposing) return;
  event.preventDefault();
  $('boardFindAddress').click();
 });
 $('boardFindAddress').addEventListener('click', async () => {
  const query = $('boardAddress').value.trim();
  if (query.length < 3) { addressStatus.textContent = 'Gib mindestens drei Zeichen ein.'; return; }
  addressStatus.textContent = 'Adresse wird gesucht …';
  try {
   const result = await client.places(query, city());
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
   const view = await createJourneyMap({holder, stops: [], picker: 'from', center: draft.origin || CITY_PROFILES[city()].center,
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
  picker.close();
  if (dialog.open) dialog.close();
 }};
}
