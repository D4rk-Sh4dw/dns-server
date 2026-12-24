# PatchMon im Dashboard

Du siehst auf der Seite **Updates** (`/patchmon`) die offenen Updates deiner
Linux-Hosts und kannst ein Update selbst starten. Es gibt keine automatischen
Updates: Nur ein Klick von dir startet etwas.

## 1. In PatchMon einrichten

### API-Schlüssel zum Lesen

1. Lege in PatchMon einen API-Schlüssel an.
2. Gib ihm nur den Bereich **`host:get`**.
3. Er kann damit nur lesen – keine Updates starten.

### Eigener Benutzer zum Starten von Updates

1. Lege eine eigene Rolle an mit nur:
   - `can_view_hosts`
   - `can_manage_patching`
2. Lege einen eigenen PatchMon-Benutzer nur für das Dashboard an und gib ihm
   diese Rolle.
3. Der Benutzer darf **keine Zwei-Faktor-Authentifizierung (2FA)** haben –
   sonst kann das Dashboard sich nicht anmelden.

> Sicherheit: Dieser gespeicherte Benutzer kann Updates auf **allen** Hosts
> starten. Behandle sein Passwort wie ein Admin-Passwort und gib der Rolle
> keine weiteren Rechte.

## 2. Verbindung im Dashboard

1. Öffne **Updates → Verbindung**.
2. Trage die Adresse von PatchMon ein, zum Beispiel
   `https://192.168.1.20:8443`. `http` ist nur für eine private
   IP-Adresse erlaubt.
3. Trage API-Schlüssel und Geheimnis ein.
4. Trage den eigenen Benutzer und sein Passwort ein.
5. Falls PatchMon ein eigenes Zertifikat nutzt: das CA-Zertifikat einfügen
   (das ist sicherer als „Zertifikat nicht prüfen“).
6. Mit **Verbindung testen** prüfen: Lesen (API-Schlüssel) und Anmeldung
   (Benutzer) werden getrennt getestet. Dann speichern.

Ohne Benutzer und Passwort funktioniert alles zum Lesen, die Installations-
Buttons sind aber deaktiviert.

## 3. Was die Buttons tun

- **Sicherheitsupdates installieren:** Nur die Pakete mit einer
  Sicherheitsmeldung werden aktualisiert.
- **Alle Updates installieren:** Alle offenen Updates auf dem Host werden
  aktualisiert.

Vor jedem Start fragt das Dashboard nach: Host, Anzahl und Liste der Pakete.
Beachte die Hinweise im Fenster:

- Dienste auf dem Host können neu starten.
- Weitere abhängige Pakete können auch aktualisiert werden.
- Es gibt keine automatische Rücksetzung und keinen automatischen Neustart.
- Betreibt der Host das Dashboard oder die DNS-Server, kann das DNS kurz
  ausfallen.

Nach dem Start läuft der Vorgang in PatchMon. Die Seite zeigt den Status und
die Ausgabe und sagt dir, falls ein Neustart nötig ist. Bei unbekanntem
Ergebnis prüfe zuerst PatchMon, bevor du es nochmal versuchst – das Update
hat vielleicht schon begonnen.

## 4. Neustart, Details und Verlauf

- Nach einem Update lädt die Seite eine Weile selbst neu, weil der PatchMon-Agent
  seinen Bericht erst einige Sekunden bis Minuten nach dem Lauf meldet. So wird
  ein nötiger Neustart von selbst sichtbar.
- Ein Host mit nötigem Neustart steht direkt hinter den Hosts mit
  Sicherheitsupdates. Klappst du den Host auf, siehst du einen gelben Hinweis
  **„Neustart nötig“** mit dem Grund. Der Neustart muss auf dem Gerät selbst
  gemacht werden – das Dashboard kann Geräte nicht neu starten. Der Link im
  Hinweis öffnet den Host in PatchMon; dort kannst du im Tab „Terminal“ den
  Neustart starten.
- Unter **Details** siehst du nur zum Lesen: Kernel, Laufzeit, letzten Start,
  Prozessor, Arbeitsspeicher und Speicher. Ab 85 % belegt ist der Wert gelb
  markiert, ab 95 % rot.
- Unter **Verlauf** siehst du die letzten 20 Läufe dieses Hosts, nur zum Lesen.
  Für den Verlauf brauchst du einen PatchMon-Benutzer. Läufe lassen sich hier
  nicht abbrechen.

## 5. Grenzen

- Nur Linux-Hosts, die PatchMon kennt.
- Bei Arch- oder pacman-Hosts kannst du keine einzelnen Pakete auswählen;
  nutze dort „Alle Updates“.
- Bei Sicherheitsupdates sind höchstens 100 Pakete pro Lauf erlaubt.
- Nach einer fehlgeschlagenen Anmeldung pausiert das Dashboard 15 Minuten
  lang die Anmeldung mit denselben Zugangsdaten, damit das PatchMon-Konto
  nicht gesperrt wird.
- Mach vor großen Updates ein Backup oder einen Snapshot des Hosts.
- Das Dashboard startet nur Updates, die du bestätigst. Zeitpläne und
  automatische Läufe gibt es hier nicht.
- Geprüft wurde die Schnittstelle von PatchMon 2.1.8 anhand des Quellcodes,
  nicht anhand jeder Version.

## 6. Vor großen Updates

Mach vor einem großen Update ein Backup oder einen Snapshot des Hosts.
Gerade wenn das Dashboard oder die DNS-Server auf dem Host laufen, ist das
wichtig: Ein fehlgeschlagenes Update kann den Host kurzzeitig unerreichbar
machen.
