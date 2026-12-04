import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {journeyFamily,journeyBranch,journeyPathKey} from '../pwa/src/journey-variants.mjs';
import {saveJourneyFavorite,sanitizeJourneyFavorites,mergeJourneyFavorites,transferableJourneys,savedJourney,timelineFavorite} from '../pwa/src/journey-favorites.mjs';
import {transferBundle,mergeTransferBundle,decryptTransfer} from '../pwa/src/transfer.mjs';
const at=minute=>new Date(Date.UTC(2026,10,9,7,minute)).toISOString();
const leg=(route,from,to,minute=0)=>({mode:'metro',route,towards:to,from:{stopId:from,name:from},to:{stopId:to,name:to},durationSeconds:300,startTime:at(minute),endTime:at(minute+5),quality:'live'});
const base={legs:[leg('U6','wl:a','wl:b'),leg('U1','wl:b','wl:c',8)]},alt={legs:[leg('U6','wl:a','wl:b'),leg('U2','wl:b','wl:c',8)]},different={legs:[leg('U3','wl:d','wl:c')]},from={kind:'current',lat:48.123456,lon:16.123456,name:'GPS'},to={lat:48.25,lon:16.45,name:'Destination'};
const save=(journey=base,alternatives=[base,alt,different])=>saveJourneyFavorite([],{from,to,journey,alternatives,id:'route-bundle',now:123}).favorite;
test('all distinct paths from initial planning form a family, while later departures of the same path do not become duplicate routes',()=>{
 const later=structuredClone(base);later.legs[0].startTime='2026-11-09T08:00:00Z';assert.equal(journeyFamily([base,later,alt,different],base).length,3);assert.equal(journeyPathKey(base),journeyPathKey(later));const branch=journeyBranch(base,alt);assert.equal(branch.common,1);assert.equal(branch.baseLegIndex,1);assert.equal(branch.candidateLegIndex,1);assert.equal(branch.anchor.stopId,'wl:b');assert.equal(journeyBranch(base,different).common,0);
});
test('a saved route remembers alternative full paths without old times, live labels, trip IDs or a GPS fix in any variant',()=>{
 const favorite=save();assert.equal(favorite.alternatives.length,2);const text=JSON.stringify(favorite);for(const forbidden of ['2026-11','48.123456','quality','startTime','endTime'])assert.ok(!text.includes(forbidden),forbidden);assert.equal(savedJourney(favorite).savedPath,true);
 const wire=transferableJourneys([favorite]);assert.equal(wire[0].alternatives.length,2);assert.equal(transferBundle({format:'foama-favorites-v2',favorites:[],journeys:wire}).journeys[0].alternatives.length,2);
});
test('receiving new alternatives merges into the same route, preserves its name and order, and never creates a second favorite for an alternate path',()=>{
 const old=save(base,[]);old.name='My commute';const incoming=save();const merged=mergeJourneyFavorites([old],[incoming]);assert.equal(merged.added,0);assert.equal(merged.updated,1);assert.equal(merged.favorites[0].id,old.id);assert.equal(merged.favorites[0].name,'My commute');assert.equal(merged.favorites[0].alternatives.length,2);
 const resaved=saveJourneyFavorite(merged.favorites,{from,to,journey:alt,alternatives:[base,alt,different],id:'other',now:456});assert.equal(resaved.favorites.length,1);assert.equal(resaved.favorite.name,'My commute');assert.equal(resaved.favorite.alternatives.length,2);
 const again=mergeTransferBundle({favorites:[],journeys:[old]},{format:'foama-favorites-v2',favorites:[],journeys:[incoming]});assert.equal(again.updatedJourneys,1);
});
test('saving the timeline keeps a matching route and name, and its opening view survives a PWA backup',()=>{
 const previouslySaved=save(base,[]);
 previouslySaved.name='Mein Arbeitsweg';
 const result=saveJourneyFavorite([previouslySaved],{from,to,journey:base,openingView:'timeline',id:'second',now:456});
 assert.equal(result.favorites.length,1);
 assert.equal(result.favorite.id,previouslySaved.id);
 assert.equal(result.favorite.name,'Mein Arbeitsweg');
 assert.equal(timelineFavorite(result.favorites,{kind:'current',name:'GPS'},to)?.openingView,'timeline');
 assert.equal(timelineFavorite(result.favorites,from,{...to,lon:16.5}),null);
 const restored=mergeTransferBundle({favorites:[],journeys:[previouslySaved]},{
  format:'foama-favorites-v2',favorites:[],journeys:transferableJourneys(result.favorites),
 });
 assert.equal(restored.updatedJourneys,1);
 assert.equal(restored.journeys[0].openingView,'timeline');
 assert.equal(savedJourney(restored.journeys[0]).savedPath,true);
 const differentPath=saveJourneyFavorite(restored.journeys,{from,to,journey:different,openingView:'timeline',id:'third',now:789});
 assert.equal(differentPath.favorites.length,1);
 assert.equal(differentPath.favorite.id,previouslySaved.id);
 assert.doesNotMatch(JSON.stringify(differentPath.favorite),/startTime|endTime|48\.123456/);
});
test('malformed alternatives reject the whole incoming route and variant limits cannot discard stored choices silently',()=>{
 const good=save();assert.deepEqual(sanitizeJourneyFavorites([{...good,alternatives:[{legs:[]}]}]),[]);assert.throws(()=>mergeJourneyFavorites([],[{...good,alternatives:Array(16).fill({legs:base.legs})}]),/ungültig/);
 const old=save(base,Array.from({length:15},(_,i)=>({legs:[leg('TEST'+i,'wl:a','wl:c')]}))),incoming=save(base,[{legs:[leg('NEW','wl:a','wl:c')]}]);assert.throws(()=>mergeJourneyFavorites([old],[incoming]),/16/);assert.equal(old.alternatives.length,15);
});
test('alternative-route encryption fixture contains a single route bundle with no personal GPS fix',async()=>{
 const fixture=JSON.parse(readFileSync(new URL('./fixtures/transfer-alternatives-webcrypto.json',import.meta.url)));assert.deepEqual(await decryptTransfer(fixture.packet,fixture.key),fixture.value);assert.equal(fixture.value.journeys[0].alternatives.length,1);assert.ok(!JSON.stringify(fixture.value).includes('48.123456'));
});

