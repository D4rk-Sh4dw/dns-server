# Geräteschutz mit Wazuh 5

Diese Anleitung richtet einen Wazuh-5-Server ein und verbindet ihn mit dem
Dashboard. Danach zeigt die Seite **Geräteschutz (Wazuh)** in einfacher Sprache,
ob deine Computer sicher sind.

Wazuh beobachtet nur. Es blockiert nichts und legt keine Sperren an.

## Was du brauchst

- Einen eigenen Rechner oder eine VM für Wazuh. Nicht auf demselben Rechner wie
  das Dashboard, sonst kollidieren Ports und der Arbeitsspeicher wird knapp.
- Mindestens 8 GB RAM, 2 Kerne und 50 GB Speicher.
- Docker und Docker Compose.
- Einen Hostnamen oder eine feste IP-Adresse, unter der die Geräte den
  Wazuh-Manager erreichen.

## 1. Wazuh 5.0 installieren

Die offizielle Anleitung ist `single.md` im Wazuh-Repository
(`docs/ref/getting-started/deployment/single-node.md`). Kurzfassung:

### Repository holen

```bash
git clone --branch v5.0.0 --depth 1 https://github.com/wazuh/wazuh-docker.git
cd wazuh-docker/single-node
```

### Arbeitsspeicher-Einstellung

Der Indexer braucht `vm.max_map_count`. Auf dem Docker-Host als root:

```bash
sudo sysctl -w vm.max_map_count=262144
```

Dauerhaft: `vm.max_map_count=262144` in `/etc/sysctl.conf` eintragen und mit
`sudo sysctl -p` übernehmen.

### Dateien holen

Im Verzeichnis `single-node` des geklonten Repositories:

```bash
curl -fsS -o wazuh-certs-tool.sh https://packages.wazuh.com/production/5.x/installation-assistant/wazuh-certs-tool-5.0.0.sh
curl -fsS -o config.yml https://packages.wazuh.com/production/5.x/installation-assistant/config-5.0.0.yml
```

### Adresse ins Zertifikat schreiben

In `config.yml` beim Manager den `ip`-Eintrag auf die IP des Docker-Hosts
setzen. Diese IP muss die Adresse sein, die später die Geräte benutzen:

```yaml
nodes:
  indexer:
    - name: wazuh.indexer
      ip: "192.168.1.30" # auch hier die IP des Docker-Hosts eintragen
      dns: "wazuh.indexer"
  manager:
    - name: wazuh.manager
      ip: "192.168.1.30" # IP des Docker-Hosts, nicht 127.0.0.1
      dns:
        - "wazuh.manager"
  dashboard:
    - name: wazuh.dashboard
      dns: "wazuh.dashboard"
```

Beim Indexer ist die IP zusätzlich nötig, weil sein Zertifikat sonst nur auf
`wazuh.indexer` lautet und `https://<IP>:9200` die Namensprüfung nicht besteht.

Wenn die Geräte einen Namen statt der IP verwenden, diesen Namen zusätzlich
beim Manager unter `dns` eintragen. Fehlt die Adresse im Zertifikat, lehnt der
Manager die Geräteanmeldung ab.

### Zertifikate und Passwörter erzeugen

```bash
sudo bash ../tools/utils/deployment/certificates-conf.sh --cert --copy --priv
sudo bash ../tools/utils/deployment/credentials-conf.sh
```

Das Zertifikatsskript erzeugt unter anderem
`config/root-ca/certs/root-ca.pem`. Das ist die Datei, die du später im
Dashboard einfügst.

Das Passwort-Skript schreibt drei Dateien:

| Datei | Inhalt |
|---|---|
| `config/credentials/manager.env` | Passwort des Manager-Benutzers `wazuh` |
| `config/credentials/indexer.env` | Passwort des Indexer-Benutzers `admin` (auch Login im Wazuh-Dashboard) |
| `config/credentials/dashboard.env` | internes Passwort des Wazuh-Dashboards |

Diese Dateien sind die einzige Aufzeichnung der Passwörter. Aufbewahren!

Passwort auslesen:

```bash
grep '^WAZUH_MANAGER_API_PASSWORD=' config/credentials/manager.env | cut -d= -f2-
grep '^WAZUH_INDEXER_ADMIN_PASSWORD=' config/credentials/indexer.env | cut -d= -f2-
```

### Starten

```bash
docker compose up -d
```

Der erste Start dauert ein bis zwei Minuten. Danach erreichst du das
Wazuh-Dashboard unter `https://<IP-des-Docker-Hosts>`.

## 2. Ports veröffentlichen

Die offizielle `docker-compose.yml` veröffentlicht den Indexer-Port `9200`
nicht. Das Dashboard braucht ihn aber für Meldungen und Sicherheitslücken.
Lege neben der `docker-compose.yml` eine `docker-compose.override.yml` an und
binde den Port an die IP des Wazuh-Hosts (nicht an `0.0.0.0`):

```yaml
services:
  wazuh.indexer:
    ports:
      - "192.168.1.30:9200:9200"
```

