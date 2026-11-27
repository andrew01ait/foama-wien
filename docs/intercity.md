# Abfahrtstafeln für Bahn, Fernbus und Innsbruck

Bahn und Fernbus haben je einen Reiter in der Abfahrtstafel der PWA. Die Stadt kommt aus **Einstellungen → Stadtprofil**. Unter **Tafel einstellen** kannst du die Stationsliste beim Tippen durchsuchen und Abfahrten filtern. Die Abfahrten der gewählten Station bleiben beim Tippen sichtbar. Der Zug-Knopf in der Kopfzeile öffnet die Tafel direkt. Die Karte, die Favoriten und die normale Umgebungssuche bieten die Innsbrucker Haltestellen über das Stadtprofil an.

| Daten | Fahrplan | Prognosen |
| --- | --- | --- |
| Bahn in Wien, Graz, Linz, Salzburg und Innsbruck | Laufend veröffentlichte Eisenbahnfahrpläne der Mobilitätsverbünde Österreich OG über Transitous, einschließlich ÖBB, WESTbahn und weiterer Bahnen. Fehlende Gleisangaben ergänzt der ÖBB-Sollfahrplan direkt. | Trainboard, soweit die Bahnhofskennung und Fahrt bestätigt sind |
| FlixBus in allen fünf Städten | Betreiber-GTFS von FlixBus France | GTFS-RT direkt von FlixBus. Trainboard kann fehlende Prognosen einzelner Fahrten am Halt ergänzen. Eine aktuelle Direktprognose hat Vorrang. |
| Innsbrucker Bus und Tram | VVT-Fahrplandaten einschließlich IVB, über Transitous bereitgestellt | Trainboard mit VVT- und IVB-Prognosen |
| Salzburger Stadtverkehr | Bestehender Transitous-Fahrplan | Verfügbare Prognosen für OBus-Fahrten der Salzburg AG, bei Bedarf über Trainboard |

Die Tafel zeigt die 12 nächsten Abfahrten. Datum und Uhrzeit entsprechen der Zeitzone `Europe/Vienna`. Fahrten nach Mitternacht können zum vorhergehenden GTFS-Betriebstag gehören. Ein aktueller Fahrplan bleibt auch bei ausgefallener Live-Quelle abrufbar. Die Tafel lädt bei neuer Auswahl zuerst verfügbare Sollzeiten und ergänzt Live-Daten unabhängig davon. Sie aktualisiert die Abfahrten jede Minute bei sichtbarer App. Trainboard- und FlixBus-Antworten werden serverseitig kurz wiederverwendet. Die Datenquellen benötigen in diesem Aufbau weder Schlüssel noch Benutzerkonten.

## Eigene Tafeln und Fahrtdetails

Unter **Abfahrten filtern → Betreiber** lassen sich mehrere Unternehmen auswählen. Die Tafel zeigt dann Fahrten eines der ausgewählten Unternehmen, die auch zu den Filtern für Linie und Ziel passen. Ohne Auswahl sind alle Betreiber sichtbar. Pro Station sind bis zu fünf Linien oder Zugnummern und fünf Ziele oder Zwischenhalte möglich. Die Eingabe nimmt durch Kommas getrennte Werte an, etwa `S1, S2`. Innerhalb einer Gruppe genügt jeweils ein Treffer. Zwischen Gruppen müssen alle aktiven Filter zutreffen. Die Auswahl gilt für die jeweilige Station und kann auch in eigenen Tafeln mitgespeichert werden.

Unter **Abfahrtstafel → Eigene Tafeln** lassen sich benannte Tafeln mit bis zu sechs Stationseinträgen speichern. Jeder Eintrag kann Stadtverkehr, Bahn oder Fernbus zeigen. Die Filter für Linie, Zugnummer und Ziele gelten pro Eintrag. Ansicht, Karte und Stationsauswahl verwenden das aktive Stadtprofil. Gespeicherte Einträge anderer Städte erscheinen nach dem entsprechenden Stadtwechsel wieder. Stationen sind über Suche oder Karte auswählbar. Mehrere Linien oder Zugnummern und Ziele können nach Auswahl der Station gewählt werden. Bei Bahn und FlixBus berücksichtigt Foama auch planmäßige Zwischenhalte zum Aussteigen. Für Live-Fahrten ohne bekannte Haltefolge ist das gemeldete Ziel durchsuchbar.

