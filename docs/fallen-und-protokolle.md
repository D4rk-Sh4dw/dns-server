# Fallen & Protokolle

Die Seite **Fallen & Protokolle** (`/sensors`) beobachtet nur. Sie blockiert nichts und ändert keine Geräte, kein AdGuard, kein OPNsense und keine DNS-Einträge. Alle Teile sind standardmäßig aus und laufen nur, solange der Sicherheitsmonitor eingeschaltet ist.

## Honeypot

Das Dashboard lauscht im Container auf festen Ports; diese sind nicht die echten Dienste:

| Dienst | Container-Port | gemeinter Port |
| --- | --- | --- |
| FTP | 12021 | 21 |
| SSH | 12022 | 22 |
| Telnet | 12023 | 23 |
| Windows-Dateifreigabe | 12445 | 445 |
| Remote-Desktop | 13389 | 3389 |
| VNC | 15900 | 5900 |

Eine Verbindung wird nur gezählt: Quelle, Dienst und Zeit. Das Dashboard sendet **kein Byte**, liest keine Nutzdaten in Protokolle oder die Zustandsdatei und schließt nach höchstens zwei Sekunden. Mehr als 50 gleichzeitige Sockets werden sofort geschlossen, aber weiter gezählt.

Damit Angriffe aus dem LAN ankommen, müssen die Ports zusätzlich in `docker-compose.yml` veröffentlicht werden (dort steht ein kommentiertes Beispiel). Kommentiere die gewünschten Zeilen aus **und** starte den Container neu mit `docker compose up -d`. Nutze die LAN-IP des Hosts. Diese Ports niemals aus dem Internet weiterleiten. Ist ein Port auf dem Host schon belegt (22 für SSH!), nicht mappen.

Die Netzprüfung meldet diese eigenen Honeypot-Ports einmal als neu. Das ist kein Angriff; markiere die Meldung als erledigt.

Eigene Adressen des Containers werden ignoriert. Kommt eine Verbindung über den Docker-Host (Standard-Gateway), ist der Absender nicht erkennbar; der Treffer wird mit „Absender nicht erkennbar (über den Docker-Host)“ gemeldet. Läuft gerade die Netzprüfung gegen den Docker-Host oder ist sie vor höchstens 30 Sekunden beendet, wird der Treffer ignoriert.

## Protokolle (Syslog)

UDP-Port **5514** im Container. In der Oberfläche müssen erlaubte Quellen als IPv4 oder CIDR eingetragen sein (mindestens `/8`, `0.0.0.0/0` wird abgelehnt); ohne Liste startet der Empfänger nicht. Andere Absender werden verworfen und nur gezählt. Höchstens 8 KB je Datagramm, höchstens 200 Nachrichten je Sekunde.

**Rohzeilen werden nie gespeichert, protokolliert oder angezeigt.** Je Absender gibt es nur letzten Kontakt, Anzahl Nachrichten und Anzahl fehlgeschlagener Anmeldungen. Benutzernamen sind angreifergesteuert und werden verworfen.

Erkannt werden Anmeldungen von OpenSSH, der OPNsense-Weboberfläche und Proxmox. Ab 10 Fehlern einer Quell-IP bei einem Absender in 10 Minuten gibt es einen mittleren Fund; eine erfolgreiche Anmeldung derselben Quelle nach mindestens 5 Fehlern ist hoch. „Failed password“ und „Invalid user“ desselben Versuchs zählen einmal.

UDP-Absenderadressen können gefälscht sein. Die Erlaubnisliste begrenzt, wer senden darf, beweist aber nicht den wahren Ursprung.

OPNsense: **System → Einstellungen → Protokollierung → Remote** einschalten und als Ziel das Dashboard mit Port **514** eintragen (der Host-Port 514 wird im Compose auf 5514 im Container übersetzt). In `docker-compose.yml` ist der passende UDP-Port kommentiert.

## Datenmengen (NetFlow)

Einmal täglich nach 02:30 UTC liest das Dashboard für den abgeschlossenen UTC-Tag die von Geräten gesendeten Daten aus OPNsense NetFlow (Richtung „in“ = in die Firewall, also vom Gerät gesendet). Fehlende Tage werden bis zu sieben Tage nachgeholt. NetFlow muss in OPNsense eingeschaltet sein.

Nur private IPv4-Adressen werden Geräten zugeordnet. Hat eine Adresse keinen stabilen Besitzer (Wechsel innerhalb des Tages, erst an diesem Tag gesehen), wird sie nicht bewertet. Gespeichert werden Bytes je Gerät und Tag für 35 Tage.

Gemeldet wird, wenn ein Gerät mindestens 1 GiB sendet **und** mindestens das Fünffache des üblichen Werts, sofern mindestens 7 frühere Messtage der letzten 21 Tage vorliegen. Tage ohne Daten zählen nicht als null. Die Anzeige heißt bewusst „Gesendete Daten (über die Firewall)“, weil auch Verkehr zu anderen eigenen Netzen enthalten ist.

## Wochenbericht

Der Bericht geht genau einmal pro Kalenderwoche über die vorhandenen Benachrichtigungskanäle (ntfy, Telegram, Webhook). Standard ist Montag 8 Uhr in der Zeitzone des Containers. Wurde der Zeitpunkt verpasst, wird innerhalb von 24 Stunden nachgesendet, sonst übersprungen.

Inhalt: neue Vorfälle nach Schwere, offene Vorfälle, neue nicht freigegebene Geräte, aktive manuelle Sperren, geänderte Ports und Portweiterleitungen, in 30 Tagen ablaufende Zertifikate, die drei größten Datenmengen und alle Teile, die ausgeschaltet sind oder nicht funktionieren. Ohne Vorfälle steht dort „Keine Auffälligkeiten gemeldet“ plus die Liste der nicht geprüften Teile – nie „alles sicher“. Der Knopf **Vorschau** zeigt den Text, ohne etwas zu senden.

Ist kein Benachrichtigungskanal aktiv, sagt die Seite das deutlich; der Bericht wird dann nicht als gesendet markiert.

## Dateien

- Konfiguration: `sensors-config.json` im Config-Verzeichnis (0600).
- Ergebnisse: `sensors-state.json` im Daten-Verzeichnis (0600). Eine beschädigte Datei ist ein Fehler und wird nicht still überschrieben.
