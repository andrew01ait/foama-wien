# Uhr-App · Abfahrten zuerst

## Navigation und Datenstand

Ein offenes Stations- oder Fahrtdetail und das Ring-Vollbild halten das Display im Vordergrund wach. Nach 15 Sekunden ohne Eingabe dimmt das Display. Bedienen stellt die normale Helligkeit wieder her. Im Ring-Vollbild hellt der erste Tipp die Anzeige auf und lässt sie geöffnet. Beim Zurückgehen, beim App-Wechsel oder einer Displaysperre wird die Helligkeit wieder der Uhr überlassen.

Beim Wechsel zwischen Stationen, Routen und Pendler-Tafel lässt die Uhr einen laufenden Abfahrtsabruf im Vordergrund fertiglaufen. Im Ring-Vollbild aktualisiert sie die Ringe und die Legende. Die Stationsliste darunter wird beim Schließen des Vollbilds aktualisiert.

Beim Wiederöffnen zeigt die Uhr das Stations- oder Fahrtdetail an der letzten Leseposition, auch mit offenem Ring-Vollbild. Zurück beendet das Vollbild und führt dann aus dem Detail. Das Display folgt der Wear-OS-Einstellung. Wenn es ausgeht, pausieren Ortung und Abfragen.

Bei einem kurzen Abruffehler bleibt eine noch brauchbare Prognose mit ihrem bestehenden Zeitstempel sichtbar und ist als „Älter“ gekennzeichnet. Eine reine Planzeit für dieselbe Fahrt verdrängt die bestätigte Prognose erst nach Ende ihrer Gültigkeit. Wiener Linien und Regionalverkehr prüfen dafür den bestehenden 90-Sekunden-Rahmen. Für Bahn-Prognosen gilt der bestehende 180-Sekunden-Rahmen. Abgelaufene Daten werden durch verfügbare Fahrplanzeiten ersetzt. Eindeutig gemeldete Bahn-Ausfälle haben Vorrang.

## Uhr-App aktualisieren

**Einstellungen → App & Updates → Auf Update prüfen** zeigt an, ob eine neuere Version vorliegt. Ab Wear 0.14.1 befinden sich Zielversion, vorhandene Version und Downloadgröße oberhalb der Schaltfläche **Aktualisieren**. **Was ist neu?** öffnet die Neuerungen.

Falls Android eine Installationsfreigabe für foama-wien braucht, öffnet die Uhr diese vor dem Download. Nach der Freigabe und zeitnaher Rückkehr startet der bereits bestätigte Download. Der Fortschrittsring zeigt Prozent und geladene Größe. Danach prüft die Uhr Größe, SHA-256, Paket, Version und Signatur. Android zeigt anschließend den Bestätigungsdialog. Abbrechen oder ein Fehlschlag erlaubt eine neue Suche.

Die Update-Ansichten richten sich nach der auf der Uhr installierten Version. Ab 0.14.1 zeigt die Uhr den Fortschrittsring für Updates.

## Anzeige, Import und Störungen ab Wear 0.14.0

Unter **Einstellungen → Abfahrtsanzeige** sind Klassisch, Tafel und Ringe für **Pendler-Tafel** und **Stations- & Fahrtdetails** getrennt wählbar. Die Pendler-Tafel ordnet Abfahrten mehrerer Halte nach Zeit. Die Details zeigen Abfahrten am geöffneten Halt. Nähe und Stationsfavoriten verwenden klassische Stationskarten. Beim Update gilt der bisherige gemeinsame Stil zunächst für beide Einstellungen.

Die Ringe sind 8 dp breit. Die Legende kennzeichnet jede Fahrt mit Live oder Fahrplan. Im Vollbild stehen diese Angaben in einer Zeile pro Ring. Die früheste Fahrt liegt innen.

**Favoriten** zeigt ab Wear 0.14.4 zuerst Stationen, danach Routen und Tafeln. Eine gespeicherte Wahl wird beim Wiederöffnen geladen.

