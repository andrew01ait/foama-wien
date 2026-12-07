# Abfahrtstafeln für Bahn, Fernbus und Innsbruck

Der Haupttab **Tafeln** öffnet die Abfahrtstafel der PWA mit den Ansichten Favoriten, Bahn, Fernbus und Eigene Tafeln. **Als Tafel** steht neben den Sortieroptionen und führt direkt zur Favoritentafel. Die Stadt kommt aus **Einstellungen → Stadtprofil**. Unter **Tafel einstellen** steht die gewählte Station im Suchfeld. Wähle einen Treffer direkt unter dem Feld oder navigiere mit den Pfeiltasten und bestätige mit Enter. Foama lädt die neue Tafel nach der Auswahl. Die Karte, die Favoriten und die normale Umgebungssuche bieten die Innsbrucker Haltestellen über das Stadtprofil an.

Bei „Tafel einstellen“ steht „In der Nähe“ neben „Station suchen“. Auf der Bahn- und der Fernbustafel siehst du bis zu sechs Halte im gewählten Stadtprofil, den nächsten zuerst. Ein Tipp öffnet die Tafel des gewählten Halts. Beim Hinzufügen zu einer eigenen Tafel enthält die Entfernungsliste auch Haltestellen des Stadtverkehrs. Die Standortabfrage startet per Tipp. Die Luftlinien werden auf deinem Gerät aus dem Stationskatalog berechnet.

Der Foama-Kopf mit Teilen und Einstellungen bleibt beim Scrollen oben. Die Einleitung der Abfahrtstafel zeigt die gewählte Stadt. Auf dem Handy stehen Tafeltitel, Uhr und die Symbole für Vollbild und Schließen nebeneinander. Die Tafelauswahl hat ihre eigene Zeile. In der normalen Ansicht scrollen die Abfahrten mit der Seite. Im Vollbild scrollt die Tafel selbst.

Unter **Favoriten → Favorit hinzufügen** kannst du in allen fünf Städten eine Stadtverkehrshaltestelle, einen Bahnhof oder einen Fernbushalt speichern. Wenn beide Kataloge denselben Halt eindeutig zuordnen, zeigt der Stationsfavorit den Stadtverkehr und die Bahnabfahrten gemeinsam. In **In der Nähe** speichert der Stern neben der Abfahrt die angezeigte Linie oder Zugnummer mit ihrem Ziel. Die manuelle Eingabe im Favoritendialog ergänzt fehlende Linien oder Ziele. Bahn- und Fernbusfavoriten verwenden dieselben Fahrplan- und Echtzeitquellen wie ihre Tafeln.

| Daten | Fahrplan | Prognosen |
| --- | --- | --- |
| Bahn in Wien, Graz, Linz, Salzburg und Innsbruck | Laufend veröffentlichte Eisenbahnfahrpläne der Mobilitätsverbünde Österreich OG über Transitous, einschließlich ÖBB, WESTbahn und weiterer Bahnen. Fehlende Gleisangaben ergänzt der ÖBB-Sollfahrplan direkt. | Trainboard, soweit die Bahnhofskennung und Fahrt bestätigt sind |
| FlixBus in allen fünf Städten | Betreiber-GTFS von FlixBus France | GTFS-RT direkt von FlixBus. Trainboard kann fehlende Prognosen einzelner Fahrten am Halt ergänzen. Eine aktuelle Direktprognose hat Vorrang. |
| Innsbrucker Bus und Tram | VVT-Fahrplandaten einschließlich IVB, über Transitous bereitgestellt | Trainboard mit VVT- und IVB-Prognosen |
| Salzburger Stadtverkehr | Bestehender Transitous-Fahrplan | Verfügbare Prognosen für OBus-Fahrten der Salzburg AG, bei Bedarf über Trainboard |

Die Tafel zeigt die 12 nächsten Abfahrten. Datum und Uhrzeit entsprechen der Zeitzone `Europe/Vienna`. Fahrten nach Mitternacht können zum vorhergehenden GTFS-Betriebstag gehören. Ein aktueller Fahrplan bleibt auch bei ausgefallener Live-Quelle abrufbar. Die Tafel lädt bei neuer Auswahl zuerst verfügbare Sollzeiten und ergänzt Live-Daten unabhängig davon. Sie aktualisiert die Abfahrten jede Minute bei sichtbarer App. Trainboard- und FlixBus-Antworten werden serverseitig kurz wiederverwendet. Die Datenquellen benötigen in diesem Aufbau weder Schlüssel noch Benutzerkonten. Die Bahntafel zeigt „Fahrplan wird angezeigt“, wenn keine passenden Live-Prognosen vorliegen.

