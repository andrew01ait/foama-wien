import {sanitizeCustomBoard} from './custom-board-model.mjs?v=0.17.3';

export const COMMUTER_CAPABILITY = 'commuter-board-v1';
export const COMMUTER_FORMAT = 'foama-commuter-board-v1';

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
