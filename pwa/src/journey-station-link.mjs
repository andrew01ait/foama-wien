import {connectionTarget} from './connection-detail.mjs?v=0.12.18';
import {CITY_PROFILES,stopCity} from './city-profiles.mjs?v=0.13.0';

export function journeyStationUrl(stop, connection=null, vehicles=false) {
 if(!stop?.id || stop.id.length>100)return null;
 const params=new URLSearchParams({journeyStation:stop.id,journeyCity:stopCity(stop)});
 const target=connectionTarget(connection&&{...connection,stopId:stop.id});
 if(target){
  params.set('linie',target.route);
  params.set('verkehrsmittel',target.mode);
  params.set('richtung',target.towards);
  if(vehicles)params.set('fahrzeuge','1');
 }
 return './?'+params;
}

export function journeyStationTarget(search,embedded){
 if(!embedded)return null;
 const params=new URLSearchParams(search),stopId=params.get('journeyStation');
 if(!stopId||stopId.length>100)return null;
 const city=params.get('journeyCity');
 return {
  stopId,city:Object.hasOwn(CITY_PROFILES,city)?city:'wien',
  connection:connectionTarget({stopId,route:params.get('linie'),mode:params.get('verkehrsmittel'),towards:params.get('richtung')}),
  vehicles:params.get('fahrzeuge')==='1'
 };
}
