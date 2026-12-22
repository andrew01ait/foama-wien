import test from 'node:test';
import assert from 'node:assert/strict';
import {journeyStationUrl,journeyStationTarget} from '../pwa/src/journey-station-link.mjs';

const stop={id:'wl:brunnenmarkt',name:'Brunnenmarkt'};
const make=(stop,line,vehicles)=>new URL(journeyStationUrl(stop,line,vehicles),'https://foama.example/').search;
test('Brunnenmarkt handoff scopes the existing connection to tram 2 in the chosen direction',()=>{
 const line={route:'2',mode:'tram',towards:'Wien Friedrich-Engels-Platz',stopId:'ignored',legIndex:5};
 const params=make(stop,line,true);
 assert.deepEqual(journeyStationTarget(params,true),{stopId:stop.id,city:'wien',connection:{stopId:stop.id,route:'2',mode:'tram',towards:line.towards},vehicles:true});
 assert.equal(journeyStationTarget(params,false),null);
 assert.ok(!params.includes('ignored')&&!params.includes('legIndex')&&!params.includes('Brunnenmarkt'));
});
test('station-only selection uses all directions for the exact station including other cities',()=>{
 const regional={id:'graz:42',city:'graz'};
 assert.deepEqual(journeyStationTarget(make(regional),true),{stopId:regional.id,city:'graz',connection:null,vehicles:false});
 assert.equal(journeyStationUrl(null),null);
 assert.equal(journeyStationTarget('?journeyCity=wien',true),null);
});