`192.168.1.30` ist die IP des Wazuh-/Docker-Hosts. Docker kann nicht nach der
Quell-IP filtern, deshalb muss die Freigabe zusätzlich eingeschränkt werden.

**Wichtig:** Docker veröffentlicht Ports an seiner eigenen DNAT-Kette, die
**vor** den normalen Host-Regeln von ufw oder firewalld greift. Eine einfache
ufw-Regel „nur von 192.168.1.40“ reicht deshalb nicht aus, der Port bleibt für
alle erreichbar. Nutze stattdessen die `DOCKER-USER`-Kette (die Docker nicht
selbst überschreibt) oder trenne den Wazuh-Host auf der OPNsense in ein eigenes
Netz mit eigenen Regeln.

Empfehlung ohne lange Rezepte:

- `9200/tcp` (Indexer) nur für den Dashboard-Host.
- `55000/tcp` (Manager-API) nur für den Dashboard-Host.
- `1517/tcp` für die Geräte, die den Agenten bekommen.
- `1514/tcp` und `1515/tcp` nur, wenn noch Agenten der alten 4.x-Reihe
  angebunden werden. Wazuh-5-Agenten brauchen ausschließlich `1517`.
- Alles andere von außen sperren.

### Port 443 kann kollidieren

Das Wazuh-Dashboard belegt standardmäßig Port `443`. Läuft auf demselben Host
schon ein Webserver, startet der Container nicht.

Docker Compose **ergänzt** Port-Listen aus mehreren Dateien, statt sie zu
ersetzen. Ohne `!override` bleibt `443` also weiter belegt. Nimm deshalb einen
anderen Port und ersetze die Liste (Docker Compose 2.24.4 oder neuer):

```yaml
services:
  wazuh.dashboard:
    ports: !override
      - "8443:443"
```

Das Wazuh-Dashboard erreichst du dann unter `https://<IP>:8443`. Prüfe vorher
mit `docker compose version`, dass deine Compose-Version `!override`
unterstützt.

## 3. Mit dem Dashboard verbinden

Öffne **Geräteschutz (Wazuh)** im Dashboard und fülle die drei Schritte aus:

1. **Manager:** `https://<IP>:55000`, Benutzer `wazuh`, Passwort aus
   `manager.env`. Als CA-Zertifikat den Inhalt von
   `config/root-ca/certs/root-ca.pem` einfügen. Mit **Testen** prüfen.
2. **Indexer:** `https://<IP>:9200`, Benutzer `admin`, Passwort aus
   `indexer.env`. Ebenfalls mit **Testen** prüfen. Der Schritt ist optional,
   aber ohne Indexer bleiben alle Lichter grau.
3. **Adresse für die Geräte:** dieselbe IP oder derselbe Name, der in
   `config.yml` beim Manager steht. Speichern.

Das Zertifikat ist der Ausweis des Servers. „Zertifikat nicht prüfen“ nur für
einen kurzen Test benutzen: Ohne Prüfung könnte sich jeder im Netz als dein
Wazuh-Server ausgeben.

## 4. Gerät hinzufügen

Unter **Gerät hinzufügen** das System wählen, einen Namen eintragen und den
angezeigten Befehl einmal auf dem Gerät ausführen. Der Befehl gilt 24 Stunden
und nur für ein Gerät. Danach erscheint das Gerät in der Übersicht.

Kameras, Fernseher und Handys können den Agenten nicht ausführen. Nur Computer
mit Windows, Linux oder macOS (Apple Silicon) werden unterstützt.

## 5. Überwachung einstellen

Unter **Überwachung** die Schalter setzen und speichern. Die Einstellungen
gelten für alle Geräte in der Wazuh-Gruppe `default` und werden innerhalb
weniger Minuten übernommen.

Hat jemand die Datei `agent.conf` in Wazuh von Hand bearbeitet, zeigt das
Dashboard die Schalter nur lesend an und überschreibt nichts. Bearbeite die
Datei dann direkt in Wazuh oder setze sie auf die leere Vorlage zurück.

## 6. Funde, Aufgaben und Meldungen

Unter **Übersicht** siehst du zuerst, was du tun solltest. Die Liste ist kurz und
nach Dringlichkeit sortiert: Kernel und Programme aktualisieren, wichtige Funde
ansehen, schweigende Geräte prüfen, Sicherheitseinstellungen verbessern und
veraltete Agenten aktualisieren. Zu jedem Punkt steht eine kurze Zeile, wie du
vorgehst. Gibt es gerade nichts zu tun, sagt die Liste das – aber nur, wenn
Manager und Indexer erreichbar sind. Sonst steht dort, dass Daten fehlen.

Unter **Meldungen der letzten 7 Tage** stehen die Funde nach Regel und Ordner
zusammengefasst, nicht jede einzelne Zeile. Ein Klick auf **Details** zeigt die
Originalmeldung, die Regel-ID, die Technik und Beispielpfade. **Ist normal**
blendet genau diese Gruppe aus: nur den gezeigten Ordner, bei einem
abgeschnittenen Ordner oder einem Docker-Datenordner alles darunter. Kritische
Funde lassen sich nie ausblenden. Unter **Von dir als normal markiert** kannst du
das jederzeit mit **Wieder anzeigen** rückgängig machen.

