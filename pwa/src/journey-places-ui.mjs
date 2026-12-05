import {JOURNEY_PLACES_KEY,sanitizeJourneyPlaces,saveJourneyPlace,journeyPlacePoint,matchingJourneyPlace,journeyEndpointLabel} from './journey-places.mjs?v=0.12.18';
import {uniqueJourneyPlaces} from './journey-planning.mjs?v=0.12.18';
import {createFavoriteMenuController} from './favorite-menu.mjs?v=0.12.18';

export function mountJourneyPlaces({doc=document,storage=localStorage,client,escape,getPoint,onChoose,onOpen=()=>{},onChange=()=>{},confirm=message=>window.confirm(message)}={}){
 const $=id=>doc.getElementById(id),dialog=$('journeyPlacesDialog');
 let places=[],targetKind='from',editingId=null,candidate=null,matches=[],revision=0;
 const menus=createFavoriteMenuController({root:$('journeyPlacesList'),document:doc});
 const read=()=>{try{return sanitizeJourneyPlaces(JSON.parse(storage.getItem(JOURNEY_PLACES_KEY)||'[]'));}catch{return [];}};
 const message=value=>$('journeyPlaceStatus').textContent=value;
 function render(){
  const endpoint=targetKind==='from'?'Start':'Ziel';
  const selected=matchingJourneyPlace(places,getPoint(targetKind));
  $('journeyPlacesTarget').textContent=endpoint+' auswählen';
  $('journeyPlaceNew').disabled=places.length>=30;
  $('journeyPlacesList').innerHTML=places.map(place=>{
   const active=place===selected;
   const label=[place.label+' als '+endpoint+' verwenden',place.address,place.detail].filter(Boolean).join(', ');
   return `<article class="journey-saved-place">
    <button type="button" class="journey-place-select" data-place-select="${escape(place.id)}" aria-label="${escape(label)}"${active?' aria-current="true"':''}>
     <span class="journey-place-info"><strong>${escape(place.label)}</strong><span>${escape(place.address)}${place.detail?'<span class="journey-place-detail">'+escape(place.detail)+'</span>':''}</span></span>
     <span class="journey-place-indicator" aria-hidden="true">${active?'✓':'›'}</span>
    </button>
    <details class="favorite-menu journey-favorite-menu journey-place-menu" id="journeyPlaceMenu-${escape(place.id)}" data-favorite-menu="place:${escape(place.id)}" ${menus.isOpen('place:'+place.id)?'open':''}>
     <summary aria-label="${escape(place.label)} verwalten">⋯</summary>
     <div><button type="button" data-place-edit="${escape(place.id)}">Bearbeiten</button><button type="button" data-place-remove="${escape(place.id)}">Entfernen</button></div>
    </details>
   </article>`;
  }).join('')||'<div class="journey-places-empty">Noch keine Orte gespeichert.</div>';
 }
 function persist(next){try{storage.setItem(JOURNEY_PLACES_KEY,JSON.stringify(next));places=next;render();onChange();return true;}catch{message('Der Ort konnte auf diesem Gerät nicht gespeichert werden.');return false;}}
 function setCandidate(value){candidate=value;$('journeyPlaceSave').disabled=!value;}
 function showList({focus=false}={}){
  const prior=editingId;pause();editingId=null;setCandidate(null);$('journeyPlaceForm').hidden=true;$('journeyPlacesList').hidden=false;$('journeyPlaceNew').hidden=false;message('');
  if(focus)(prior&&$('journeyPlaceMenu-'+prior)?.querySelector('summary')||$('journeyPlaceNew')).focus();
 }
 function edit(place=null){pause();editingId=place?.id||null;$('journeyPlacesList').hidden=true;$('journeyPlaceNew').hidden=true;$('journeyPlaceForm').hidden=false;$('journeyPlaceFormTitle').textContent=place?'Ort bearbeiten':'Neuer Ort';$('journeyPlaceLabel').value=place?.label||'';$('journeyPlaceAddress').value=place?[place.address,place.detail].filter(Boolean).join(', '):'';$('journeyPlaceMatches').replaceChildren();setCandidate(place);message('');dialog.scrollTop=0;$('journeyPlaceLabel').focus();}
 function open(kind){
  targetKind=kind;
  onOpen();showList();render();dialog.showModal();dialog.scrollTop=0;
  if(!places.length)edit();
 }
 function pause(){revision++;client.abort();menus.close();$('journeyPlaceSearch').disabled=false;}
 async function lookup(){
  pause();const current=revision,text=$('journeyPlaceAddress').value.trim();setCandidate(null);$('journeyPlaceMatches').replaceChildren();
  if(text.length<3){message('Bitte eine Adresse mit Hausnummer und Ort eingeben.');return;}
  $('journeyPlaceSearch').disabled=true;message('Adresse wird gesucht …');
  try{const result=await client.places(text);if(current!==revision||doc.hidden||!dialog.open)return;matches=uniqueJourneyPlaces(result.places);$('journeyPlaceMatches').innerHTML=matches.map((p,index)=>`<button type="button" data-place-match="${index}">${escape(p.name)}<small>${escape(p.detail||'')}</small></button>`).join('');message(matches.length?'Bitte die richtige Adresse auswählen.':'Keine passende Adresse gefunden.');}
  catch(error){if(current===revision)message(error.name==='AbortError'?'Ortssuche angehalten.':error.message);}
  finally{if(current===revision)$('journeyPlaceSearch').disabled=false;}
 }
 for(const kind of ['from','to'])$(kind+'Places').addEventListener('click',()=>open(kind));
 $('journeyPlacesClose').addEventListener('click',()=>dialog.close());dialog.addEventListener('close',pause);dialog.addEventListener('cancel',pause);
 $('journeyPlaceNew').addEventListener('click',()=>edit());$('journeyPlaceCancel').addEventListener('click',()=>showList({focus:true}));$('journeyPlaceSearch').addEventListener('click',()=>void lookup());
 $('journeyPlaceAddress').addEventListener('input',()=>{pause();setCandidate(null);$('journeyPlaceMatches').replaceChildren();});
 $('journeyPlaceAddress').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();void lookup();}});
 $('journeyPlaceMatches').addEventListener('click',event=>{const button=event.target.closest('[data-place-match]'),p=button&&matches[Number(button.dataset.placeMatch)];if(!p)return;setCandidate({address:p.name,detail:p.detail||'',lat:p.lat,lon:p.lon});$('journeyPlaceAddress').value=[p.name,p.detail].filter(Boolean).join(', ');$('journeyPlaceMatches').replaceChildren();message('Adresse gewählt. Namen vergeben und Ort speichern.');});
 $('journeyPlaceForm').addEventListener('submit',event=>{event.preventDefault();try{if(!candidate)throw Error('Bitte zuerst eine Adresse suchen und auswählen.');const result=saveJourneyPlace(places,{...candidate,id:editingId,label:$('journeyPlaceLabel').value});if(persist(result.places)){showList({focus:true});message('Ort gespeichert.');}}catch(error){message(error.message);}});
 $('journeyPlacesList').addEventListener('click',event=>{
  const button=event.target.closest('button');if(!button)return;
  const {placeSelect,placeEdit,placeRemove}=button.dataset;
  const place=places.find(row=>row.id===(placeSelect||placeEdit||placeRemove));if(!place)return;
  if(placeSelect){
   onChoose(targetKind,journeyPlacePoint(place));
   dialog.close();
  }else if(placeEdit)edit(place);
  else if(placeRemove){
   menus.close();
   if(confirm('Ort „'+place.label+'“ entfernen? Deine Routen bleiben erhalten.')&&persist(places.filter(row=>row.id!==place.id))){
    message('Ort entfernt.');$('journeyPlaceNew').focus();
   }
  }
 });
 function refresh(){const next=read();if(JSON.stringify(next)!==JSON.stringify(places)){places=next;if(dialog.open)render();onChange();}}
 places=read();
 return {pause,refresh,describeParts:point=>journeyEndpointLabel(places,point)};
}
