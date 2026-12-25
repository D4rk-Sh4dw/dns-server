# OPNsense einrichten

Diese Anleitung beschreibt nur die Einrichtung von Hand. Das Dashboard liest die genannten Pfade; es legt keine Alias-Regel und keine Firewall-Regel selbst an.

## Block-Alias für manuelle Gerätesperren

Manuelle Internetsperren (nur wenn du sie in der Oberfläche auslöst) schreiben Adressen in einen Alias. Lege ihn einmal von Hand an:

1. **Firewall → Aliases → Add** öffnen.
2. Name z. B. `dashboard_blocked_hosts`, Typ **Host(s)** wählen.
3. Speichern. Der Alias bleibt zunächst leer.
4. Trage denselben Namen in den Einstellungen des Dashboards ein (OPNsense → Block-Alias).
5. Lege **einmal von Hand** eine Firewall-Regel an, die diesen Alias verwendet, z. B. auf der LAN-Schnittstelle: Quelle = Alias, Ziel = `any`, Aktion = **Block**. Die genaue Richtung und Stelle hängt von deinem Netz ab; das Dashboard ändert daran nichts.

Ohne Alias und Regel funktionieren die anderen Teile weiter, nur die Internetsperre meldet dann einen Fehler. Domain- und DNS-Sperren nutzen AdGuard und brauchen keinen Alias.

## Angreifer-Alias für fremde Adressen

Für fremde (Angreifer-)Adressen aus IDS-Vorfällen gibt es einen zweiten, eigenen Alias. Lege ihn genauso von Hand an wie den Block-Alias (Firewall → Aliases, Typ **Host(s)**, z. B. `dashboard_attacker_hosts`) und trage den Namen in den Einstellungen des Dashboards ein (OPNsense → Angreifer-Alias). Der Name muss sich vom Block-Alias unterscheiden.

Lege **einmal von Hand** zwei Firewall-Regeln für diesen Alias an:

1. Auf der **WAN**-Schnittstelle: Quelle = Angreifer-Alias, Ziel = `any`, Aktion = **Block**. So kommen eingehende Pakete von diesen Adressen nicht rein.
2. Auf der **LAN**-Schnittstelle: Quelle = `any`, Ziel = Angreifer-Alias, Aktion = **Block**. So blockierst du ausgehende Verbindungen deiner Geräte zu diesen Adressen, z. B. direkte DNS-Anfragen.

Das Dashboard schreibt nur Adressen in den Alias; Alias und Regeln legst du an.

## Sperren in der Firewall selbst entfernt

Wird eine Sperre in der Firewall selbst entfernt – auch durch einen Neustart, bei dem ein Alias seinen Inhalt verliert –, gilt sie als aufgehoben und wird nicht erneut eingetragen.

## API-Benutzer

Lege einen eigenen API-Benutzer nur für das Dashboard an. Vergib keine Administrator-Rolle. Die Berechtigungsnamen unterscheiden sich zwischen OPNsense-Versionen; diese Anleitung erfindet deshalb keine Rechte-Namen. Gib dem Benutzer stattdessen nur die unten genannten Seiten und teste danach die einzelnen Teile im Dashboard. Für das Ausschalten und Wieder-Einschalten von IDS-Regeln braucht der API-Benutzer Schreibzugriff auf **Intrusion Detection** (Lesen allein reicht nicht).

## Welcher Teil welche Pfade liest

Alle Aufrufe sind lesend, außer den Alias-Aufrufen für manuelle Sperren (nur nach ausdrücklicher Aktion in der Oberfläche) und den IDS-Regel-Aufrufen zum Ausschalten, Wieder-Einschalten und Anwenden (ebenfalls nur nach ausdrücklicher Aktion).

