import test from 'node:test';
import assert from 'node:assert/strict';
import dgram from 'node:dgram';

import {
    createSyslogReceiver,
    detectLoginEvent,
    normalizeAttackerAddress,
    parseSyslogLine,
    syslogProgramOf,
} from '../lib/sensors-syslog.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');

function receiver() {
    return createSyslogReceiver({ port: 0, now: () => T0 });
}

async function send(port, text) {
    const socket = dgram.createSocket('udp4');
    await new Promise(resolve => {
        socket.send(Buffer.from(text), port, '127.0.0.1', () => {
            socket.close();
            resolve();
        });
    });
}

async function settle(ms = 120) {
    await new Promise(resolve => setTimeout(resolve, ms));
}

test('parses RFC5424 with structured data', () => {
    const line =
        '<34>1 2026-01-01T00:00:00Z firewall sshd 1234 ID47 [exampleSDID@32473 iut="3"] Failed password for alice from 203.0.113.9 port 22 ssh2';
    const parsed = parseSyslogLine(line);
    assert.ok(parsed);
    assert.equal(parsed.pri, 34);
    assert.equal(parsed.host, 'firewall');
    assert.equal(parsed.app, 'sshd');
    assert.match(parsed.message, /^Failed password for alice/);
    assert.deepEqual(syslogProgramOf(line), { app: 'sshd', pid: '1234' });
});

test('a bracket inside quoted structured data does not change the depth', () => {
    const parsed = parseSyslogLine(
        '<34>1 2026-01-01T00:00:00Z firewall sshd 1234 ID47 [example iut="a[b]c" other="x"] Failed password for alice from 203.0.113.9 port 22 ssh2'
    );
    assert.ok(parsed);
    assert.match(parsed.message, /^Failed password for alice/);
});

test('parses RFC3164 and extracts the sender process id', () => {
    const line = '<34>Jan  2 03:04:05 firewall sshd[456]: Failed password for alice from 203.0.113.9 port 22 ssh2';
    const parsed = parseSyslogLine(line);
    assert.ok(parsed);
    assert.equal(parsed.host, 'firewall');
    assert.equal(parsed.app, 'sshd');
    assert.match(parsed.message, /^Failed password/);
    assert.deepEqual(syslogProgramOf(line), { app: 'sshd', pid: '456' });
});

test('parses the rsyslog ForwardFormat with an ISO timestamp', () => {
    const line =
        '<34>2026-12-23T10:00:00.123+01:00 firewall sshd[789]: Failed password for alice from 203.0.113.9 port 22 ssh2';
    const parsed = parseSyslogLine(line);
    assert.ok(parsed);
    assert.equal(parsed.host, 'firewall');
    assert.equal(parsed.app, 'sshd');
    assert.match(parsed.message, /^Failed password/);
    assert.deepEqual(syslogProgramOf(line), { app: 'sshd', pid: '789' });
});

test('detects OpenSSH, OPNsense and Proxmox login lines without returning user names', () => {
    const cases = [
        ['Failed password for invalid user alice from 203.0.113.9 port 22 ssh2', 'failure'],
        ['Invalid user bob from 203.0.113.10', 'failure'],
        ['Accepted publickey for carol from 203.0.113.11 port 22 ssh2', 'success'],
        ["Web GUI authentication error for 'root' from 203.0.113.12", 'failure'],
        ["Successful login for user 'admin' from: 203.0.113.13", 'success'],
        ['authentication failure; rhost=203.0.113.14 user=root', 'failure'],
    ];
    for (const [message, kind] of cases) {
        const detected = detectLoginEvent(message);
        assert.ok(detected, message);
        assert.equal(detected.kind, kind, message);
        assert.match(detected.source, /^203\.0\.113\.\d+$/, message);
        assert.ok(!JSON.stringify(detected).includes('alice'), message);
        assert.ok(!JSON.stringify(detected).includes('root'), message);
    }
});

