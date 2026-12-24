import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
    PORT_SCAN_MAX_PER_DAY,
    PORT_SCAN_MAX_PER_HOUR,
    countPortScanDecisions,
    createPortScanMemory,
    decidePortScans,
    getDefaultPortScanConfig,
    mergePortScanConfig,
    parsePortScanRow,
    updatePortScanMemory,
} from '../lib/port-scan.ts';
import { newFirewallRows } from '../lib/opnsense-security.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function row(overrides = {}) {
    return {
        action: 'block',
        dir: 'in',
        protoname: 'tcp',
        tcpflags: 'S',
        src: '45.33.22.11',
        dst: '192.168.1.1',
        dstport: '1234',
        ...overrides,
    };
}

function batch(memory, rows, now, minPorts = 3, windowMinutes = 10) {
    return updatePortScanMemory({ memory, rows, now, minPorts, windowMinutes });
}

function prime(memory, now = T0) {
    return batch(memory, [], now);
}

function makeEntry(overrides = {}) {
    return {
        id: 'id-1',
        ip: '45.33.22.11',
        status: 'wouldBlock',
        reason: null,
        ports: [22, 80, 443],
        portCount: 3,
        firstSeen: T0,
        lastSeen: T0,
        decidedAt: T0,
        until: T0 + DAY,
        ...overrides,
    };
}

let idCounter = 0;
function nextId() {
    return `id-${++idCounter}`;
}

// ==================== parsePortScanRow ====================

test('parsePortScanRow accepts a pure SYN block from a public IPv4 source', () => {
    assert.deepEqual(parsePortScanRow(row()), { ip: '45.33.22.11', port: 1234 });
    assert.deepEqual(parsePortScanRow(row({ tcpflags: ' s ', dstport: 80 })), {
        ip: '45.33.22.11',
        port: 80,
    });
});

test('parsePortScanRow rejects non-SYN flag combinations', () => {
    for (const tcpflags of ['SA', 'A', 'FA', 'R', 'PA', 'S A', '', 'SRA']) {
        assert.equal(parsePortScanRow(row({ tcpflags })), null, tcpflags);
    }
    assert.equal(parsePortScanRow(row({ tcpflags: undefined })), null);
    const missing = row();
    delete missing.tcpflags;
    assert.equal(parsePortScanRow(missing), null);
});

test('parsePortScanRow rejects UDP, pass, out, private and IPv6 sources', () => {
    assert.equal(parsePortScanRow(row({ protoname: 'udp' })), null);
    assert.equal(parsePortScanRow(row({ action: 'pass' })), null);
    assert.equal(parsePortScanRow(row({ dir: 'out' })), null);
    assert.equal(parsePortScanRow(row({ src: '192.168.1.20' })), null);
    assert.equal(parsePortScanRow(row({ src: '10.0.0.5' })), null);
    assert.equal(parsePortScanRow(row({ src: '2001:db8::1' })), null);
    assert.equal(parsePortScanRow(row({ src: '203.0.113.5' })), null); // reserved
});

test('parsePortScanRow rejects bad ports and garbage rows', () => {
    assert.equal(parsePortScanRow(row({ dstport: '0' })), null);
    assert.equal(parsePortScanRow(row({ dstport: '65536' })), null);
    assert.equal(parsePortScanRow(row({ dstport: '53abc' })), null);
    assert.equal(parsePortScanRow(null), null);
    assert.equal(parsePortScanRow('nope'), null);
});

// ==================== updatePortScanMemory ====================

test('the first batch is skipped and only primes the memory', () => {
    const memory = createPortScanMemory();
    const detections = batch(memory, [row({ dstport: '1' }), row({ dstport: '2' }), row({ dstport: '3' })], T0);
    assert.deepEqual(detections, []);
    assert.equal(memory.sources.size, 0);
    assert.equal(memory.lastBatchAt, T0);
});

test('detections appear below and at the threshold', () => {
    const memory = createPortScanMemory();
    prime(memory);
    assert.deepEqual(batch(memory, [row({ dstport: '1' }), row({ dstport: '2' })], T0 + 1000), []);
    const detections = batch(memory, [row({ dstport: '3' })], T0 + 2000);
    assert.deepEqual(detections, [{ ip: '45.33.22.11', ports: [1, 2, 3] }]);
});

