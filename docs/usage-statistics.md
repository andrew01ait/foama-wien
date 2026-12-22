# Foama Wien: Nutzungsstatistik

Der Admin-Bereich ist unter `/admin` erreichbar. Der Service Worker überlässt die
Admin-, Authentifizierungs- und Statistik-Routen immer dem Netzwerk. Der öffentliche
Zugang zu Foama wird nicht verändert.

- **Willkommensseite:** `/willkommen.html` zählt als Landingpage, sobald sie sichtbar geöffnet und die Meldung online angenommen wird. Aufrufe der App-Startseite,
  Asset-Downloads, API-Abrufe, Offline-Cache-Installation und interne Einbettungen
  sind keine Landingpage-Aufrufe.
- **PWA:** Gezählt werden Starts des sichtbaren, regulären Abfahrtsmonitors nach freiwilliger Zustimmung unter Einstellungen → App & Installation → Nutzungsstatistik. Ohne Verbindung
  nicht übertragene Starts fehlen. Die Zahl ist weder eine Installationszahl noch eine Zahl
  eindeutiger Personen; App-Nutzung auf Unterseiten wird nicht erneut als Start gezählt.
- **Austausch mit der Website:** Erfolgreich angenommene, verschlüsselte Uploads für
  den Geräteabgleich und den QR-Transfer zwischen Handy und Uhr. Erstellen, Koppeln,
  Lesen, Löschen, Konflikte, abgewiesene Pakete, APK-Downloads und Fahrplanabrufe erhöhen
  die Zähler nicht. Der Server bestätigt Annahme, nicht Abruf oder Übernahme am Zielgerät.
- **Wear OS:** Keine zusätzliche Messung in der Uhr-App, keine Play Console-Anbindung und
  keine Behauptung über aktive Installationen. Der Offline-Fahrplan bleibt unverändert.

Zu den Summen werden keine Kennungen für Personen oder Geräte, keine GPS-Positionen,
gewählten Stationen, Favoriten, Routen oder Abfahrtsanfragen gespeichert. Vergangene
Zahlen vor Aktivierung der Zählung werden nicht rekonstruiert.

## Funktionsnutzung und Gerätepaare

Eine zweite, separate freiwillige Zustimmung unter **Einstellungen → App &
Installation → Nutzungsstatistik** erlaubt das Mitzählen bewusst ausgelöster
Aktionen: gestartete A-nach-B-Planungen, geöffnete und gespeicherte Favoriten,
geöffnete Haltestellendetails in der Nähe und geöffnete konkrete Abfahrtstafeln.
Die App überträgt ausschließlich die Kategorie, niemals Ort, Route, Suchtext,
Inhalt oder Kennung eines Favoriten. Hintergrundabrufe und das bloße Öffnen der
Haupttabs zählen nicht. Ablehnen oder Widerrufen ändert die Einstellung für
App-Starts nicht.

Aktive Gerätepaarungen sind gekoppel­te, noch nicht abgelaufene Paare, weder
Konten noch eindeutige Nutzer:innen. Die Karte ist eine Momentaufnahme und hängt
nicht vom Abfragezeitraum der Diagramme ab.

Die Zeitverläufe zeigen Web-Nutzung, Datenaustausch und freiwillig gemeldete
Funktionsnutzung: täglich für 7 Tage, in Sieben-Tage-Blöcken für 30 oder 90 Tage. Die Momentaufnahme der Gerätepaarungen steht
unter den Nutzungsdaten und ist nicht nach Datum filterbar.

Für eigene Installationen muss die serverseitige Umgebungsvariable `ADMIN_OWNER_EMAIL_HASH` den SHA-256-Hash der normalisierten Betreiber-E-Mail enthalten. Ohne Konfiguration bleibt der Adminzugriff gesperrt. Betreiberwerte gehören nicht in den Quelltext. Die vertrauenswürdige Authentifizierungsschicht muss die Identitätsheader setzen und eingehende Client-Header verwerfen.
