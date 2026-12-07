import {CITY_PROFILES} from './city-profiles.mjs?v=0.13.0';
import {haversineMeters} from './core.mjs?v=0.12.18';
import {createJourneyMap} from './journey-map.mjs?v=0.13.5';
import {boardFilters, boardLineFilters, matchesBoardFilters, MAX_BOARD_LINES, stationWords} from './board-filters.mjs?v=0.18.13';
import {escape} from './board-cards.mjs?v=0.18.13';
import {boardSymbol} from './board-identity.mjs?v=0.18.13';
import {createFilterPicker, createOperatorPicker} from './board-operator-picker.mjs?v=0.18.13';
import {addFilterSummary, fetchBoardChoices, loadIntercityCatalogue} from './intercity-board.mjs?v=0.18.13';
import {createNearbyStationPicker} from './board-nearby.mjs?v=0.18.13';

const kindNames = {local:'Stadtverkehr', rail:'Bahn', coach:'Fernbus'};
const colors = {local:'#187769', rail:'#aa2d3f', coach:'#236fac'};
const collator = new Intl.Collator('de-AT', {numeric:true});
const names = value => String(value ?? '').normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/ß/g, 'ss');
const placeKey = value => stationWords(value).replace(/^(wien|graz|linz(?: donau)?|salzburg|innsbruck) /, '').replace(/(?: [su])+$/, '');
const modeForStop = stop => stop.kind === 'local' && stop.modes?.length === 1 ? stop.modes[0] : stop.kind;
const makeLocal = (stop, city) => ({...stop, kind:'local', city});
const mapStyle = stop => ({radius: stop.kind === 'local' ? 7 : 9, color: colors[stop.kind], fillColor: colors[stop.kind], fillOpacity: .7});

function uniqueDirections(values) {
 const known = new Map();
 for (const name of values) {
  const key = placeKey(name);
  if (key && !known.has(key)) known.set(key, name);
 }
 return [...known.values()];
}

