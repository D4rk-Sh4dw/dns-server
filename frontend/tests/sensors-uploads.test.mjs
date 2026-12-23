import test from 'node:test';
import assert from 'node:assert/strict';

import {
    applyUploadDay,
    dayKeyToMs,
    evaluateUploadSpike,
    formatBytesDe,
    ingestUploadDay,
    isPrivateIpv4,
    loadInventoryForUploads,
    median,
    uploadsDueDays,
} from '../lib/sensors-uploads.ts';
import { buildFlowSourceTotalsPath } from '../lib/opnsense.ts';
import { DAY_MS } from '../lib/sensors-uploads.ts';

const DAY = '2026-01-10';
const DAY_START = dayKeyToMs(DAY);
const GIB = 1024 ** 3;
const MB = 1024 ** 2;

function record(key, address, options = {}) {
    const firstSeen = options.firstSeen ?? DAY_START - 10 * DAY_MS;
    const addressLastSeen = options.addressLastSeen ?? DAY_START + 12 * 60 * 60 * 1000;
    const lastSeen = options.lastSeen ?? addressLastSeen;
    return {
        key,
        customName: '',
        observedName: options.name ?? 'Laptop',
        ips: [{ address, lastSeen: addressLastSeen }],
        vendor: '',
        randomMac: false,
        type: null,
        owner: '',
        notes: '',
        approval: 'approved',
        baseline: true,
        firstSeen,
        lastSeen,
        sources: ['arp'],
    };
}

function inventory(records) {
    const devices = {};
    for (const item of records) devices[item.key] = item;
    return { version: 1, createdAt: DAY_START - 30 * DAY_MS, devices };
}

function previousDays(count, bytes, deviceKey = 'mac:001122334455', endDay = DAY) {
    const endMs = dayKeyToMs(endDay);
    const result = [];
    for (let index = 1; index <= count; index++) {
        const day = new Date(endMs - index * DAY_MS).toISOString().slice(0, 10);
        result.push({ deviceKey, day, bytes });
    }
    return result;
}

test('the NetFlow path encodes the field list and asks for direction in', () => {
    const path = buildFlowSourceTotalsPath(1000, 2000);
    assert.match(path, /\/FlowSourceAddrTotals\/1000\/2000\/src_addr%2Cdirection\/octets\/500/);
    assert.match(path, /filter_field=direction&filter_value=in/);
    assert.ok(!path.includes('src_addr,direction'));
});

test('[] and {} mean no_data, a real array is normalized', () => {
    assert.deepEqual(
        ingestUploadDay({
            existing: previousDays(1, MB),
            day: DAY,
            raw: [],
            inventory: inventory([record('mac:001122334455', '192.168.1.20')]),
            now: DAY_START,
        }).status,
        'no_data'
    );
    assert.equal(
        ingestUploadDay({
            existing: [],
            day: DAY,
            raw: {},
            inventory: inventory([]),
            now: DAY_START,
        }).status,
        'no_data'
    );

    const parsed = ingestUploadDay({
        existing: [],
        day: DAY,
        raw: [
            { src_addr: '192.168.1.20', direction: 'in', total: 2048, last_seen: 1 },
            { src_addr: '', direction: 'in', total: 99, last_seen: 1 },
        ],
        inventory: inventory([record('mac:001122334455', '192.168.1.20')]),
        now: DAY_START,
    });
    assert.equal(parsed.status, 'ok');
    assert.equal(parsed.days.length, 1);
    assert.equal(parsed.days[0].bytes, 2048);
});

test('no_data keeps the stored days exactly as they are', () => {
    const existing = previousDays(8, 5 * MB);
    const snapshot = JSON.stringify(existing);
    const result = ingestUploadDay({
        existing,
        day: DAY,
        raw: [],
        inventory: inventory([record('mac:001122334455', '192.168.1.20')]),
        now: DAY_START,
    });
    assert.equal(result.status, 'no_data');
    assert.equal(JSON.stringify(result.days), snapshot);
    assert.deepEqual(result.findings, []);
});

test('only private IPv4 addresses are considered', () => {
    assert.equal(isPrivateIpv4('10.1.2.3'), true);
    assert.equal(isPrivateIpv4('172.16.0.9'), true);
    assert.equal(isPrivateIpv4('172.31.255.1'), true);
    assert.equal(isPrivateIpv4('192.168.1.20'), true);
    assert.equal(isPrivateIpv4('172.32.0.1'), false);
    assert.equal(isPrivateIpv4('8.8.8.8'), false);
    assert.equal(isPrivateIpv4('127.0.0.1'), false);
    assert.equal(isPrivateIpv4('fd00::1'), false);
});

test('the median ignores days without data instead of treating them as zero', () => {
    assert.equal(median([30, 10, 20]), 20);
    assert.equal(median([10, 20]), 15);
    assert.equal(median([]), 0);
});

