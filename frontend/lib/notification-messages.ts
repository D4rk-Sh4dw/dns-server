// Pure message rendering for notifications (German and English).
//
// This module must stay importable by `node --test` through Node's type
// stripping, so it imports nothing. All user-controlled values (hostnames,
// upstreams, error texts) are stripped of control characters and capped.
//
// Durations are always relative ("for 12 minutes"); clock times are never
// rendered because the container timezone is UTC.

import type {
    NewDeviceInfo,
    NotificationEvent,
    SecurityIncidentNotice,
} from './notification-rules';
import type { IncidentType } from './security-types';

export type NotificationLanguage = 'en' | 'de';

export interface RenderedNotification {
    title: string;
    message: string;
    priority: 'high' | 'default';
    tags: string[];
}

const MAX_TEXT = 64;
const MAX_DETAIL = 200;
const MAX_DEVICES = 10;
const MAX_INCIDENTS = 10;

function clean(value: unknown, max: number): string {
    if (typeof value !== 'string') return '';
    return value
        .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max);
}

function plural(
    count: number,
    singular: string,
    pluralForm: string
): string {
    return `${count} ${count === 1 ? singular : pluralForm}`;
}

function formatDuration(
    ms: number,
    lang: NotificationLanguage,
    grammaticalCase: 'dative' | 'accusative' = 'dative'
): string {
    const totalMinutes = Math.max(1, Math.round(Math.max(0, ms) / 60000));

    if (lang === 'en') {
        if (totalMinutes < 60) return plural(totalMinutes, 'minute', 'minutes');
        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;
        if (hours < 48) {
            const hourText = plural(hours, 'hour', 'hours');
            return minutes > 0 ? `${hourText} ${plural(minutes, 'minute', 'minutes')}` : hourText;
        }
        const days = Math.round(hours / 24);
        return plural(days, 'day', 'days');
    }

    if (totalMinutes < 60) return plural(totalMinutes, 'Minute', 'Minuten');
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    if (hours < 48) {
        const hourText =
            hours === 1 ? '1 Stunde' : `${hours} Stunden`;
        return minutes > 0
            ? `${hourText} ${plural(minutes, 'Minute', 'Minuten')}`
            : hourText;
    }
    const days = Math.round(hours / 24);
    if (days === 1) return '1 Tag';
    return grammaticalCase === 'accusative' ? `${days} Tage` : `${days} Tagen`;
}

function formatMac(mac: string): string {
    return mac
        .toLowerCase()
        .replace(/[^0-9a-f]/g, '')
        .replace(/(..)(?=.)/g, '$1:');
}

function deviceLine(device: NewDeviceInfo, lang: NotificationLanguage): string {
    const hostname = clean(device.hostname, MAX_TEXT) || (lang === 'de' ? 'unbekannt' : 'unknown');
    const ip = clean(device.ip, MAX_TEXT);
    const parts = [ip, formatMac(device.mac)].filter(Boolean);
    let line = `- ${hostname} (${parts.join(', ')})`;
    if (device.randomMac) {
        line += lang === 'de'
            ? ' - Zufalls-MAC (privates WLAN)'
            : ' - random MAC address (private Wi-Fi)';
    }
    return line;
}

function renderNewDevices(devices: NewDeviceInfo[], lang: NotificationLanguage): RenderedNotification {
    const count = devices.length;
    const title =
        lang === 'de'
            ? count === 1
                ? 'Neues Gerät im Netzwerk'
                : `${count} neue Geräte im Netzwerk`
            : count === 1
              ? 'New device on the network'
              : `${count} new devices on the network`;

    const heading = lang === 'de' ? 'Zum ersten Mal gesehen:' : 'Seen for the first time:';
    const lines = devices.slice(0, MAX_DEVICES).map(device => deviceLine(device, lang));

    const remaining = count - MAX_DEVICES;
    if (remaining > 0) {
        lines.push(
            lang === 'de' ? `- und ${remaining} weitere` : `- and ${remaining} more`
        );
    }

    return {
        title,
        message: [heading, ...lines].join('\n'),
        priority: 'default',
        tags: ['computer'],
    };
}