Die ÖBB-Auskunft in den Fahrtdetails verwendet die im Stationskatalog hinterlegte InfoToGo-Kennung. Für weitere Halte öffnet sie die passende offizielle Stationsseite oder die Bahnhofssuche. Der Live-Abruf verwendet die separate Trainboard-Kennung. Bei einer Antwort können mehrere Bahnsteiggruppen zum selben Bahnhof gehören. Foama prüft den Stationsnamen und übernimmt nur aktuelle, ausdrücklich als Echtzeit markierte Zeiten oder Ausfälle. [ÖBB InfoToGo](https://infotogo.oebb.at/de/~8103107~) · [ÖBB-Bahnhofssuche](https://bahnhof.oebb.at/de/suche)

Bei Zugabfahrten ohne Prognose prüft Foama zusätzlich bis zu drei Zugläufe mit Abfahrt innerhalb von 20 Minuten, in zeitlicher Reihenfolge. Ein Treffer muss genau zur Fahrt, zum Abfahrtshalt und zur Sollzeit passen. Eine abweichende Prognose, bestätigte Ist-Zeit oder ein Ausfall am Halt wird übernommen. Für dieselbe Fahrt werden Antworten kurz gespeichert. Die Zusatzabfragen nutzen einen Teil des bestehenden Trainboard-Kontingents. [Trainboard API](https://prod.cuzimmartin.dev/api/docs.json)

## Eigene Tafeln und Fahrtdetails

Unter **Abfahrten filtern → Betreiber** lassen sich mehrere Unternehmen auswählen. Die Tafel zeigt dann Fahrten eines der ausgewählten Unternehmen, die auch zu den Filtern für Linie und Ziel passen. Ohne Auswahl sind alle Betreiber sichtbar. Pro Station sind bis zu fünf Linien oder Zugnummern und fünf Ziele oder Zwischenhalte möglich. Die Eingabe nimmt durch Kommas getrennte Werte an, etwa `S1, S2`. Innerhalb einer Gruppe genügt jeweils ein Treffer. Zwischen Gruppen müssen alle aktiven Filter zutreffen. Die Auswahl gilt für die jeweilige Station und kann auch in eigenen Tafeln mitgespeichert werden.

Unter **Tafeln → Eigene Tafeln → Neue Tafel** kannst du eine Tafel benennen und bis zu sechs Stationen hinzufügen. Suche eine Station nach Namen, in deiner Nähe oder auf der Karte. Nach der Auswahl siehst du, welche Abfahrten der Eintrag zeigt. Klappe bei Bedarf die Filter auf. Bestätige mit **Station hinzufügen** und speichere die Tafel mit **Tafel speichern**. Am Handy bleiben diese Schaltflächen beim Scrollen am unteren Rand erreichbar. Unter **Tafel einstellen** wählst du eine gespeicherte Tafel oder öffnest **Bearbeiten**. **Neue Tafel** ist direkt sichtbar. Die Übertragung zur Uhr findest du unter **Einstellungen → Favoriten & Uhr**.

Jeder Eintrag kann Stadtverkehr, Bahn oder Fernbus zeigen. Die Filter für Linie, Zugnummer und Ziele gelten pro Eintrag. Ansicht, Karte und Stationsauswahl verwenden das aktive Stadtprofil. Gespeicherte Einträge anderer Städte erscheinen nach dem entsprechenden Stadtwechsel wieder. Stationen sind über Suche oder Karte auswählbar. Mehrere Linien oder Zugnummern und Ziele können nach Auswahl der Station gewählt werden. Bei Bahn und FlixBus berücksichtigt Foama auch planmäßige Zwischenhalte zum Aussteigen. Für Live-Fahrten ohne bekannte Haltefolge ist das gemeldete Ziel durchsuchbar.

**Alle Abfahrten** zeigt die nächsten Fahrten der ausgewählten Stationen chronologisch in einer Liste mit Abfahrtsort. Erneutes Antippen führt zurück zur Ansicht pro Station.

Der optionale Startpunkt lässt sich als Adresse suchen oder auf der Karte wählen. Die Kartenübersicht zeigt Ringe für fünf und zehn Gehminuten als Luftlinie beim eingestellten Gehtempo. Beim Antippen einer Station zeigt Foama deren Fußweg, die Weglänge und die Gehzeit. Ist keine Fußroute verfügbar, steht die Luftlinie bei der ausgewählten Station. **Übersicht** bringt die Ringe zurück. Ein verfügbarer Gerätestandort erscheint als blauer Punkt. Name, Stationsauswahl und Startpunkt werden im Browser gespeichert.

Die Tafelzeilen zeigen Ziel, Gleis oder Steig, Zeit und Datenstatus. Im geöffneten Fahrtdetail klappt „Nächste Halte“ die kompakte Liste der bekannten Folgehalte auf. Für Wiener Linien nutzt Foama die veröffentlichte Haltefolge passender Linienvarianten. Bei mehrdeutigen Verläufen erscheint nur die übereinstimmende Haltefolge. Die Datenquelle steht unter jeder Stationstafel. Ein Klick auf die Abfahrt öffnet Zeiten, Betreiber, Gleis oder Steig, weitere verfügbare Halte und die Betreiber-Auskunft. **Fernbus** umfasst in den österreichischen Stadtprofilen derzeit FlixBus. Trainboard dient als zweite Bezugsquelle für dessen Prognosen. Der optionale BlaBlaCar-Bus-Import übernimmt nur Halte mit Einstiegsfahrten aus dem Betreiber-GTFS. Die Datenstände vom 26. und 27. November 2026 enthalten für die österreichischen Foama-Halte keine Fahrten. Der SIRI-Lite-Abgleich nutzt Betriebstag, Fahrtkennung, Halt, Reihenfolge und Soll-Abfahrtszeit.

Unter **In der Nähe** gelten Stadtprofil, Suchradius und Verkehrsmittelfilter auch für Österreichs Bahnhofskatalog. Aktivierte S-Bahn- und Regionalzüge zeigen am Halt je drei kommende Abfahrten. Mit den Pfeilen lässt sich zwischen diesen Gruppen wechseln. Eine Zugzeile öffnet die Bahnhofstafel für denselben Halt. Die Abfahrtsvorschau für Bus, Tram oder U-Bahn öffnet die Haltestellentafel mit verfügbaren Stadtverkehrsabfahrten. Der Pfeil daneben klappt die Linien und Richtungen auf der Stationskarte auf. Fernbusse haben ihre eigene Tafel. Bei einem gemeinsam identifizierten Halt steht die Bahn unter den Stadtlinien. Fernverkehr zeigt am passenden Bahnhof die Schaltfläche **Bahnhofstafel öffnen**. Nur bestätigte Prognosen erscheinen als live. Fehlende Prognosen bleiben als Sollzeiten sichtbar. Die Bahn- und Fernbuszeilen in den klassischen Stationskarten übernehmen den gewählten Stil für Abfahrten. Im Wiener-Linien-Stil stehen die Minuten in Punktschrift über der Abfahrtszeit. Schmale Karten zeigen Linie und Ziel untereinander. Minuten, Uhrzeit, Datenstatus und Favoritenstern bleiben in gemeinsamen Spalten ausgerichtet.

## Fahrplan aktualisieren

Der Import übernimmt nur die Stationen und Fahrten im Foama-Gebiet und berücksichtigt Kalendertage, Ausnahmen, Einstieg und Endstationen. Die veröffentlichten Fahrplanstände sind im Bahnhof- und Fernbus-Endpunkt über `validUntil` sichtbar. Gültige Jahresfahrpläne dürfen sich zeitlich ergänzen. Alte erzeugte Jahresdateien werden beim Import entfernt.

Öffentliche Bezugsorte

- [Mobilitätsverbünde Österreich OG / Transitous](https://transitous.org/sources/). Für die Bahnhöfe jeweils `Railway Current Reference Data` und für Innsbruck `Fahrplandaten Verkehrsverbund Tirol Flex` als verarbeitetes GTFS je Fahrplanjahr laden. Die Foama-Innsbruck-Haltestellen behalten dabei ihre IFOPT-Kennungen.
- [ÖBB Open Data](https://data.oebb.at/de/datensaetze~soll-fahrplan-gtfs~), direkter Sollfahrplan für Gleisangaben der passenden Fahrplanperiode (CC BY 4.0).
- [FlixBus France](https://transport.data.gouv.fr/datasets/flixbus-horaires-theoriques-du-reseau-europeen-1). Der Betreiber liefert den [europäischen Sollfahrplan](https://gtfs.gis.flix.tech/gtfs_generic_eu.zip). Die bearbeiteten Fahrplandaten stehen unter ODbL 1.0 und liegen auch als [ZIP](../pwa/data/flixbus-timetable.zip) vor.
- [BlaBlaCar Bus / COMUTO](https://transport.data.gouv.fr/datasets/blablacar-bus-horaires-theoriques-et-temps-reel-du-reseau-europeen) veröffentlicht GTFS und SIRI Lite unter ODbL 1.0. Den öffentlichen GTFS-Download optional mit `--blablacar` an den Import übergeben.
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
