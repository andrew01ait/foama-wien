import {inJourneyArea} from './journey-geometry.mjs?v=0.12.18';

const KEY = 'foama.journeyRecentDestinations.v1';
const LIMIT = 3;
const clean = value => typeof value === 'string' ? value.trim().slice(0, 160) : '';
const fold = value => clean(value).toLocaleLowerCase('de-AT').normalize('NFD')
  .replace(/\p{M}/gu, '').replaceAll('ß', 'ss').replace(/\s+/gu, ' ');

function normalizeDestination(point) {
  const name = clean(point?.name);
  if (!name || point.kind === 'current' || point.fixedAt || !inJourneyArea(point)) return null;
  return {kind: 'point', name, detail: clean(point.detail), lat: point.lat, lon: point.lon};
}

function newestDestinations(points) {
  const kept = [];
  if (!Array.isArray(points)) return kept;
  for (const point of points.slice(0, 30)) {
    const destination = normalizeDestination(point);
    if (!destination || kept.some(saved => saved.lat === destination.lat && saved.lon === destination.lon)) continue;
    kept.push(destination);
    if (kept.length === LIMIT) break;
  }
  return kept;
}

export function createRecentDestinations(storage) {
  let entries = [];
  function read() {
    try { if (storage) entries = newestDestinations(JSON.parse(storage.getItem(KEY) ?? '[]')); } catch { /* Keep this session's entries. */ }
    return entries;
  }
  return {
    matching(query = '') {
      const filter = fold(query);
      return read().filter(point => !filter || fold(point.name + ' ' + point.detail).includes(filter));
    },
    remember(point) {
      const destination = normalizeDestination(point);
      if (!destination) return;
      entries = newestDestinations([destination, ...read()]);
      try { storage?.setItem(KEY, JSON.stringify(entries)); } catch { storage = null; }
    },
    clear() {
      entries = [];
      try { storage?.removeItem(KEY); } catch { storage = null; }
    },
  };
}

export function mountRecentDestinations({input, panel, list, clear, onChoose}) {
  let storage;
  try { storage = window.localStorage; } catch { /* Suggestions can live in memory. */ }
  const recents = createRecentDestinations(storage);
  const pointForm = input.closest('.journey-point');
  const doc = input.ownerDocument;
  const close = () => { panel.hidden = true; };

  function show(query) {
    const suggestions = recents.matching(query);
    const buttons = suggestions.map(point => {
      const button = doc.createElement('button');
      button.type = 'button';
      button.textContent = point.name;
      if (point.detail) {
        const detail = doc.createElement('small');
        detail.textContent = point.detail;
        button.append(detail);
      }
      button.addEventListener('click', () => { close(); onChoose(point); });
      return button;
    });
    list.replaceChildren(...buttons);
    panel.hidden = !buttons.length;
  }

  input.addEventListener('focus', () => show(''));
  input.addEventListener('click', () => {
    if (panel.hidden) show(input.dataset.chosen ? '' : input.value);
  });
  input.addEventListener('input', () => show(input.value));
  pointForm.addEventListener('focusout', event => { if (!pointForm.contains(event.relatedTarget)) close(); });
  pointForm.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) {
      event.preventDefault();
      input.focus();
      close();
    }
  });
  clear.addEventListener('click', () => {
    recents.clear();
    input.focus();
    show('');
  });
  if (doc.activeElement === input) show('');
  return {remember: recents.remember, close};
}
