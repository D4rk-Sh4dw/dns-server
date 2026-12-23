import test from 'node:test';
import assert from 'node:assert/strict';

import {
    buildDeviceResolver,
    parseQueryLogEntry,
    readNewQueries,
} from '../lib/security-querylog.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');
const SECOND = 1000;
const MINUTE = 60 * SECOND;

function entry(timeMs, overrides = {}) {
    return {
        time: new Date(timeMs).toISOString(),
        client: '192.168.1.20',
        client_info: { name: 'laptop' },
        question: { name: 'Example.COM.', type: 'A' },
        status: 'NOERROR',
        reason: '',
        rules: [],
        ...overrides,
    };
}

function keyOf(raw) {
    return `${raw.time}|${raw.client}|${raw.question.name
        .trim()
        .toLowerCase()
        .replace(/\.$/, '')}|${raw.question.type.trim().toUpperCase()}`;
}

const resolver = buildDeviceResolver({
    leases: [
        { mac: 'AA:BB:CC:DD:EE:FF', ip: '192.168.1.20', hostname: 'laptop' },
    ],
});

function fakePages(pages) {
    const calls = [];
    const fetchPage = async (limit, olderThan) => {
        calls.push({ limit, olderThan });
        const page = pages[Math.min(calls.length - 1, pages.length - 1)];
        return page;
    };
    return { fetchPage, calls };
}

test('parseQueryLogEntry normalizes the AdGuard payload', () => {
    const query = parseQueryLogEntry(
        entry(T0 + 1500, {
            time: '2026-01-01T00:00:01.500000000+01:00',
            question: { name: 'Evil.Example.COM.', type: 'a' },
            status: 'NXDOMAIN',
            reason: 'FilteredSafeBrowsing',
            rules: [
                { filter_list_id: 11, text: '||evil.example.com^' },
                { filter_list_id: 11, text: 'duplicate' },
                { filter_list_id: 'bad', text: 'ignored' },
                { text: 'missing id' },
            ],
        }),
        resolver
    );

    assert.ok(query);
    assert.equal(query.timeMs, Date.parse('2025-12-31T23:00:01.500Z'));
    assert.equal(query.deviceKey, 'mac:aabbccddeeff');
    assert.equal(query.deviceName, 'laptop');
    assert.equal(query.ip, '192.168.1.20');
    assert.equal(query.domain, 'evil.example.com');
    assert.equal(query.qtype, 'A');
    assert.equal(query.rcode, 'NXDOMAIN');
    assert.equal(query.reason, 'FilteredSafeBrowsing');
    assert.deepEqual(query.filterListIds, [11]);
});

test('parseQueryLogEntry rejects malformed entries', () => {
    assert.equal(parseQueryLogEntry(null, resolver), null);
    assert.equal(parseQueryLogEntry({}, resolver), null);
    assert.equal(parseQueryLogEntry(entry(T0, { time: 'not a date' }), resolver), null);
    assert.equal(parseQueryLogEntry(entry(T0, { client: '' }), resolver), null);
    assert.equal(parseQueryLogEntry(entry(T0, { client: 42 }), resolver), null);
    assert.equal(parseQueryLogEntry(entry(T0, { question: null }), resolver), null);
    assert.equal(
        parseQueryLogEntry(entry(T0, { question: { name: '.', type: 'A' } }), resolver),
        null
    );
    assert.equal(
        parseQueryLogEntry(entry(T0, { question: { name: 'ok.test', type: '' } }), resolver),
        null
    );
});

test('buildDeviceResolver prefers the lease MAC and falls back to the IP', () => {
    const known = resolver('192.168.1.20', null);
    assert.deepEqual(known, { deviceKey: 'mac:aabbccddeeff', deviceName: 'laptop' });

    const unknown = resolver('192.168.1.99', null);
    assert.deepEqual(unknown, { deviceKey: 'ip:192.168.1.99', deviceName: '192.168.1.99' });

    const invalidMac = buildDeviceResolver({
        leases: [{ mac: '00:00:00:00:00:00', ip: '10.0.0.2', hostname: '' }],
    })('10.0.0.2', null);
    assert.deepEqual(invalidMac, { deviceKey: 'ip:10.0.0.2', deviceName: '10.0.0.2' });
});