**Bekannte Nebenwirkungen** zählt nur mit, was sehr wahrscheinlich harmlos ist:
Docker-Firewall-Regeln, virtuelle Netzwerkkarten, Docker- und Datenbankdateien
sowie ein geprüftes Fehlalarm-Muster der Rootkit-Prüfung. Diese Meldungen werden
nicht gelöscht, sondern nur getrennt gezählt. Wenn dich die Dateimeldungen
stören, schließe den Datenordner in der Dateiüberwachung des Agenten aus.

### Falsche Meldungen in drei Stufen stoppen

Manche Meldungen sind harmlos, aber du kannst entscheiden, wie weit du gehst:

1. **Nur im Dashboard ausblenden** – „Als normal markieren“. Wazuh zeichnet
   die Ereignisse weiter auf und ausgewertet; sie verschwinden nur aus dieser
   Seite. Mit „Wieder anzeigen“ geht das rückgängig.
2. **In Wazuh nicht mehr aufzeichnen** – „In Wazuh nicht mehr aufzeichnen“
   bei einer Fundgruppe. Das Dashboard legt einen Filter im Wazuh-Indexer an,
   der genau diese Ereignisse (bestimmtes Gerät, Quelle und Aktion, optional
   ein Programm, ein Benutzer oder ein Ordner) gar nicht erst speichert. Das
   gilt auch für andere Regeln mit denselben Bedingungen – die Vorschau zeigt
   dir vorher, wie viele Meldungen in den letzten 24 Stunden und welche
   weiteren Regeln betroffen wären. Hohe und kritische Meldungen lassen sich
   so nie stoppen. Mit „Wieder aufzeichnen“ geht das rückgängig.
3. **Ordner gar nicht mehr überwachen** – Unter **Überwachung** kannst du
   Ordner ausschließen (etwa Docker-Daten). Das gilt für alle Geräte und die
   Dateiüberwachung. Änderungen dort werden dann nicht mehr bemerkt – auch
   nicht von einem Angreifer. Schon erfasste Meldungen bleiben sichtbar.
   Systemordner wie `/etc`, `/usr` oder `/root` lassen sich nie ausschließen.

Für Stufe 2 braucht der Indexer-Benutzer des Dashboards zusätzlich Rechte
über die Manager-API hinaus: `content_manager/filter/create` und
`content_manager/filter/delete`, plus Lesezugriff auf den Index
`wazuh-threatintel-filters` (um angelegte Filter wiederzufinden und zu
prüfen, bevor sie gelöscht werden). Wenn der Verkehr in Wazuh nach einer
Ausnahme plötzlich auf null fällt, entfernt das Dashboard die eigenen
Ausnahmen automatisch und meldet einen Vorfall – die Aufzeichnung läuft
dann wieder.

Das Dashboard legt bei wichtigen neuen Funden und bei schweigenden Geräten
einen Sicherheitsvorfall an. Der allererste Lauf ist still: Er merkt
sich nur, welche Geräte schon offline sind, und meldet sie nicht als neu. Ein
Gerät gilt nach 24 Stunden ohne Meldung als schweigend. Diese Vorfälle
erscheinen nur, wenn der Sicherheitsmonitor eingeschaltet ist. Das Dashboard
blockiert dabei nichts.

## Geräteakte

Wenn du ein Gerät in der Übersicht öffnest, siehst du eine Geräteakte mit
fünf Registerkarten: Überblick, Offene Ports, Anmeldungen, Benutzer,
Programme & Dienste und Sicherheit. Die Sicherheit-Karte zeigt die bisherigen
Details: Funde, Programme mit Sicherheitslücken und nicht bestandene
Sicherheitseinstellungen. Die anderen Karten zeigen in einfacher Sprache, was
auf dem Gerät läuft: welche Ports offen sind, wer sich angemeldet hat, welche
Benutzerkonten es gibt, welche Programme und Dienste installiert sind und wie
das System aussieht.

Die erste Erfassung eines Geräts ist eine Lernphase von 24 Stunden: Das
Dashboard merkt sich alles, meldet aber noch keine Änderungen und keine
Vorfälle. Erst danach werden Unterschiede zur letzten Erfassung als
Änderung gespeichert, zum Beispiel ein geöffneter oder geschlossener Port,
ein neuer oder entfernter Benutzer, ein neues oder aktualisiertes Programm
oder ein fehlerhafter Dienst. Fehlen Daten für einen Bereich oder ist die
Antwort unvollständig, wird dieser Bereich komplett übersprungen: Aus
fehlenden Daten wird nie eine Änderung.

Nur zwei Änderungen werden als Sicherheitsvorfall gemeldet: ein wirklich
neuer Port, der aus dem Netzwerk erreichbar ist (temporäre Ports zählen
nicht, ein Port, der nur kurz zu war und wieder aufgetaucht ist, wird nur
als Änderung gezeigt), und ein neuer Benutzer, mit dem man sich anmelden
kann – als hoch, wenn er gleich Admin ist oder ein vorhandenes Konto Admin
wird. Mehr als 20 neue Ports in einer Runde werden zu einem einzigen
Vorfall mit der Anzahl zusammengefasst. Programme und Dienste erzeugen
nie Vorfälle.

