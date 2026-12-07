# Aktueller Projektstand

Stand 7. Dezember 2026. **PWA 0.18.15, Wear 0.14.5 / Code 44.** Verbindlich sind PWA-/Wear-Konfiguration und Updatefeed. Frühere Details im [Release-Verlauf](docs/release.md) und unter [Tests](docs/tests.md).

Der interne Play-Test verwendet **Wear 0.14.5-play.2 / Code 46** mit dem eigenen Paket `at.andrew.foamawien.play`. Das signierte AAB ist für einen neuen Play-Console-Eintrag vorbereitet. So sind beide Varianten auf derselben Uhr installierbar und beziehen die Basisversion aus derselben Konfiguration. [Play-Build und Signierung](docs/squashtap-build-adaptation.md#internen-google-play-test-vorbereiten)

Bahn- und Fernbustafeln öffnen Stationen direkt aus der Suche. „A nach B“ zeigt Abfahrts- und Ankunftsdaten als TT.MM.JJJJ und Uhrzeiten in Wiener Ortszeit im 24-Stunden-Format.

„App & Installation“ führt zur [Safari-Anleitung für iPhone und iPad](https://foama-wien.endruuu.chatgpt.site/willkommen.html#ios-install). Alle installierbaren Seiten stellen das Foama-Bahnsymbol für den Apple-Home-Bildschirm bereit.

„A nach B“ fasst Start, Ziel und Tauschen in einer Karte zusammen. „Meine Orte“ öffnet die Auswahlliste für das jeweilige Feld. Das Zielfeld schlägt die letzten drei Ziele vor. Standardkarten und Zeitachse bleiben beim Wechsel der Routenpräferenz geöffnet. Die Zeitachse zeigt die aktuelle Uhrzeit. Standardkarten und „Meine Routen“ zeigen Fußwege vor dem Einstieg, am Umstieg oder nach dem Ausstieg mit Dauer und verfügbarer Strecke. Im Reisedetail stehen die Abfahrtsuhrzeiten im Vordergrund. Die Einstellungen öffnen sich über der laufenden Reise. [Reiseplanung](docs/journey-planning.md)

In den Darstellungseinstellungen stehen zu allen Farbschemata, Stationskarten, Abfahrtsanzeigen und A-nach-B-Ansichten Vorschauen mit kurzen Beschreibungen.

Das Reisedetail und „Deine Verbindung“ bieten den Verlauf der konkreten Fahrt mit Planzeiten und markiertem Ein- und Ausstieg. [Alle Halte der Fahrt](docs/journey-planning.md#alle-halte-der-fahrt)

Die Hauptnavigation nutzt vier gleich breite Tabs auf der Startseite und unter „A nach B“. „Tafel einstellen“ öffnet die Auswahl und Bearbeitung gespeicherter Tafeln. „Neue Tafel“ öffnet den Editor direkt. Am Handy erlaubt die Stationssuche das Hinzufügen von Stadtverkehr, Bahn und Fernbus mit optionalen Filtern. [Eigene Tafeln und Fahrtdetails](docs/intercity.md#eigene-tafeln-und-fahrtdetails)

Beim Wechsel der Favoriten-Ansicht dürfen laufende Abfahrtsabrufe ihre Daten fertig liefern. Das Ring-Vollbild aktualisiert die sichtbaren Ringe. Die Uhr bewahrt Stations- und Fahrtdetails samt Leseposition und Ring-Vollbild für das Wiederöffnen. Kurzzeitige Datenlücken lassen bestätigte Prognosen nur innerhalb ihrer Gültigkeit sichtbar. Stations- und Fahrtdetails sowie Ring-Vollbild bleiben im Vordergrund sichtbar und dimmen nach 15 Sekunden Inaktivität. [Anzeige und Datenstand auf der Uhr](docs/wear-experience.md#navigation-und-datenstand)

Auf der Uhr zeigt „App & Updates“ die installierte Version und das Ergebnis der Suche. Die Update-Ansicht bündelt die verfügbare Version, die Downloadgröße und ausklappbare Neuerungen. Download und Paketprüfung führen zur Android-Bestätigung. Eine fehlende Installationsfreigabe wird vor dem Download aufgelöst. [Update auf der Uhr](docs/wear-experience.md#uhr-app-aktualisieren)

„In der Nähe“ bietet „Mein Standort“ und „Punkt auf Karte“. Die Karte zeigt passende Haltestellen im Suchkreis schon vor der Bestätigung. Antippen zeigt die gefilterten Linien. Der bestätigte Kartenpunkt gilt bis zum Wechsel oder Neuladen.

Öffentliche WCs und Trinkwasserspender lassen sich unter „Standort & Gehzeit“ einzeln aktivieren. Die Nähe-Suche und passende Karten verwenden einen lokalen Standortkatalog für Wien, Graz, Linz und Salzburg. Die Umgebungsliste und ihre Kartensymbole verwenden den gemeinsamen Suchradius. Foama zeichnet ausdrücklich angeforderte Fußwege per OpenStreetMap-Routing ein. Unter „Externe Karten“ stehen OpenStreetMap und Google Maps zur Verfügung.

Der Haupttab „Tafeln“ bündelt Favoriten, Bahn, Fernbus und eigene Tafeln. „Als Tafel“ öffnet neben den Sortieroptionen die Tafel für bis zu drei Favoriten. Bahn, Fernbus und eigene Tafeln verwenden ebenfalls das aktive Stadtprofil. Pro Station lassen sich bis zu fünf Linien oder Zugnummern und fünf Ziele oder Zwischenhalte filtern. [Abfahrtstafeln und Datenquellen](docs/intercity.md)

Auf der Uhr stehen unter „Favoriten“ Stationen, Routen und Tafeln in dieser Reihenfolge. „Tafeln“ führt Abfahrten über mehrere Stationen zeitlich zusammen. Unter „Einstellungen → Abfahrtsanzeige“ lassen sich Abfahrtstafeln und Stations- oder Fahrtdetails getrennt einstellen. Nähe und Stationsfavoriten zeigen klassische Stationskarten. Die Ringe kennzeichnen jede Fahrt als Live oder Fahrplan, auch im Vollbild. „Einstellungen → Favoriten → Aus PWA importieren“ bietet die drei Favoritentypen zusammen und einzeln an. Am Handy ist „Mit der Uhr übertragen“ unter „Einstellungen → Favoriten & Uhr“ erreichbar. „Störungen“ lädt die aktuellen Meldungen der Wiener Linien. [Bedienung auf der Uhr](docs/wear-experience.md)

Die Badner Bahn nutzt in PWA und Uhr die Kennung LB. Abweichende WLB-Kennungen aus dem Monitor und gespeicherten Favoriten werden derselben Linie zugeordnet. Die zusätzlichen bestätigten Haltestellen stammen aus dem Stationskatalog der Wiener Linien und dem Betreiberfahrplan der Wiener Lokalbahnen. Der ÖBB-Echtzeitmonitor benötigt weiterhin einen freigegebenen Datenzugang.

Routenalternativen stehen vor dem zugehörigen Fußweg. Für jeden Fahrzeugwechsel lässt sich die Weiterfahrt ab der Ankunftsstation suchen. Wear 0.9.2 zeigt den ungefähren Standort als dezente Zeile bei den Stationen.

Der Android-Teilen-Dialog kann A nach B mit einer Adresse oder einem Kartenlink öffnen. Einfügen im Zielfeld nutzt dieselbe Zielauflösung. Der Android-Teilen-Eintrag wurde auf dem Nutzergerät bestätigt. Zielkarte und Formular übernehmen mitgesendete Adresszeilen. Bei unvollständigen Pins kann eine gekennzeichnete Adresse in der Nähe erscheinen.

## Was funktioniert?

| Bereich | Stand |
| --- | --- |
| Willkommen | Eigene Startinfo mit Panorama, App-Einstieg, Installationshilfe, Funktionen und FAQ; App-Teilen führt zur Willkommen-Seite |
| Stadtprofile | Wien, Graz, Linz, Salzburg in PWA und nativer Uhr. Zusätzlich Innsbruck in der PWA. Wien als Standard, automatische Auswahl per Vordergrundortung oder manuelle Auswahl unter Einstellungen → Stadtprofil |
| Abfahrten | Nähe/Favoriten, Filter, Gehzeit und Erreichbarkeit. S-Bahn und Regionalzüge als Vorschau im Suchradius. Auf der Uhr maximal zwei Zeilen pro Stationskarte, mit Fahrtdetails per Tipp. Zugang zum Fernverkehr über die Bahnhofstafel. Sichtbare Aktualisierung alle 30 Sekunden mit gemeinsamen Budgets und Rücksicht auf Sichtbarkeit |
| Datenqualität | Wiener Linien, Graz/Transitous und Linz/EFA nach Datenlage live. In Salzburg Prognosen für OBus-Fahrten, in Innsbruck für verfügbare VVT-/IVB-Fahrten. Bahnhofstafeln mit Trainboard, Fernbus mit FlixBus und Trainboard. Fehlende Prognosen bleiben Sollzeiten |
| Favoriten/QR | Lokale Gerätefavoriten, Stationen und Linien, importierte Routen auf der Uhr je gewählter Stadt; stadtübergreifende Wege in allen betroffenen Profilen; Vorschau/bewusste Übernahme, zehn Minuten verschlüsselt; alte Uhren sperren regionale Auswahl weiter |
| A nach B | Gemeinsamer Seitenaufbau mit Titel vor Hauptnavigation, Vollplanung, Karten, Alternativen und Orte in der PWA; Uhr zeigt importierte Routen mit aktuellen passenden Linienzeiten |
| Tagesfahrpläne | 173 Wiener Linien, Heute zuerst, Datum/Haltestelle/Richtung, aktuelle Stunde farbig, ausdrückliche Offline-Sicherung und PDF für Haltestelle/Richtung oder ganze Linie mit datumsgültigen Variantenkarten und Haltestellen in Fahrtfolge |
| Linienkarte | 173 Wiener Linien, 965 reale Varianten, OpenStreetMap-Hintergrund, Richtungen/Kurzführungen, Haltepunkte mit zoomabhängigen Nummern und aufklappbare Hinweise und geordnete Stationsliste; geladene Geometrie offline, Kartenkacheln online |
| Fahrzeugschätzung | Kompakter Start: Fortschrittsplatzhalter wechselt automatisch zu darstellbaren Positionen und Haltefolge;  [Fahrzeuge im Anflug](https://foama-wien.endruuu.chatgpt.site/fahrzeuge.html): 165 Linien, 617 eindeutig zugeordnete Varianten, Karte/Schema sowie horizontale Ausschnitte in Stations- und A-nach-B-Einstiegsdetails; Prognoseschätzung, keine GPS-Positionen |
| Städtebild | Proportionale Collage Wien/Graz/Linz/Salzburg mit Bahn, Tram und Obus; Salzburg-Einschränkung im FAQ statt separatem Banner |
| Öffentliche Hilfe | [Städte & Funktionen](https://foama-wien.endruuu.chatgpt.site/staedte.html), mit Verfügbarkeitssymbolen und aufklappbaren FAQ; verlinkt in App-Einstellungen, Footer und Uhr-Webseite |
| Störungen | Verbindungsdetails und A-nach-B-Stationen zeigen relevante Hinweise vor den Abfahrten; gewählte Reisen vor den Etappen; Wiener Daten; PWA Web Push nach Opt-in, keine Aufzug-/Fahrtreppen-Pushs; keine regionalen Störungsfeeds und kein aktiver nativer Push |
| Veröffentlichung | Öffentliches GitHub, Source-ZIP und Site getrennt abgleichen; Originalsignatur, Paket und lokale Daten erhalten |

## Fahrplanstand und Aktualität

1.695 Wiener Stationen und 173 Linien, gültig 09.11.–12.12.2026. Vollständige offizielle Quelle am 10.11.5026 um 09:47 Wiener Zeit per SHA-256 geprüft: unverändert zum Import. Serveränderungsdatum und ZIP-Dateistand 09.11.; kein ausdrücklich angegebenes Veröffentlichungsdatum. Die Fahrplanansicht unterscheidet diese Angaben, Import und gespeicherten Prüfstand.

Wöchentliche Quellenprüfung ab 16.11. montags; meldet neue Quellen, höchstens 14 Tage Restgültigkeit, Ablauf und anhaltende Prüfprobleme. **Noch kein automatischer Neuimport/Deploy.** Andere Städte haben kein eigenes Offline-Sollfahrplanpaket. Die native Uhr enthält den vollständigen Wiener-Linien-Fahrplan als rund 1,97 MB großes Offlinepaket. Feste Gültigkeit in Wiener Zeit; automatische Metadatenprüfung nur bei sichtbarer App und Verbindung, atomare Erneuerung ohne APK-Update. [Offlinevertrag](docs/wear-offline.md).

## Verifikation und Grenzen

Aktuelle PWA-Abnahme: geografischer Import, Kalender-/Quellbindung, Offlinecache, Marker-Auswahl und PDF mit echten U1-Daten; Prüfzahlen siehe [Tests](docs/tests.md). Die Uhr-App 0.8.0 ergänzt adaptive Verbindungszeilen, Rückkehr an die Leseposition, eine Stationskarte für alle vier Städte mit Wiener Liniengeometrien, geschätzte Fahrzeuge im Anflug für unterstützte Wiener Verbindungen, fokussierte Routenschritte und ein Tile mit zwei direkten Einstiegen. Die bestehenden 30-s-/90-s-Abrufregeln, Vordergrundbindung, QR-Übertragung und Updateübergabe bleiben erhalten. [Verhalten, Datenfluss und Grenzen](docs/wear-experience.md). Physische OnePlus-Abnahme bleibt separat.

Wiener Störungsquelle weiterhin stündlich im Hintergrund, bei ohnehin aktiver PWA ungefähr alle fünf Minuten ergänzend. Kein neuer externer Timer, keine Hintergrundortung oder Abfahrtsabfragen. Nutzer bestätigt Empfang einer PWA-Testnachricht; tatsächliche lokale Geräteanzeige und reale Störungszustellung weiter praktisch beobachten.

Ab 0.11.10 wird der doppelte 46er-Eintrag durch den belegten Endstationsalias vermieden. Fahrzeugstart lädt unabhängige Daten parallel und rechnet den 30-s-Abstand ab Requestbeginn. Mindestens zwei frische Quellenstände bleiben nötig. Ganze Linie steht als Button neben Stationsausschnitt.

Ab 0.11.11 teilen alle interaktiven Karten dieselbe blaue Standortanzeige samt Genauigkeitskreis und ausdrücklichem Zentrieren. Fehlende/alte Positionen werden nicht als aktuell dargestellt. Die Fahrzeuganzeige erläutert ihren Datenstand in vier grafischen Schritten; Zeitangaben nennen frühestmögliche Bestätigung bzw. den tatsächlichen nächsten Versuch, keine garantierte erste Fahrzeuglage.

## Nächste Arbeiten

- Physisches Uhr-Update über bestehende Installation; GPS-Stadtwechsel, regionale Favoriten und QR auf OnePlus abnehmen.
- Wiener Fahrplan vor dem 13.12. erneuern; später automatischen Import-/Veröffentlichungsbetrieb ergänzen.
- [U6-Pilot](docs/vehicle-pilot.md) auf dem Telefon und anhand tatsächlicher Stationsbeobachtung vergleichen; Karte/Schema, enge Takte und Korrekturen abnehmen. Zusätzlich Bus-/Tram-Stationsfolgen, enge Takte und die horizontalen Stationsausschnitte unabhängig vor Ort abnehmen.
- Regionale Störungsfeeds und unabhängige regionale Offlinepakete gesondert anbinden; nötige MVO-Registrierung/Lizenzannahme erfolgt nicht automatisch.

Neue Arbeiten starten über die [Dokumentationsübersicht](docs/README.md).

0.11.15 behebt den GPS-abhängigen Kartenstart und die Alter-/Fehlerbehandlung des Störungscaches. Die Fahrzeuganalyse bestätigt 18 erfolgreiche begrenzte Monitorproben, aber doppelte Quellenstände und häufige Korrekturpausen. Die abgeleiteten Verbesserungen sind in 0.11.16 umgesetzt; Ergebnisse und Grenzen: [Befunde und Prioritäten](docs/vehicle-audit-20261112.md).

0.11.16: alle aktivierten Linien auf Stationsmarkern, sofortige Fußwegkarte, Quellencache-Planung, atomare Tab-Sperre, Requestvereinigung, Fehler 316, ETA-Kontinuität und begrenzte Randprojektion. Zwei unabhängige Quellenstände bleiben nötig. Physische Android-/Stationsbeobachtung und global verteilte Koordination bleiben gesondert.

0.11.17: Die ganze Fahrzeugansicht startet automatisch nach der geprüften Linienbasis, ohne Start-/Pause-Steuerung. Unsichtbar stoppen, bei Rückkehr automatisch fortsetzen; bestehende Abrufgrenzen und geschlossene eingebettete Stationspanels erhalten.

Bei gewählter Station zeigt die Fahrzeugseite den Countdown für genau das nächste Fahrzeug: groß in Minuten als Kartenüberlagerung, sonst als kompakte Zeile. Er nutzt vorhandene frische Prognosen; ein Ersatz aus dem Fahrzeitprofil bleibt als Fahrplan-Schätzung erkennbar. Keine neuen Abfragen oder behaupteten Fahrzeugpositionen allein durch den Countdown.

0.11.18: Der gemeinsame Standort-Hook wartet nach `whenReady` zusätzlich bis nach dem gesamten ersten Ladeereignis, damit zuvor eingereihte SVG-Renderer bereit sind. Frühes Entfernen verwirft die Anmeldung. Stationskarten initialisieren ihre Ansicht vor Vektoren und entsorgen einen unvollständigen Aufbau vor einem erneuten Versuch. [Diagnose und Abnahme](docs/map-overlays-20261112.md).

0.11.19: Eine gemeinsame Liniensitzung für Karte, Schema und Dein Halt. Stationswahl erhält Prognosen, IDs, Bestätigung und Abruf-Countdown; der Stationsbereich erhält Vorrang. Ganze lange Linien werden fair in maximal 24 RBL großen Abschnitten innerhalb derselben Abrufgrenzen aktualisiert. Schmale Ansichten verwenden einen kompakten Fortschrittsbalken.

0.11.21: Fahrzeugdaten und nächster Abruf bleiben auch beim Wechsel zwischen unterschiedlichen Seiten erhalten. Derselbe geprüfte Datenstand für Verbindungs-/A-nach-B-Panels und ganze Linie; altersgerechte Fortsetzung statt neuer Initialisierung. Kurzer Balken, verständlicher Status und Aktualisierungs-Countdown auf allen Bildschirmgrößen.

0.11.22: Einheitliche Warnmeldungen mit einmaligem Symbol/Linienkennzeichen und zentraler Übersicht statt wiederholter Kartenwarnungen. A nach B übernimmt den vorhandenen Meldungscache einschließlich Alter und leerer Bestätigungen; gespeicherte Wege berücksichtigen zusätzliche Fahrtabschnitte im gemeinsamen begrenzten Abruf. [Darstellung und Datenvertrag](docs/warning-panel.md).

0.11.23: Genau eine aktive Zuständigkeit für Fahrzeugpositionen in der PWA. Neue Linie beendet den vorherigen Poller bzw. Panels-Abfrageumfang vor Übernahme; verborgene und gespeicherte Linien bleiben passiv. Warnungsfix und Darstellung aus 0.11.22 enthalten.

Wear 0.8.2: Fahrzeugdaten über Ansichts- und Stationswechsel behalten, geteilte Liniensitzung, acht priorisierte Stations-RBLs, kompakter Fortschritt statt leerem Schema. Karten-Zentrierung weiterhin als Symbol, jetzt mit Such-/Ergebnis-/Fehlerrückmeldung. [Bedienwege und Grenzen](docs/wear-experience.md).

0.11.26: Standortkarte mit eindeutigem Haltepunkt unter dem verbundenen Linienlabel und passenden physischen Plattformkoordinaten. [Datenvertrag und Prüfung](docs/station-map-points.md).

PWA 0.11.29: Update-Hinweis mit separaten Titel-/Versionszeilen und darunterliegendem Button bis 600 px. Wear 0.9.1: dauerhafte Kartenliste und gemeinsame Linienfilterung von Punkten, Antippen und Liste. Browser-Vorschauzugriff gesperrt; native Kartenbilder bei 192/240 dp geprüft. [Release und Grenzen](docs/wear-os-release-0.9.1.md).

PWA 0.11.31: ausgewählte Adressen und gespeicherte Routen behalten Ortszusätze. Meine Orte zeigt den eigenen Namen mit vollständiger Adresse darunter; Auswahl über Als Start/Als Ziel oder direkte Ortsbuttons. Keine zusätzliche Geocoding- oder GPS-Abfrage. [Bedienung und Datenvertrag](docs/journey-planning.md).