test('ports older than the window expire', () => {
    const memory = createPortScanMemory();
    prime(memory);
    batch(memory, [row({ dstport: '1' })], T0 + MINUTE, 3, 3);
    batch(memory, [row({ dstport: '2' })], T0 + 3 * MINUTE, 3, 3);
    // At +6min both earlier ports are at or beyond the 3-minute window.
    assert.deepEqual(batch(memory, [row({ dstport: '3' })], T0 + 6 * MINUTE, 3, 3), []);
});

test('a gap over 5 minutes clears the memory and skips the batch', () => {
    const memory = createPortScanMemory();
    prime(memory);
    batch(memory, [row({ dstport: '1' }), row({ dstport: '2' })], T0 + MINUTE);
    const detections = batch(
        memory,
        [row({ dstport: '3' }), row({ dstport: '4' }), row({ dstport: '5' })],
        T0 + 7 * MINUTE
    );
    assert.deepEqual(detections, []);
    assert.equal(memory.sources.size, 0);
    assert.equal(memory.lastBatchAt, T0 + 7 * MINUTE);
});

test('the source cap evicts the least recently touched source', () => {
    const memory = createPortScanMemory();
    prime(memory);
    const rows = [];
    for (let i = 0; i < 5001; i++) {
        rows.push(row({ src: `45.${i % 256}.${Math.floor(i / 256)}.1`, dstport: '80' }));
    }
    const detections = batch(memory, rows, T0 + 1000, 1);
    assert.equal(memory.sources.size, 5000);
    assert.equal(memory.sources.has('45.0.0.1'), false);
    assert.equal(memory.sources.has('45.65.19.1'), true);
    assert.equal(detections.length, 5000);
});

test('the per-source port cap evicts the oldest port', () => {
    const memory = createPortScanMemory();
    prime(memory);
    const rows = [];
    for (let port = 1; port <= 201; port++) rows.push(row({ dstport: String(port) }));
    const detections = batch(memory, rows, T0 + 1000, 200);
    assert.equal(memory.sources.get('45.33.22.11').size, 200);
    assert.equal(detections.length, 1);
    assert.equal(detections[0].ports.length, 200);
    assert.equal(detections[0].ports[0], 2);
    assert.equal(detections[0].ports[199], 201);
});

// ==================== decidePortScans ====================

const baseContext = { exceptions: [], ignoredIps: [], adminAddresses: [] };

test('decidePortScans creates exactly one entry per ip', () => {
    const now = T0 + MINUTE;
    const first = decidePortScans({
        entries: [],
        detections: [{ ip: '45.33.22.11', ports: [1, 2, 3] }],
        now,
        context: baseContext,
        createId: nextId,
    });
    assert.equal(first.length, 1);
    assert.equal(first[0].status, 'wouldBlock');
    assert.equal(first[0].until, now + DAY);
    assert.equal(first[0].firstSeen, now);
    const second = decidePortScans({
        entries: first,
        detections: [{ ip: '45.33.22.11', ports: [1, 2, 3, 4] }],
        now: now + 1000,
        context: baseContext,
        createId: nextId,
    });
    assert.equal(second.length, 1);
    assert.equal(second[0].id, first[0].id);
    assert.equal(second[0].portCount, 4);
});

test('an active wouldBlock is not re-decided', () => {
    const now = T0 + MINUTE;
    const existing = makeEntry({ decidedAt: T0, until: T0 + DAY, lastSeen: T0, ports: [1], portCount: 1 });
    const result = decidePortScans({
        entries: [existing],
        detections: [{ ip: '45.33.22.11', ports: [1, 2] }],
        now,
        context: baseContext,
        createId: nextId,
    });
    assert.equal(result[0].decidedAt, T0);
    assert.equal(result[0].until, T0 + DAY);
    assert.equal(result[0].lastSeen, now);
    assert.deepEqual(result[0].ports, [1, 2]);
    assert.equal(result[0].portCount, 2);
});

test('a new exception overrides a still-running wouldBlock', () => {
    const now = T0 + MINUTE;
    const existing = makeEntry({ decidedAt: T0, until: T0 + DAY });
    const result = decidePortScans({
        entries: [existing],
        detections: [{ ip: '45.33.22.11', ports: [1, 2, 3] }],
        now,
        context: { ...baseContext, exceptions: ['45.33.22.0/24'] },
        createId: nextId,
    });
    assert.equal(result[0].status, 'protected');
    assert.equal(result[0].reason, 'exception');
    assert.equal(result[0].decidedAt, now);
    assert.equal(result[0].until, null);
    assert.equal(result[0].id, existing.id);
    assert.equal(result[0].firstSeen, existing.firstSeen);
});