function renderConditionEvent(
    event: Extract<NotificationEvent, { kind: 'backendDown' | 'upstreamDown' | 'dyndnsError' | 'protectionPaused' }>,
    lang: NotificationLanguage
): RenderedNotification {
    const label = clean(event.label, MAX_TEXT);
    const detail = clean(event.detail, MAX_DETAIL);
    const duration = formatDuration(event.durationMs, lang);
    const alert = event.status === 'alert';
    const de = lang === 'de';

    let title: string;
    let message: string;

    switch (event.kind) {
        case 'backendDown':
            if (de) {
                const resolvedDuration = formatDuration(event.durationMs, lang, 'accusative');
                title = alert ? `${label} ist nicht erreichbar` : `${label} ist wieder erreichbar`;
                message = alert
                    ? `${label} ist seit ${duration} nicht erreichbar.`
                    : `${label} war ${resolvedDuration} lang nicht erreichbar.`;
            } else {
                title = alert ? `${label} is unreachable` : `${label} is reachable again`;
                message = alert
                    ? `${label} has been unreachable for ${duration}.`
                    : `${label} was unreachable for ${duration}.`;
            }
            break;

        case 'upstreamDown':
            if (de) {
                title = alert
                    ? `Upstream ${label} antwortet nicht`
                    : `Upstream ${label} funktioniert wieder`;
                message = alert
                    ? `Der Upstream ${label} antwortet seit ${duration} nicht richtig.`
                    : `${label} antwortet nach ${duration} wieder richtig.`;
                if (detail && alert) message += `\nAntwort: ${detail}`;
            } else {
                title = alert
                    ? `Upstream ${label} is not responding`
                    : `Upstream ${label} is working again`;
                message = alert
                    ? `The upstream ${label} has not answered correctly for ${duration}.`
                    : `${label} responded correctly again after ${duration}.`;
                if (detail && alert) message += `\nResponse: ${detail}`;
            }
            break;

        case 'dyndnsError':
            if (de) {
                title = alert ? `DynDNS-Fehler für ${label}` : `DynDNS funktioniert wieder für ${label}`;
                message = alert
                    ? `Das DynDNS-Update für ${label} schlägt seit ${duration} fehl.`
                    : `${label} wurde nach ${duration} wieder erfolgreich aktualisiert.`;
                if (detail && alert) message += `\nLetzter Fehler: ${detail}`;
            } else {
                title = alert ? `DynDNS failed for ${label}` : `DynDNS works again for ${label}`;
                message = alert
                    ? `The DynDNS update for ${label} has been failing for ${duration}.`
                    : `${label} was updated successfully again after ${duration}.`;
                if (detail && alert) message += `\nLast error: ${detail}`;
            }
            break;

        case 'protectionPaused':
        default:
            if (de) {
                const resolvedDuration = formatDuration(event.durationMs, lang, 'accusative');
                title = alert ? 'DNS-Schutz ist aus' : 'DNS-Schutz ist wieder an';
                message = alert
                    ? `Der DNS-Schutz ist seit ${duration} ausgeschaltet.`
                    : `Der DNS-Schutz war ${resolvedDuration} lang ausgeschaltet.`;
            } else {
                title = alert ? 'DNS protection is off' : 'DNS protection is on again';
                message = alert
                    ? `DNS protection has been disabled for ${duration}.`
                    : `DNS protection was disabled for ${duration}.`;
            }
            break;
    }

    return {
        title,
        message,
        priority: alert ? 'high' : 'default',
        tags: alert ? ['warning'] : ['white_check_mark'],
    };
}

function renderSecurityIncidents(
    incidents: SecurityIncidentNotice[],
    lang: NotificationLanguage
): RenderedNotification {
    const count = incidents.length;
    const de = lang === 'de';

    let title: string;
    if (count === 1) {
        title = wordingFor(incidents[0].type).title[lang];
    } else {
        title = de ? `${count} Sicherheitsvorfälle` : `${count} security incidents`;
    }

    const lines = incidents.slice(0, MAX_INCIDENTS).map(incident => {
        const wording = wordingFor(incident.type);
        const device =
            clean(incident.deviceName, MAX_TEXT) || (de ? 'unbekannt' : 'unknown');
        const ip = clean(incident.ip, MAX_TEXT);
        const subject = clean(incident.subject, MAX_DETAIL);

        const who = ip ? `${device} (${ip})` : device;
        let description = wording.label[lang];
        // A high syslogLogin is always a success after several failures.
        if (incident.type === 'syslogLogin' && incident.severity === 'high') {
            description = de
                ? 'erfolgreiche Anmeldung nach vielen Fehlversuchen von'
                : 'successful login after many failures from';
        }
        if (subject) description += ` ${subject}`;
        if (incident.count > 1) description += ` (${incident.count}×)`;

        return `- ${who}: ${description}`;
    });

    const remaining = count - MAX_INCIDENTS;
    if (remaining > 0) {
        lines.push(de ? `- und ${remaining} weitere` : `- and ${remaining} more`);
    }

    const priority: 'high' | 'default' = incidents.some(
        incident => incident.severity === 'high'
    )
        ? 'high'
        : 'default';

    return {
        title,
        message: lines.join('\n'),
        priority,
        tags: ['rotating_light'],
    };
}