Das Dashboard blockiert dabei nichts und schreibt nichts nach Wazuh. Es
liest nur und speichert die letzte Erfassung, damit es Änderungen erkennen
kann.

## 7. Benutzer und Rechte

Der offizielle API-Benutzer `wazuh` ist ein Superuser, und der Indexer-Benutzer
`admin` hat vollen Zugriff. Das ist für den Anfang einfach, aber mehr Rechte
als nötig.

Empfehlung für später: eigene Benutzer mit nur den benötigten Rechten anlegen,
einen für die Manager-API (Agenten lesen, Gruppe lesen und schreiben,
Anmelde-Token erzeugen) und einen für den Indexer (nur lesen auf die drei
Index-Muster). Willst du Ausnahmen in Wazuh anlegen (siehe oben), braucht der
Indexer-Benutzer zusätzlich `content_manager/filter/create` und
`content_manager/filter/delete` sowie Lesezugriff auf
`wazuh-threatintel-filters`. Die genauen Befehle hängen von deiner
Wazuh-Version ab und stehen bewusst nicht hier; nutze dafür die
Benutzer- und Rollenverwaltung im Wazuh-Dashboard.

## 8. Ein Gerät entfernen

Im Wazuh-Dashboard unter **Endpoints** das Gerät auswählen und entfernen.
Danach den Agenten auf dem Gerät deinstallieren:

- Debian/Ubuntu: `sudo dpkg -r wazuh-agent`
- Fedora/RHEL: `sudo rpm -e wazuh-agent`
- Windows: **Apps** → **Installierte Apps** → Wazuh Agent → Deinstallieren
- macOS: den Agenten über die Deinstallationsanleitung des Pakets entfernen

Das Dashboard zeigt das Gerät danach nicht mehr an. Es blockiert nichts.

## 9. Geräte verwalten

Unter **Geräte verwalten** kannst du Geräte neu starten, aktualisieren und
entfernen und sie Gruppen zuweisen. Das Dashboard prüft jede Änderung danach
erneut, statt nur die Antwort von Wazuh anzuzeigen.

- **Neu starten** startet nur den Agenten auf dem Gerät neu. Das Gerät selbst
  bleibt online.
- **Aktualisieren** gibt es nur bei Geräten, deren Agent älter ist als die
  Manager-Version. Die Aktualisierung läuft im Hintergrund; das Dashboard zeigt
  „Aktualisierung angestoßen“ und beobachtet danach die neue Version des
  Geräts.
- **Entfernen** löscht das Gerät aus dem Manager. Zum Bestätigen musst du den
  Gerätenamen eintippen. Danach musst du den Agenten auch auf dem Gerät
  deinstallieren (siehe Abschnitt 8), sonst meldet er sich wieder an.
- **Gruppen** ordnen Geräte. Ein Gerät kann in mehreren Gruppen sein; dann
  werden die Überwachungseinstellungen aller Gruppen kombiniert. Die Gruppe
  `default` lässt sich nie löschen, und eine Gruppe mit Geräten erst, wenn sie
  leer ist. Der Manager selbst (Agent 000) taucht hier nie auf.

Die Überwachungsschalter gelten jetzt pro Gruppe: Unter **Überwachung** wählst
du oben die Gruppe (zuerst `default`). Die Merkhilfe des Dashboards speichert
den Besitz der Konfigurationsdatei getrennt je Gruppe; eine von Hand
bearbeitete Datei wird auch in einer Gruppe nie überschrieben.

## 10. Zustand von Wazuh

Auf der Übersicht steht die Karte **Zustand von Wazuh**: Manager und Indexer
erreichbar, Platz auf der Platte, Wachstum pro Tag und Regel-Updates. Gelb beim
Indexer ist bei einem einzigen Indexer normal und nur ein Hinweis. Rot oder
über 88 % belegte Platte ist ein Problem; ab 80 % gibt es eine Warnung. Für das
Wachstum speichert das Dashboard stündlich die Plattengröße der letzten
7 Tage; unter 24 Stunden Daten steht „Noch zu wenig Daten“. Wenn ein Problem
in zwei Prüfungen hintereinander auftritt, legt das Dashboard einen
Sicherheitsvorfall an (ein Vorfall je Ursache) und markiert ihn bei Besserung
als erledigt.

## 11. Logquellen einschalten

Unter **Quellen** schaltest du Quellen an und aus, zuerst die empfohlenen
(docker, nginx, apache-http, postgresql, mysql, redis, suricata, pfsense,
keycloak, clamav), die übrigen über die Suche. Quellen, die mit `wazuh-` oder
`normalized-` beginnen, sind in Wazuh eingebaut und gesperrt.

