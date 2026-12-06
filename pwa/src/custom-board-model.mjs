import {boardFilters, boardLineFilters, boardOperatorKey} from './board-filters.mjs?v=0.18.10';
import {CITY_PROFILES} from './city-profiles.mjs?v=0.13.0';

const key = 'foama.customBoards.v1';
export const MAX_BOARDS = 12;
export const MAX_STATIONS = 6;
const string = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';

export const boardStationsForCity = (board, city) => board?.stations.filter(entry => entry.city === city) || [];

export function boardPoint(value) {
 if (!Number.isFinite(value?.lat) || !Number.isFinite(value?.lon) || Math.abs(value.lat) > 90 || Math.abs(value.lon) > 180) return null;
 return {name: string(value.name, 130) || 'Kartenpunkt', lat: value.lat, lon: value.lon};
}

export function sanitizeCustomBoard(value) {
 if (!value || typeof value.id !== 'string' || !/^[a-z\d-]{1,50}$/i.test(value.id) || !Array.isArray(value.stations)) return null;
 const name = string(value.name, 55), seen = new Set(), stations = [];
 for (const entry of value.stations) {
  if (!entry || !['local', 'rail', 'coach'].includes(entry.kind) || !Object.hasOwn(CITY_PROFILES, entry.city) ||
   typeof entry.id !== 'string' || !/^[\w:-]{1,100}$/.test(entry.id)) continue;
  const id = entry.id, filters = boardFilters(entry.line, entry.destinations, entry.operators);
  const signature = boardQueryKey({id, ...filters});
  if (seen.has(signature)) continue;
  seen.add(signature);
  stations.push({kind: entry.kind, id, city: entry.city, name: string(entry.name, 130) || id, ...filters});
  if (stations.length === MAX_STATIONS) break;
 }
 return name && stations.length ? {id: value.id, name, stations, origin: boardPoint(value.origin)} : null;
}

export function readCustomBoards(store) {
 try {
  const {boards, selected} = JSON.parse(store.getItem(key) || '{}');
  const items = Array.isArray(boards) ? boards.slice(0, MAX_BOARDS).map(sanitizeCustomBoard).filter(Boolean) : [];
  return {boards: [...new Map(items.map(board => [board.id, board])).values()], selected};
 } catch { return {boards: [], selected: null}; }
}

export function writeCustomBoards(store, boards, selected) {
 store.setItem(key, JSON.stringify({boards, selected}));
}

export const boardQueryKey = entry => JSON.stringify([
 entry.id, boardLineFilters(entry.line).map(line => line.toLowerCase().replace(/\s+/g,'')).sort(),
 entry.destinations.map(name => name.toLowerCase()).sort(),
 (entry.operators || []).map(boardOperatorKey).sort(),
]);
