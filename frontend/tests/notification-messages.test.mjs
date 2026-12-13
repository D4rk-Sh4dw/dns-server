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