Wichtig: Eine eingeschaltete Quelle sammelt noch keine Daten, bis du auf dem
Gerät auch die Logdatei erfasst. Dazu gehört ein `<localfile>`-Block in der
Agent-Konfiguration der Gruppe, zum Beispiel für nginx:

```xml
<agent_config>
  <localfile>
    <location>/var/log/nginx/access.log</location>
    <log_format>json</log_format>
  </localfile>
</agent_config>
```

Falls die Datei von Hand bearbeitet ist, übernimmt das Dashboard sie nicht;
trage den Block dann in Wazuh selbst ein.

Beim Umschalten prüft das Dashboard höchstens 20 Sekunden lang nach, ob die Änderung in Wazuh angekommen ist. Dauert das länger, meldet es „Übernommen, Wazuh lädt noch neu“ und lädt die Liste neu, statt die Anfrage blockieren zu lassen.

## 12. Speicher

Die Karte **Speicher** zeigt den Platz je Datenfamilie (Funde, Ereignisse,
Bestände, alte Daten, sonstiges). Alte Daten von Wazuh 4.x werden einzeln mit
Datum aufgeführt; zum Löschen musst du das angezeigte Datum eintippen, zum
Beispiel `2026.01.02` für `restored-wazuh-alerts-4.x-2026.01.02`. Das
Dashboard vergleicht die Eingabe mit dem Datum im Indexnamen, prüft die Liste
direkt vor dem Löschen erneut und löscht nur den genauen Indexnamen, nie eine
Platzhalter-Liste.

Funde löscht Wazuh selbst nur nach einem Rollver bei 20 GB und stellt seine
eigene Aufbewahrungsregel bei jedem Neustart wieder her – deshalb verändert
das Dashboard diese Regel nie. Stattdessen kannst du hier wählen: „Funde
löschen, die älter sind als 30/90/180/365 Tage“ (standardmäßig aus). Der
tägliche Lauf löscht nur Funde älter als das gewählte Alter, einmal am Tag,
nicht wenn die Platte über 90 % voll ist. Beim ersten Lauf zeigt er nur die
Anzahl (Vorschau), ohne zu löschen. Der freigewordene Platz wird nur
nach und nach sichtbar.

Die Vorschau legt einen festen Cutoff fest (`jetzt − gewählte Tage` in
Millisekunden, `epoch_millis`). Beim Einschalten zählt das Dashboard mit
diesem festen Cutoff erneut, und der erste Lauf löscht mit genau diesem
Cutoff. Spätere tägliche Läufe bilden pro Lauf einen Cutoff und verwenden ihn
für alle Datenströme dieses Laufs. Fehlen Datenströme, Plattenbelegung oder
die Speicherantwort, startet nichts und es wird kein „zuletzt gelaufen“
gesetzt; der nächste Lauf versucht es erneut. Ein beendeter Löschauftrag mit
Fehlern oder Konflikten wird als teilweise (`partial`) gezeigt. Beim
Abschalten wird eine laufende Löschung abgebrochen und höchstens 30 Sekunden
lang auf ihr Ende gewartet; geht der Abbruch schief, bleibt die Löschung
angezeigt und der nächste Lauf versucht es erneut.


## 13. Alle Funde durchsuchen

Über **Alle Funde durchsuchen** (auch in der Schnellsuche) siehst du alle Funde
in Wazuh, neueste zuerst, 50 pro Seite. Du kannst nach Gerät, Zeitraum
(1 Stunde, 24 Stunden, 7 oder 30 Tage oder ein eigener Zeitraum bis 90 Tage),
Stufe, Integration, Regeltitel, Benutzer, Adresse, Dateianfang und Programm
filtern und frei suchen. Der Freitext sucht nur in festen Feldern (Titel,
Originalmeldung, Benutzer, Programm, Dateipfad), nicht überall.

Eine Adresse ist entweder genau eine Adresse oder ein Bereich wie
`192.168.1.0/24`, für Quell- oder Zieladresse. Ein Dateianfang findet nur
Dateien, deren Pfad so anfängt. Die Anzahl zeigt höchstens 10.000 – darüber
steht „über 10.000“. Ein kleines Diagramm zeigt die Anzahl über die Zeit.

Eine Zeile öffnet die Details: eine einfache Erklärung, alle Felder als Liste
und die Originalmeldung als Text (nie als HTML). Von dort erreichst du die
bekannten Aktionen: als normal markieren, Ausnahme, Ordner nicht mehr
überwachen und sperren (Adresse sperren oder Konto sperren). Der Export lädt
den aktuellen Filter als CSV herunter (höchstens 5.000 Zeilen); Werte, die
eine Tabellenkalkulation als Formel ausführen könnte, werden entschärft.

Filter für Gerät, Zeitraum, Stufe, Integration, Regeltitel, Dateianfang und
Programm stehen in der Webadresse, damit du sie weitergeben kannst. Benutzer,
Adresse und Freitext stehen dagegen nur auf der Seite – sie werden nicht in
die Adresse geschrieben, weil sie zu dir gehören können.

## 14. Dateien und ihr Verlauf

