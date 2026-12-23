import test from 'node:test';
import assert from 'node:assert/strict';

import {
    collectOpnsenseSecurityFindings,
    detectFirewallFindings,
    detectIdsFindings,
    isPrivateAddress,
    isPublicAddress,
    parseSuricataTimestamp,
} from '../lib/opnsense-security.ts';
import { buildDeviceResolver } from '../lib/security-querylog.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');
const SECOND = 1000;
const MINUTE = 60 * SECOND;

const resolver = buildDeviceResolver({
    leases: [
        { mac: 'AA:BB:CC:DD:EE:01', ip: '192.168.1.20', hostname: 'laptop' },
        { mac: 'AA:BB:CC:DD:EE:02', ip: '2001:db8::20', hostname: 'ipv6-laptop' },
    ],
});

/** Formats milliseconds as Suricata eve time: offset without a colon. */
function suricataTime(timeMs) {
    const iso = new Date(timeMs).toISOString();
    return iso.replace(/\.(\d{3})Z$/, '.$1000+0000');
}

function alert(timeMs, overrides = {}) {
    return {
        timestamp: suricataTime(timeMs),
        alert: 'ET MALWARE Test signature',
        alert_sid: 2000001,
        alert_action: 'allowed',
        src_ip: '192.168.1.20',
        src_port: '50000',
        dest_ip: '203.0.113.5',
        dest_port: '443',
        proto: 'TCP',
        ...overrides,
    };
}

function fwRow(overrides = {}) {
    return {
        action: 'pass',
        dir: 'in',
        interface: 'lan',
        protoname: 'tcp',
        src: '192.168.1.20',
        dst: '8.8.8.8',
        srcport: '50000',
        dstport: '53',
        __digest__: 'digest-1',
        __timestamp__: '2026-01-01 12:00:00',
        ...overrides,
    };
}

// ==================== timestamps ====================

test('parseSuricataTimestamp converts the colon-less offset', () => {
    assert.equal(
        parseSuricataTimestamp('2026-01-01T12:00:00.123456+0100'),
        Date.parse('2026-01-01T11:00:00.123Z')
    );
    assert.equal(
        parseSuricataTimestamp('2026-01-01T12:00:00+0100'),
        Date.parse('2026-01-01T11:00:00.000Z')
    );
    assert.equal(
        parseSuricataTimestamp('2026-01-01T12:00:00.999999-0530'),
        Date.parse('2026-01-01T17:30:00.999Z')
    );
    assert.equal(
        parseSuricataTimestamp('2026-01-01T12:00:00.250000Z'),
        Date.parse('2026-01-01T12:00:00.250Z')
    );
    assert.equal(
        parseSuricataTimestamp('2026-01-01T12:00:00.123456+01:00'),
        Date.parse('2026-01-01T11:00:00.123Z')
    );
});

test('parseSuricataTimestamp rejects incomplete or impossible values', () => {
    assert.equal(parseSuricataTimestamp(null), null);
    assert.equal(parseSuricataTimestamp(0), null);
    assert.equal(parseSuricataTimestamp(''), null);
    assert.equal(parseSuricataTimestamp('yesterday'), null);
    assert.equal(parseSuricataTimestamp('2026-01-01T12:00:00'), null);
    assert.equal(parseSuricataTimestamp('2026-13-01T00:00:00+0000'), null);
    assert.equal(parseSuricataTimestamp('2026-01-01T25:00:00+0000'), null);
});

// ==================== address classification ====================

test('isPrivateAddress covers the non-public IPv4 ranges', () => {
    for (const address of [
        '10.0.0.1',
        '172.16.0.1',
        '172.31.255.254',
        '192.168.1.1',
        '100.64.0.1',
        '100.127.255.254',
        '127.0.0.1',
        '169.254.10.10',
        '0.0.0.0',
        '0.1.2.3',
        '224.0.0.251',
        '239.255.255.250',
        '255.255.255.255',
        '::',
        '::1',
        'fc00::1',
        'fd12:3456::1',
        'fe80::1',
        'febf::1',
        'ff02::fb',
        '::ffff:192.168.1.5',
    ]) {
        assert.equal(isPrivateAddress(address), true, address);
        assert.equal(isPublicAddress(address), false, address);
    }
});

test('isPublicAddress accepts only global unicast addresses', () => {
    for (const address of [
        '8.8.8.8',
        '1.1.1.1',
        '203.0.113.5',
        '172.32.0.1',
        '100.128.0.1',
        '2606:4700:4700::1111',
        '2001:db8::20',
        '::ffff:8.8.8.8',
    ]) {
        assert.equal(isPublicAddress(address), true, address);
        assert.equal(isPrivateAddress(address), false, address);
    }

    for (const address of ['', 'garbage', '192.168.1.256', '1.2.3', '2001:db8::zz', null]) {
        assert.equal(isPublicAddress(address), false, String(address));
        assert.equal(isPrivateAddress(address), false, String(address));
    }
});

