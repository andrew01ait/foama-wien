const direction=value=>String(value||'').replace(/^Wien\s+/i,'').trim().toLocaleLowerCase('de-AT');
const place=p=>p?.stopId||direction(p?.name);
const rideKey=leg=>JSON.stringify([leg.mode,leg.route,place(leg.from),place(leg.to),direction(leg.towards),leg.staySeated===true]);
export function journeyPathKey(value){const legs=Array.isArray(value)?value:value?.legs||[],rides=legs.filter(leg=>leg.mode!=='walk');return JSON.stringify(rides.length?rides.map(rideKey):legs.map(leg=>[place(leg.from),place(leg.to)]));}
export function journeyFamily(journeys,selected,{limit=16}={}){
 const result=[],seen=new Set();for(const journey of [selected,...journeys]){if(!journey?.legs?.length)continue;const key=journeyPathKey(journey);if(seen.has(key))continue;seen.add(key);result.push(journey);if(result.length>=limit)break;}return result;
}
function indexedRides(journey){
 return (journey?.legs||[]).flatMap((leg,index)=>leg.mode==='walk'?[]:[{leg,index}]);
}

// Index each transfer by the incoming ride, before any walk to the next platform.
export function journeyTransfers(journey){
 const rides=indexedRides(journey);
 return rides.slice(1).flatMap(({leg},i)=>leg.staySeated?[]:[rides[i].index]);
}

export function journeyBranch(base,candidate){
 const a=indexedRides(base),b=indexedRides(candidate);
 let common=0;
 while(common<a.length&&common<b.length&&rideKey(a[common].leg)===rideKey(b[common].leg))common++;
 if(common===a.length&&common===b.length&&(common||journeyPathKey(base)===journeyPathKey(candidate)))return null;

 // A candidate leaving before our arrival requires a decision earlier in the trip.
 while(common){
  const arrival=a[common-1].leg;
  const next=candidate.legs[b[common-1].index+1];
  const tooEarly=Date.parse(next?.startTime)<Date.parse(arrival.endTime);
  const incoming=b[common-1].leg;
  const differentVehicle=next?.staySeated&&!candidate.savedPath&&
   (arrival.tripId&&incoming.tripId?arrival.tripId!==incoming.tripId:arrival.startTime!==incoming.startTime);
  if(!tooEarly&&!differentVehicle)break;
  common--;
 }
 const after=common?a[common-1].index:-1;
 const afterCandidate=common?b[common-1].index:-1;
 return {
  common,slot:common?'arrival-'+after:'origin',anchor:common?a[common-1].leg.to:null,
  baseLegIndex:Math.min(after+1,base.legs.length-1),
  candidateLegIndex:Math.min(afterCandidate+1,candidate.legs.length-1)
 };
}
