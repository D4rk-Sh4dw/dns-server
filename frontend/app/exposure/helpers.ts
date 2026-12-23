// Pure UI helpers of the exposure page. Only type imports, so the browser
// bundle and `node --test` can both load this module.

import type { ExposurePart } from '@/lib/exposure-types';

export type Translate = (key: string, args?: (string | number)[]) => string;

/** German names of the fixed probe ports. */
export const PORT_LABELS_DE: Readonly<Record<number, string>> = {
    21: 'FTP (Dateiübertragung)',
    22: 'SSH (Fernwartung)',
    23: 'Telnet (unverschlüsselte Fernwartung)',
    25: 'SMTP (E-Mail-Versand)',
    53: 'DNS (Namensauflösung)',
    80: 'HTTP (unverschlüsselte Webseite)',
    81: 'HTTP (Webserver oder Proxy)',
    110: 'POP3 (E-Mail-Abruf)',
    111: 'RPC (Netzdienst)',
    135: 'Windows RPC',
    139: 'Windows-Dateifreigabe (alt)',
    143: 'IMAP (E-Mail)',
    389: 'LDAP (Verzeichnisdienst)',
    443: 'HTTPS (Webseite)',
    445: 'Windows-Dateifreigabe (SMB)',
    515: 'LPD (Drucken)',
    548: 'AFP (Dateifreigabe von Apple)',
    554: 'RTSP (Kamera-Stream)',
    587: 'SMTP (E-Mail-Versand mit Anmeldung)',
    631: 'IPP (Drucken)',
    993: 'IMAP über TLS (E-Mail)',
    995: 'POP3 über TLS (E-Mail)',
    1433: 'Microsoft SQL Server',
    1521: 'Oracle-Datenbank',
    1723: 'PPTP (altes VPN)',
    1883: 'MQTT (Geräte-Kommunikation)',
    2049: 'NFS (Dateifreigabe)',
    2375: 'Docker (unverschlüsselt)',
    2376: 'Docker (verschlüsselt)',
    3000: 'Entwicklungs-Server',
    3306: 'MySQL-Datenbank',
    3389: 'Remote-Desktop (Windows)',
    5000: 'Entwicklungs-Server',
    5432: 'PostgreSQL-Datenbank',
    5555: 'Android-Debugging',
    5900: 'VNC (Bildschirmfreigabe)',
    5985: 'Windows-Fernverwaltung (HTTP)',
    6379: 'Redis-Datenbank',
    8000: 'Entwicklungs-Server',
    8006: 'Proxmox-Weboberfläche',
    8080: 'HTTP (Proxy oder Webseite)',
    8123: 'Home Assistant',
    8443: 'HTTPS (alternative Webseite)',
    8883: 'MQTT über TLS',
    9000: 'Verwaltungsoberfläche',
    9090: 'Prometheus (Überwachung)',
    9100: 'Drucken (Rohdaten)',
    9200: 'Elasticsearch',
    10000: 'Webmin (Verwaltung)',
    11211: 'Memcached',
    27017: 'MongoDB',
    32400: 'Plex (Medienserver)',
};

export function portLabel(port: number, t: Translate): string {
    const key = `exposure.port.${port}`;
    const translated = t(key);
    return translated === key ? PORT_LABELS_DE[port] ?? `Port ${port}` : translated;
}

export const PART_LABELS: Readonly<Record<ExposurePart, string>> = {
    portScan: 'Offene Dienste',
    certificates: 'Zertifikate',
    portForwards: 'Portweiterleitungen',
    danglingDns: 'Verwaiste DNS-Einträge',
    transparency: 'Zertifikats-Transparenz',
};

export function partLabel(part: ExposurePart): string {
    return PART_LABELS[part];
}

export function severityLabelDe(severity: 'low' | 'medium' | 'high'): string {
    if (severity === 'high') return 'hoch';
    if (severity === 'medium') return 'mittel';
    return 'niedrig';
}

/**
 * German sentence plus what to do for every short code the page can see.
 * Unknown codes fall back to a neutral sentence.
 */