// ==================== IDS ====================

test('the first IDS run only sets the cursor to the newest row', () => {
    const result = detectIdsFindings({
        response: { rows: [alert(T0 + 2 * SECOND), alert(T0 + SECOND)] },
        cursorMs: null,
        now: T0 + MINUTE,
        resolveDevice: resolver,
    });

    assert.deepEqual(result.findings, []);
    assert.equal(result.cursorMs, T0 + 2 * SECOND);
});

test('the first IDS run falls back to now when there are no rows', () => {
    const now = T0 + MINUTE;

    assert.equal(
        detectIdsFindings({
            response: [],
            cursorMs: null,
            now,
            resolveDevice: resolver,
        }).cursorMs,
        now
    );
    assert.equal(
        detectIdsFindings({
            response: { rows: [] },
            cursorMs: null,
            now,
            resolveDevice: resolver,
        }).cursorMs,
        now
    );
});

test('IDS rows at or below the cursor are skipped and the cursor advances', () => {
    const result = detectIdsFindings({
        response: {
            rows: [
                alert(T0 + 5 * SECOND),
                alert(T0 + 2 * SECOND),
                alert(T0 + SECOND), // exactly the cursor
                alert(T0 - SECOND),
            ],
        },
        cursorMs: T0 + SECOND,
        now: T0 + MINUTE,
        resolveDevice: resolver,
    });

    assert.deepEqual(
        result.findings.map(finding => finding.timeMs),
        [T0 + 2 * SECOND, T0 + 5 * SECOND]
    );
    assert.equal(result.cursorMs, T0 + 5 * SECOND);
});

test('IDS without new rows keeps the cursor', () => {
    const result = detectIdsFindings({
        response: { rows: [alert(T0 - 10 * SECOND)] },
        cursorMs: T0,
        now: T0 + MINUTE,
        resolveDevice: resolver,
    });

    assert.deepEqual(result.findings, []);
    assert.equal(result.cursorMs, T0);
});

test('a future IDS timestamp never moves the cursor beyond now', () => {
    const now = T0 + MINUTE;
    const result = detectIdsFindings({
        response: { rows: [alert(T0 + 60 * MINUTE)] },
        cursorMs: T0,
        now,
        resolveDevice: resolver,
    });

    assert.equal(result.cursorMs, now);
    assert.equal(result.findings.length, 1);
    assert.equal(result.findings[0].timeMs, now);
});

test('IDS severity matrix: allowed from a local device is high', () => {
    const [finding] = detectIdsFindings({
        response: { rows: [alert(T0 + SECOND)] },
        cursorMs: T0,
        now: T0 + MINUTE,
        resolveDevice: resolver,
    }).findings;

    assert.equal(finding.type, 'ids');
    assert.equal(finding.severity, 'high');
    assert.equal(finding.ip, '192.168.1.20');
    assert.equal(finding.deviceKey, 'mac:aabbccddee01');
    assert.equal(finding.deviceName, 'laptop');
    assert.equal(finding.subject, 'ET MALWARE Test signature');
    assert.deepEqual(finding.details, {
        sid: '2000001',
        action: 'allowed',
        remote: '203.0.113.5',
        port: 443,
    });
    assert.equal(finding.count, 1);
});

test('IDS severity matrix: allowed to a local device is medium', () => {
    const [finding] = detectIdsFindings({
        response: {
            rows: [
                alert(T0 + SECOND, {
                    src_ip: '203.0.113.5',
                    dest_ip: '192.168.1.20',
                    dest_port: 22,
                }),
            ],
        },
        cursorMs: T0,
        now: T0 + MINUTE,
        resolveDevice: resolver,
    }).findings;

    assert.equal(finding.severity, 'medium');
    assert.equal(finding.ip, '192.168.1.20');
    assert.equal(finding.details.remote, '203.0.113.5');
    assert.equal(finding.details.port, 22);
});

test('IDS severity matrix: blocked is always low', () => {
    const findings = detectIdsFindings({
        response: {
            rows: [
                alert(T0 + SECOND, { alert_action: 'blocked' }),
                alert(T0 + 2 * SECOND, {
                    alert_action: 'blocked',
                    src_ip: '203.0.113.5',
                    dest_ip: '192.168.1.20',
                }),
            ],
        },
        cursorMs: T0,
        now: T0 + MINUTE,
        resolveDevice: resolver,
    }).findings;

    assert.deepEqual(findings.map(finding => finding.severity), ['low', 'low']);
});