interface IncidentWording {
    title: { de: string; en: string };
    label: { de: string; en: string };
}

const INCIDENT_WORDINGS: Record<IncidentType, IncidentWording> = {
    malware: {
        title: { de: 'Malware-Domain angefragt', en: 'Malware domain requested' },
        label: { de: 'Malware-Domain', en: 'malware domain' },
    },
    dnsBypass: {
        title: { de: 'DNS-Umgehung erkannt', en: 'DNS bypass detected' },
        label: { de: 'DNS-Umgehung', en: 'DNS bypass' },
    },
    dnsDirect: {
        title: {
            de: 'Direkter DNS-Zugriff nach außen',
            en: 'Direct DNS access to the internet',
        },
        label: { de: 'direkter DNS-Zugriff', en: 'direct DNS access' },
    },
    tunneling: {
        title: {
            de: 'Verdacht auf DNS-Tunneling',
            en: 'Suspected DNS tunneling',
        },
        label: { de: 'DNS-Tunneling', en: 'DNS tunneling' },
    },
    queryAnomaly: {
        title: {
            de: 'Ungewöhnlich viele Anfragen',
            en: 'Unusually many queries',
        },
        label: { de: 'ungewöhnlich viele Anfragen', en: 'unusually many queries' },
    },
    nxdomainAnomaly: {
        title: {
            de: 'Ungewöhnlich viele fehlgeschlagene Anfragen',
            en: 'Unusually many failed queries',
        },
        label: {
            de: 'viele fehlgeschlagene Anfragen',
            en: 'many failed queries',
        },
    },
    quietDeviceNewDomain: {
        title: {
            de: 'Neue Domain bei ruhigem Gerät',
            en: 'New domain on a quiet device',
        },
        label: { de: 'neue Domain', en: 'new domain' },
    },
    newDomainBurst: {
        title: {
            de: 'Viele neue Domains auf einmal',
            en: 'Many new domains at once',
        },
        label: { de: 'viele neue Domains', en: 'many new domains' },
    },
    ids: {
        title: { de: 'IDS-Alarm', en: 'IDS alert' },
        label: { de: 'IDS-Alarm', en: 'IDS alert' },
    },
    loginAttack: {
        title: {
            de: 'Fehlgeschlagene Anmeldungen am Dashboard',
            en: 'Failed dashboard logins',
        },
        label: { de: 'fehlgeschlagene Anmeldungen', en: 'failed logins' },
    },
    newOpenPort: {
        title: { de: 'Neuer offener Port', en: 'New open port' },
        label: { de: 'offener Port', en: 'open port' },
    },
    certificateExpiring: {
        title: { de: 'Zertifikat läuft ab', en: 'Certificate expiring' },
        label: { de: 'ablaufendes Zertifikat', en: 'expiring certificate' },
    },
    newPortForward: {
        title: { de: 'Neue Portweiterleitung', en: 'New port forward' },
        label: { de: 'Portweiterleitung', en: 'port forward' },
    },
    danglingDns: {
        title: { de: 'Verwaister DNS-Eintrag', en: 'Dangling DNS record' },
        label: { de: 'verwaister DNS-Eintrag', en: 'dangling DNS record' },
    },
    newCertificate: {
        title: {
            de: 'Neues Zertifikat für deine Domain',
            en: 'New certificate for your domain',
        },
        label: { de: 'neues Zertifikat', en: 'new certificate' },
    },
    honeypotHit: {
        title: { de: 'Angriff auf eine Falle', en: 'Honeypot contact' },
        label: { de: 'Kontakt auf einer Falle', en: 'honeypot contact' },
    },
    syslogLogin: {
        title: { de: 'Anmeldeangriff laut Protokoll', en: 'Login attack in the logs' },
        label: { de: 'Anmeldeversuche', en: 'login attempts' },
    },
    uploadSpike: {
        title: { de: 'Ungewöhnlich viele gesendete Daten', en: 'Unusually high upload' },
        label: { de: 'gesendete Daten', en: 'uploaded data' },
    },
    wazuhFinding: {
        title: { de: 'Wazuh: wichtiger Fund', en: 'Wazuh: important finding' },
        label: { de: 'wichtiger Fund', en: 'important finding' },
    },
    wazuhOffline: {
        title: {
            de: 'Wazuh: Gerät meldet sich nicht mehr',
            en: 'Wazuh: agent silent',
        },
        label: { de: 'Gerät meldet sich nicht mehr', en: 'agent silent' },
    },
    wazuhNewPort: {
        title: { de: 'Wazuh: neuer offener Port', en: 'Wazuh: new open port' },
        label: { de: 'neuer offener Port', en: 'new open port' },
    },
    wazuhNewUser: {
        title: { de: 'Wazuh: neuer Benutzer', en: 'Wazuh: new user' },
        label: { de: 'neuer Benutzer', en: 'new user' },
    },
    wazuhExceptionRemoved: {
        title: {
            de: 'Wazuh: Ausnahmen automatisch entfernt',
            en: 'Wazuh: exceptions removed automatically',
        },
        label: { de: 'Ausnahmen entfernt', en: 'exceptions removed' },
    },
    wazuhHealth: {
        title: {
            de: 'Wazuh: Zustand prüfen',
            en: 'Wazuh: check the health',
        },
        label: { de: 'Zustand', en: 'health' },
    },
    containerLoop: {
        title: {
            de: 'Container startet ständig neu',
            en: 'A container keeps restarting',
        },
        label: { de: 'Container startet ständig neu', en: 'container keeps restarting' },
    },
    diskSpace: {
        title: {
            de: 'Speicherplatz fast voll',
            en: 'Disk space nearly full',
        },
        label: { de: 'Speicherplatz fast voll', en: 'disk space nearly full' },
    },
};

