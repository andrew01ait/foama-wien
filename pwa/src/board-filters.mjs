import {boardOperator} from './board-identity.mjs?v=0.18.11';

const text = (value, max = 90) => typeof value === 'string' ? value.trim().slice(0, max) : '';

export const MAX_BOARD_OPERATORS = 24;
export const MAX_BOARD_LINES = 5;
export const MAX_BOARD_LINE_LENGTH = 40;
const operatorOrder = new Intl.Collator('de-AT');
export const boardOperatorKey = value => text(value).normalize('NFKC').toLowerCase();

export function boardOperators(names = []) {
 const labels = new Map();
 for (const name of names) {
  const label = boardOperator({operator:text(name)});
  const key = boardOperatorKey(label);
  if (key && !labels.has(key)) labels.set(key, label);
  if (labels.size >= MAX_BOARD_OPERATORS) break;
 }
 return [...labels.values()].sort(operatorOrder.compare);
}

const lineKey = value => text(value).toLowerCase().replace(/^(flixbus|stadtbus|regionalbus)\s+/, '').replace(/\s+/g, '');

export function boardLineFilters(value, limit = MAX_BOARD_LINES) {
 const entries = Array.isArray(value) ? value : [value];
 const lines = new Map();
 for (const entry of entries) {
  if (typeof entry !== 'string') continue;
  for (const item of entry.split(',')) {
   const line = text(item, MAX_BOARD_LINE_LENGTH), key = lineKey(line);
   if (key && !lines.has(key)) lines.set(key, line);
   if (lines.size >= limit) return [...lines.values()];
  }
 }
 return [...lines.values()];
}

export function boardFilters(line, destinations, operators) {
 const names = typeof destinations === 'string' ? destinations.split(',') : Array.isArray(destinations) ? destinations : [];
 const selected = Array.isArray(operators) ? boardOperators(operators) : [];
 return {line: boardLineFilters(line).join(', '), destinations: [...new Set(names.map(name => text(name)).filter(Boolean))].slice(0, 5),
  ...(selected.length ? {operators:selected} : {})};
}

export function stationWords(value) {
 return text(value, 250).toLowerCase().replace(/ß/g, 'ss').normalize('NFKD').replace(/\p{Diacritic}/gu, '')
  .replace(/\b(vienna|salzburg south)\b/g, name => name === 'vienna' ? 'wien' : 'salzburg sud')
  .replace(/\b(hbf|central station)\b/g, 'hauptbahnhof')
  .replace(/\b(bahnhof|bahnhst|bahnhaltestelle)\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

export function matchesBoardFilters(row, {line, destinations, operators, headsign}, station) {
 if (headsign) {
  const direction = stationWords(headsign);
  if (direction !== stationWords(row.towards) && direction !== stationWords(row.scheduledTowards)) return false;
 }
 if (operators?.length) {
  const key = boardOperatorKey(boardOperator(row, station));
  if (!key || !operators.some(name => boardOperatorKey(name) === key)) return false;
 }
 const selectedLines = boardLineFilters(line);
 if (selectedLines.length) {
  const lines = [row.route, row.lineName, row.scheduledRoute];
  if (row.mode === 'rail') lines.push(row.number);
  const keys = lines.filter(Boolean).map(lineKey);
  const matches = selectedLines.map(lineKey).some(key =>
   keys.includes(key) || row.mode === 'rail' && (
    /^[a-z]+$/i.test(key) && keys.some(value => value.startsWith(key) && /^\d/.test(value.slice(key.length))) ||
    /^\d+$/.test(key) && keys.some(value => /[a-z](\d+)$/.exec(value)?.[1] === key)
   ));
  if (!matches) return false;
 }
 if (!destinations.length) return true;
 const stops = [row.towards, ...(row.calls || []), ...(row.via || [])].map(name => ' ' + stationWords(name) + ' ');
 return destinations.some(name => {
  const words = stationWords(name);
  return words && stops.some(stop => stop.includes(' ' + words + ' '));
 });
}

export function intercityBoardUrl(station, filters = boardFilters(), view = '') {
 const query = new URLSearchParams({station});
 for (const line of boardLineFilters(filters.line)) query.append('linie', line);
 if (view) query.set('ansicht', view);
 if (filters.headsign) query.set('richtung', filters.headsign);
 for (const destination of filters.destinations) query.append('ziel', destination);
 for (const operator of filters.operators || []) query.append('betreiber', operator);
 for (const railClass of filters.railClasses || []) query.append('zugart', railClass);
 return './api/intercity/board?' + query;
}
