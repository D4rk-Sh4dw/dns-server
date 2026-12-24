import test from 'node:test';
import assert from 'node:assert/strict';

import { renderMessage, renderTestMessage } from '../lib/notification-messages.ts';

function device(overrides = {}) {
    return {
        mac: 'aabbccddeeff',
        ip: '192.168.1.20',
        hostname: 'printer',
        randomMac: false,
        source: 'adguard',
        ...overrides,
    };
}

function event(overrides = {}) {
    return {
        kind: 'backendDown',
        status: 'alert',
        label: 'AdGuard Home',
        durationMs: 12 * 60 * 1000,
        ...overrides,
    };
}

function incident(overrides = {}) {
    return {
        type: 'malware',
        severity: 'high',
        deviceName: 'laptop',
        ip: '192.168.1.20',
        subject: 'evil.example.com',
        count: 1,
        ...overrides,
    };
}

test('renders new devices in English', () => {
    const rendered = renderMessage({ kind: 'newDevice', devices: [device()] }, 'en');

    assert.equal(rendered.title, 'New device on the network');
    assert.match(rendered.message, /printer \(192\.168\.1\.20, aa:bb:cc:dd:ee:ff\)/);
    assert.equal(rendered.priority, 'default');
    assert.deepEqual(rendered.tags, ['computer']);
});

test('renders new devices in German with umlauts', () => {
    const rendered = renderMessage({ kind: 'newDevice', devices: [device()] }, 'de');

    assert.equal(rendered.title, 'Neues Gerät im Netzwerk');
    assert.match(rendered.message, /Zum ersten Mal gesehen:/);
    assert.match(rendered.message, /printer/);
});

test('uses the fallback name when the hostname is empty', () => {
    assert.match(
        renderMessage({ kind: 'newDevice', devices: [device({ hostname: '' })] }, 'en').message,
        /unknown/
    );
    assert.match(
        renderMessage({ kind: 'newDevice', devices: [device({ hostname: '' })] }, 'de').message,
        /unbekannt/
    );
});

test('adds the private Wi-Fi hint for random MACs', () => {
    const rendered = renderMessage(
        { kind: 'newDevice', devices: [device({ randomMac: true })] },
        'de'
    );
    assert.match(rendered.message, /Zufalls-MAC/);
});

test('strips control characters from hostnames, labels and details', () => {
    const rendered = renderMessage(
        {
            kind: 'newDevice',
            devices: [device({ hostname: 'evil\u0000\nname\u001b[31m' })],
        },
        'en'
    );
    assert.ok(!/[\u0000-\u0009\u000B\u000C\u000E-\u001F\u007F-\u009F]/.test(rendered.message));

    const upstream = renderMessage(
        event({
            kind: 'upstreamDown',
            label: '1.1.1.1\u0007',
            detail: 'bad\r\nresponse\u0000',
        }),
        'de'
    );
    assert.ok(!/[\u0000-\u001F\u007F-\u009F]/.test(upstream.title));
    assert.ok(!/[\u0000-\u0009\u000B\u000C\u000E-\u001F\u007F-\u009F]/.test(upstream.message));
});

test('caps long hostnames and details', () => {
    const longName = 'x'.repeat(500);
    const rendered = renderMessage(
        {
            kind: 'upstreamDown',
            status: 'alert',
            label: '1.1.1.1',
            detail: longName,
            durationMs: 5 * 60 * 1000,
        },
        'en'
    );

    const detailLine = rendered.message.split('\n')[1];
    assert.ok(!detailLine.includes(longName));
    assert.ok(detailLine.length < 260);
});

test('limits new device lists to ten entries', () => {
    const devices = Array.from({ length: 13 }, (_, index) =>
        device({ mac: `aa:bb:cc:dd:ee:${String(index + 1).padStart(2, '0')}` })
    );
    const rendered = renderMessage({ kind: 'newDevice', devices }, 'en');

    const lines = rendered.message.split('\n');
    assert.equal(lines.length, 1 + 10 + 1);
    assert.match(rendered.message, /and 3 more/);
    assert.equal(rendered.title, '13 new devices on the network');
});

