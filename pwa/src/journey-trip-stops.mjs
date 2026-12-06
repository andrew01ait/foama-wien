function findTripStop(calls, point, field, scheduled) {
 for (const key of ['providerStopId', 'stopId', 'name']) {
  if (!point?.[key]) continue;
  const indices = calls.flatMap((call, index) => call[key] === point[key] ? [index] : []);
  if (indices.length === 1) return indices[0];
  if (indices.length > 1) {
   const matchingTime = indices.filter(index => calls[index][field] === scheduled);
   return matchingTime.length === 1 ? matchingTime[0] : -1;
  }
 }
 return -1;
}

export function journeyTripStopsList(calls, leg, {stationName, clock, escape}) {
 const boarding = findTripStop(calls, leg.from, 'departure', leg.scheduledStartTime || leg.startTime);
 const alighting = findTripStop(calls, leg.to, 'arrival', leg.scheduledEndTime || leg.endTime);
 const groups = boarding >= 0 && alighting > boarding
  ? [['Vor dem Einstieg', 0, boarding], ['Deine Etappe', boarding, alighting + 1], ['Nach dem Ausstieg', alighting + 1, calls.length]]
  : [['', 0, calls.length]];

 const lists = groups.filter(([, start, end]) => end > start).map(([label, start, end]) => {
  const items = calls.slice(start, end).map((call, offset) => {
   const index = start + offset;
   const role = index === boarding ? 'Einstieg' : index === alighting ? 'Ausstieg' : '';
   const time = index === alighting ? call.arrival || call.departure : call.departure || call.arrival;
   const platform = call.platform && (/^\d/.test(call.platform) ? 'Steig ' + call.platform : call.platform);
   const details = [role, platform, call.cancelled && 'Entfällt'].filter(Boolean).join(' · ');
   return `<li class="journey-trip-stop"${role ? ' data-journey-point' : ''}>
    <span><strong>${escape(stationName(call) || call.name)}</strong>${details ? `<small>${escape(details)}</small>` : ''}</span>
    ${time ? `<time datetime="${escape(time)}">${escape(clock(time))}</time>` : ''}
   </li>`;
  }).join('');
  return `${label ? `<h4>${label}</h4>` : ''}<ol role="list" class="journey-trip-list">${items}</ol>`;
 }).join('');
 return `<p>Fahrplan · Transitous</p>${lists}`;
}

export function journeyTripStopsDisclosure(leg, index, {savedPath = false} = {}) {
 const missing = savedPath
  ? 'Plane die Route neu, um den Fahrtverlauf zu sehen.'
  : 'Für diese Fahrt ist gerade kein vollständiger Verlauf verfügbar.';
 return `<details class="journey-trip-stops" data-trip-leg="${index}">
  <summary>Alle Halte der Fahrt</summary>
  <div class="journey-trip-content">
   <p role="status" data-trip-status>${leg.tripId ? '' : missing}</p>
   <div data-trip-list></div>
   <button type="button" class="small-btn" data-trip-retry hidden>Erneut versuchen</button>
  </div>
 </details>`;
}

export function mountJourneyTripStops(roots, {getLeg, createClient, stationName, clock, escape}) {
 const cache = new Map(), pending = new Map();
 function tripCalls(tripId) {
  if (cache.has(tripId)) return Promise.resolve(cache.get(tripId));
  if (pending.has(tripId)) return pending.get(tripId).request;
  const client = createClient();
  const request = client.trip(tripId).then(({stops}) => {
   if (pending.get(tripId)?.client === client) {
    cache.set(tripId, stops);
    if (cache.size > 12) cache.delete(cache.keys().next().value);
   }
   return stops;
  }).finally(() => {
   if (pending.get(tripId)?.client === client) pending.delete(tripId);
  });
  pending.set(tripId, {client, request});
  return request;
 }
 async function load(panel) {
  const index = Number(panel.dataset.tripLeg), leg = getLeg(index);
  if (!leg?.tripId || panel.dataset.tripState === 'loading' || panel.dataset.tripState === 'ready') return;
  const status = panel.querySelector('[data-trip-status]');
  const retry = panel.querySelector('[data-trip-retry]');
  panel.dataset.tripState = 'loading';
  retry.hidden = true;
  status.textContent = 'Halte werden geladen …';
  try {
   const calls = await tripCalls(leg.tripId);
   if (!panel.isConnected || getLeg(index) !== leg) return;
   panel.querySelector('[data-trip-list]').innerHTML = journeyTripStopsList(calls, leg, {stationName, clock, escape});
   panel.dataset.tripState = 'ready';
   status.textContent = '';
  } catch (error) {
   if (!panel.isConnected || getLeg(index) !== leg) return;
   panel.dataset.tripState = 'error';
   status.textContent = error.name === 'AbortError' ? 'Das Laden wurde unterbrochen.' : error.message;
   retry.hidden = false;
  }
 }
 for (const root of roots) {
  root.addEventListener('toggle', event => {
   const panel = event.target;
   if (panel.open && panel.matches('details[data-trip-leg]')) void load(panel);
  }, true);
  root.addEventListener('click', event => {
   const retry = event.target.closest('[data-trip-retry]');
   if (retry) void load(retry.closest('details[data-trip-leg]'));
  });
 }
 return {pause() {
  for (const {client} of pending.values()) client.abort();
  pending.clear();
 }};
}
