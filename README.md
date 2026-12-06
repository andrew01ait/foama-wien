# foama-wien

Öffis, die du noch erreichst. Abfahrtsmonitor als installierbare Smartphone-PWA mit Profilen für Wien, Graz, Linz, Salzburg und Innsbruck. Die native Wear-OS-App unterstützt Wien, Graz, Linz und Salzburg.

[**Foama Wien – Willkommen**](https://foama-wien.endruuu.chatgpt.site/willkommen.html) · [**Städte & Funktionen**](https://foama-wien.endruuu.chatgpt.site/staedte.html) · [**PWA öffnen**](https://foama-wien.endruuu.chatgpt.site/) · [**Uhr-App**](https://foama-wien.endruuu.chatgpt.site/wear.html) · [**GitHub**](https://github.com/andrew01ait/foama-wien) · [Dokumentation](docs/README.md)

## Funktionen

- Uhr-App 0.9.2: dezenter Standorthinweis bei ungenauer Ortung; vollständiger Wiener Offline-Fahrplan mit festem Gültigkeitsdatum und robusterer GPS-Suche ohne Internet; adaptive Abfahrten, Stationskarte, geschätzte Fahrzeuge im Anflug, fokussierte Routenschritte und Schnellzugriff-Tile. [Bedienung und Grenzen](docs/wear-experience.md).

- Standortkarte mit sichtbaren Haltepunkten, verbundenen Linienlabels und Plattformkoordinaten aus dem vorhandenen Wiener Fahrplan. [Details](docs/station-map-points.md).
- Aktueller Standort als blauer Punkt mit Genauigkeitskreis auf allen interaktiven Karten, soweit freigegeben und frisch verfügbar; eigener Knopf zum Zentrieren.
- Fahrzeuge im Anflug erhalten Prognosen und Fahrtkennungen beim Wechsel zwischen Verbindungsdetail, A nach B und ganzer Linie. Ein kleiner Ladebalken mit verständlichem Status und nächster Aktualisierung wechselt automatisch zur Fahrzeugansicht.
- Einheitliche Warnmeldungen in Übersicht, Verbindungsdetail und A nach B, mit Quellenstand und aufklappbaren Details ohne doppelte Symbole. Gespeicherte Wege übernehmen vorhandene Warnungen sofort beim Öffnen.
- Live-Abfahrten in der Nähe mit Gehzeit, Erreichbarkeit und zwei nächsten Abfahrten.
- Unter „In der Nähe“ lässt sich der Ausgangspunkt zwischen aktuellem Standort und einem Kartenpunkt umschalten. Stationen, Linien und Abfahrten folgen dem gewählten Suchradius.
- Öffentliche WCs und Trinkwasserspender lassen sich getrennt einblenden. Die Symbole neben „Karte“ öffnen die Suche mit dem eingestellten Radius. „Fußweg anzeigen“ zeichnet die Route in Foama ein.
- Abfahrtstafel für bis zu drei Favoriten mit farbigen Linien, Wiener Punktschrift für den Countdown, Datenstand und einstellbarer Gehzeit und Reserve pro Haltestelle. Auf breiten Fenstern stehen mehrere Favoriten nebeneinander.
- Eigene Abfahrtstafeln mit frei benennbaren Stationsgruppen, Filtern und optionalem Kartenstartpunkt für Gehzeiten.
- Bahn- und FlixBus-Abfahrtstafeln für alle fünf Städte, mit Fahrplan, Prognose und Gleis oder Bussteig, sofern bekannt. Siehe [Datenquellen und Fahrplanimport](docs/intercity.md).
- Innsbruck mit Bus und Tram. Der Salzburger Stadtmonitor zeigt Live-Prognosen für den OBus.
- Zusätzliches Farbschema „Retro“ unter Einstellungen → Darstellung.
- Fixierter Foama-Kopf mit Teilen, Einstellungen und einer Trennlinie in allen Farbschemas.
- Badner Bahn als gemeinsame Linie LB in PWA und Uhr, mit bestätigten Haltestellen von Wien bis Baden und Unterstützung vorhandener WLB-Favoriten.
- Lokale Favoriten für ganze Haltestellen, einzelne Linien/Richtungen und A-nach-B-Wege.
- In Google Maps einen Ort teilen oder auf einer Webseite eine Adresse markieren und „Teilen“ wählen. Die installierte Android-PWA zeigt in A nach B den geteilten Pin und die mitgesendete Adresse mit Hausnummer, PLZ und Ort. Kopierte Adressen und Kartenlinks lassen sich direkt ins Zielfeld einfügen. [Hilfe zum Android-Teilen](https://foama-wien.endruuu.chatgpt.site/willkommen.html#android-teilen)
- Routenplanung mit vollständigen Adressangaben, eigenen Orten als Start/Ziel, Karten, Alternativen vor dem Fußweg und Weiterfahrtssuche an jeder Umsteigestation. Die Reiseübersicht zeigt Gesamtzeit, Linien und Umstiege als Schema.
- Die Zeitachse in „A nach B“ vergleicht Verbindungen mit Fahrten, Fußwegen und Wartezeiten. [Anzeige umschalten](docs/journey-planning.md#zeitachse)
- Unter Einstellungen → Favoriten & Uhr lassen sich Stationen, Linien, Routen und eine eigene Tafel per QR übertragen. Der Dateiimport für Favoriten und Routen liegt ebenfalls bei den Favoriteneinstellungen.
- Dezente spätere Live-Zeitkorrekturen und Rollstuhl-Symbol bei ausdrücklich gemeldeter Fahrzeug-Barrierefreiheit in der PWA.
- Optionale PWA-Störungshinweise für Favoriten einschließlich Routen und Alternativen; ohne Aufzüge/Fahrtreppen.
- Tagesfahrpläne für 173 Wiener Linien mit Heute-Auswahl, farbiger aktueller Stunde und bewusster Offline-Sicherung ganzer Linien sowie PDF-Download für Tagesfahrplan oder ganze Linie.
- Geografische OpenStreetMap-Linienkarte für 173 Wiener Linien, mit Richtungen, 965 echten Varianten und antippbaren Haltestellen in Fahrtfolge.
- Fahrzeuge im Anflug: Fahrzeugschätzung für 165 Wiener Linien: Karte, Schema und horizontaler Stationsausschnitt mit temporären IDs. „Fahrzeuge im Anflug“ in Stations- und A-nach-B-Einstiegsdetails mit umschaltbarem Schema/Kartenausschnitt und lesbaren Kennungen wie U6 · 01.
- Teilbarer Städtevergleich mit grünen Haken, roten Kreuzen und aufklappbaren FAQ.
- Kompakte Einstellungen mit aufklappbaren Themen und Erklärungen direkt bei der Option.
- Uhr mit einheitlicher Favoritenansicht für Stationen, Routen und Tafeln, Vollbild-Abfahrtsringen, Einstellungen oben und Updatevorschau.

Aktueller App-Stand **PWA 0.18.10 und Wear 0.14.5**, nativer Versionscode **44**. Versionen stehen verbindlich in [PWA-Konfiguration](pwa/config.json), [Uhr-Konfiguration](wear/build-config.json) und [Updatefeed](pwa/update.json). [STATUS.md](STATUS.md) nennt Grenzen und offene Arbeiten.

## Entwicklung starten

Für Web-/Serverprüfungen: Node.js 22 und Python 3.12.

```sh
npm ci
npm test
python3 -m unittest discover -s tests -p '*test.py'
```

Die automatische GitHub-Prüfung führt Web-/Server-, Python- und JavaScript-Syntaxprüfungen aus. Native Android-Tests laufen getrennt im CLI-Build; ein grüner Web-Prüflauf bestätigt keine physische Geräteabnahme.

## Aufbau und Anleitungen

| Einstieg | Inhalt |
| --- | --- |
| [Entwicklung](docs/development.md) | Projektstruktur, Voraussetzungen, Tests und Vorschau |
| [Architektur](docs/architecture.md) | Datenflüsse, Speicher und Abrufgrenzen |
| [Konfiguration](docs/configuration.md) | Hosting-Bindings, Push und optionale Firebase-Einrichtung |
| [Deployment](DEPLOYMENT.md) | Site, APK, Versionsfeed und Release-Abnahme |
| [Uhr-Build](docs/squashtap-build-adaptation.md) | Android-CLI, Prüfung und Signatur |
| [GitHub und interne Quellen](docs/github.md) | Beiträge, Quellabgleich und Veröffentlichungsablauf |
| [Prüfprotokoll](docs/tests.md) | Tatsächliche Tests und verbleibende Geräteprüfungen |
| [Release-Verlauf](docs/release.md) | Frühere Änderungen und Abnahmen |

GitHub enthält Quellcode, öffentliche Referenzdaten und Dokumentation. Die laufende Site wird separat veröffentlicht; ein GitHub-Commit löst dort keinen Deploy aus. Der aktuelle Site-Bundler benötigt die passende öffentliche APK als lokale Build-Datei; siehe [Deployment](DEPLOYMENT.md). Private Schlüssel und Zugangsdaten bleiben außerhalb des Repositories.

## Daten und Datenschutz

Standort und Abfahrtsaktualisierung arbeiten nur bei sichtbarer App. Favoriten bleiben pro Gerät lokal. QR-Sitzungen laufen nach zehn Minuten ab; Push ist freiwillig. Routenplanung und ausdrücklich gestartetes präzises Routing nutzen externe Dienste und übertragen dafür die erforderlichen Eingaben. Die [Architektur](docs/architecture.md) beschreibt die Grenzen.

Der unabhängige Wiener Sollfahrplan ergänzt leere/fehlende API-Abfahrten, aktuell gültig bis 12.12.2026. Benötigte Stationspakete werden lokal gespeichert; keine Live-/Anschlussgarantie und noch kein automatischer Neuimport. [Fahrplanvertrag](docs/timetable-fallback.md). Wien bleibt Standard; automatische Erkennung bei sichtbarer App oder manuelle Stadtwahl ausschließlich in Einstellungen. [Stadtprofile und regionale Grenzen](docs/city-profiles.md).

Die Hintergrundprüfung für Störungen läuft derzeit stündlich, bei ohnehin aktiver App gegebenenfalls häufiger. Push ist auf Wunsch ausschließlich für die PWA vorgesehen. Sie verwendet Standard-Web-Push ohne eigenes Firebase-Projekt. Die Uhr zeigt importierte Routen mit aktuellen Etappenzeiten, führt aber keine eigenständige Vollroutensuche aus.

## Lizenz

Eigener App-Code: [MIT](LICENSE), Copyright 2026 Andrew Lindley. Daten, Bibliotheken, Karten und Dienste behalten ihre eigenen Bedingungen; siehe [Lizenzen](docs/licenses.md) und [Quellen](LICENSE-SOURCES.md). Frühere umfangreiche README-Stände bleiben im [Archiv](docs/history/README-before-github.md) erhalten.