**Alle Abfahrten** zeigt die nächsten Fahrten der ausgewählten Stationen chronologisch in einer Liste mit Abfahrtsort. Erneutes Antippen führt zurück zur Ansicht pro Station.

Der optionale Startpunkt lässt sich als Adresse suchen oder auf der Karte wählen. Die Kartenübersicht zeigt Ringe für fünf und zehn Gehminuten als Luftlinie beim eingestellten Gehtempo. Beim Antippen einer Station zeigt Foama deren Fußweg, die Weglänge und die Gehzeit. Ist keine Fußroute verfügbar, steht die Luftlinie bei der ausgewählten Station. **Übersicht** bringt die Ringe zurück. Ein verfügbarer Gerätestandort erscheint als blauer Punkt. Name, Stationsauswahl und Startpunkt werden im Browser gespeichert.

Bis zu drei bekannte Folgehalte stehen direkt bei der Abfahrt. Für Wiener Linien nutzt Foama die veröffentlichte Haltefolge passender Linienvarianten. Bei mehrdeutigen Verläufen erscheint nur die übereinstimmende Haltefolge. Die Datenquelle steht unter jeder Stationstafel. Ein Klick auf die Abfahrt öffnet Zeiten, Betreiber, Gleis oder Steig, weitere verfügbare Halte und die Betreiber-Auskunft. **Fernbus** umfasst derzeit FlixBus. Trainboard dient dort als zweite Bezugsquelle für FlixBus.

Die Verkehrsmittel-Auswahl unter **In der Nähe** gilt für Haltestellen und Abfahrten des Stadtprofils. S-Bahn, Regional und Fernverkehr filtern vorhandene Eisenbahndaten. Der gebündelte Wiener Stadtmonitor basiert auf Wiener-Linien-Halten. Die österreichischen Bahnhofstafeln sind über das Zug-Symbol erreichbar und haben eigene Filter.

## Fahrplan aktualisieren

Der Import übernimmt nur die Stationen und Fahrten im Foama-Gebiet und berücksichtigt Kalendertage, Ausnahmen, Einstieg und Endstationen. Die veröffentlichten Fahrplanstände sind im Bahnhof- und Fernbus-Endpunkt über `validUntil` sichtbar. Gültige Jahresfahrpläne dürfen sich zeitlich ergänzen. Alte erzeugte Jahresdateien werden beim Import entfernt.

Öffentliche Bezugsorte

- [Mobilitätsverbünde Österreich OG / Transitous](https://transitous.org/sources/). Für die Bahnhöfe jeweils `Railway Current Reference Data` und für Innsbruck `Fahrplandaten Verkehrsverbund Tirol Flex` als verarbeitetes GTFS je Fahrplanjahr laden. Die Foama-Innsbruck-Haltestellen behalten dabei ihre IFOPT-Kennungen.
- [ÖBB Open Data](https://data.oebb.at/de/datensaetze~soll-fahrplan-gtfs~), direkter Sollfahrplan für Gleisangaben der passenden Fahrplanperiode (CC BY 4.0).
- [FlixBus France](https://transport.data.gouv.fr/datasets/flixbus-horaires-theoriques-du-reseau-europeen-1). Der Betreiber liefert den [europäischen Sollfahrplan](https://gtfs.gis.flix.tech/gtfs_generic_eu.zip). Die bearbeiteten Fahrplandaten stehen unter ODbL 1.0 und liegen auch als [ZIP](../pwa/data/flixbus-timetable.zip) vor.
- [Trainboard API](https://prod.cuzimmartin.dev/api/docs.json). Die veröffentlichte Schnittstelle nennt 1.200 Abfragen pro Minute und IP als Standard. Die Nutzung des Live-Fallbacks hängt von der Verfügbarkeit der beteiligten Quellen ab.

Einen aktualisierten Stand mit den aktuellen und nächsten Jahresdateien bauen und vor Veröffentlichung prüfen.

```sh
python3 scripts/prepare_intercity.py \
  --rail 2026 rail2026.zip --rail 2027 rail2027.zip \
  --innsbruck 2026 tirol2026.zip --innsbruck 2027 tirol2027.zip \
  --oebb 2026 GTFS_Fahrplan_2026.zip --flixbus flixbus.zip --since 2026-11-26
npm test
npm run build
```