test('IDS prefers the private source and falls back to the destination', () => {
    const findings = detectIdsFindings({
        response: {
            rows: [
                // Both private: the source wins.
                alert(T0 + SECOND, { src_ip: '192.168.1.20', dest_ip: '10.0.0.5' }),
                // Neither private: the destination is used, medium for allowed.
                alert(T0 + 2 * SECOND, { src_ip: '8.8.4.4', dest_ip: '203.0.113.5' }),
            ],
        },
        cursorMs: T0,
        now: T0 + MINUTE,
        resolveDevice: resolver,
    }).findings;

    // Sorted ascending by time inside the run.
    assert.equal(findings[0].ip, '192.168.1.20');
    assert.equal(findings[0].details.remote, '10.0.0.5');
    assert.equal(findings[1].ip, '203.0.113.5');
    assert.equal(findings[1].details.remote, '8.8.4.4');
    assert.equal(findings[1].severity, 'medium');
});

test('IDS skips an ignored device but still advances the cursor', () => {
    const result = detectIdsFindings({
        response: { rows: [alert(T0 + SECOND), alert(T0 + 2 * SECOND)] },
        cursorMs: T0,
        now: T0 + MINUTE,
        resolveDevice: resolver,
        ignoredIps: ['192.168.1.20'],
    });

    assert.deepEqual(result.findings, []);
    assert.equal(result.cursorMs, T0 + 2 * SECOND);
});

test('IDS cleans the signature and ignores garbage rows', () => {
    const result = detectIdsFindings({
        response: {
            rows: [
                null,
                'not an object',
                {},
                alert(T0 + SECOND, { timestamp: 'garbage' }),
                alert(T0 + SECOND, { alert: '' }),
                alert(T0 + SECOND, { alert_action: 'unknown' }),
                alert(T0 + SECOND, { src_ip: 'not-an-ip', dest_ip: 'also-bad' }),
                alert(T0 + 3 * SECOND, { alert: `Bad\u0000\u001b[31m\nsig${'x'.repeat(300)}` }),
            ],
        },
        cursorMs: T0,
        now: T0 + MINUTE,
        resolveDevice: resolver,
    });

    assert.equal(result.findings.length, 1);
    const [finding] = result.findings;
    assert.ok(finding.subject.startsWith('Bad [31m sig'));
    assert.equal(finding.subject.length, 160);
    assert.equal(finding.timeMs, T0 + 3 * SECOND);
});

test('IDS rejects a response that is neither an array nor { rows }', () => {
    assert.throws(
        () =>
            detectIdsFindings({
                response: { nope: [] },
                cursorMs: T0,
                now: T0 + MINUTE,
                resolveDevice: resolver,
            }),
        /invalid_ids_response/
    );
});

// ==================== firewall log ====================

test('the first firewall run only stores the newest digest', () => {
    const result = detectFirewallFindings({
        response: [fwRow({ __digest__: 'newest' }), fwRow({ __digest__: 'older' })],
        digest: null,
        now: T0,
        resolveDevice: resolver,
    });

    assert.deepEqual(result.findings, []);
    assert.equal(result.digest, 'newest');
});

test('the first firewall run without rows stores nothing', () => {
    const result = detectFirewallFindings({
        response: [],
        digest: null,
        now: T0,
        resolveDevice: resolver,
    });

    assert.deepEqual(result.findings, []);
    assert.equal(result.digest, null);
});

test('firewall rows at or below the stored digest are dropped', () => {
    const result = detectFirewallFindings({
        response: [
            fwRow({ __digest__: 'd4', dst: '9.9.9.9' }),
            fwRow({ __digest__: 'd3', dst: '1.1.1.1' }),
            fwRow({ __digest__: 'd2' }),
            fwRow({ __digest__: 'd1', dst: '8.8.4.4' }),
        ],
        digest: 'd2',
        now: T0,
        resolveDevice: resolver,
    });

    assert.deepEqual(result.findings.map(finding => finding.subject).sort(), [
        '1.1.1.1',
        '9.9.9.9',
    ]);
    assert.equal(result.digest, 'd4');
});

test('a rotated firewall log processes every returned row', () => {
    const result = detectFirewallFindings({
        response: [fwRow({ __digest__: 'd2' }), fwRow({ __digest__: 'd1' })],
        digest: 'rotated-away',
        now: T0,
        resolveDevice: resolver,
    });

    assert.equal(result.findings.length, 1);
    assert.equal(result.digest, 'd2');
});