test('buildDeviceResolver name order: client name, lease hostname, client map, IP', () => {
    const resolve = buildDeviceResolver({
        leases: [{ mac: 'aa:bb:cc:dd:ee:01', ip: '10.0.0.5', hostname: 'lease-name' }],
        clientNames: { '10.0.0.5': 'client-map-name' },
    });

    assert.equal(resolve('10.0.0.5', 'AdGuard name').deviceName, 'AdGuard name');
    assert.equal(resolve('10.0.0.5', null).deviceName, 'lease-name');

    const mapOnly = buildDeviceResolver({
        clientNames: new Map([['10.0.0.6', 'map only']]),
    });
    assert.equal(mapOnly('10.0.0.6', null).deviceName, 'map only');
    assert.equal(mapOnly('10.0.0.7', null).deviceName, '10.0.0.7');
});

test('buildDeviceResolver strips control characters and caps the name at 64 chars', () => {
    const resolve = buildDeviceResolver({
        leases: [{ ip: '10.0.0.8', hostname: 'bad\u0000\nname\u001b[31m' }],
    });

    const dirty = resolve('10.0.0.8', null);
    assert.equal(dirty.deviceName, 'bad name [31m');

    const long = resolve('10.0.0.8', 'x'.repeat(100));
    assert.equal(long.deviceName.length, 64);
});

test('readNewQueries pages newest first and stops at the overlap window', async () => {
    const now = T0 + 5 * MINUTE;
    const { fetchPage, calls } = fakePages([
        {
            data: [entry(T0 + 90 * SECOND), entry(T0 + 60 * SECOND)],
            oldest: new Date(T0 + 40 * SECOND).toISOString(),
        },
        {
            data: [entry(T0 - 40 * SECOND), entry(T0 - 50 * SECOND)],
            oldest: new Date(T0 - 60 * SECOND).toISOString(),
        },
    ]);

    const result = await readNewQueries({
        fetchPage,
        cursorMs: T0,
        now,
        seen: new Map(),
        resolveDevice: resolver,
    });

    assert.equal(calls.length, 2);
    assert.deepEqual(calls[0], { limit: 500, olderThan: undefined });
    assert.deepEqual(calls[1], {
        limit: 500,
        olderThan: new Date(T0 + 40 * SECOND).toISOString(),
    });

    assert.deepEqual(
        result.queries.map(query => query.timeMs),
        [T0 + 60 * SECOND, T0 + 90 * SECOND]
    );
    assert.equal(result.cursorMs, T0 + 90 * SECOND);
    assert.equal(result.truncated, false);
});

test('readNewQueries drops overlap entries that are already in seen', async () => {
    const already = entry(T0 + 10 * SECOND);
    const fresh = entry(T0 + 20 * SECOND);
    const seen = new Map([[keyOf(already), T0 + 10 * SECOND]]);

    const { fetchPage, calls } = fakePages([
        {
            data: [fresh, already],
            oldest: new Date(T0 - 10 * SECOND).toISOString(),
        },
    ]);

    const result = await readNewQueries({
        fetchPage,
        cursorMs: T0 + 30 * SECOND,
        now: T0 + MINUTE,
        seen,
        resolveDevice: resolver,
    });

    assert.equal(calls.length, 1);
    assert.deepEqual(result.queries.map(query => query.timeMs), [T0 + 20 * SECOND]);
    assert.equal(result.seen.has(keyOf(fresh)), true);
});

test('after a restart only strictly newer entries are accepted once', async () => {
    const exact = entry(T0);
    const newer = entry(T0 + SECOND);

    const first = fakePages([
        {
            data: [newer, exact],
            oldest: new Date(T0 - 10 * SECOND).toISOString(),
        },
    ]);

    const firstRun = await readNewQueries({
        fetchPage: first.fetchPage,
        cursorMs: T0,
        now: T0 + MINUTE,
        seen: new Map(),
        resolveDevice: resolver,
    });

    assert.deepEqual(firstRun.queries.map(query => query.timeMs), [T0 + SECOND]);
    assert.equal(firstRun.cursorMs, T0 + SECOND);
    // The overlap entry must be remembered, or the next run counts it again.
    assert.equal(firstRun.seen.has(keyOf(exact)), true);

    const late = entry(T0 + 2000);
    const second = fakePages([
        {
            data: [late, exact],
            oldest: new Date(T0 - 10 * SECOND).toISOString(),
        },
    ]);

    const secondRun = await readNewQueries({
        fetchPage: second.fetchPage,
        cursorMs: firstRun.cursorMs,
        now: T0 + 2 * MINUTE,
        seen: firstRun.seen,
        resolveDevice: resolver,
    });

    assert.deepEqual(secondRun.queries.map(query => query.timeMs), [T0 + 2000]);
});

