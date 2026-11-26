# Willkommen bei Foama

[Öffentliche Willkommensseite](https://foama-wien.endruuu.chatgpt.site/willkommen.html)

## Besucherführung

Zum Einstieg zeigt die Seite den Routenvergleich vom Westbahnhof zum Karlsplatz. Darauf folgen die Fußwegkarte am Stephansplatz und zwei Wear-OS-Ansichten zur nächsten Abfahrt. Alle vier Aufnahmen lassen sich in Originalgröße öffnen. Das Städtepanorama steht beim Vergleich für Wien, Graz, Linz und Salzburg. Die vier Stadtlinks öffnen den jeweiligen Vergleich mit `?stadt=`.

Unter dem abschließenden App-Link steht die freiwillige Unterstützung für die Serverkosten. Buy Me a Coffee und PayPal öffnen jeweils den Anbieter. Die Original-QR-Codes stehen unter „QR-Codes anzeigen“ und werden bei Bedarf geladen.

## App und Installation

Die PWA bleibt unter ./ mit derselben Manifest-ID, start_url und scope. Bestehende installierte Apps starten im Monitor. Die Einladung über App teilen führt zu einer festen öffentlichen Willkommen-Adresse. Sie übernimmt weder die aktuelle URL noch Standort-/Favoritendaten oder QR-Fragmente.

Die Willkommensseite und die übrigen Seiten aus dem Footer laden `site-theme.js` vor den Styles. Das Skript übernimmt Hell, Dunkel, Retro oder die Systemeinstellung. `site-pages.css` enthält die gemeinsame Kopf- und Fußzeile sowie die Textkarten für Lizenzen, Impressum und Kontakt.

`welcome-page.mjs` bindet die vorhandene Installationshilfe ein und registriert über HTTPS den Service Worker. Der native Installationsdialog steht bereit, wenn der Browser `beforeinstallprompt` bereitstellt. Die Seite öffnet ihn nach einem Klick und zeigt zusätzlich die gerätespezifischen Anleitungen.

## Pflege

Versionsnummern und „Neues in Foama“ kommen aus `pwa/update.json`. Bei Änderungen an den Hauptfunktionen auch die Übersicht, FAQ und betroffenen Screenshots prüfen. Für Aufnahmen öffentliche Beispielorte verwenden. Grundlage für Stadt-, Offline- und Wear-Angaben sind `STATUS.md` und `staedte.html`.

## Suchmaschinen und Impressum

Der Abfahrtsmonitor und die Willkommensseite liefern Titel, Beschreibung und kanonische Adresse direkt im HTML. Die Willkommensseite beschreibt Foama als Webanwendung im JSON-LD und enthält Open-Graph-Metadaten für Linkvorschauen. `robots.txt` verweist auf `sitemap.xml` mit den wichtigsten öffentlichen URLs.

Beide Seiten verlinken auf das Impressum. Telefon und E-Mail erscheinen bei bewusstem Formularabruf. Die Serverkonfiguration ist unter [Konfiguration](configuration.md#kontakt-im-impressum) dokumentiert.

## Fahrzeuge im Anflug

Reguläre Funktion für 165 Wiener Linien: U-Bahn, Straßenbahn und Bus in Karte, Schema und Stationsausschnitt. Der eigene Bereich verlinkt direkt zur Anzeige und zur Erklärung im Städtevergleich; dort öffnet der Fragmentlink die passende FAQ. Die Illustration ist ausdrücklich ein Beispiel und fragt keine Live-Daten ab. Positionsschätzung aus Stationsprognosen sowie die Beschränkung auf die Smartphone-PWA/Wien werden erklärt; Graz, Linz und Salzburg erhalten keine unzutreffende Fahrzeugverfügbarkeit. Keine experimentelle Produktkennzeichnung. Neue Logoentwürfe bleiben bis zur Auswahl des Nutzers separate Vorschläge.