test('a wouldBlock is decided again after 24 hours', () => {
    const now = T0 + DAY + 1000;
    const existing = makeEntry({ decidedAt: T0, until: T0 + DAY, lastSeen: T0 });
    const result = decidePortScans({
        entries: [existing],
        detections: [{ ip: '45.33.22.11', ports: [1, 2, 3] }],
        now,
        context: baseContext,
        createId: nextId,
    });
    assert.equal(result[0].status, 'wouldBlock');
    assert.equal(result[0].decidedAt, now);
    assert.equal(result[0].until, now + DAY);
    assert.equal(result[0].id, existing.id);
    assert.equal(result[0].firstSeen, T0);
});

test('the hour limit applies within a single call', () => {
    const now = T0;
    const detections = Array.from({ length: 51 }, (_, i) => ({
        ip: `45.${i}.0.1`,
        ports: [1, 2, 3],
    }));
    const result = decidePortScans({ entries: [], detections, now, context: baseContext, createId: nextId });
    assert.equal(result.filter(entry => entry.status === 'wouldBlock').length, PORT_SCAN_MAX_PER_HOUR);
    assert.equal(result[50].status, 'limit');
    assert.equal(result[50].until, null);
    assert.deepEqual(countPortScanDecisions(result, now), { hour: 50, day: 50 });
});

test('the day limit applies from earlier decisions', () => {
    const now = T0 + 3 * HOUR;
    const seeded = Array.from({ length: PORT_SCAN_MAX_PER_DAY }, (_, i) =>
        makeEntry({
            id: `seed-${i}`,
            ip: `45.${i % 200}.1.${i % 250 + 1}`,
            decidedAt: now - 2 * HOUR,
            until: now + 22 * HOUR,
            lastSeen: now - 2 * HOUR,
            firstSeen: now - 2 * HOUR,
        })
    );
    const result = decidePortScans({
        entries: seeded,
        detections: [{ ip: '185.220.101.5', ports: [1, 2, 3] }],
        now,
        context: baseContext,
        createId: nextId,
    });
    const fresh = result.find(entry => entry.ip === '185.220.101.5');
    assert.equal(fresh.status, 'limit');
});

test('every protected reason is decided', () => {
    const now = T0;
    const decide = (context, ip = '45.33.22.11') =>
        decidePortScans({
            entries: [],
            detections: [{ ip, ports: [1, 2, 3] }],
            now,
            context,
            createId: nextId,
        })[0];

    assert.deepEqual(
        [decide({ ...baseContext, exceptions: ['45.33.22.11'] }).status, decide({ ...baseContext, exceptions: ['45.33.22.11'] }).reason],
        ['protected', 'exception']
    );
    assert.equal(decide({ ...baseContext, ignoredIps: ['45.33.22.11'] }).reason, 'ignored');
    assert.equal(decide({ ...baseContext, adminAddresses: ['45.33.22.11'] }).reason, 'admin');
    assert.equal(decide({ ...baseContext, adminAddresses: null }).reason, 'admins_unavailable');
    // Exception wins over ignored and admin.
    assert.equal(
        decide({ exceptions: ['45.0.0.0/8'], ignoredIps: ['45.33.22.11'], adminAddresses: ['45.33.22.11'] }).reason,
        'exception'
    );
});

test('decidePortScans does not mutate its input entries', () => {
    const existing = makeEntry();
    const input = [existing];
    decidePortScans({
        entries: input,
        detections: [{ ip: '45.33.22.11', ports: [9] }],
        now: T0 + MINUTE,
        context: baseContext,
        createId: nextId,
    });
    assert.equal(existing.lastSeen, T0);
    assert.equal(input.length, 1);
});

test('trimming drops entries older than 30 days', () => {
    const now = T0 + 31 * DAY;
    const result = decidePortScans({
        entries: [makeEntry({ lastSeen: T0, decidedAt: T0, until: T0 + DAY })],
        detections: [],
        now,
        context: baseContext,
        createId: nextId,
    });
    assert.deepEqual(result, []);
});