export function createBoardStationPicker({document, loadUrban, loadConnections}) {
 const $ = id => document.getElementById(id);
 const dialog = $('boardStationPicker'), browse = $('boardStationBrowse'), configure = $('boardStationConfigure');
 const heading = $('boardStationPickerTitle'), configureBody = $('boardStationConfigureBody');
 const confirm = $('boardConfirmStation'), selection = $('boardStationSelection');
 const search = $('boardStationSearch'), list = $('boardStationResults');
 const useMap = $('boardStationShowMap'), stationMap = $('boardStationMap'), goalMap = $('boardGoalMap'), showGoals = $('boardShowGoalMap');
 const filters = $('boardStationFilters'), lineField = $('boardStationLineField'), manualLine = $('boardManualLine');
 const linePicker = createFilterPicker(lineField, {
  selector:'.board-line-options', normalize:values => boardLineFilters(values, 150 + MAX_BOARD_LINES), limit:MAX_BOARD_LINES,
 });
 const operatorField = $('boardStationOperators'), operatorPicker = createOperatorPicker(operatorField);
 const directionSearch = $('boardDirectionSearch'), manualDestination = $('boardManualDestination');
 const selectedDirections = $('boardSelectedDirections'), directionOptions = $('boardDirectionOptions');
 let catalogue = [], candidates = [], chosen, complete, origin, initial, editing, activeCity, browseScroll = 0;
 let stopsGeneration = 0, choicesGeneration = 0, mapGeneration = 0, map, mapHolder;
 let choices, localChoices, requestedLine, selectedLines = [], destinations = new Set(), operators = [], controller;
 const nearby = createNearbyStationPicker({
  button:$('boardStationNearby'), panel:$('boardStationNearbyResults'),
  getStations:() => catalogue, onSelect:chooseStop, showKind:true,
  onOpen(expanded) {
   list.hidden = $('boardStationStatus').hidden = expanded;
   if (expanded && !stationMap.hidden) {
    stationMap.hidden = true;
    useMap.setAttribute('aria-pressed','false');
    stopMap();
   }
  },
 });

 function stopMap() {
  mapGeneration++;
  map?.destroy();
  map = null;
  if (mapHolder) mapHolder.replaceChildren();
  mapHolder = null;
 }

 function fitStops(view, stops) {
  const points = stops.filter(item => Number.isFinite(item?.lat) && Number.isFinite(item?.lon));
  if (points.length === 1) view.recenter(points[0]);
  else if (points.length > 1) view.map.fitBounds(points.map(point=>[point.lat,point.lon]),{
   padding:[45,48],maxZoom:16,animate:false,
  });
 }

 async function drawMap(holder, stops, center, onStation, stationAction, zoom) {
  stopMap();
  const generation = mapGeneration;
  mapHolder = holder;
  holder.textContent = 'Karte wird geladen …';
  try {
   const view = await createJourneyMap({holder,stops,picker:true,center,zoom,onStation,stationAction,stationStyle:mapStyle,
    isCurrent:() => generation === mapGeneration && dialog.open && !holder.hidden});
   if (generation !== mapGeneration || !dialog.open || holder.hidden) { view.destroy(); return; }
   map = view;
   map.invalidate();
   if (holder === goalMap) fitStops(view,[center,...stops]);
   else if (search.value.trim().length >= 3 && stops.length <= 28) fitStops(view,stops);
  } catch {
   if (generation === mapGeneration && dialog.open) holder.textContent = 'Karte gerade nicht verfügbar. Die Liste bleibt verfügbar.';
  }
 }

 function centerForCity() {
  const profile = CITY_PROFILES[activeCity];
  return origin && haversineMeters(origin, profile.center) <= profile.radius ? origin : profile.center;
 }

 function renderResults() {
  const words = names(search.value).trim().split(/\s+/).filter(Boolean);
  candidates = catalogue.filter(stop => words.every(word => names(stop.name).includes(word) ||
   stop.lines?.some(known => matchesBoardFilters(known, {line:word, destinations:[]}))));
  const shown = candidates.slice(0, words.length ? 28 : 12);
  list.innerHTML = shown.map(stop => `<li><button type="button" class="board-station-choice" data-board-station="${escape(stop.id)}">
   ${boardSymbol(modeForStop(stop))}<span><strong>${escape(stop.name)}</strong><small>${kindNames[stop.kind]}</small></span></button></li>`).join('');
  $('boardStationStatus').textContent = candidates.length ? '' : 'Keine passende Station gefunden.';
  if (map && mapHolder === stationMap) {
   map.setStops(candidates);
   if (search.value.trim().length >= 3 && candidates.length <= 28) fitStops(map,candidates);
  }
 }

 async function loadStations() {
  const generation = ++stopsGeneration, selectedCity = activeCity;
  nearby.setAvailable(false);
  catalogue = [];
  candidates = [];
  list.replaceChildren();
  $('boardStationStatus').textContent = 'Stationen werden geladen …';
  const [local, remote] = await Promise.allSettled([loadUrban(selectedCity), loadIntercityCatalogue()]);
  if (generation !== stopsGeneration || !dialog.open) return;
  const center = centerForCity();
  catalogue = [
   ...(local.value || []).map(stop => makeLocal(stop,selectedCity)),
   ...(remote.value || []).filter(stop => stop.city === selectedCity).map(stop => ({...stop,modes:[stop.kind]})),
  ].sort((a,b) => haversineMeters(a,center) - haversineMeters(b,center) || collator.compare(a.name,b.name));
  nearby.setAvailable(catalogue.length > 0);
  if (!catalogue.length && (local.status === 'rejected' || remote.status === 'rejected')) {
   $('boardStationStatus').textContent = 'Stationsliste konnte nicht geladen werden.';
   return;
  }
  renderResults();
  if (!stationMap.hidden && !browse.hidden) void drawMap(stationMap,candidates,center,chooseStop,'Station wählen',15);
 }

 function showBrowse() {
  nearby.close();
  stopMap();
  controller?.abort();
  controller = null;
  choicesGeneration++;
  chosen = null;
  configure.hidden = true;
  browse.hidden = false;
  stationMap.hidden = true;
  useMap.setAttribute('aria-pressed','false');
  heading.textContent = 'Station wählen';
  heading.focus({preventScroll:true});
  browse.scrollTop = browseScroll;
 }

 function chooseStop(stop, saved = initial?.id === stop.id ? initial : undefined) {
  nearby.close();
  stopMap();
  chosen = stop;
  choices = null;
  localChoices = null;
  controller?.abort();
  controller = null;
  choicesGeneration++;
  if (!browse.hidden) browseScroll = browse.scrollTop;
  browse.hidden = true;
  configure.hidden = false;
  goalMap.hidden = true;
  showGoals.setAttribute('aria-pressed','false');
  selectedLines = boardLineFilters(saved?.line);
  destinations = new Set(saved?.destinations || []);
  operators = saved?.operators || [];
  directionSearch.value = manualLine.value = manualDestination.value = '';
  $('boardManualFilters').open = false;
  filters.open = Boolean(selectedLines.length || destinations.size || operators.length);
  heading.textContent = stop.name;
  $('boardSelectedMode').textContent = kindNames[stop.kind];
  confirm.textContent = editing ? 'Änderungen übernehmen' : 'Station hinzufügen';
  heading.focus({preventScroll:true});
  configureBody.scrollTop = 0;
  renderChoices();
  if (filters.open) void loadChoices();
 }

 function localOptions() {
  const rows = localChoices || [];
  const labels = new Set([...(chosen?.lines || []).map(row=>row.route),...rows.map(row=>row.route)]);
  return {lines:[...labels].filter(Boolean).sort(collator.compare),
   operators:rows.flatMap(row => row.operators || []),
   destinations:rows.filter(row => matchesBoardFilters(row,{line:selectedLines,destinations:[]})).map(row=>row.towards).filter(Boolean)};
 }

 async function loadChoices() {
  const lineQuery = selectedLines.join(', ');
  if (!chosen || !filters.open || controller && requestedLine === lineQuery) return;
  const stop = chosen, generation = ++choicesGeneration;
  controller?.abort();
  const own = controller = new AbortController();
  requestedLine = lineQuery;
  $('boardDirectionStatus').textContent = 'Linien und Richtungen werden geladen …';
  try {
   if (stop.kind === 'local') {
    const data = localChoices || (await loadConnections(stop)).connections;
    if (generation !== choicesGeneration || !dialog.open) return;
    localChoices = data || [];
    choices = localOptions();
   } else {
    const data = await fetchBoardChoices(stop.id,lineQuery,AbortSignal.any([own.signal,AbortSignal.timeout(9000)]));
    if (generation !== choicesGeneration || !dialog.open) return;
    choices = data;
   }
   $('boardDirectionStatus').textContent = choices.destinations.length ? '' : 'Für diese Auswahl sind gerade keine Richtungen verfügbar.';
  } catch {
   if (generation !== choicesGeneration || own.signal.aborted) return;
   $('boardDirectionStatus').textContent = 'Richtungen konnten gerade nicht geladen werden.';
  } finally {
   if (controller === own) controller = null;
  }
  renderChoices();
 }

 function directionStops(values) {
  const stops = new Map();
  const group = catalogue.filter(stop => stop.kind === chosen?.kind);
  for (const stop of group) if (!stops.has(placeKey(stop.name))) stops.set(placeKey(stop.name), stop);
  return values.flatMap(name => {
   const stop = stops.get(placeKey(name));
   return stop && stop.id !== chosen.id ? [{...stop,name}] : [];
  });
 }

 function renderChoices() {
  const values = choices || localOptions();
  linePicker.set(values.lines, selectedLines);
  operatorPicker.set(values.operators || [], operators);
  const all = uniqueDirections([...destinations, ...values.destinations]);
  $('boardDirections').hidden = !all.length;
  $('boardSearchDirections').hidden = all.length < 9;
  const query = names(directionSearch.value).trim();
  const part = all.filter(value => !query || names(value).includes(query)).slice(0, 15);
  const full = destinations.size >= 5;
  const focused = directionOptions.contains(document.activeElement) ? document.activeElement.value : null;
  const summary = addFilterSummary(currentFilters());
  selection.textContent = summary ? 'Auswahl · ' + summary : 'Alle Abfahrten';
  selectedDirections.textContent = destinations.size ? [...destinations].join(' · ') : 'Alle Richtungen';
  directionOptions.innerHTML = part.map(value => {
   const active = destinations.has(value);
   return `<label><input type="checkbox" value="${escape(value)}"${active?' checked':full?' disabled':''}><span>${escape(value)}</span></label>`;
  }).join('');
  if (focused) [...directionOptions.querySelectorAll('input')].find(input=>input.value===focused)?.focus({preventScroll:true});
  const mapped = directionStops(all);
  if (map && mapHolder === goalMap) map.setStops(mapped);
  showGoals.hidden = mapped.length === 0;
  if (showGoals.hidden && !goalMap.hidden) {
   goalMap.hidden = true;
   showGoals.setAttribute('aria-pressed','false');
   stopMap();
  }
 }

 function setDestination(value, active) {
  const name = uniqueDirections([value])[0];
  if (!name) return;
  const existing = [...destinations].find(x => placeKey(x) === placeKey(name));
  if (!active && existing) destinations.delete(existing);
  if (active && !existing && destinations.size < 5) destinations.add(name);
  renderChoices();
 }

 list.addEventListener('click', event => {
  const id = event.target.closest('[data-board-station]')?.dataset.boardStation;
  const stop = candidates.find(item=>item.id===id);
  if (stop) chooseStop(stop);
 });
 search.addEventListener('input',() => { nearby.close(); renderResults(); });
 useMap.addEventListener('click',() => {
  nearby.close();
  stationMap.hidden = !stationMap.hidden;
  useMap.setAttribute('aria-pressed',String(!stationMap.hidden));
  if (stationMap.hidden) { stopMap(); return; }
  const center = search.value.trim() && candidates.length ? candidates[0] : centerForCity();
  void drawMap(stationMap,candidates,center,chooseStop,'Station wählen',search.value.trim() ? 16 : 15);
 });

 filters.addEventListener('toggle',() => { if (filters.open && !choices && chosen && browse.hidden) void loadChoices(); });
 lineField.addEventListener('change',() => {
  selectedLines = linePicker.selected();
  directionSearch.value = '';
  renderChoices();
  void loadChoices();
 });
 directionSearch.addEventListener('input',renderChoices);
 manualLine.addEventListener('input',renderChoices);
 operatorField.addEventListener('change',() => {
  operators = operatorPicker.selected();
  renderChoices();
 });
 directionOptions.addEventListener('change',event => {
  const input = event.target.closest('input[type="checkbox"]');
  if (input) setDestination(input.value,input.checked);
 });
 $('boardManualAdd').addEventListener('click',() => { setDestination(manualDestination.value.trim(),true); manualDestination.value = ''; });
 showGoals.addEventListener('click',() => {
  goalMap.hidden = !goalMap.hidden;
  showGoals.setAttribute('aria-pressed',String(!goalMap.hidden));
  if (goalMap.hidden) { stopMap(); return; }
  const mapped = directionStops(uniqueDirections([...destinations, ...(choices || localOptions()).destinations]));
  void drawMap(goalMap,mapped,chosen,target => setDestination(target.name,true),'Ziel hinzufügen',12);
 });
 function currentFilters() {
  return boardFilters([...selectedLines, manualLine.value],[...destinations],operators);
 }
 confirm.addEventListener('click',() => {
  if (!chosen) return;
  const {id,name,kind,city} = chosen;
  const pending = manualDestination.value.trim();
  if (pending) setDestination(pending,true);
  const entry = {id,name,kind,city,...currentFilters()};
  dialog.close();
  complete(entry);
 });
 $('boardBackToStations').addEventListener('click',showBrowse);
 $('boardCloseStationPicker').addEventListener('click',() => dialog.close());
 dialog.addEventListener('close',() => { nearby.setAvailable(false);stopsGeneration++;choicesGeneration++;stopMap();controller?.abort(); });

 return {async open({city: cityId, origin: anchor, entry, onSelect}) {
  complete = onSelect;
  origin = anchor;
  editing = Boolean(entry);
  initial = entry;
  activeCity = cityId;
  browseScroll = 0;
  search.value = '';
  stationMap.hidden = goalMap.hidden = true;
  dialog.showModal();
  showBrowse();
  const generation = stopsGeneration + 1;
  await loadStations();
  if (dialog.open && generation === stopsGeneration && initial === entry && entry) {
   const found = catalogue.find(item=>item.id===entry.id);
   if (found) chooseStop(found,entry);
   else chooseStop({...entry,lines:[],modes:[entry.kind]},entry);
  }
 }, close() { if (dialog.open) dialog.close(); }};
}