test('a rotated firewall log processes at most 5000 rows', () => {
    const rows = [];
    for (let index = 0; index < 5001; index++) {
        rows.push(fwRow({ __digest__: `digest-${index}` }));
    }

    const result = detectFirewallFindings({
        response: rows,
        digest: 'rotated-away',
        now: T0,
        resolveDevice: resolver,
    });

    assert.equal(result.findings.length, 1);
    assert.equal(result.findings[0].count, 5000);
    assert.equal(result.digest, 'digest-0');
});

test('the firewall filter only accepts DNS traffic to a public resolver', () => {
    const rejected = [
        fwRow({ __digest__: 'a', action: 'nat' }),
        fwRow({ __digest__: 'b', action: 'rdr' }),
        fwRow({ __digest__: 'c', dir: 'out' }),
        fwRow({ __digest__: 'd', dstport: '443' }),
        fwRow({ __digest__: 'e', dstport: '53abc' }),
        fwRow({ __digest__: 'f', protoname: 'icmp' }),
        fwRow({ __digest__: 'g', protoname: 'UDP', dstport: '54' }),
        fwRow({ __digest__: 'h', src: '8.8.4.4' }),
        fwRow({ __digest__: 'i', dst: '192.168.1.1' }),
        fwRow({ __digest__: 'j', dst: '100.64.0.1' }),
        fwRow({ __digest__: 'k', dst: 'not-an-ip' }),
        fwRow({ __digest__: 'l', src: '2001:db8::99' }), // unknown IPv6 client
        null,
        'garbage',
        {},
    ];

    const result = detectFirewallFindings({
        response: rejected,
        digest: 'cursor',
        now: T0,
        resolveDevice: resolver,
    });

    assert.deepEqual(result.findings, []);
    assert.equal(result.digest, 'a');
});

test('the firewall accepts TCP and UDP DNS traffic on 53 and 853', () => {
    const result = detectFirewallFindings({
        response: [
            fwRow({ __digest__: 'a', protoname: 'UDP', dstport: '53', dst: '9.9.9.9' }),
            fwRow({ __digest__: 'b', protoname: 'tcp', dstport: '853', dst: '1.1.1.1' }),
            fwRow({
                __digest__: 'c',
                src: 'fd00::20',
                dst: '2606:4700:4700::1111',
                dstport: '853',
            }),
            fwRow({
                __digest__: 'd',
                src: '2001:db8::20',
                dst: '9.9.9.9',
            }),
        ],
        digest: 'cursor',
        now: T0,
        resolveDevice: resolver,
    });

    assert.deepEqual(
        result.findings.map(finding => [finding.subject, finding.details.port]).sort(),
        [
            ['1.1.1.1', 853],
            ['2606:4700:4700::1111', 853],
            ['9.9.9.9', 53],
            ['9.9.9.9', 53],
        ]
    );
});

test('firewall findings aggregate per device and destination', () => {
    const result = detectFirewallFindings({
        response: [
            fwRow({ __digest__: 'd3', action: 'pass' }),
            fwRow({ __digest__: 'd2', action: 'block', dstport: '853' }),
            fwRow({ __digest__: 'd1', action: 'pass', src: '192.168.1.21' }),
        ],
        digest: 'cursor',
        now: T0,
        resolveDevice: resolver,
    });

    assert.equal(result.findings.length, 2);

    const laptop = result.findings.find(finding => finding.ip === '192.168.1.20');
    assert.equal(laptop.type, 'dnsDirect');
    assert.equal(laptop.deviceKey, 'mac:aabbccddee01');
    assert.equal(laptop.subject, '8.8.8.8');
    assert.equal(laptop.count, 2);
    assert.equal(laptop.severity, 'medium');
    assert.deepEqual(laptop.details, { port: 53, blocked: false });
    assert.equal(laptop.timeMs, T0);

    const other = result.findings.find(finding => finding.ip === '192.168.1.21');
    assert.equal(other.count, 1);
});

test('a purely blocked firewall bucket stays low and blocked', () => {
    const result = detectFirewallFindings({
        response: [
            fwRow({ __digest__: 'd2', action: 'block' }),
            fwRow({ __digest__: 'd1', action: 'block', dstport: '853' }),
        ],
        digest: 'cursor',
        now: T0,
        resolveDevice: resolver,
    });

    assert.equal(result.findings.length, 1);
    assert.equal(result.findings[0].severity, 'low');
    assert.deepEqual(result.findings[0].details, { port: 53, blocked: true });
    assert.equal(result.findings[0].count, 2);
});