In der Geräteakte unter **Dateien** suchst du nach dem Anfang eines
Dateipfads (zum Beispiel `/etc/ssh`) und siehst Größe, Besitzer, Rechte,
letzte Änderung und SHA-256-Hash. Bei einer Datei öffnet sich ihr Verlauf
aus den Funden der Dateiüberwachung (`wazuh-fim`) für genau dieses Gerät und
diese Datei: was sich geändert hat (zum Beispiel `644 -> 777`), wann und –
nur wenn Wazuh es erfasst hat – von wem und mit welchem Programm. Fehlt das,
steht „Wazuh hat nicht erfasst, wer das war“.

## 15. Laufende Programme, Netzwerk, Browser-Erweiterungen und Windows-Updates

Die Geräteakte hat neue Karten:

- **Laufende Programme:** Name, PID, Eltern-PID, Befehlszeile und Startzeit.
  Befehlszeilen werden auf dem Server gesäubert: Werte nach
  `password`, `passwd`, `pwd`, `token`, `secret`, `key` oder `apikey` (in
  den Formen `--x=v`, `--x v` und `x=v`) und Zugangsdaten in Adressen
  (`benutzer:passwort@…`) werden vor dem Anzeigen ersetzt. Du siehst also
  nie ein Passwort.
- **Netzwerk:** Schnittstellen mit Zustand, Typ, MTU, MAC, Adressen und
  Zählern (eingehend/ausgehend, Fehler, verworfen). Docker-Schnittstellen
  (`veth…`, `br-…`) werden zu einer Zeile „N Docker-Schnittstellen“
  zusammengefasst.
- **Browser-Erweiterungen:** Browser, Name, Version, aktiv oder nicht und
  Berechtigungen. Erweiterungen, die nicht aus dem Store kommen, sind
  markiert.
- **Windows-Updates:** Nur bei Windows-Geräten: die installierten
  Hotfixes.

Alle Karten haben eine Suchzeile und werden seitenweise geladen. Fehlt ein
Bereich, steht dort, dass er nicht verfügbar ist – nie „alles gut“.

## Was das Dashboard nicht tut

- Es blockiert keine Geräte, Programme oder Verbindungen.
- Es legt keine Firewall-Regeln oder Sperrlisten an.
- Es speichert keine Anmelde-Token. Der Befehl für ein neues Gerät wird genau
  einmal angezeigt.
- Es überschreibt keine von Hand bearbeitete Wazuh-Konfiguration.

## 16. Schwachstellen als Aufgabenliste

Die Übersicht hat die Karte **Schwachstellen**. Wazuh meldet dazu
`wazuh-states-vulnerabilities`. Die Karte gruppiert die Treffer nach Gerät
und Programm und zeigt pro Aufgabe die schlimmste Bewertung, die CVEs und
ob eine Aktualisierung verfügbar ist (`scanner.condition`), ob noch keine
Lösung existiert oder ob das unbekannt ist. Bei einer Aktualisierung steht
die höchste behebbare Version dabei. Enthält die Bedingung `+esm`, brauchst
du Ubuntu Pro.

Kernel-Pakete (`linux-image-*`, `linux-headers-*`, `linux-modules-*` und
Flavour-Pakete) werden pro Gerät zu einer Aufgabe zusammengefasst, mit
Schritten für alles, was nötig ist: Nur Kernel der gleichen Reihe, die älter
sind als der laufende, zählen als „alt“ und werden zum Entfernen angeboten.
Ein neuerer Kernel derselben Reihe, der nur auf einen Neustart wartet, wird
nicht entfernt, sondern als „Neu starten, damit der neue Kernel … läuft“
gezeigt (ohne Befehl). Ein Kernel einer anderen Reihe (z. B. `generic`, wenn
`azure` läuft) ist ein Hinweis „von Hand prüfen“. Der laufende Kernel kommt
aus der Bestanderfassung; die Dokumente der Schwachstellen dienen nur als
Fallback. Ist er unbekannt, gibt es nie einen Entfernungsbefehl. Bewertungen
unter `under_evaluation` stehen als „wird noch bewertet“ da und heben die
Stufe nie an; ein Score von 0 mit Version „-“ gilt als nicht bewertet.

Befehle (apt für Debian/Ubuntu, dnf für Fedora/RHEL u. a.) werden nur als
Text zum Kopieren gezeigt – das Dashboard führt sie nie aus. Sie erscheinen
nur bei sicheren Paketnamen und aktualisieren nur die genannten Pakete
(`apt install --only-upgrade` bzw. `dnf upgrade`); ohne `-y`, damit apt/dnf
zuerst fragen. SUSE/openSUSE (zypper) und unbekannte Systeme bekommen keinen
Befehl. Ein Neustart wird nie an einen Befehl angehängt, sondern steht als
eigener Schritt in Worten da.