**Einstellungen → Favoriten → Aus PWA importieren** ist ab Wear 0.14.3 der gemeinsame Einstieg. „Alles importieren“ enthält Stationen und Linien, Routen und eine Pendler-Tafel. Die drei Arten sind einzeln wählbar. Eine Favoritendatei lässt sich dort öffnen. Den Export per QR findest du im selben Menü unter **Ans Handy senden**.

**Einstellungen → Störungen** zeigt die aktuellen Meldungen der Wiener Linien mit deren Datenstand. Aufzüge und Rolltreppen lassen sich bei Bedarf aufklappen. Die Uhr fragt beim Öffnen und bei sichtbarer Liste ungefähr alle zwei Minuten ab. „Aktualisieren“ löst einen Abruf aus. Läuft der Abruf ins Leere, siehst du den Fehler und gegebenenfalls den letzten brauchbaren Stand. Zurück, Display aus und Hintergrund beenden die Anfrage. Push lässt sich in der Smartphone-PWA unter **Einstellungen → Störungsbenachrichtigungen** aktivieren. Die Uhr zeigt eigene Push-Schalter, sobald der Dienst direkte Uhrzustellung unterstützt.

## Stationsringe ab Wear 0.13.0

„Nähe“ und „Favoriten → Stationen“ zeigen klassische Karten pro Haltestelle. „Favoriten → Tafeln“ reiht die Abfahrten der importierten Tafel über ihre ausgewählten Stationen hinweg. Im oberen Zahnrad unter „Tafeln & Details“ stehen Klassisch, Tafel und Ringe zur Auswahl.

Im Stil Ringe stehen in den Stationsdetails die nächsten drei Abfahrten des geöffneten Halts. Bei mehreren gespeicherten Linien erscheint je Linie die nächste passende Fahrt, insgesamt bis zu drei. Bei einer gespeicherten Linie erscheinen bis zu drei Fahrten in den gewählten Richtungen. Bei einem Favoriten für die gesamte Station zählen alle Linien. Die Fahrtansicht behält den großen Minutenwert, die Uhrzeit und den Datenstatus und ergänzt den Ringmonitor derselben Station. Ein Tipp auf die Grafik öffnet das Vollbild. Der innerste Ring zeigt die früheste Abfahrt.

## Ringmonitor und Navigation ab Wear 0.12.0

Oben neben „Nähe“ und „Favoriten“ sitzt das Zahnrad. Auf der ersten Einstellungsseite kannst du direkt zwischen Klassisch, Tafel und Ringe wechseln. Tippe auf die Abfahrtsringe, um sie im Vollbild zu sehen. Der innerste Ring gehört zur nächsten Abfahrt. Ein weiterer Tipp oder die Zurück-Geste führt zur Abfahrtsansicht. [Uhr-Release 0.12.0](wear-os-release-0.12.0.md)

## Pendler-Tafel und Abfahrtsanzeige ab Wear 0.11.0

„Favoriten → Tafeln“ zeigt kommende Abfahrten mehrerer ausgewählter Halte in einer gemeinsamen Liste. Die eigene Tafel lässt sich aus der PWA per QR übernehmen. Unter „Einstellungen → Abfahrtsanzeige“ stehen „Klassisch“, „Tafel“ und „Ringe“ zur Wahl. Ein Tipp auf eine Fahrt zeigt Minuten, Uhrzeit und den Datenstatus. [Anleitung für Wear 0.11.0](wear-os-release-0.11.0.md)

## Stationskarten ab Wear 0.10.0

„Nähe“ und „Favoriten → Stationen“ zeigen bis zu zwei Abfahrten je Halt. Tippe auf den Stationsnamen für die Abfahrtsliste oder auf eine Fahrt für Uhrzeit, Gleis und nächsten Halt. S-Bahn und Regionalzug erscheinen dort gemeinsam mit dem Stadtverkehr, wo der Katalog den Halt eindeutig zuordnet. [Änderungen in 0.10.0](wear-os-release-0.10.0.md)

## Standorthinweis ab Wear 0.9.2

Bei einer ungenauen Position steht in der Nähe-Ansicht „Standort ungefähr“. Sobald die Position zuverlässig ist, verschwindet die Zeile. Favoriten und gespeicherte Wege erhalten keinen Standortbanner. Details zur Ortung und die erneute Suche sind unter Einstellungen → Standort & Nähe erreichbar.