test('trimming keeps at most 500 and never drops recent wouldBlock entries', () => {
    const now = T0;
    const recent = makeEntry({
        id: 'recent',
        ip: '45.33.22.11',
        decidedAt: now - 10 * MINUTE,
        until: now + DAY,
        lastSeen: now - 2 * HOUR,
        firstSeen: now - 2 * HOUR,
    });
    const others = Array.from({ length: 500 }, (_, i) =>
        makeEntry({
            id: `other-${i}`,
            ip: `45.${i % 200}.2.${i % 250 + 1}`,
            status: 'protected',
            reason: 'ignored',
            decidedAt: now - HOUR,
            until: null,
            lastSeen: now - HOUR + i,
            firstSeen: now - HOUR + i,
        })
    );
    const result = decidePortScans({
        entries: [recent, ...others],
        detections: [],
        now,
        context: baseContext,
        createId: nextId,
    });
    assert.equal(result.length, 500);
    assert.ok(result.some(entry => entry.id === 'recent'));
});

// ==================== mergePortScanConfig ====================

test('mergePortScanConfig keeps defaults and merges partial input', () => {
    assert.deepEqual(getDefaultPortScanConfig(), {
        enabled: true,
        minPorts: 10,
        windowMinutes: 10,
        exceptions: [],
    });
    const merged = mergePortScanConfig(getDefaultPortScanConfig(), { enabled: false, minPorts: 20 });
    assert.ok(!('error' in merged));
    assert.deepEqual(merged.config, { enabled: false, minPorts: 20, windowMinutes: 10, exceptions: [] });
});

test('mergePortScanConfig validates every field', () => {
    const defaults = getDefaultPortScanConfig();
    assert.deepEqual(mergePortScanConfig(defaults, null), { error: 'invalid_config' });
    assert.deepEqual(mergePortScanConfig(defaults, []), { error: 'invalid_config' });
    assert.deepEqual(mergePortScanConfig(defaults, { enabled: 'yes' }), { error: 'invalid_enabled' });
    assert.deepEqual(mergePortScanConfig(defaults, { minPorts: 4 }), { error: 'invalid_min_ports' });
    assert.deepEqual(mergePortScanConfig(defaults, { minPorts: 101 }), { error: 'invalid_min_ports' });
    assert.deepEqual(mergePortScanConfig(defaults, { minPorts: 10.5 }), { error: 'invalid_min_ports' });
    assert.deepEqual(mergePortScanConfig(defaults, { windowMinutes: 0 }), { error: 'invalid_window' });
    assert.deepEqual(mergePortScanConfig(defaults, { windowMinutes: 61 }), { error: 'invalid_window' });
    assert.deepEqual(mergePortScanConfig(defaults, { exceptions: '45.33.22.11' }), {
        error: 'invalid_exceptions',
    });
    assert.deepEqual(mergePortScanConfig(defaults, { exceptions: ['2001:db8::1'] }), {
        error: 'invalid_exceptions',
    });
    assert.deepEqual(mergePortScanConfig(defaults, { exceptions: ['10.0.0.0/7'] }), {
        error: 'invalid_exceptions',
    });
    assert.deepEqual(
        mergePortScanConfig(defaults, {
            exceptions: Array.from({ length: 101 }, (_, i) => `45.0.0.${i + 1}`),
        }),
        { error: 'invalid_exceptions' }
    );
    assert.deepEqual(mergePortScanConfig(defaults, { mode: 'active' }), { error: 'unknown_field' });
    const ok = mergePortScanConfig(defaults, { exceptions: ['45.33.22.0/24', '185.220.101.5'] });
    assert.ok(!('error' in ok));
    assert.deepEqual(ok.config.exceptions, ['45.33.22.0/24', '185.220.101.5']);
});

// ==================== newFirewallRows ====================

test('newFirewallRows returns only rows newer than the digest', () => {
    const rows = [
        { __digest__: 'd3' },
        { __digest__: 'd2' },
        { __digest__: 'd1' },
    ];
    assert.deepEqual(newFirewallRows(rows, null), []);
    assert.deepEqual(newFirewallRows(rows, 'd2'), [{ __digest__: 'd3' }]);
    assert.deepEqual(newFirewallRows(rows, 'gone'), rows);
    assert.throws(() => newFirewallRows({ rows: [] }, 'd2'), /invalid_firewall_response/);
});

// ==================== safety: no blocking calls ====================

test('port-scan modules never call blocking helpers', () => {
    for (const file of ['../lib/port-scan.ts', '../lib/port-scan-store.ts', '../app/api/security/port-scans/route.ts']) {
        const source = readFileSync(new URL(file, import.meta.url), 'utf8');
        for (const forbidden of ['createBlock', 'addAliasAddress', 'getBlockStore']) {
            assert.equal(source.includes(forbidden), false, `${file} contains ${forbidden}`);
        }
    }
});