test('the very first run reads nothing and starts at now', async () => {
    const now = T0 + 2 * MINUTE;
    let called = false;
    const fetchPage = async () => {
        called = true;
        throw new Error('must not be called');
    };

    const result = await readNewQueries({
        fetchPage,
        cursorMs: null,
        now,
        seen: new Map(),
        resolveDevice: resolver,
    });

    assert.equal(called, false);
    assert.deepEqual(result.queries, []);
    assert.equal(result.cursorMs, now);
    assert.equal(result.truncated, false);
});

test('the page cap marks the result as truncated', async () => {
    let page = 0;
    const fetchPage = async (limit, olderThan) => {
        assert.equal(limit, 500);
        const timeMs = T0 + (page + 1) * SECOND;
        page++;
        return {
            data: [entry(timeMs)],
            oldest: new Date(timeMs).toISOString(),
        };
    };

    const result = await readNewQueries({
        fetchPage,
        cursorMs: T0,
        now: T0 + 10 * MINUTE,
        seen: new Map(),
        resolveDevice: resolver,
    });

    assert.equal(page, 20);
    assert.equal(result.truncated, true);
    assert.equal(result.queries.length, 20);
    assert.equal(result.cursorMs, T0 + 20 * SECOND);
});

test('an unchanged oldest value stops the pagination', async () => {
    const oldest = new Date(T0 + 500).toISOString();
    const { fetchPage, calls } = fakePages([
        { data: [entry(T0 + SECOND)], oldest },
        { data: [entry(T0 + 2 * SECOND)], oldest },
        { data: [entry(T0 + 3 * SECOND)], oldest },
    ]);

    const result = await readNewQueries({
        fetchPage,
        cursorMs: T0,
        now: T0 + MINUTE,
        seen: new Map(),
        resolveDevice: resolver,
    });

    assert.equal(calls.length, 2);
    assert.equal(result.queries.length, 2);
    assert.equal(result.truncated, false);
});

test('invalid entries are skipped and a malformed page is an error', async () => {
    const valid = entry(T0 + SECOND);
    const { fetchPage } = fakePages([
        {
            data: [
                null,
                {},
                entry(T0 + 2 * SECOND, { time: 'nope' }),
                entry(T0 + 3 * SECOND, { question: { name: '', type: 'A' } }),
                valid,
            ],
            oldest: new Date(T0 - 10 * SECOND).toISOString(),
        },
    ]);

    const result = await readNewQueries({
        fetchPage,
        cursorMs: T0,
        now: T0 + MINUTE,
        seen: new Map(),
        resolveDevice: resolver,
    });

    assert.deepEqual(result.queries.map(query => query.timeMs), [T0 + SECOND]);

    await assert.rejects(
        readNewQueries({
            fetchPage: async () => ({ not: 'a page' }),
            cursorMs: T0,
            now: T0 + MINUTE,
            seen: new Map(),
            resolveDevice: resolver,
        }),
        /querylog_unavailable/
    );
});

test('a future timestamp never moves the cursor beyond now', async () => {
    const now = T0 + 10 * SECOND;
    const { fetchPage } = fakePages([
        {
            data: [entry(T0 + MINUTE)],
            oldest: new Date(T0 - 10 * SECOND).toISOString(),
        },
    ]);

    const result = await readNewQueries({
        fetchPage,
        cursorMs: T0,
        now,
        seen: new Map(),
        resolveDevice: resolver,
    });

    assert.equal(result.cursorMs, now);
    assert.equal(result.queries.length, 1);
});
