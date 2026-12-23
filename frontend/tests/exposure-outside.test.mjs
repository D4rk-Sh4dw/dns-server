import test from 'node:test';
import assert from 'node:assert/strict';

import {
    applyPortForwardRead,
    applyPortForwardSnapshot,
    applyTransparencyFailure,
    applyTransparencySnapshot,
    collectDanglingCandidates,
    evaluateDanglingRecords,
    normalizePortForwardRow,
    opnsenseErrorCode,
    parseCrtShRows,
} from '../lib/exposure-outside.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');
const HOUR = 60 * 60 * 1000;

function forward(overrides = {}) {
    return {
        uuid: 'uuid-1',
        disabled: '0',
        nordr: '0',
        is_automatic: '0',
        interface: 'wan',
        '%interface': 'WAN',
        protocol: 'tcp',
        '%protocol': 'TCP',
        'source.network': 'any',
        'destination.network': 'wanip',
        'destination.port': '8443',
        target: '192.168.1.20',
        'local-port': '443',
        descr: 'NAS',
        ...overrides,
    };
}

test('disabled, no-redirect and automatic rules are ignored', () => {
    assert.ok(normalizePortForwardRow(forward()));
    assert.equal(normalizePortForwardRow(forward({ disabled: '1' })), null);
    assert.equal(normalizePortForwardRow(forward({ nordr: '1' })), null);
    assert.equal(normalizePortForwardRow(forward({ is_automatic: '1' })), null);
});

test('the first complete read is the baseline and stays silent', () => {
    const rows = [normalizePortForwardRow(forward()), normalizePortForwardRow(forward({ uuid: 'uuid-2' }))];
    const result = applyPortForwardSnapshot({
        stored: { baselineAt: null, entries: [] },
        rows,
        now: T0,
    });

    assert.equal(result.findings.length, 0);
    assert.equal(result.baselineAt, T0);
    assert.equal(result.entries.length, 2);
});

test('a new or changed rule becomes a finding; removed rules disappear', () => {
    const first = applyPortForwardSnapshot({
        stored: { baselineAt: null, entries: [] },
        rows: [normalizePortForwardRow(forward())],
        now: T0,
    });

    const added = applyPortForwardSnapshot({
        stored: first,
        rows: [
            normalizePortForwardRow(forward()),
            normalizePortForwardRow(forward({ uuid: 'uuid-2', 'local-port': '3389', target: '192.168.1.21' })),
        ],
        now: T0 + HOUR,
    });
    assert.equal(added.findings.length, 1);
    assert.equal(added.findings[0].type, 'newPortForward');
    assert.equal(added.findings[0].severity, 'high');

    const changed = applyPortForwardSnapshot({
        stored: added,
        rows: [normalizePortForwardRow(forward({ 'local-port': '3389' }))],
        now: T0 + 2 * HOUR,
    });
    assert.equal(changed.findings.length, 1);
    assert.equal(changed.findings[0].severity, 'high');
    assert.deepEqual(changed.entries.map(entry => entry.id), ['uuid-1']);
});

test('a failed or partial read keeps the stored list', () => {
    const stored = {
        baselineAt: T0,
        entries: [
            {
                id: 'uuid-1',
                hash: 'abc',
                protocol: 'tcp',
                destinationPort: '8443',
                target: '192.168.1.20',
                localPort: '443',
                source: 'any',
                description: 'NAS',
                firstSeen: T0,
                lastSeen: T0,
            },
        ],
    };

    const failed = applyPortForwardRead({
        stored,
        read: { ok: false, code: 'not_supported' },
        now: T0 + HOUR,
    });
    assert.equal(failed.error, 'not_supported');
    assert.deepEqual(failed.entries, stored.entries);
    assert.equal(failed.findings.length, 0);

    assert.equal(opnsenseErrorCode(404), 'not_supported');
    assert.equal(opnsenseErrorCode(403), 'missing_permission');
    assert.equal(opnsenseErrorCode(500), 'error');
});