Die Hauptziele sind Nähe und Favoriten. Das Zahnrad öffnet die Einstellungen. Abfahrtszeit, nächste Verbindung, Gehzeit und Erreichbarkeit haben Vorrang. Karten und Fahrzeuge sind bewusst optionale Detailansichten. Keine neuen dauerhaften Jobs, keine Ortung oder Abfahrtsabfragen bei ausgeschaltetem Bildschirm.

| Einstieg | Verhalten |
| --- | --- |
| Nähe | Karte neben den Verkehrsmitteln; Abfahrten bleiben unmittelbar darunter. |
| Favoriten | Routen/Stationen bleiben getrennt und die Auswahl gespeichert. Der ausschließlich für Nähe gültige Verkehrsmittelfilter belegt hier keine Zeile mehr. Doppelte Abschnittstitel entfallen bei gefüllten Listen. |
| Verbindung | Station, Linie, Richtung und großer Countdown; anschließend Fahrzeuge im Anflug und Station auf Karte. Zurück erhält die Ausgangsliste und Leseposition. |
| Route | Aktueller Einstieg groß, nächster Umstieg als kurze Vorschau mit aktueller Linienzeit. Weiter zum Umstieg bleibt eine bewusste Aktion. |
| Tile | Zwei direkte Einstiege: Favoriten und In der Nähe. Keine dort eingebauten Abfahrts-, GPS- oder Hintergrundabfragen. |

## Neue Funktionen finden

| Funktion | Weg auf der Uhr |
| --- | --- |
| Stationsliste | Karte → Liste; vor und nach einer Stationswahl erreichbar. |
| Stationskarte | Nähe → Karte neben den Verkehrsmitteln; alternativ Station öffnen → nach unten zu Station auf Karte. |
| Wiener Linienverlauf | Stationspunkt antippen → Stationsname am unteren Kartenrand → Linie … zeigen. |
| Fahrzeuge im Anflug | Eine konkrete Wiener U-Bahn-, Tram- oder Busverbindung öffnen → nach unten zu Fahrzeuge im Anflug. |
| Aktueller Routenabschnitt | Favoriten → Routen → Route. Weiter zum Umstieg zeigt den nächsten Einstieg. |
| Schnellzugriff | In der Kachelverwaltung der Uhr foama hinzufügen. Die beiden Aktionen öffnen Favoriten bzw. In der Nähe. |
| Layout und Leseposition | Automatisch je Display und Systemschrift; kein zusätzlicher Schalter. |

Routen zunächst in der Handy-PWA speichern und unter Einstellungen → Favoriten → Aus PWA importieren übernehmen. Auf der Karte zoomen Pinch, Plus/Minus und Drehkrone; Ziehen verschiebt den Ausschnitt. Der linke ◎-Knopf zentriert auf die eigene Position. Auf ausdrücklichen Nutzerwunsch bleibt er **ohne sichtbares Standort-Textlabel**. Antippen bestätigt den blauen Punkt auch bei bereits zentrierter Karte; Suche, fehlende Freigabe, deaktivierte Ortung, ungenauer Empfang und Timeout erhalten eine Rückmeldung.

## Bildschirmgrößen

`WatchLayout` entscheidet anhand verfügbarer dp, runder Displayform und Systemschrift. Kleine Displays und große Schrift erhalten gestapelte Verbindungszeilen: Linie und Minuten, darunter Richtung und Erreichbarkeit. Keine horizontal gestauchten Buchstaben. Die Hauptnavigation kürzt bei Platzbedarf ausschließlich die sichtbaren Bezeichnungen zu „Favor.“ und „A → B“; die zugänglichen Namen bleiben vollständig. Tippflächen mindestens 48 dp. Das Schema zeigt zwei vorherige Stationen, auf größeren Displays bei normaler Schrift bis zu vier.

Automatische Layoutprüfung bei 192, 204, 225 und 240 dp mit normaler und vergrößerter Schrift; native Ansichten werden zusätzlich als runde Bilder gerendert. Das ist keine physische Messung eines Pixel-, Galaxy- oder OnePlus-Geräts. Die OnePlus Watch 2R benötigt weiterhin die gesonderte Geräteabnahme.