test('the firewall skips ignored source addresses', () => {
    const result = detectFirewallFindings({
        response: [fwRow({ __digest__: 'd1' })],
        digest: 'cursor',
        now: T0,
        resolveDevice: resolver,
        ignoredIps: ['192.168.1.20'],
    });

    assert.deepEqual(result.findings, []);
});

test('the firewall rejects a non-array response', () => {
    assert.throws(
        () =>
            detectFirewallFindings({
                response: { rows: [] },
                digest: 'cursor',
                now: T0,
                resolveDevice: resolver,
            }),
        /invalid_firewall_response/
    );
});

// ==================== orchestration ====================

function collectParams(overrides = {}) {
    return {
        now: T0 + MINUTE,
        idsEnabled: true,
        firewallEnabled: true,
        idsCursorMs: T0,
        firewallDigest: 'cursor',
        resolveDevice: resolver,
        fetchIds: async () => ({ rows: [alert(T0 + SECOND)] }),
        fetchFirewall: async () => [fwRow({ __digest__: 'newest' })],
        ...overrides,
    };
}

test('both OPNsense detectors disabled means unconfigured', async () => {
    let called = false;
    const result = await collectOpnsenseSecurityFindings(
        collectParams({
            idsEnabled: false,
            firewallEnabled: false,
            fetchIds: async () => {
                called = true;
                return { rows: [] };
            },
            fetchFirewall: async () => {
                called = true;
                return [];
            },
        })
    );

    assert.equal(called, false);
    assert.deepEqual(result.findings, []);
    assert.equal(result.status.opnsenseIds, 'unconfigured');
    assert.equal(result.status.opnsenseFirewall, 'unconfigured');
});

test('a 403 on the IDS keeps the firewall source working', async () => {
    const result = await collectOpnsenseSecurityFindings(
        collectParams({
            fetchIds: async () => {
                throw new Error('OPNsense API error: 403 at https://secret@host/api - body');
            },
        })
    );

    assert.equal(result.status.opnsenseIds, 'error');
    assert.equal(result.status.opnsenseFirewall, 'ok');
    // A failed source must not advance its cursor.
    assert.equal('idsCursorMs' in result.status, false);
    assert.equal(result.status.firewallDigest, 'newest');
    assert.equal(result.findings.length, 1);
    assert.equal(result.findings[0].type, 'dnsDirect');
});

test('both OPNsense calls run in parallel even when one fails', async () => {
    let firewallResolved = false;

    const result = await collectOpnsenseSecurityFindings(
        collectParams({
            fetchIds: async () => {
                throw new Error('boom');
            },
            fetchFirewall: async () => {
                firewallResolved = true;
                return [fwRow({ __digest__: 'newest' })];
            },
        })
    );

    assert.equal(firewallResolved, true);
    assert.equal(result.findings.some(finding => finding.type === 'dnsDirect'), true);
});

test('a timed-out source becomes error and does not advance its cursor', async () => {
    const result = await collectOpnsenseSecurityFindings(
        collectParams({
            idsCursorMs: null,
            fetchIds: () => new Promise(() => {}),
            timeoutMs: 20,
        })
    );

    assert.equal(result.status.opnsenseIds, 'error');
    assert.equal('idsCursorMs' in result.status, false);
    assert.equal(result.status.opnsenseFirewall, 'ok');
});

test('a garbage OPNsense response becomes error without findings', async () => {
    const result = await collectOpnsenseSecurityFindings(
        collectParams({
            fetchIds: async () => ({ unexpected: true }),
            fetchFirewall: async () => ({ unexpected: true }),
        })
    );

    assert.equal(result.status.opnsenseIds, 'error');
    assert.equal(result.status.opnsenseFirewall, 'error');
    assert.deepEqual(result.findings, []);
    assert.equal('idsCursorMs' in result.status, false);
    assert.equal('firewallDigest' in result.status, false);
});

test('the orchestrator advances both cursors on a successful first run', async () => {
    const now = T0 + MINUTE;
    const result = await collectOpnsenseSecurityFindings(
        collectParams({
            now,
            idsCursorMs: null,
            firewallDigest: null,
            fetchIds: async () => ({ rows: [alert(T0 + 2 * SECOND)] }),
            fetchFirewall: async () => [fwRow({ __digest__: 'first' })],
        })
    );

    assert.deepEqual(result.findings, []);
    assert.equal(result.status.idsCursorMs, T0 + 2 * SECOND);
    assert.equal(result.status.firewallDigest, 'first');
    assert.equal(result.status.opnsenseIds, 'ok');
    assert.equal(result.status.opnsenseFirewall, 'ok');
});