test('a CNAME target counts as dangling only after two definite NXDOMAIN answers', () => {
    const records = [{ name: 'old.example.com', target: 'gone.example.net', zone: 'example.com' }];

    const first = evaluateDanglingRecords({
        stored: [],
        records,
        resolution: new Map([['gone.example.net', 'nxdomain']]),
        ownZones: ['example.com'],
        ownRecordNames: ['www.example.com'],
        now: T0,
    });
    assert.equal(first.findings.length, 0);
    assert.equal(first.entries[0].nxdomainCount, 1);

    const second = evaluateDanglingRecords({
        stored: first.entries,
        records,
        resolution: new Map([['gone.example.net', 'nxdomain']]),
        ownZones: ['example.com'],
        ownRecordNames: ['www.example.com'],
        now: T0 + HOUR,
    });
    assert.equal(second.findings.length, 1);
    assert.equal(second.findings[0].type, 'danglingDns');
    assert.equal(second.findings[0].severity, 'medium');
    assert.equal(second.findings[0].subject, 'old.example.com');

    const servfail = evaluateDanglingRecords({
        stored: second.entries,
        records,
        resolution: new Map([['gone.example.net', 'unknown']]),
        ownZones: ['example.com'],
        ownRecordNames: [],
        now: T0 + 2 * HOUR,
    });
    assert.equal(servfail.findings.length, 0);
    assert.deepEqual(servfail.entries, second.entries);

    const unconfirmed = evaluateDanglingRecords({
        stored: first.entries,
        records,
        resolution: new Map([['gone.example.net', 'unknown']]),
        ownZones: ['example.com'],
        ownRecordNames: [],
        now: T0 + HOUR,
    });
    assert.equal(unconfirmed.entries.length, 1);
    assert.equal(unconfirmed.entries[0].nxdomainCount, 0);
    assert.equal(unconfirmed.entries[0].confirmed, false);
});

test('exists or a removed record deletes a dangling entry', () => {
    const stored = [
        {
            name: 'old.example.com',
            target: 'gone.example.net',
            zone: 'example.com',
            nxdomainCount: 2,
            confirmed: true,
            firstSeen: T0,
            lastSeen: T0,
        },
    ];
    const records = [{ name: 'old.example.com', target: 'gone.example.net', zone: 'example.com' }];

    const exists = evaluateDanglingRecords({
        stored,
        records,
        resolution: new Map([['gone.example.net', 'exists']]),
        ownZones: [],
        ownRecordNames: [],
        now: T0 + HOUR,
    });
    assert.deepEqual(exists.entries, []);

    const removed = evaluateDanglingRecords({
        stored,
        records: [],
        resolution: new Map(),
        ownZones: [],
        ownRecordNames: [],
        now: T0 + HOUR,
    });
    assert.deepEqual(removed.entries, []);
});

test('a target inside the own zones that exists as a record is skipped', () => {
    const result = evaluateDanglingRecords({
        stored: [],
        records: [{ name: 'a.example.com', target: 'b.example.com', zone: 'example.com' }],
        resolution: new Map([['b.example.com', 'nxdomain']]),
        ownZones: ['example.com'],
        ownRecordNames: ['b.example.com'],
        now: T0,
    });
    assert.deepEqual(result.entries, []);
});

test('crt.sh HTML or non-array answers are errors', () => {
    assert.throws(() => parseCrtShRows('<html>not json</html>'), /invalid_response/);
    assert.throws(() => parseCrtShRows({ error: 'nope' }), /invalid_response/);
    assert.deepEqual(
        parseCrtShRows([
            { serial_number: '01', issuer_name: "C=US, O=Let's Encrypt, CN=R3", common_name: 'example.com' },
        ]).map(entry => entry.issuerOrganization),
        ["Let's Encrypt"]
    );
});