**Risiko akzeptieren:** Pro Gerät und Programm kannst du mit Grund und
Gültigkeit (30, 90 oder 180 Tage, kein „unbegrenzt“) ein Risiko akzeptieren.
Es gilt nur für die CVEs, die zum Zeitpunkt der Akzeptanz bekannt waren;
eine neue CVE lässt die Aufgabe wieder erscheinen. Kritische akzeptierte
Risiken bleiben in einer eigenen Liste sichtbar. Verschwindet eine Aufgabe,
weil Wazuh sie nicht mehr meldet, steht sie 30 Tage unter „Erledigt in den
letzten 30 Tagen“. Die Gesamtzahlen kommen aus Aggregationen, nicht aus
einer abgeschnittenen Seite.

## 17. Wochenbericht

Unter **Einstellungen → Benachrichtigungen → Wochenbericht** stellst du
Wochentag und Uhrzeit ein (Standard: aus, Montag 8 Uhr). Die Uhrzeit gilt
für Europa/Berlin und rechnet Sommer- und Winterzeit richtig um. Der
Bericht wird einmal pro Woche über die bestehenden Kanäle (ntfy, Telegram,
Webhook) gesendet. War der Server beim Fälligkeitszeitpunkt aus, wird er
bis zu 24 Stunden später nachgeholt; danach wird die Woche übersprungen.

Der Bericht beginnt mit dem Gesamteindruck, dann folgen neue Vorfälle nach
Schweregrad, neue Geräte/Ports/Benutzer, Sperren und Automatik-Ergebnisse,
erledigte/neue/offene Schwachstellen mit Aktualisierung, Zustand und
Speicherprognose sowie höchstens drei Vorschläge. Kein Bericht enthält
Geheimnisse, Befehlszeilen oder rohe Logzeilen; fehlt eine Datenquelle,
steht sie als „nicht verfügbar“ da. Mit **Vorschau** siehst du den Text,
ohne dass etwas gesendet wird, und mit **Jetzt senden** schickst du ihn
sofort.

## 18. Funddetails direkt an der Meldung

Klickst du bei einer Meldungsgruppe auf **Details**, lädt das Dashboard
sofort die Angaben zu genau dieser Gruppe nach (`POST
/api/wazuh/findings/context`, nur lesen). Geschlossen wird nichts nachgeladen.
Die Abfrage nutzt denselben Zeitraum, dasselbe bekannte Rauschen und dieselben
„Ist normal“-Markierungen wie die Gruppe, damit die Zahlen übereinstimmen.
Schlägt ein Teil fehl, steht dort „Nicht verfügbar“ – der Rest bleibt sichtbar
und „alles gut“ wird nie behauptet.

Ganz oben stehen zwei Bereiche nebeneinander:

- **Was genau passiert ist** – die neueste Meldung in einfachen Worten, nur
  aus Feldern, die Wazuh wirklich erfasst hat: Programm (Name, Pfad,
  Prozessnummer, gestartet von), Benutzer, Netzwerkkarte, Datei, Adresse,
  Ergebnis und was Wazuh dazu schreibt. Fehlt das Programm, weil der
  Audit-Dienst den passenden Systemeintrag (`wazuh-events-v5*`, gleiche
  `event.sequence`, gleiche Zeit ±60 Sekunden) getrennt geschrieben hat,
  wird es daraus ergänzt und als „aus dem zugehörigen Systemeintrag“
  gekennzeichnet.
- **Einschätzung** – eine kurze Einordnung mit Grund: „Wahrscheinlich
  harmlos“, „Bitte prüfen“ oder „Nicht eindeutig“. Promiscuous-Modus
  (eine Netzwerkkarte meldet jeden Datenverkehr) durch `dockerd` auf einer
  Docker-Karte (`veth…`, `br-…`, `docker0`) gilt als wahrscheinlich
  harmlos, weil Docker einen Container startet oder beendet. Mitlese-Programme
  wie `tcpdump`, `tshark`, `wireshark`, `dumpcap` oder `ettercap` und jede
  echte (physische) Netzwerkkarte bedeuten „Bitte prüfen“. Alles andere
  bleibt „Nicht eindeutig“. Schwachstellen-Funde (`vulnerability-detected`)
  erhalten „Bitte prüfen“: Sie sind ein Treffer aus dem Paket-Inventar
  und kein Hinweis auf einen Angriff. Die Einschätzung ändert weder
  Stufe, Licht noch Benachrichtigungen.

Darunter, ruhiger gehalten:

- **Wie oft** – Anzahl, erste und letzte Zeit, ein kleiner Balken über den
  gewählten Zeitraum, „Auch auf anderen Geräten“ mit Gerätenamen und wie
  viele gleiche Meldungen als bekanntes Rauschen ausgeblendet wurden.
- **Einzelne Meldungen** – die letzten 10 mit Zeit und dem unterscheidenden
  Feld (Netzwerkkarte, Datei, Programm …), per **Weitere laden** seitenweise
  nachgeladen. Jede Meldung öffnet die bekannte Detailansicht mit allen
  Feldern und der Originalzeile.
- **Was sonst zu der Zeit war** – Meldungen desselben Geräts ±2 Minuten um
  die neueste Meldung, nach Titel gruppiert (max. 8 Zeilen; Dateiänderungen
  im eigenen Ordner der Gruppe werden nicht wiederholt), plus Anmeldungen
  in dieser Zeit.