test('a " from <ip>" inside the user name cannot win over the real source', () => {
    const openssh = detectLoginEvent(
        'Failed password for invalid user x from 9.9.9.9 from 10.0.0.5 port 22 ssh2'
    );
    assert.ok(openssh);
    assert.equal(openssh.source, '10.0.0.5');

    const opnsense = detectLoginEvent(
        "Web GUI authentication error for 'evil from 9.9.9.9' from: 10.0.0.6"
    );
    assert.ok(opnsense);
    assert.equal(opnsense.source, '10.0.0.6');
});

test('mapped IPv4 and IPv6 attacker addresses are accepted', () => {
    assert.equal(normalizeAttackerAddress('::ffff:203.0.113.5'), '203.0.113.5');
    assert.equal(normalizeAttackerAddress('2001:DB8::5'), '2001:db8::5');

    const mapped = detectLoginEvent(
        'authentication failure; rhost=::ffff:203.0.113.5 user=root'
    );
    assert.ok(mapped);
    assert.equal(mapped.source, '203.0.113.5');

    const v6 = detectLoginEvent('Invalid user bob from 2001:db8::1');
    assert.ok(v6);
    assert.equal(v6.source, '2001:db8::1');
});

test('the allowlist drops every other sender and only counts it', async () => {
    const rx = receiver();
    await rx.apply({ enabled: true, allowedSources: ['192.168.1.0/24'] });
    await send(rx.port(), '<34>Jan  1 00:00:00 host sshd[1]: Failed password for alice from 203.0.113.9 port 22');
    await settle();
    const flushed = rx.flush();
    assert.equal(flushed.events.length, 0);
    assert.equal(flushed.senders.length, 0);
    assert.equal(flushed.dropped.disallowed, 1);
    await rx.stop();
});

test('oversize datagrams are dropped and counted', async () => {
    const rx = receiver();
    await rx.apply({ enabled: true, allowedSources: ['127.0.0.1/32'] });
    await send(rx.port(), 'x'.repeat(9000));
    await settle();
    const flushed = rx.flush();
    assert.equal(flushed.dropped.oversize, 1);
    assert.equal(flushed.senders.length, 0);
    await rx.stop();
});

test('at most 200 messages per second are processed', async () => {
    const rx = receiver();
    await rx.apply({ enabled: true, allowedSources: ['127.0.0.1/32'] });
    const line = '<34>Jan  1 00:00:00 host app: harmless';
    for (let index = 0; index < 240; index++) await send(rx.port(), line);
    await settle(400);
    const flushed = rx.flush();
    assert.ok(flushed.dropped.rateLimited > 0);
    await rx.stop();
});

test('Invalid user and Failed password of the same process count once', async () => {
    const rx = receiver();
    await rx.apply({ enabled: true, allowedSources: ['127.0.0.1/32'] });
    await send(rx.port(), '<34>Jan  1 00:00:00 host sshd[500]: Invalid user alice from 203.0.113.9');
    await send(rx.port(), '<34>Jan  1 00:00:00 host sshd[500]: Failed password for alice from 203.0.113.9 port 22 ssh2');
    await settle();
    const flushed = rx.flush();
    assert.equal(flushed.senders.length, 1);
    assert.equal(flushed.senders[0].messages, 2);
    assert.equal(flushed.senders[0].failedLogins, 1);
    assert.equal(flushed.events.length, 0);
    await rx.stop();
});

test('ten failures from one source create a medium finding', async () => {
    const rx = receiver();
    await rx.apply({ enabled: true, allowedSources: ['127.0.0.1/32'] });
    for (let index = 0; index < 10; index++) {
        await send(
            rx.port(),
            `<34>Jan  1 00:00:00 host sshd[${100 + index}]: Failed password for alice from 203.0.113.9 port 22 ssh2`
        );
    }
    await settle(200);
    const flushed = rx.flush();
    assert.equal(flushed.events.length, 1);
    assert.equal(flushed.events[0].severity, 'medium');
    assert.equal(flushed.events[0].attacker, '203.0.113.9');
    assert.equal(flushed.events[0].success, false);
    await rx.stop();
});

