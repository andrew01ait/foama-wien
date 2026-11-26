import {coordinate} from './journey-geometry.mjs?v=0.12.18';
import {journeyPathKey} from './journey-variants.mjs?v=0.12.18';

export function onwardRequest({journey,index,destination,stops,settings},now=Date.now()){
 const arrival=journey.legs[index];
 const from=coordinate(arrival.to)||coordinate(stops.find(stop=>stop.id===arrival.to.stopId));
 const to=coordinate(destination);
 if(!from||!to)throw Error('Für diesen Umstieg oder das Ziel fehlt der Kartenpunkt. Bitte die Route neu planen.');
 const earliest=Math.max(now,Date.parse(arrival.endTime)||0);
 return {from,to,time:new Date(earliest).toISOString(),arriveBy:false,modes:settings.modes,speed:settings.speed,buffer:settings.buffer};
}

// A route returned for the transfer is a whole onward itinerary, with its own times.
export function onwardOptions(journeys,earliest,known){
 const seen=new Set(known.map(journeyPathKey));
 const ordered=journeys.filter(journey=>journey.legs?.length&&Date.parse(journey.startTime)>=earliest)
  .sort((a,b)=>Date.parse(a.endTime)-Date.parse(b.endTime)||Date.parse(b.startTime)-Date.parse(a.startTime));
 return ordered.filter(journey=>{
  const key=journeyPathKey(journey);
  if(seen.has(key))return false;
  seen.add(key);
  return true;
 });
}

export function mountOnwardSearch({dialog,client,stationName,escape,badge,clock,date,minutes}){
 const title=dialog.querySelector('h2'),contextLine=dialog.querySelector('[data-onward-context]');
 const status=dialog.querySelector('[role="status"]'),results=dialog.querySelector('[data-onward-results]');
 const retry=dialog.querySelector('[data-onward-retry]');
 let selection=null,revision=0,pending=false;

 function optionMarkup(journey,day){
  const time=value=>(date(value)===day?'':date(value)+' ')+clock(value);
  const rides=journey.legs.filter(leg=>leg.mode!=='walk');
  const lines=rides.map(badge).join(' ')||'Zu Fuß';
  const changes=journey.transfers===0?'ohne Umstieg':journey.transfers+' Umstieg'+(journey.transfers===1?'':'e');
  const steps=journey.legs.map((leg,index)=>{
   const start=stationName(leg.from),end=stationName(leg.to);
   const from=index===0&&leg.mode==='walk'?stationName(selection.journey.legs[selection.index].to):start;
   const to=index===journey.legs.length-1&&leg.mode==='walk'?selection.destination.name:end;
   const platform=place=>place.platform?' · Bahnsteig '+place.platform:'';
   const instruction=leg.mode==='walk'?minutes(leg.durationSeconds)+' Min. zu Fuß':(leg.staySeated?'Im Fahrzeug bleiben · ':'')+leg.route+' Richtung '+(leg.towards||to);
   return `<li><strong>${escape(instruction)}</strong><span>${escape(time(leg.startTime)+' '+from+platform(leg.from))} → ${escape(time(leg.endTime)+' '+to+platform(leg.to))}</span></li>`;
  }).join('');
  return `<details class="onward-option" name="onward-option"><summary><span><strong>${escape(time(journey.startTime))} → ${escape(time(journey.endTime))}</strong><span class="variant-lines">${lines}</span></span><small>${escape(changes)}</small></summary><ol>${steps}</ol></details>`;
 }

 function stop(){
  revision++;
  client.abort();
  pending=false;
 }
 async function search(){
  if(!selection||dialog.ownerDocument.hidden||pending)return;
  const current=++revision;
  pending=true;
  status.textContent='Weiterfahrten werden gesucht …';
  results.replaceChildren();
  retry.hidden=true;
  try{
   const request=onwardRequest(selection);
   contextLine.textContent='Nach '+selection.destination.name+' · '+date(request.time)+' ab '+clock(request.time)+' Uhr';
   const {journeys}=await client.plan(request);
   if(revision!==current||!dialog.open||dialog.ownerDocument.hidden)return;
   const options=onwardOptions(journeys,Date.parse(request.time),selection.known);
   results.innerHTML=options.map(journey=>optionMarkup(journey,date(request.time))).join('');
   status.textContent=options.length===0?'Für diesen Umstieg hat der Planer keinen weiteren Weg zum Ziel gefunden.':
    options.length===1?'Ein weiterer Weg zum Ziel.':options.length+' weitere Wege zum Ziel.';
  }catch(error){
   if(revision!==current||!dialog.open)return;
   if(error.name==='AbortError')status.textContent='Die Suche hat zu lange gedauert. Bitte erneut versuchen.';
   else if(error instanceof TypeError)status.textContent='Der Planungsdienst ist gerade nicht erreichbar. Bitte erneut versuchen.';
   else status.textContent=error.message;
   retry.hidden=false;
  }finally{if(revision===current)pending=false;}
 }
 function close(){
  stop();
  selection=null;
  if(dialog.open)dialog.close();
 }
 dialog.querySelector('[data-onward-close]').addEventListener('click',close);
 dialog.addEventListener('close',()=>{if(!dialog.open){stop();selection=null;}});
 retry.addEventListener('click',()=>void search());
 return {
  open(context){
   stop();
   selection=context;
   title.textContent='Weiterfahrt ab '+stationName(context.journey.legs[context.index].to);
   contextLine.textContent='Nach '+context.destination.name;
   if(!dialog.open)dialog.showModal();
   return search();
  },
  close,
  pause(){
   if(!pending)return;
   stop();
   status.textContent='Suche angehalten.';
   retry.hidden=false;
  }
 };
}
