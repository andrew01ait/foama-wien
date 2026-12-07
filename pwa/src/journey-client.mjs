import {CITY_PREFERENCE,cityPreference,recentDetectedCity} from './city-profiles.mjs?v=0.13.0';
import {connectionRequestIds} from './connection-detail.mjs?v=0.12.18';
import {journeyBoardingTargets} from './journey-planning.mjs?v=0.13.0';
import {mergeJourneyResults} from './journey-options.mjs?v=0.12.18';

export const viennaInput=(date=new Date())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Vienna',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(date).replace(' ','T');
export function formatJourneyDate(date){
 return date.split('-').reverse().join('.');
}
export function parseJourneyDate(value){
 const date=value.trim();
 const parts=/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(date) || /^(\d{2})(\d{2})(\d{4})$/.exec(date);
 if(!parts)return '';
 const [,day,month,year]=parts;
 const iso=year+'-'+month.padStart(2,'0')+'-'+day.padStart(2,'0');
 const parsed=new Date(iso+'T00:00:00Z');
 return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0,10)===iso ? iso : '';
}
export function parseJourneyClock(value){
 const time=/^(2[0-3]|[01]?\d):?([0-5]\d)$/.exec(value.trim());
 return time ? time[1].padStart(2,'0')+':'+time[2] : '';
}
export function viennaTime(value){
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))throw Error('Bitte Datum und Uhrzeit wählen.');
 const utc=Date.parse(value+'Z');
 // Explicit Vienna time, independent of the phone/browser timezone. Reject
 // nonexistent spring DST times; use the earlier occurrence in autumn.
 for(const offset of [120,60]){const date=new Date(utc-offset*60000);if(viennaInput(date)===value)return date.toISOString();}
 throw Error('Diese Uhrzeit gibt es in Wien an diesem Tag nicht. Bitte eine andere Zeit wählen.');
}
export function createJourneyClient({fetch=globalThis.fetch,timeoutMs=23000}={}){
 let controller=null,revision=0;const cache=new Map();
 function abort(){revision++;controller?.abort();controller=null;}
 async function request(kind,body){
  abort();const current=revision,own=new AbortController();controller=own;
  const key=kind+JSON.stringify(body),old=cache.get(key);if(old&&Date.now()-old.at<60000){controller=null;return old.data;}
  const timer=setTimeout(()=>own.abort(),timeoutMs);
  try{
   const response=await fetch('./api/journeys/'+kind,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(body),signal:own.signal,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});
   const raw=await response.text();if(raw.length>1000000)throw Error('Antwort zu groß. Bitte erneut versuchen.');
   const data=JSON.parse(raw);if(!response.ok)throw Error(data.error||'Verbindungssuche derzeit nicht verfügbar.');
   if(own.signal.aborted||revision!==current)throw new DOMException('Suche beendet','AbortError');
   const valid=kind==='map-link'?['point','query'].includes(data.destination?.kind):kind==='walk'?Number.isFinite(data.walk?.durationSeconds):Array.isArray(kind==='plan'?data.journeys:kind==='trip'?data.stops:data.places);
   if(!valid)throw Error('Unvollständige Antwort des Planungsdienstes.');
   cache.set(key,{data,at:Date.now()});while(cache.size>4)cache.delete(cache.keys().next().value);return data;
  }finally{clearTimeout(timer);if(controller===own)controller=null;}
 }
 return {abort,mapLink:url=>request('map-link',{url}),pinAddress:({lat,lon})=>request('pin-address',{lat,lon}),plan:body=>request('plan',body),places:(text,city)=>request('places',{text,city:city||(()=>{try{const manual=cityPreference(JSON.parse(localStorage.getItem(CITY_PREFERENCE)));return manual==='auto'?recentDetectedCity():manual;}catch{return 'wien';}})()}),trip:tripId=>request('trip',{tripId}),walk:body=>request('walk',body)};
}
export function createJourneyComparisonClient(options={}){
 const timetable=createJourneyClient(options),transfers=createJourneyClient(options);let revision=0;
 function abort(){revision++;timetable.abort();transfers.abort();}
 async function plan(body){
  abort();const current=revision;
  const responses=await Promise.allSettled([timetable.plan({...body,profile:'timetable'}),transfers.plan({...body,profile:'transfers'})]);
  if(current!==revision)throw new DOMException('Suche beendet','AbortError');
  const valid=responses.filter(r=>r.status==='fulfilled').map(r=>r.value);
  if(!valid.length)throw responses[0].reason;
  return {journeys:mergeJourneyResults(valid),plannedAt:valid[0].plannedAt,comparisonComplete:valid.length===2};
 }
 return {abort,plan};
}
export function upcomingBoardings(journey,now=Date.now()){
 if(!journey)return [];
 if(journey.savedPath)return journeyBoardingTargets(journey,{limit:2});
 return journeyBoardingTargets({...journey,legs:journey.legs.filter(leg=>Date.parse(leg.endTime)>=now)},{limit:2});
}
export function focusedJourneyBoardings(journey,index,now=Date.now()){
 if(!journey)return [];
 return Number.isInteger(index)&&index>=0&&index<journey.legs.length?journeyBoardingTargets({...journey,legs:journey.legs.slice(index)},{limit:2}):upcomingBoardings(journey,now);
}
export function journeyWarningTargets(journey){
 const targets=new Map();
 for(const leg of journey?.legs||[]){if(leg.mode==='walk'||!leg.route)continue;
  for(const point of [leg.from,leg.to])if(point?.stopId?.startsWith('wl:')){const key=point.stopId+'|'+leg.route;targets.set(key,{stopId:point.stopId,route:leg.route,mode:leg.mode,towards:leg.towards});}
 }
 return [...targets.values()];
}
export function journeyMonitorIds(targets,stops,departures=[]){
 const groups=targets.map(target=>connectionRequestIds(stops.find(stop=>stop.id===target.stopId),target,departures)),ids=[];
 for(let i=0;i<24&&ids.length<24;i++)for(const group of groups){if(group[i]&&!ids.includes(group[i]))ids.push(group[i]);if(ids.length===24)break;}
 return ids;
}