## Stationskarte

Native Mercator-Karte mit lokalen Stationskatalogen aller vier Städte, frischem vorhandenem Standort und Genauigkeitskreis. Initialer Ausschnitt berücksichtigt Displaybreite und Suchradius. Pinch, Plus/Minus und Drehkrone zoomen; Ziehen verschiebt. Der Zentrierknopf verändert den Ausschnitt nur bewusst. Ein vorhandener ausreichend genauer Fix wird übernommen; sonst erfolgt bei bereits freigegebenem Standort genau ein Vordergrundversuch. Keine neue Berechtigungsaufforderung durch bloßes Öffnen der Karte.

Stationspunkte bleiben ohne Kartenhintergrund nutzbar. Die Stationsauswahl zeigt Name, verfügbare Linien und bei verlässlichem Fix eine geschätzte Gehzeit. Antippen öffnet Abfahrten bzw. einen Wiener Linienverlauf. Geometrien stammen aus denselben gebündelten offiziellen Linienpaketen wie in der PWA; sie werden mit `scripts/sync_wear_assets.py` übernommen. Andere Städte besitzen hier noch keine Liniengeometrien.

OpenStreetMap-Kacheln werden nur für den sichtbaren Ausschnitt angefordert: höchstens vier in einem Durchgang, zwölf im RAM, ein HTTP-Cache bis zwei MiB unter Beachtung der Quellen-Cacheheader. Kein Vorabladen ganzer Regionen. Bei Fehlern mindestens eine Minute Pause je Kachel; Schließen, Display aus und Hintergrund schließen laufende Verbindungen. Attribution bleibt in der Karte sichtbar. GPS wird nicht an den foama-Monitor übertragen; Kartenkacheln werden direkt beim Kartenanbieter angefordert.

## Fahrzeuge im Anflug

Nur für unterstützte Wiener U-Bahn-, Tram- und Busverbindungen. Der vorhandene Abfahrtscountdown bleibt sofort sichtbar. Die native Uhr zeigt danach eine Ankunftsprognose, ein kurzes Stationsschema und höchstens zwei zugeordnete Fahrzeuge. Positionen sind ausdrücklich geschätzt, keine Fahrzeug-GPS-Ortung. Fehlende oder widersprüchliche Daten erzeugen keine erfundenen Marker. Ältere Lagen sind grau und verschwinden nach spätestens 90 Sekunden.

Der schmale Endpunkt `/api/wear/approach` verwendet die unveränderten PWA-Funktionen zur Kalender-/Quellenprüfung, Richtungszuordnung und Zwei-Quellen-Bestätigung. Er akzeptiert ausschließlich bekannte Linie, Modus, Station und Richtung. Ein Ausschnitt nutzt höchstens acht Haltepunkte und den vorhandenen Monitor-Relay mit dessen Budgets, Cache und Fehlerpausen. Die Antwort liefert die Zielstations-Abfahrten aus genau demselben Abruf. Sie ersetzt auf der Uhr die normale Monitoranfrage dieser Ansicht; kein paralleler Fahrzeug-Poller.

Ab 0.8.1 teilen Stationen derselben Linie, Richtung und Fahrplanbasis einen kanonischen Tracker über die gesamte Richtung. Beim Wechsel werden vorhandene Quellen, Bestätigungen und Fahrtkennungen weiterverwendet; fehlende fremde Halte sind keine neue Leerbestätigung. Nur der aktuell ausgewählte Stationsbereich erzeugt eine begrenzte Anfrage; vorhandene andere Linien bleiben passiv. Überlappende gleichzeitige Stationsaufrufe teilen dieselbe laufende Anfrage. Quellen-Cacheablauf plus Reserve, 30 Sekunden ab Anfragebeginn und längere Fehlerpausen werden erhalten. Keine zusätzlichen Ganzlinien-Hintergrundscans auf der Uhr.