const FALLBACK_WORDING: IncidentWording = {
    title: { de: 'Sicherheitsvorfall', en: 'Security incident' },
    label: { de: 'Sicherheitsvorfall', en: 'security incident' },
};

function wordingFor(type: IncidentType): IncidentWording {
    return INCIDENT_WORDINGS[type] ?? FALLBACK_WORDING;
}

export function renderMessage(
    event: NotificationEvent,
    lang: NotificationLanguage
): RenderedNotification {
    if (event.kind === 'automationAction') {
        if (event.status === 'limit') {
            return {
                title:
                    lang === 'de'
                        ? 'Automatik: Tages- oder Stundenlimit erreicht'
                        : 'Automation: hourly or daily limit reached',
                message:
                    lang === 'de'
                        ? `Die Regel „${event.ruleName}“ wurde nicht ausgeführt, weil das Limit für automatische Sperren erreicht ist.`
                        : `The rule "${event.ruleName}" did not run because the limit for automatic blocks was reached.`,
                priority: 'default',
                tags: ['octagon_alert'],
            };
        }
        if (event.status === 'unknown') {
            return {
                title:
                    lang === 'de'
                        ? 'Automatik: Ergebnis unklar'
                        : 'Automation: outcome unclear',
                message:
                    lang === 'de'
                        ? `Unklar, ob Wazuh den Auftrag der Regel „${event.ruleName}“ bekommen hat.`
                        : `Unclear whether Wazuh received the request from the rule "${event.ruleName}".`,
                priority: 'default',
                tags: ['help'],
            };
        }
        const duration =
            event.minutes === 60
                ? lang === 'de'
                    ? '1 Stunde'
                    : '1 hour'
                : event.minutes === 480
                  ? lang === 'de'
                      ? '8 Stunden'
                      : '8 hours'
                  : lang === 'de'
                    ? '24 Stunden'
                    : '24 hours';
        return {
            title:
                lang === 'de'
                    ? `Automatik: Sperre durch Regel „${event.ruleName}“`
                    : `Automation: block by rule "${event.ruleName}"`,
            message:
                lang === 'de'
                    ? `Automatisch gesperrt: ${event.value ?? ''} für ${duration}.`
                    : `Blocked automatically: ${event.value ?? ''} for ${duration}.`,
            priority: 'default',
            tags: ['shield_alert'],
        };
    }
    if (event.kind === 'newDevice') {
        return renderNewDevices(event.devices, lang);
    }
    if (event.kind === 'securityIncident') {
        return renderSecurityIncidents(event.incidents, lang);
    }
    if (event.kind === 'weeklyReport') {
        // The report is built by the sensors module; only control characters
        // are stripped here. Line breaks are part of the plain-text layout.
        const title = event.report.title
            .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
            .trim()
            .slice(0, 120);
        const message = event.report.message
            .replace(/\r\n?/g, '\n')
            .replace(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g, ' ')
            .slice(0, 4000);
        return {
            title: title || (lang === 'de' ? 'Wochenbericht' : 'Weekly report'),
            message,
            priority: 'default',
            tags: ['calendar'],
        };
    }
    return renderConditionEvent(event, lang);
}

export function renderTestMessage(lang: NotificationLanguage): RenderedNotification {
    if (lang === 'de') {
        return {
            title: 'Testbenachrichtigung',
            message: 'Die Benachrichtigungen sind richtig eingerichtet. Das ist eine Testnachricht.',
            priority: 'default',
            tags: ['test_tube'],
        };
    }
    return {
        title: 'Test notification',
        message: 'Notifications are set up correctly. This is a test message.',
        priority: 'default',
        tags: ['test_tube'],
    };
}