test('a success after five failures creates a high finding', async () => {
    const rx = receiver();
    await rx.apply({ enabled: true, allowedSources: ['127.0.0.1/32'] });
    for (let index = 0; index < 5; index++) {
        await send(
            rx.port(),
            `<34>Jan  1 00:00:00 host sshd[${200 + index}]: Failed password for alice from 203.0.113.20 port 22 ssh2`
        );
    }
    await send(
        rx.port(),
        '<34>Jan  1 00:00:00 host sshd[300]: Accepted password for alice from 203.0.113.20 port 22 ssh2'
    );
    await settle(200);
    const flushed = rx.flush();
    const high = flushed.events.filter(event => event.severity === 'high');
    assert.equal(high.length, 1);
    assert.equal(high[0].success, true);
    assert.equal(high[0].failures, 5);
    await rx.stop();
});

test('one process makes several attempts and all counted attempts survive', async () => {
    const rx = receiver();
    await rx.apply({ enabled: true, allowedSources: ['127.0.0.1/32'] });
    // Two attempts in the same sshd process: Invalid user + Failed password each.
    for (const line of [
        '<34>Jan  1 00:00:00 host sshd[777]: Invalid user a from 203.0.113.40',
        '<34>Jan  1 00:00:00 host sshd[777]: Failed password for a from 203.0.113.40 port 22 ssh2',
        '<34>Jan  1 00:00:00 host sshd[777]: Invalid user b from 203.0.113.40',
        '<34>Jan  1 00:00:00 host sshd[777]: Failed password for b from 203.0.113.40 port 22 ssh2',
    ]) {
        await send(rx.port(), line);
    }
    await settle();
    const flushed = rx.flush();
    assert.equal(flushed.senders.length, 1);
    assert.equal(flushed.senders[0].failedLogins, 2);
    await rx.stop();
});

test('RFC5424 PROCID dedupes the two lines of one attempt', async () => {
    const rx = receiver();
    await rx.apply({ enabled: true, allowedSources: ['127.0.0.1/32'] });
    await send(
        rx.port(),
        '<34>1 2026-01-01T00:00:00Z host sshd 4242 ID47 - Invalid user a from 203.0.113.41'
    );
    await send(
        rx.port(),
        '<34>1 2026-01-01T00:00:00Z host sshd 4242 ID48 - Failed password for a from 203.0.113.41 port 22 ssh2'
    );
    await settle();
    const flushed = rx.flush();
    assert.equal(flushed.senders[0].failedLogins, 1);
    await rx.stop();
});

test('a flushed syslog batch can be put back after a failed write', async () => {
    const rx = receiver();
    await rx.apply({ enabled: true, allowedSources: ['127.0.0.1/32'] });
    await send(
        rx.port(),
        '<34>Jan  1 00:00:00 host sshd[900]: Invalid user a from 203.0.113.50'
    );
    await settle();
    const flushed = rx.flush();
    assert.equal(flushed.senders.length, 1);
    const again = rx.flush();
    assert.equal(again.senders.length, 0);

    rx.restoreFlushed(flushed);
    const retried = rx.flush();
    assert.equal(retried.senders.length, 1);
    assert.equal(retried.senders[0].messages, flushed.senders[0].messages);
    await rx.stop();
});

test('user names never appear in events, sender state or logs', async () => {
    const captured = [];
    const originals = { log: console.log, warn: console.warn, error: console.error };
    console.log = (...args) => captured.push(args.join(' '));
    console.warn = (...args) => captured.push(args.join(' '));
    console.error = (...args) => captured.push(args.join(' '));

    const rx = receiver();
    try {
        await rx.apply({ enabled: true, allowedSources: ['127.0.0.1/32'] });
        for (let index = 0; index < 10; index++) {
            await send(
                rx.port(),
                `<34>Jan  1 00:00:00 host sshd[${400 + index}]: Failed password for VerySecretUser from 203.0.113.30 port 22 ssh2`
            );
        }
        await settle(200);
        const flushed = rx.flush();
        const serialized = JSON.stringify(flushed);
        assert.ok(!serialized.includes('VerySecretUser'));
        assert.ok(!captured.join('\n').includes('VerySecretUser'));
    } finally {
        console.log = originals.log;
        console.warn = originals.warn;
        console.error = originals.error;
        await rx.stop();
    }
});
