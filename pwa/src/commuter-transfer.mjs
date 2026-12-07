import {sanitizeCustomBoard} from './custom-board-model.mjs?v=0.18.15';
import {transferBundle} from './transfer.mjs?v=0.18.15';

export const COMMUTER_CAPABILITY = 'commuter-board-v1';
export const COMMUTER_FORMAT = 'foama-commuter-board-v1';
export const WATCH_IMPORT_FORMAT = 'foama-watch-import-v1';
export const WATCH_IMPORT_CAPABILITIES = {
 all:'watch-import-all-v1',
 stations:'watch-import-stations-v1',
 routes:'watch-import-routes-v1',
 commuter:COMMUTER_CAPABILITY,
};

const wearCities = new Set(['wien','graz','linz','salzburg']);
const usable = entry => entry.kind !== 'coach' && wearCities.has(entry.city);

export function commuterSelection(board) {
 const clean = sanitizeCustomBoard(board);
 const stations = clean?.stations || [];
 const available = stations.filter(usable);
 return {available, skipped:stations.length - available.length};
}

export function commuterPayload(board) {
 const clean = sanitizeCustomBoard(board);
 if (!clean) throw Error('Wähle eine gespeicherte Tafel.');
 if (!clean.stations.some(usable)) throw Error('Diese Tafel enthält keine Stationen für die Uhr.');
 const {id, name, stations} = clean;
 return {format:COMMUTER_FORMAT, board:{id,name,stations}};
}

export function watchImportMode(capabilities) {
 return Object.keys(WATCH_IMPORT_CAPABILITIES).find(mode => capabilities?.includes(WATCH_IMPORT_CAPABILITIES[mode])) || 'legacy';
}

export function watchImportPayload(mode, favorites, journeys, board) {
 if (mode === 'commuter') return commuterPayload(board);
 const clean = transferBundle({
  format:'foama-favorites-v2',
  favorites:mode === 'routes' ? [] : favorites,
  journeys:mode === 'stations' ? [] : journeys,
 });
 const table = mode === 'all' && board ? commuterPayload(board).board : null;
 if (!table && !clean.favorites.length && !clean.journeys.length) throw Error('Wähle Daten für die Übertragung aus.');
 if (mode === 'all') return {...clean, format:WATCH_IMPORT_FORMAT, ...(table ? {board:table} : {})};
 return clean.journeys.length ? clean : {format:'foama-favorites-v1',favorites:clean.favorites};
}