Die Uhr hält höchstens vier Antworten mit jeweils höchstens 65.536 Zeichen für fünf Minuten im Activity-Arbeitsspeicher. Wiederöffnen, Detail/Zurück und die optionale Karte setzen diesen Stand und die gemeinsame Abrufsperre fort. Lesen verjüngt weder Quellenzeit noch Fahrzeugalter. Linie/Richtung/Station/Modus sind im Cacheschlüssel getrennt. Wechsel beendet die bisherige aktive Anfrage, verspätete Antworten ändern die neue Ansicht nicht. Prozessende darf diesen flüchtigen Cache verlieren.

Bis tatsächlich sichtbare Fahrzeuge vorhanden sind, erscheinen nur Prognose, kurzer verständlicher Status, ein sechs dp hoher Fortschrittsbalken und der nächste Abgleich. Das leere Schema entfällt. Die Fortschrittsstufen stammen aus derselben Readiness-Berechnung wie in der PWA. Gehaltene bzw. ältere Lagen bleiben grau und verschwinden nach 90 Sekunden; ein Quellenfehler erneuert ihre Position oder Zeit nicht. Nicht unterstützte Verbindungen behalten normale Abfahrtsaktualisierungen.

Öffentlicher Schätzzustand liegt nur kurz im Worker-Speicher: höchstens vier Linienpakete und 24 Liniensitzungen mit je höchstens 24 Zielboards, nach fünf Minuten unbenutzte Sitzungen entfernen. Keine Gerätekennung, Favoritennamen, Nutzerkoordinaten oder dauerhafte Fahrtgeschichte. Ein Worker-Neustart darf eine erneute Bestätigung erfordern. Wiederholte Cacheantworten sind keine zweite Quelle. Fehler und Retry-After werden berücksichtigt. Der normale gemeinsame 30-s-Abstand und der optionale 90-s-Ultra-Sparmodus bleiben auf der Uhr wirksam.

## Veröffentlichung und Prüfung

Paket und ursprüngliche Release-Signatur bleiben erhalten; 0.9.1 ist Code 32. Der Update-Download und die Installer-Übergabe aus 0.7.4 bleiben bestehen. Das Tile verwendet AndroidX Tiles 1.4.1 / ProtoLayout 1.2.1; die ursprüngliche Datei `firebase-dependencies.json` hält aus Kompatibilitätsgründen jetzt auch diese nativen Abhängigkeiten und ihre SHA-256-Prüfsummen fest.

Vor Veröffentlichung: native Tests, Originalsignatur, APK-Metadaten, zipalign, Größe/Hash und öffentlicher Bytevergleich. Zusätzlich auf der physischen Uhr: Update ohne Deinstallation, Schriftgrößen, Kartenzoom/Drehkrone/Back, echter GPS-Fix, Tile hinzufügen und Vordergrund-/Display-aus-Verhalten prüfen.

## Einstellungen finden

Am Ende der Hauptansichten steht der bisherige Mehr-Zugang ab 0.8.2 als **Einstellungen** mit Zahnrad. Der Menüpunkt **App & Updates** enthält die Updateprüfung, **Favoriten** den PWA-Import. Der Rückweg führt weiterhin zur vorherigen Nähe-/Favoriten- oder Routenansicht. Keine neue Zeile über den Abfahrten.

## Offline ab 0.9.0

Einstellungen → Offline-Fahrplan zeigt Gültigkeit und manuelle Erneuerung. Vollständige Wiener Sollzeiten sind bereits mit der APK verfügbar, auch für Nähe, Stations-/Linienfavoriten und importierte Routen. Fester Ablauf in Wiener Zeit; kein Verlängern durch Download oder Neustart. Ohne Netz GPS sofort und bis zu 90 Sekunden suchen; letzte echte Position höchstens zehn Minuten nur im RAM behalten. [Kalender-, Update- und Standortvertrag](wear-offline.md).

## Karte ab 0.9.1

Liste bleibt oben immer erreichbar. Die gewählte Linie beschränkt Zeichnung, Antippen und Liste auf die angezeigte Strecke. Stationsaktionen → Alle Stationen zeigen stellt den allgemeinen Katalogfilter wieder her. Eigene Position und gewählter Halt bleiben erhalten. [Prüfung und Grenzen](wear-os-release-0.9.1.md).