export function exposureErrorText(code: string | null, language: 'de' | 'en' = 'de'): string {
    if (code === 'address_refused') {
        return language === 'en'
            ? 'This address is not checked (own machine or special address). Enter the normal address of the device or website.'
            : 'Diese Adresse wird nicht geprüft (eigener Rechner oder Sonderadresse). Trage die normale Adresse des Geräts oder der Webseite ein.';
    }
    switch (code) {
        case 'timeout':
            return 'Die Prüfung hat zu lange gedauert und wurde abgebrochen. Ergebnisse fertiger Geräte wurden gespeichert. Starte sie später erneut.';
        case 'not_supported':
            return 'Deine OPNsense-Version bietet diese Abfrage nicht. Prüfe die Weiterleitungen sonst von Hand in OPNsense.';
        case 'no_certificates':
            return 'crt.sh hat eine leere Antwort geliefert. Das ist kein gültiger Stand; die gespeicherten Zertifikate bleiben unverändert. Versuche es später erneut.';
        case 'monitor_disabled':
            return 'Die Überwachung ist aus. Schalte sie ein, damit die Netzprüfung läuft.';
        case 'missing_permission':
            return 'Der OPNsense-Benutzer darf die Portweiterleitungen nicht lesen. Gib ihm die nötigen Rechte (siehe docs/netzpruefung.md).';
        case 'not_configured':
            return 'Dafür fehlen noch Zugangsdaten. Trage sie in den Einstellungen ein und starte die Prüfung erneut.';
        case 'dns_unavailable':
            return 'Die Namensauflösung funktioniert gerade nicht. Prüfe die Internetverbindung und starte die Prüfung später erneut.';
        case 'address_refused':
            return 'Diese Adresse wird nicht geprüft (eigener Rechner oder Sonderadresse). Trage die normale Adresse des Geräts oder der Webseite ein.';
        case 'resolve_failed':
            return 'Der Name ließ sich nicht auflösen. Prüfe die Schreibweise.';
        case 'handshake_failed':
            return 'Der verschlüsselte Aufbau ist fehlgeschlagen. Prüfe, ob auf dem Port wirklich HTTPS spricht.';
        case 'no_certificate':
            return 'Der Server hat kein Zertifikat geliefert. Prüfe den Port.';
        case 'invalid_certificate':
            return 'Das Zertifikat war nicht lesbar. Prüfe den Port.';
        case 'too_large':
            return 'Die Antwort war zu groß und wurde verworfen. Versuche es später erneut.';
        case 'redirect':
            return 'Der Dienst wollte auf eine andere Adresse umleiten. Das wird aus Sicherheitsgründen abgelehnt.';
        case 'http_error':
            return 'Der Dienst hat mit einem Fehler geantwortet. Versuche es später erneut.';
        case 'unreachable':
            return 'Der Dienst war nicht erreichbar. Prüfe die Internetverbindung.';
        case 'invalid_response':
            return 'Die Gegenstelle hat unerwartet geantwortet. Versuche es später erneut.';
        case 'exposure_state_corrupt':
            return 'Die gespeicherte Prüfdatei ist beschädigt. Sie wird nicht überschrieben; prüfe sie im Datenordner.';
        case 'invalid_interval':
            return 'Das Prüfintervall ist ungültig. Wähle 6, 24 oder 168 Stunden.';
        case 'invalid_excluded_keys':
            return 'Die Liste der ausgenommenen Geräte ist ungültig. Lade die Seite neu und wähle sie erneut.';
        case 'invalid_targets':
            return 'Mindestens ein Zertifikatsziel ist ungültig. Nutze die Form host:port ohne http:// und höchstens 50 Ziele.';
        case 'invalid_warn_days':
            return 'Die Vorwarnzeit muss zwischen 1 und 90 Tagen liegen.';
        case 'invalid_domains':
            return 'Mindestens eine Domain ist ungültig. Nutze eine öffentliche Domain wie example.com, höchstens 10 Stück.';
        case 'invalid_part':
            return 'Dieser Prüfteil ist unbekannt. Lade die Seite neu.';
        case 'disabled':
            return 'Dieser Prüfteil ist ausgeschaltet. Schalte ihn zuerst in den Einstellungen ein.';
        case 'running':
            return 'Diese Prüfung läuft bereits. Warte, bis sie fertig ist.';
        case null:
            return '';
        default:
            return 'Die Prüfung ist fehlgeschlagen. Versuche es später erneut.';
    }
}

/** True when a part has never produced a result; the UI shows that in grey. */
export function neverChecked(status: {
    lastRunAt: number | null;
    lastSuccessAt: number | null;
}): boolean {
    return status.lastRunAt === null && status.lastSuccessAt === null;
}