test('renders both languages without clock times', () => {
    for (const lang of ['en', 'de']) {
        for (const status of ['alert', 'resolved']) {
            const rendered = renderMessage(event({ status }), lang);
            assert.ok(rendered.message.length > 0);
            assert.ok(!/\b\d{1,2}:\d{2}\b/.test(rendered.message));
            assert.equal(rendered.priority, status === 'alert' ? 'high' : 'default');
        }
    }
});

test('uses durations instead of clock times', () => {
    const rendered = renderMessage(event({ durationMs: 12 * 60 * 1000 }), 'de');
    assert.match(rendered.message, /seit 12 Minuten/);

    const english = renderMessage(event({ durationMs: 12 * 60 * 1000 }), 'en');
    assert.match(english.message, /for 12 minutes/);
});

test('renders DynDNS and protection events', () => {
    const dyndns = renderMessage(
        {
            kind: 'dyndnsError',
            status: 'alert',
            label: 'home.example.com A',
            detail: 'HTTP 401',
            durationMs: 10 * 60 * 1000,
        },
        'de'
    );
    assert.match(dyndns.title, /DynDNS-Fehler/);
    assert.match(dyndns.message, /Letzter Fehler: HTTP 401/);

    const protection = renderMessage(
        {
            kind: 'protectionPaused',
            status: 'resolved',
            label: 'protection',
            durationMs: 2 * 60 * 60 * 1000,
        },
        'en'
    );
    assert.match(protection.title, /protection is on again/i);
    assert.match(protection.message, /2 hours/);
});

test('uses the accusative after "war" for resolved German events', () => {
    const threeDays = 3 * 24 * 60 * 60 * 1000;

    const backend = renderMessage(
        {
            kind: 'backendDown',
            status: 'resolved',
            label: 'AdGuard Home',
            durationMs: threeDays,
        },
        'de'
    );
    assert.match(backend.message, /war 3 Tage lang nicht erreichbar/);
    assert.ok(!backend.message.includes('3 Tagen'));

    const protection = renderMessage(
        {
            kind: 'protectionPaused',
            status: 'resolved',
            label: 'protection',
            durationMs: threeDays,
        },
        'de'
    );
    assert.match(protection.message, /war 3 Tage lang ausgeschaltet/);

    const alert = renderMessage(
        {
            kind: 'backendDown',
            status: 'alert',
            label: 'AdGuard Home',
            durationMs: threeDays,
        },
        'de'
    );
    assert.match(alert.message, /seit 3 Tagen nicht erreichbar/);
});

test('renders a test message in both languages', () => {
    const en = renderTestMessage('en');
    assert.equal(en.title, 'Test notification');
    assert.equal(en.priority, 'default');

    const de = renderTestMessage('de');
    assert.equal(de.title, 'Testbenachrichtigung');
    assert.match(de.message, /richtig eingerichtet/);
});

test('renders a single security incident with a type-specific title', () => {
    const de = renderMessage(
        { kind: 'securityIncident', incidents: [incident()] },
        'de'
    );
    assert.equal(de.title, 'Malware-Domain angefragt');
    assert.match(de.message, /^- laptop \(192\.168\.1\.20\): Malware-Domain evil\.example\.com$/);
    assert.equal(de.priority, 'high');
    assert.deepEqual(de.tags, ['rotating_light']);

    const en = renderMessage(
        {
            kind: 'securityIncident',
            incidents: [
                incident({
                    type: 'dnsBypass',
                    severity: 'medium',
                    subject: 'dns.google',
                }),
            ],
        },
        'en'
    );
    assert.equal(en.title, 'DNS bypass detected');
    assert.match(en.message, /DNS bypass dns\.google/);
    assert.equal(en.priority, 'default');
});