Unten stehen die Buttons **In der Suche öffnen** (mit denselben Filtern:
Gerät, Zeitraum, Stufe, Integration und Regeltitel) und **Geräteakte
öffnen**, daneben bleiben die bisherigen Reaktionen (Ist normal, Weitere
Aktionen). Die technischen Angaben (Originaltitel, Regel-ID, Technik,
zuerst gesehen) stehen ganz am Ende.

**Bekanntes Docker-Rauschen ohne Prozess:** Eine Promiscuous-Meldung ohne
Programm zählt als bekanntes Docker-Rauschen, wenn ihre `event.sequence`
zu einem `dockerd`-Eintrag desselben Geräts gehört und die Netzwerkkarte
mit `veth` anfängt. Dafür werden höchstens 20 Nachschläge pro Übersicht
gemacht; schlägt ein Nachschlag fehl, bleibt die Meldung sichtbar.

## 19. Container startet ständig neu

Alle fünf Minuten zählt das Dashboard, wie viele verschiedene Docker-Netzwerkkarten
(`veth…`, Promiscuous-Meldung von `dockerd`) pro Gerät und Stunde neu auftauchen.
Erscheinen in drei aufeinanderfolgenden ganzen Stunden jeweils mindestens 20
neue Karten, liegt ein Container vor, der immer wieder neu startet: Es entsteht
ein Vorfall der Schwere „mittel“ mit dem Text „Auf <Gerät> startet ständig ein
Container neu, etwa N-mal pro Stunde“. Der Vorfall wird bei weiteren Runden
nur aktualisiert, nicht wiederholt, und gilt nach zwei ruhigen Stunden als
erledigt.

Hat Wazuh Docker-Ereignisse (Integration `docker`), nennt der Vorfall die
Container mit mindestens 5 Stopps pro Stunde, am häufigsten zuerst, in den
Vorfalldetails. Die Abfrage zählt per Aggregation nur `started`/`stopped`
(gesundheitsprüfende Ereignisse haben kein `event.action`); Container, die
später bekannt werden, werden an einen laufenden Vorfall nachgereicht.
Ohne diese Ereignisse zeigt die Geräteakte unter **Überwachung** zum Kopieren
die Befehle `docker ps -a` und `docker events`. Das Dashboard startet oder
stoppt nie Container selbst.

## 20. Speicherplatz der Geräte

Die Integration `wazuh-command-monitoring` mit dem Befehl `df -P` meldet
für jedes Gerät die Belegung aller Speicherbereiche – ein Lauf schreibt ein
Ereignis je Speicherbereich, bis zu 60 pro Gerät mit Overlay-Zeilen. Das
Dashboard fragt deshalb pro aktivem Gerät (max. 200, je 200 neueste
Ereignisse) und zeigt in der Geräteakte unter **Speicherplatz** den neuesten
Wert je Speicherbereich (Stand: letzte 24 Stunden). Pseudo-Speicher wie
`tmpfs`, `overlay` und `/run…` wird ausgeblendet; Netzwerk-Speicher
(`host:/pfad`) steht als eigener Bereich dabei.

Ab 85 % erscheint eine Warnung (nur in der Übersicht), ab 90 % ein Vorfall
(„mittel“), ab 95 % ein Vorfall („hoch“). Erledigt wird der Vorfall unter
88 %. Pro Speicherbereich speichert das Dashboard stündliche Werte für
7 Tage (max. 40 Bereiche pro Gerät) und schätzt daraus „voll in etwa N Tagen“,
wie auch bei der Wazuh-Platte: erst ab einem Zeitraum von mindestens 24 Stunden
und nur bei steigender Belegung.

## 21. Eingeschaltet, aber es kommt nichts an

Für jedes eingeschaltete Merkmal eines aktiven Geräts prüft das Dashboard
alle fünf Minuten, ob Daten da sind. Bei Docker und der Rootkit-Prüfung
zählen Meldungen der letzten 24 Stunden, bei Bestandserfassung und
Konfigurationsprüfung der gespeicherte Bestand. Bei der Dateiüberwachung
genügt eines von beiden, ein ruhiges Gerät löst also keinen Hinweis aus.
Geräte ohne Docker werden bei Docker übersprungen. Geprüft werden nur Geräte
in der Gruppe `default`, bei anderen steht „nicht verfügbar“. In der Geräteakte unter **Überwachung** steht je
Merkmal „liefert Daten“ oder „eingeschaltet, aber es kommt nichts an“, mit
wahrscheinlichem Grund und dem nächsten Schritt. Das ist ein Hinweis, kein
Vorfall.

Bei Docker heißt das meist: die Quelle `docker` ist in Wazuh ausgeschaltet
(dann kannst du sie direkt aus der Geräteakte einschalten) oder das
Python-Modul `docker` fehlt auf dem Gerät (Befehl `python3 -m pip install docker`
zum Kopieren, danach den Agenten auf dem Gerät neu starten). Lässt sich eine
Prüfung nicht lesen, steht „nicht verfügbar“ da – nie „alles gut“.
