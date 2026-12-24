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

## Was das Dashboard nicht tut

- Es blockiert keine Geräte, Programme oder Verbindungen.
- Es legt keine Firewall-Regeln oder Sperrlisten an.
- Es speichert keine Anmelde-Token. Der Befehl für ein neues Gerät wird genau
  einmal angezeigt.
- Es überschreibt keine von Hand bearbeitete Wazuh-Konfiguration.