test('uses German and English type wording for every incident type', () => {
    const cases = {
        malware: ['Malware-Domain angefragt', 'Malware domain requested'],
        dnsBypass: ['DNS-Umgehung erkannt', 'DNS bypass detected'],
        dnsDirect: ['Direkter DNS-Zugriff nach außen', 'Direct DNS access to the internet'],
        tunneling: ['Verdacht auf DNS-Tunneling', 'Suspected DNS tunneling'],
        queryAnomaly: ['Ungewöhnlich viele Anfragen', 'Unusually many queries'],
        nxdomainAnomaly: [
            'Ungewöhnlich viele fehlgeschlagene Anfragen',
            'Unusually many failed queries',
        ],
        quietDeviceNewDomain: [
            'Neue Domain bei ruhigem Gerät',
            'New domain on a quiet device',
        ],
        newDomainBurst: ['Viele neue Domains auf einmal', 'Many new domains at once'],
        ids: ['IDS-Alarm', 'IDS alert'],
        loginAttack: [
            'Fehlgeschlagene Anmeldungen am Dashboard',
            'Failed dashboard logins',
        ],
        newOpenPort: ['Neuer offener Port', 'New open port'],
        certificateExpiring: ['Zertifikat läuft ab', 'Certificate expiring'],
        newPortForward: ['Neue Portweiterleitung', 'New port forward'],
        danglingDns: ['Verwaister DNS-Eintrag', 'Dangling DNS record'],
        newCertificate: [
            'Neues Zertifikat für deine Domain',
            'New certificate for your domain',
        ],
    };

    for (const [type, [german, english]] of Object.entries(cases)) {
        const de = renderMessage(
            { kind: 'securityIncident', incidents: [incident({ type, severity: 'medium' })] },
            'de'
        );
        const en = renderMessage(
            { kind: 'securityIncident', incidents: [incident({ type, severity: 'medium' })] },
            'en'
        );
        assert.equal(de.title, german);
        assert.equal(en.title, english);
    }
});

test('bundles several security incidents into one notification', () => {
    const incidents = [
        incident({ type: 'malware', severity: 'medium' }),
        incident({ type: 'ids', severity: 'high', subject: 'ET SCAN' }),
        incident({ type: 'loginAttack', severity: 'low', subject: '' }),
    ];

    const de = renderMessage({ kind: 'securityIncident', incidents }, 'de');
    assert.equal(de.title, '3 Sicherheitsvorfälle');
    assert.equal(de.priority, 'high');

    const en = renderMessage({ kind: 'securityIncident', incidents }, 'en');
    assert.equal(en.title, '3 security incidents');
    assert.equal(en.priority, 'high');
});

test('caps security incident lines at ten and adds a remainder line', () => {
    const incidents = Array.from({ length: 12 }, (_, index) =>
        incident({ subject: `evil-${index}.example.com` })
    );

    const de = renderMessage({ kind: 'securityIncident', incidents }, 'de');
    const lines = de.message.split('\n');
    assert.equal(lines.length, 11);
    assert.match(lines[10], /^- und 2 weitere$/);

    const en = renderMessage({ kind: 'securityIncident', incidents }, 'en');
    assert.match(en.message, /- and 2 more$/);
});

test('strips control characters from security incident fields', () => {
    const rendered = renderMessage(
        {
            kind: 'securityIncident',
            incidents: [
                incident({
                    deviceName: 'evil\u0000\nname\u001b[31m',
                    ip: '192.168.1.20\u0007',
                    subject: 'evil\u0000.example.com',
                }),
            ],
        },
        'en'
    );

    assert.ok(!/[\u0000-\u001F\u007F-\u009F]/.test(rendered.title));
    assert.ok(!/[\u0000-\u001F\u007F-\u009F]/.test(rendered.message));
    assert.match(rendered.message, /evil name \[31m/);
});

test('automation unknown outcome renders unclear in en and de', () => {
    const event = {
        kind: 'automationAction',
        status: 'unknown',
        ruleName: 'Wazuh',
        action: 'wazuhBlockIp',
        value: '203.0.113.9',
        minutes: 60,
    };
    assert.match(renderMessage(event, 'en').message, /[Uu]nclear/);
    assert.match(renderMessage(event, 'de').message, /Unklar/);
});

test('a successful login after failures is named as such', () => {
    const incident = {
        type: 'syslogLogin', severity: 'high', deviceName: 'nas',
        ip: '192.168.1.40', subject: '10.0.0.5', count: 1,
    };
    const text = severity =>
        renderMessage({ kind: 'securityIncident', incidents: [{ ...incident, severity }] }, 'de').message;
    assert.match(text('high'), /erfolgreiche Anmeldung nach vielen Fehlversuchen von 10\.0\.0\.5/);
    assert.doesNotMatch(text('medium'), /erfolgreiche/);
});
