export async function foamaInsights(db){
 const row=await db.prepare('SELECT COUNT(*) n FROM foama_device_pairs WHERE guest_hash IS NOT NULL AND expires>?').bind(Date.now()).first();
 return {
  title:'Geräteabgleich · aktueller Stand',
  cards:[{label:'Aktive Gerätepaarungen',value:Number(row?.n||0),description:'Gekoppelt und noch nicht abgelaufen. Kein Konto und keine Nutzerzahl.'}],
  note:'Momentaufnahme, unabhängig vom ausgewählten Diagrammzeitraum.'
 };
}
