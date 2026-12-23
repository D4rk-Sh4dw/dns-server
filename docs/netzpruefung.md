# Netzprüfung

Die Seite **Netzprüfung** (`/exposure`) beobachtet nur. Sie blockiert nichts, ändert keine Geräte, kein AdGuard, kein OPNsense und keine DNS-Einträge. Alle Teile sind standardmäßig aus.

## Teile

- **Offene Dienste:** prüft nur eigene Geräte aus der Geräteliste (private IPv4-Adresse, innerhalb von 24 Stunden gesehen). Es wird nur eine TCP-Verbindung geöffnet und sofort geschlossen, nichts gesendet. Der erste erfolgreiche Durchlauf ist die Vergleichsbasis; neue Ports werden erst nach einer zweiten Prüfung nach 5 Sekunden gemeldet.
- **Zertifikate:** liest das Zertifikat eines Zieles per TLS, ohne es zu vertrauen. Selbst ausgestellte Zertifikate werden nur angezeigt, nicht gemeldet.
- **Von außen:** liest Portweiterleitungen aus OPNsense, prüft CNAME-Ziele in Cloudflare und fragt – nur wenn ausdrücklich eingeschaltet – crt.sh nach öffentlichen Zertifikaten. Dabei verlässt der Domainname das eigene Netz.
- **UPnP:** Von Geräten selbst eingerichtete UPnP-Weiterleitungen sind nicht enthalten.
- **Blockierte Ziele:** Blockiert AdGuard ein Ziel im Modus „NXDOMAIN“, kann ein CNAME-Ziel wie ein verwaister Eintrag aussehen.

## OPNsense-Rechte

Für die Portweiterleitungen braucht der API-Benutzer Leserechte auf die Seite **Firewall → NAT → Port Forward** (die Abfrage `search_rule` dieser Seite). Fehlt das Recht, zeigt die Seite den Code `missing_permission`; eine ältere OPNsense-Version ohne diese Abfrage zeigt `not_supported`. Weitere Rechte werden für diesen Teil nicht benötigt.

## Dateien

- Konfiguration: `exposure-config.json` im Config-Verzeichnis (0600).
- Ergebnisse: `exposure-state.json` im Daten-Verzeichnis (0600). Eine beschädigte Datei ist ein Fehler und wird nicht still überschrieben.
