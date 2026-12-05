const railCodes = /^(S|R|REX|CJX)\s*\d{1,3}$/i;
const types = {
 rail:'Zug', sbahn:'S-Bahn', regional:'Regional', long:'Fernverkehr',
 coach:'Fernbus', bus:'Bus', tram:'Straßenbahn', metro:'U-Bahn',
 local:'Stadtverkehr',
};

export function boardRouteName(row) {
 if (row.mode === 'rail') {
  if (railCodes.test(row.lineName || '')) return row.lineName;
  if (row.lineName === 'WEST' || /^WB\s/i.test(row.route || '')) return 'WB';
 }
 return row.route;
}

export function boardChoiceLine(row) {
 const route = boardRouteName(row);
 if (row.mode !== 'rail' || railCodes.test(row.lineName || '')) return route;
 return route?.match(/^([a-z]+)\s*\d+$/i)?.[1] || route;
}

// Recognize published service types or standard Austrian train categories.
function railType(row) {
 const codes = [row.lineName, row.route, row.scheduledRoute].filter(Boolean);
 if (codes.some(code => /^(WB|WEST)(?:\s|\d|$)/i.test(code)) || /westbahn/i.test(row.operator || '')) return 'long';
 if (['sbahn','regional','long'].includes(row.serviceClass)) return row.serviceClass;
 if (codes.some(code => /^S(?:\s*\d|\s*-?Bahn)/i.test(code))) return 'sbahn';
 if (codes.some(code => /^(R|REX|CJX|RE|RB)\s*\d/i.test(code))) return 'regional';
 if (codes.some(code => /^(ICE|IC|EC|ECE|EN|NJ|RJX|RJ|D|TGV|FLX)(?:\s|\d|$)/i.test(code)) ||
  /regiojet|european sleeper/i.test(row.operator || '')) return 'long';
 return 'rail';
}

const operatorNames = [
 [/flixbus/i, 'FlixBus'],
 [/blablacar\s*bus|blablabus|ouibus/i, 'BlaBlaCar Bus'],
 [/öbb|oebb|\bobb\b|österreichische bundesbahnen/i, 'ÖBB'],
 [/westbahn/i, 'WESTbahn'],
 [/wiener lokalbahnen/i, 'Wiener Lokalbahnen'],
 [/wiener linien/i, 'Wiener Linien'],
 [/deutsche bahn|db fernverkehr/i, 'DB'],
 [/české dráhy|ceske drahy/i, 'ČD'],
 [/schweizerische bundesbahnen|^sbb\b/i, 'SBB'],
 [/raaberbahn|gysev/i, 'Raaberbahn'],
 [/regiojet/i, 'RegioJet'],
 [/european sleeper/i, 'European Sleeper'],
 [/salzburg ag/i, 'Salzburg AG'],
 [/^ivb\b|innsbrucker verkehrsbetriebe/i, 'IVB'],
 [/linz ag/i, 'LINZ AG'],
 [/holding graz|graz linien/i, 'Graz Linien'],
 [/^österreichische postbus|^postbus/i, 'Postbus'],
];

export function boardOperator(row, station = {}) {
 const raw = typeof row.operator === 'string' ? row.operator.trim() : '';
 const known = operatorNames.find(([pattern]) => pattern.test(raw))?.[1];
 if (known) return known;
 if (raw && !/^(zug|train|bus|coach|nahreisezug|regional(?:verkehr|zug)?|fernverkehr|n ?a|unknown|bahn\s*&\s*s-bahn)$/i.test(raw)) return raw;
 if (row.mode === 'coach') return station.source === 'blablacar' ? 'BlaBlaCar Bus' : 'FlixBus';
 if (row.provider === 'wl' || station.provider === 'wl') return ['LB','WLB'].includes(row.route) ? 'Wiener Lokalbahnen' : 'Wiener Linien';
 if (row.source === 'linz-efa') return 'LINZ AG';
 return '';
}

export function tripIdentity(row, station = {}) {
 const mode = row.mode === 'rail' ? railType(row) : row.mode;
 return {mode, operator:boardOperator(row, station) || undefined, label:types[mode] || ''};
}

const drawings = {
 sbahn:'<circle cx="12" cy="12" r="9"/><path d="M15 8c-.7-.7-1.5-1-3-1-1.7 0-3 .8-3 2.3 0 3.1 6 2 6 5.3 0 1.5-1.3 2.4-3 2.4-1.4 0-2.5-.4-3.4-1.4"/>',
 rail:'<rect x="5" y="2.5" width="14" height="15" rx="4"/><path d="M5 10h14M8 21l2-3m6 3-2-3M8 14h1m6 0h1"/>',
 bus:'<rect x="4" y="4" width="16" height="14" rx="3"/><path d="M4 11h16M7 18v3m10-3v3M8 15h1m6 0h1"/>',
 tram:'<rect x="5" y="7" width="14" height="12" rx="3"/><path d="m9 3 6 4M8 22l2-3m6 3-2-3M5 13h14"/>',
 metro:'<circle cx="12" cy="12" r="9"/><path d="M8 7v6a4 4 0 0 0 8 0V7"/>',
 local:'<circle cx="12" cy="12" r="9"/><path d="M8 7v10m8-10v10M8 12h8"/>',
};

export function boardSymbol(mode) {
 const drawing = drawings[mode] || drawings[mode === 'coach' ? 'bus' : 'rail'];
 return `<svg class="board-symbol" aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${drawing}</svg>`;
}
