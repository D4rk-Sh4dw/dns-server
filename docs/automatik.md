# Automatik (Reaktionsregeln)

Die Automatik kann Sperren ausführen, wenn ein Vorfall auftaucht. Sie ist
**standardmäßig aus** und wird erst eingeschaltet, wenn du das ausdrücklich
tust. Neue Regeln starten immer als **Probelauf**: Es wird nichts gesperrt,
nur ins Protokoll geschrieben, was geschehen *würde*. Das Aktivieren einer
Regel ist ein eigener, bestätigter Schritt.

## Was geht, was nicht

- **Gerät vom Internet trennen** und **DNS für ein Gerät sperren**: nur bei
  Malware, DNS-Umgehung, Tunnel, IDS, Köder-Treffer oder Upload-Spitzen.
- **Angreifer-Adresse sperren** (Firewall-Alias): nur bei hoher oder mittlerer
  Schwere. Private Adressen werden nie automatisch gesperrt.
- **Angreifer-Adresse auf dem Wazuh-Gerät sperren**: nur bei Wazuh-Befunden,
  mit der neuesten Befundmeldung des Geräts aus den letzten 15 Minuten.
- **Benutzer sperren wird nie automatisiert.** Das geht nur von Hand aus der
  Geräteakte.

## Regeln und Grenzen

- Maximal 20 Regeln. Jede Regel gilt nur für Vorfälle, die *nach* dem
  Einschalten der Automatik und nach der Aktivierung der Regel aufgetreten
  sind, und nur bis 15 Minuten danach. Abgemilderte Vorfälle werden nie
  ausgeführt.
- Pro Vorfall und Regel läuft sie genau einmal. Wenn das Programm beim
  Ausführen abstürzt, wird der Eintrag als „unbekannt“ markiert und nie
  wiederholt.
- Über alle Regeln hinweg: höchstens 3 echte Sperren pro Stunde und 10 pro
  Tag. Ist das Limit erreicht, wird „Limit“ ins Protokoll geschrieben und
  nichts mehr ausgeführt.
- Alle Schutzregeln der manuellen Sperren gelten unverändert: Die eigene
  Adresse, die Firewall, das Wazuh-Gerät und geschützte Adressen werden nie
  gesperrt.

## Not-Aus

Der Knopf „Automatik ausschalten und automatische Sperren aufheben“ schaltet
die Automatik aus und hebt alle Sperren auf, die die Automatik gesetzt hat
(`automation:<Regelname>`). Sperren, die du von Hand gesetzt hast, bleiben.
Wazuh-Sperren enden von selbst, wenn ihre Zeit um ist, und können vorher nur
am Gerät aufgehoben werden.

## Dateien

Die Regeln liegen in `response-rules.json`, das Protokoll in
`response-rule-log.json` (beide im Datenverzeichnis). Wenn eine Datei
beschädigt ist, macht die Automatik nichts und meldet das – sie fällt nie auf
Standardwerte zurück, die etwas tun würden.

Echte Aktionen und Limit-Einträge erscheinen zusätzlich im Protokoll der
Sicherheit („Automatik“-Tab), in den Benachrichtigungen und im
Änderungsprotokoll.