test('the spike rule needs 1 GiB, five times the median and seven earlier days', () => {
    const sixDays = previousDays(6, 100 * MB);
    const six = evaluateUploadSpike(
        [...sixDays, { deviceKey: 'mac:001122334455', day: DAY, bytes: 2 * GIB }],
        'mac:001122334455',
        DAY
    );
    assert.equal(six.earlierDays, 6);
    assert.equal(six.spike, false);

    const sevenDays = previousDays(7, 100 * MB);
    const seven = evaluateUploadSpike(
        [...sevenDays, { deviceKey: 'mac:001122334455', day: DAY, bytes: 2 * GIB }],
        'mac:001122334455',
        DAY
    );
    assert.equal(seven.earlierDays, 7);
    assert.equal(seven.median, 100 * MB);
    assert.equal(seven.spike, true);

    const belowOneGib = evaluateUploadSpike(
        [...sevenDays, { deviceKey: 'mac:001122334455', day: DAY, bytes: 900 * MB }],
        'mac:001122334455',
        DAY
    );
    assert.equal(belowOneGib.spike, false);

    const tooFarBack = previousDays(7, 100 * MB).map(entry => ({
        ...entry,
        day: new Date(dayKeyToMs(entry.day) - 30 * DAY_MS).toISOString().slice(0, 10),
    }));
    const old = evaluateUploadSpike(
        [...tooFarBack, { deviceKey: 'mac:001122334455', day: DAY, bytes: 5 * GIB }],
        'mac:001122334455',
        DAY
    );
    assert.equal(old.earlierDays, 0);
    assert.equal(old.spike, false);
});

test('a device with 7 earlier days gets exactly one finding for the day', () => {
    const result = applyUploadDay({
        existing: previousDays(7, 100 * MB),
        day: DAY,
        rows: [{ address: '192.168.1.20', total: 2 * GIB, lastSeen: DAY_START + 1000 }],
        inventory: inventory([record('mac:001122334455', '192.168.1.20')]),
        now: DAY_START + DAY_MS,
    });
    assert.equal(result.findings.length, 1);
    assert.equal(result.findings[0].type, 'uploadSpike');
    assert.equal(result.findings[0].severity, 'medium');
    assert.equal(result.findings[0].subject, DAY);
    assert.equal(result.findings[0].deviceKey, 'mac:001122334455');
    assert.equal(result.findings[0].details.bytes, 2 * GIB);
    assert.equal(result.findings[0].details.median, 100 * MB);

    // Reprocessing the same day must not produce a second finding.
    const again = applyUploadDay({
        existing: result.days,
        day: DAY,
        rows: [{ address: '192.168.1.20', total: 2 * GIB, lastSeen: DAY_START + 2000 }],
        inventory: inventory([record('mac:001122334455', '192.168.1.20')]),
        now: DAY_START + DAY_MS,
    });
    assert.equal(again.findings.length, 0);
});

test('addresses without a stable owner are not evaluated', () => {
    const rows = [{ address: '192.168.1.20', total: 5 * GIB, lastSeen: DAY_START + 1000 }];

    const noOwner = applyUploadDay({
        existing: previousDays(7, 100 * MB),
        day: DAY,
        rows,
        inventory: inventory([record('mac:001122334455', '192.168.1.99')]),
        now: DAY_START + DAY_MS,
    });
    assert.equal(noOwner.findings.length, 0);
    assert.equal(noOwner.days.length, 7);

    const firstSeenDuringDay = applyUploadDay({
        existing: previousDays(7, 100 * MB),
        day: DAY,
        rows,
        inventory: inventory([
            record('mac:001122334455', '192.168.1.20', {
                firstSeen: DAY_START + 60 * 60 * 1000,
            }),
        ]),
        now: DAY_START + DAY_MS,
    });
    assert.equal(firstSeenDuringDay.findings.length, 0);
});

test('days older than 35 days and devices outside the inventory are pruned', () => {
    const old = {
        deviceKey: 'mac:001122334455',
        day: new Date(DAY_START - 40 * DAY_MS).toISOString().slice(0, 10),
        bytes: 123,
    };
    const gone = {
        deviceKey: 'mac:ffffffffffff',
        day: new Date(DAY_START - 2 * DAY_MS).toISOString().slice(0, 10),
        bytes: 456,
    };
    const result = applyUploadDay({
        existing: [old, gone],
        day: DAY,
        rows: [{ address: '192.168.1.20', total: 1024, lastSeen: DAY_START + 1000 }],
        inventory: inventory([record('mac:001122334455', '192.168.1.20')]),
        now: DAY_START + DAY_MS,
    });
    assert.deepEqual(result.days, [
        { deviceKey: 'mac:001122334455', day: DAY, bytes: 1024 },
    ]);
});

test('daily upload catch-up runs after 02:30 UTC for at most seven days', () => {
    const beforeCutoff = Date.parse('2026-01-10T01:00:00Z');
    assert.deepEqual(uploadsDueDays({ now: beforeCutoff, lastProcessedDay: null }), [
        '2026-01-02',
        '2026-01-03',
        '2026-01-04',
        '2026-01-05',
        '2026-01-06',
        '2026-01-07',
        '2026-01-08',
    ]);

    const afterCutoff = Date.parse('2026-01-10T03:00:00Z');
    assert.deepEqual(uploadsDueDays({ now: afterCutoff, lastProcessedDay: '2026-01-06' }), [
        '2026-01-07',
        '2026-01-08',
        '2026-01-09',
    ]);
});

test('an unreadable inventory is an error, never an empty inventory', async () => {
    const failed = await loadInventoryForUploads(async () => {
        throw new Error('inventory broken');
    });
    assert.deepEqual(failed, { ok: false, code: 'inventory_unavailable' });

    const expected = inventory([record('mac:001122334455', '192.168.1.20')]);
    const ok = await loadInventoryForUploads(async () => expected);
    assert.equal(ok.ok, true);
    assert.equal(ok.inventory.devices['mac:001122334455'].key, 'mac:001122334455');
});

test('German size formatting uses a comma', () => {
    assert.equal(formatBytesDe(0), '0 B');
    assert.equal(formatBytesDe(1024), '1 KB');
    assert.equal(formatBytesDe(Math.round(2.4 * GIB)), '2,4 GB');
    assert.equal(formatBytesDe(100 * GIB), '100 GB');
});