test('first-ride choices belong at the trip origin and transfer choices focus the following walk',()=>{
 const walk={...leg('','wl:b','wl:d',5),mode:'walk'};
 const viaWalk={legs:[base.legs[0],walk,leg('U2','wl:d','wl:c',10)]};
 assert.equal(journeyBranch(base,viaWalk).slot,'arrival-0');
 assert.equal(journeyBranch(base,viaWalk).candidateLegIndex,1);
 assert.equal(journeyBranch(base,{legs:[leg('5','wl:a','wl:c')]}).slot,'origin');
 assert.equal(journeyBranch(base,different).slot,'origin');
 assert.equal(journeyBranch(base,{legs:[walk]}).candidateLegIndex,0);
 assert.equal(journeyBranch(base,{legs:[base.legs[0],walk]}).candidateLegIndex,1);
});

test('route disclosures show counts, arrival differences and untimed saved alternatives',async()=>{
 const {runInNewContext}=await import('node:vm');
 const source=readFileSync(new URL('../pwa/src/journey-page.mjs',import.meta.url),'utf8');
 const selected={...base,startTime:'2026-11-18T17:00:00Z',endTime:'2026-11-18T17:23:00Z'};
 const next={...alt,startTime:selected.startTime,endTime:'2026-11-18T17:26:00Z',transfers:1};
 const saved={...alt,savedPath:true,transfers:1,legs:[alt.legs[0],leg('D','wl:b','wl:c',8)]};
 const state={selected,family:[selected,next,saved]};
 const ctx={state,journeyBranch,stationName:p=>p.name,rides:j=>j.legs.filter(l=>l.mode!=='walk'),badge:l=>l.route,escape:String,clock:s=>new Date(s).toISOString().slice(11,16)};
 runInNewContext(source.slice(source.indexOf('function variantChoices('),source.indexOf('function showVariant(')),ctx);
 const choices=ctx.variantChoices(),markup=ctx.variantsMarkup(choices,'arrival-0',new Set());
 assert.match(markup,/<details [^>]*><summary>/);assert.doesNotMatch(markup,/<details[^>]* open/);
 assert.match(markup,/2 Alternativen ab wl:b/);assert.match(markup,/3 Min. später/);assert.match(markup,/Gesamtweg: 1 Umstieg/);
 const savedRow=ctx.variantRow(choices[1]);assert.doesNotMatch(savedRow,/Ankunft|NaN|Invalid Date/);assert.match(savedRow,/Gespeicherter Weg/);
 assert.match(ctx.variantsMarkup(choices,'origin',new Set()),/2 Alternativen für die ganze Route/);
 assert.match(ctx.variantsMarkup(choices.slice(0,1),'arrival-0',new Set(['arrival-0'])),/ open><summary>.*1 Alternative ab wl:b/s);
 state.family=[selected,different,{legs:[leg('5','wl:a','wl:c')]}];assert.deepEqual(Array.from(ctx.variantChoices(),c=>c.branch.slot),['origin','origin']);
});