test('the first crt.sh answer is the baseline; a new issuer becomes a finding', () => {
    const baseline = applyTransparencySnapshot({
        previous: null,
        domain: 'example.com',
        entries: [
            { serial: '1', issuer: 'O=Known CA', issuerOrganization: 'Known CA', commonName: 'example.com' },
        ],
        now: T0,
    });
    assert.equal(baseline.findings.length, 0);
    assert.equal(baseline.next.baselineAt, T0);

    const knownIssuer = applyTransparencySnapshot({
        previous: baseline.next,
        domain: 'example.com',
        entries: [
            { serial: '1', issuer: 'O=Known CA', issuerOrganization: 'Known CA', commonName: 'example.com' },
            { serial: '2', issuer: 'O=Known CA', issuerOrganization: 'Known CA', commonName: 'example.com' },
        ],
        now: T0 + HOUR,
    });
    assert.equal(knownIssuer.findings.length, 0);

    const newIssuer = applyTransparencySnapshot({
        previous: knownIssuer.next,
        domain: 'example.com',
        entries: [
            { serial: '3', issuer: 'O=Other CA', issuerOrganization: 'Other CA', commonName: 'example.com' },
        ],
        now: T0 + 2 * HOUR,
    });
    assert.equal(newIssuer.findings.length, 1);
    assert.equal(newIssuer.findings[0].type, 'newCertificate');
    assert.equal(newIssuer.findings[0].severity, 'medium');
});

test('a failed crt.sh query keeps the stored certificates', () => {
    const previous = applyTransparencySnapshot({
        previous: null,
        domain: 'example.com',
        entries: [
            { serial: '1', issuer: 'O=Known CA', issuerOrganization: 'Known CA', commonName: 'example.com' },
        ],
        now: T0,
    }).next;

    const failed = applyTransparencyFailure({
        previous,
        domain: 'example.com',
        code: 'invalid_response',
        now: T0 + HOUR,
    });
    assert.equal(failed.lastError, 'invalid_response');
    assert.deepEqual(failed.certificates, previous.certificates);
});

test('an empty crt.sh answer is an error, not a baseline', () => {
    assert.throws(() => parseCrtShRows([]), /no_certificates/);
});

function crtEntry(index, overrides = {}) {
    const notBefore = T0 - (1000 - index) * 1000;
    return {
        serial: String(index),
        issuer: 'O=Issuer',
        issuerOrganization: 'Issuer',
        commonName: 'example.com',
        notBefore,
        notAfter: T0 + 365 * 24 * HOUR,
        entryTimestamp: notBefore,
        ...overrides,
    };
}

test('the transparency baseline keeps the newest 500 and never reports the cut-off ones', () => {
    const entries = Array.from({ length: 600 }, (_, index) => crtEntry(index));
    const baseline = applyTransparencySnapshot({
        previous: null,
        domain: 'example.com',
        entries,
        now: T0,
    });
    assert.equal(baseline.findings.length, 0);
    assert.equal(baseline.next.certificates.length, 500);
    assert.ok(baseline.next.certificates.some(cert => cert.serial === '599'));
    assert.ok(!baseline.next.certificates.some(cert => cert.serial === '0'));

    // The cut-off certificate comes back on the next run. It is older than the
    // baseline, so it must not be reported as new.
    const next = applyTransparencySnapshot({
        previous: baseline.next,
        domain: 'example.com',
        entries: [
            ...entries,
            crtEntry(600, {
                issuer: 'O=New CA',
                issuerOrganization: 'New CA',
                notBefore: T0 + 1000,
                entryTimestamp: T0 + 1000,
            }),
        ],
        now: T0 + HOUR,
    });
    assert.equal(next.findings.length, 1);
    assert.equal(next.findings[0].details.issuer, 'New CA');
    assert.equal(next.next.certificates.length, 500);
});

test('expired crt.sh certificates are ignored', () => {
    const result = applyTransparencySnapshot({
        previous: null,
        domain: 'example.com',
        entries: [
            crtEntry(1, { notAfter: T0 - 1 }),
            crtEntry(2, { notAfter: T0 + HOUR }),
        ],
        now: T0,
    });
    assert.deepEqual(result.next.certificates.map(cert => cert.serial), ['2']);
});

test('all record names are collected even beyond the CNAME cap', () => {
    const records = Array.from({ length: 600 }, (_, index) => ({
        name: `host${index}.example.com`,
        type: 'CNAME',
        content: `target${index}.example.net`,
    }));
    const collected = collectDanglingCandidates([{ name: 'example.com', records }], 500);
    assert.equal(collected.records.length, 500);
    assert.equal(collected.ownRecordNames.length, 600);
    assert.ok(collected.ownRecordNames.includes('host599.example.com'));
});