| Funktion | OPNsense-Seite | API-Pfad (aus `frontend/lib/opnsense.ts`) |
| --- | --- | --- |
| Sicherheitsmonitor: IDS-Alarme | Intrusion Detection | `POST /api/ids/service/query_alerts` |
| Sicherheitsmonitor: Firewall-Protokoll | Firewall → Log Files | `GET /api/diagnostics/firewall/log` |
| Netzprüfung: Portweiterleitungen | Firewall → NAT → Port Forward | `GET /api/firewall/d_nat/search_rule` |
| Geräteliste: ARP-Tabelle | Interfaces (ARP) | `GET /api/diagnostics/interface/get_arp` |
| Geräteliste: DHCP-Leases (Kea) | Services → Kea DHCPv4 | `POST /api/kea/leases4/search` |
| Geräteliste: DHCP-Leases (dnsmasq) | Services → Dnsmasq DNS/DHCP | `POST /api/dnsmasq/service/search` |
| Geräteliste: feste Reservierungen (Kea) | Services → Kea DHCPv4 | `POST /api/kea/dhcpv4/search_reservation` |
| Geräteliste: feste Zuordnungen (dnsmasq) | Services → Dnsmasq DNS/DHCP | `POST /api/dhcpv4/static_mappings/search` |
| Manuelle Sperren: Alias lesen/schreiben (Block-Alias und Angreifer-Alias) | Firewall → Aliases | `GET/POST /api/firewall/alias_util/{list,add,delete}/<alias>` |
| IDS-Regel lesen | Intrusion Detection | `POST /api/ids/settings/search_installed_rules` |
| IDS-Regel-Fakten lesen (nur Anzeige, erst nach Öffnen der Details) | Intrusion Detection | `POST /api/ids/settings/search_installed_rules` |
| IDS-Regel ein-/ausschalten | Intrusion Detection | `POST /api/ids/settings/toggle_rule/<sid>/<1\|0>` |
| IDS-Regeln anwenden | Intrusion Detection | `POST /api/ids/service/reload_rules` |
| IDS-Modus lesen | Intrusion Detection | `GET /api/ids/settings/get` |
| Fallen & Protokolle: Datenmengen | Reporting → NetFlow (bzw. Diagnostics → NetFlow) | `GET /api/diagnostics/networkinsight/top/FlowSourceAddrTotals/{from}/{to}/src_addr,direction/octets/500?filter_field=direction&filter_value=in` |

Für **Fallen & Protokolle → Datenmengen** muss NetFlow in OPNsense eingeschaltet sein. Ohne Daten bleibt der gespeicherte Stand unverändert; die Seite zeigt dann `no_data`.

## Portscan-Probelauf im Firewall-Protokoll

Der Portscan-Detektor (Tab „Portscans“) liest nur das Firewall-Protokoll, das
der Sicherheitsmonitor schon abruft. Damit er etwas erkennt, muss OPNsense
abgeblockte Pakete der Standard-Deny-Regel protokollieren: In
**Firewall → Einstellungen → Erweitert** die Protokollierung des
Standard-Blocks einschalten. Ohne diese Protokollierung wird nichts
erkannt. Es muss dafür kein Port geöffnet werden, und es werden keine
Firewall-Regeln angelegt.

## Syslog an das Dashboard

**System → Einstellungen → Protokollierung → Remote** einschalten und als Ziel die LAN-Adresse des Dashboard-Hosts mit UDP-Port **514** eintragen (Compose übersetzt Host 514 auf Container 5514). In `docker-compose.yml` ist der passende Port kommentiert. Details: [fallen-und-protokolle.md](fallen-und-protokolle.md).

## Honeypot-Ports

Die Köder-Ports liegen im Container. Veröffentliche sie nur bei Bedarf in `docker-compose.yml`, nutze die LAN-IP des Hosts und leite sie niemals aus dem Internet weiter. Ist ein Port auf dem Host schon belegt (22 für SSH!), nicht mappen. Details: [fallen-und-protokolle.md](fallen-und-protokolle.md).
