import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
    addressOwner,
    applyObservations,
    approveAllDevices,
    createEmptyDeviceInventory,
    deleteDevice,
    deviceAddressView,
    getDeviceRecord,
    isAddressTakenByOther,
    isUsableAddress,
    loadDeviceInventory,
    restoreDeviceInventory,
    updateDevice,
    updateDeviceInventory,
} from '../lib/device-inventory.ts';
import { createResponseActions } from '../lib/response-actions.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const KEY = 'mac:aabbccddeeff';
const OTHER_MAC = 'mac:001122334455';
const ADDRESS = '192.168.1.50';

function observation(overrides = {}) {
    return {
        key: KEY,
        ip: ADDRESS,
        name: 'laptop',
        vendor: 'Acme',
        source: 'opnsense',
        seenAt: T0,
        ...overrides,
    };
}

function record(key, overrides = {}) {
    return {
        key,
        customName: '',
        observedName: '',
        ips: [],
        vendor: '',
        randomMac: false,
        type: null,
        owner: '',
        notes: '',
        approval: 'new',
        baseline: true,
        firstSeen: T0,
        lastSeen: T0,
        sources: ['dns'],
        ...overrides,
    };
}

function inventoryOf(devices, overrides = {}) {
    return { version: 1, createdAt: T0, devices, ...overrides };
}

function empty() {
    return createEmptyDeviceInventory();
}

function run(inventory, observations, now = T0) {
    return applyObservations({ inventory, observations, now });
}

test('the first run creates the baseline, later ones do not', () => {
    const first = run(empty(), [observation()]);
    assert.equal(first.createdAt, T0);
    assert.equal(first.devices[KEY].baseline, true);
    assert.equal(first.devices[KEY].approval, 'new');

    const second = run(first, [observation({ key: OTHER_MAC, ip: '192.168.1.51' })], T0 + MINUTE);
    assert.equal(second.createdAt, T0);
    assert.equal(second.devices[OTHER_MAC].baseline, false);
    assert.equal(second.devices[KEY].baseline, true);
});

test('addresses carry their own lastSeen, newest first and capped at five', () => {
    let inventory = empty();
    for (let index = 0; index < 7; index++) {
        inventory = run(
            inventory,
            [observation({ ip: `192.168.1.${10 + index}`, seenAt: T0 + index * MINUTE })],
            T0 + index * MINUTE
        );
    }

    const device = inventory.devices[KEY];
    assert.deepEqual(
        device.ips.map(entry => entry.address),
        ['192.168.1.16', '192.168.1.15', '192.168.1.14', '192.168.1.13', '192.168.1.12']
    );
    assert.equal(device.ips[0].lastSeen, T0 + 6 * MINUTE);
});

test('an unchanged observation returns the very same inventory', () => {
    const first = run(empty(), [observation()]);
    assert.equal(run(first, [observation()], T0 + MINUTE), first);
});

test('12: parallel IPv4 and IPv6 do not reorder or rewrite every minute', () => {
    const v4 = '192.168.1.50';
    const v6 = 'fd00::50';

    let inventory = run(
        empty(),
        [
            observation({ ip: v4, source: 'dns', seenAt: T0 }),
            observation({ ip: v6, source: 'dns', seenAt: T0 + 1000 }),
        ],
        T0 + 1000
    );
    const order = inventory.devices[KEY].ips.map(entry => entry.address);
    assert.deepEqual(order.slice().sort(), [v4, v6]);

    for (let minute = 1; minute <= 4; minute++) {
        const now = T0 + 1000 + minute * MINUTE;
        const next = run(
            inventory,
            [
                observation({ ip: v6, source: 'dns', seenAt: now }),
                observation({ ip: v4, source: 'dns', seenAt: now - 1000 }),
            ],
            now
        );
        assert.equal(next, inventory, `rewrite after ${minute} minute(s)`);
    }

    const now = T0 + 1000 + 5 * MINUTE;
    const updated = run(
        inventory,
        [
            observation({ ip: v6, source: 'dns', seenAt: now }),
            observation({ ip: v4, source: 'dns', seenAt: now - 1000 }),
        ],
        now
    );
    assert.notEqual(updated, inventory);
    const byAddress = new Map(updated.devices[KEY].ips.map(entry => [entry.address, entry.lastSeen]));
    assert.equal(byAddress.get(v6), now);
    assert.equal(byAddress.get(v4), now - 1000);
});

test('names and vendors are cleaned and capped', () => {
    const inventory = run(empty(), [
        observation({
            name: `bad\u0000name\n${'x'.repeat(100)}`,
            vendor: 'Ven\u001Fdor',
        }),
    ]);

    const device = inventory.devices[KEY];
    assert.equal(device.observedName.length, 64);
    assert.ok(!device.observedName.includes('\u0000'));
    assert.equal(device.vendor, 'Ven dor');
});

test('13: a lease or ARP name beats a DNS name, a DNS name never beats one', () => {
    let inventory = run(empty(), [observation({ source: 'dns', name: 'dns-name' })], T0);
    assert.equal(inventory.devices[KEY].observedName, 'dns-name');

    inventory = run(
        inventory,
        [observation({ source: 'arp', name: 'arp-name', seenAt: T0 + MINUTE })],
        T0 + MINUTE
    );
    assert.equal(inventory.devices[KEY].observedName, 'arp-name');

    inventory = run(
        inventory,
        [observation({ source: 'dns', name: 'other-dns', seenAt: T0 + 2 * MINUTE })],
        T0 + 2 * MINUTE
    );
    assert.equal(inventory.devices[KEY].observedName, 'arp-name');

    let leaseOnly = run(empty(), [observation({ source: 'adguard', name: 'lease-name' })], T0);
    leaseOnly = run(
        leaseOnly,
        [observation({ source: 'dns', name: 'dns-name', seenAt: T0 + MINUTE })],
        T0 + MINUTE
    );
    assert.equal(leaseOnly.devices[KEY].observedName, 'lease-name');
});

test('14: only ARP and DNS advance lastSeen, a lease only updates addresses', () => {
    const leaseOnly = run(empty(), [observation({ source: 'adguard' })], T0);
    assert.equal(leaseOnly.devices[KEY].lastSeen, T0);

    const afterLease = run(
        leaseOnly,
        [observation({ source: 'adguard', seenAt: T0 + 10 * MINUTE })],
        T0 + 10 * MINUTE
    );
    assert.equal(afterLease.devices[KEY].lastSeen, T0);
    assert.equal(afterLease.devices[KEY].ips[0].lastSeen, T0 + 10 * MINUTE);

    const afterArp = run(
        afterLease,
        [observation({ source: 'arp', seenAt: T0 + 11 * MINUTE })],
        T0 + 11 * MINUTE
    );
    assert.equal(afterArp.devices[KEY].lastSeen, T0 + 11 * MINUTE);
});

test('an IP record merges into the MAC record once the MAC owns the address', () => {
    let inventory = run(
        empty(),
        [observation({ key: `ip:${ADDRESS}`, source: 'dns', name: 'unknown' })],
        T0
    );

    const patched = updateDevice(inventory, `ip:${ADDRESS}`, {
        customName: 'Living room TV',
        owner: 'Anna',
        notes: 'set up in January',
        type: 'tv',
        approval: 'approved',
    });
    assert.ok(!('error' in patched));
    inventory = patched.inventory;
    inventory.devices[`ip:${ADDRESS}`].firstSeen = T0 - 10 * MINUTE;

    const merged = run(
        inventory,
        [observation({ key: KEY, ip: ADDRESS, source: 'arp', name: 'tv', seenAt: T0 + MINUTE })],
        T0 + MINUTE
    );

    assert.equal(merged.devices[`ip:${ADDRESS}`], undefined);
    const device = merged.devices[KEY];
    assert.ok(device);
    assert.equal(device.customName, 'Living room TV');
    assert.equal(device.owner, 'Anna');
    assert.equal(device.notes, 'set up in January');
    assert.equal(device.type, 'tv');
    assert.equal(device.approval, 'approved');
    assert.equal(device.firstSeen, T0 - 10 * MINUTE);
    assert.deepEqual(device.ips.map(entry => entry.address), [ADDRESS]);
    assert.deepEqual([...device.sources].sort(), ['arp', 'dns']);
});

test('12: the merge uses ownership, not the position in the IP list', () => {
    const seeded = inventoryOf({
        [`ip:${ADDRESS}`]: record(`ip:${ADDRESS}`, {
            ips: [{ address: ADDRESS, lastSeen: T0 }],
            observedName: 'unknown',
        }),
        [KEY]: record(KEY, {
            ips: [
                { address: '192.168.1.60', lastSeen: T0 },
                { address: ADDRESS, lastSeen: T0 + MINUTE },
            ],
            observedName: 'tv',
        }),
    });

    const merged = run(seeded, [], T0 + 2 * MINUTE);
    assert.equal(merged.devices[`ip:${ADDRESS}`], undefined);
    assert.equal(merged.devices[KEY].observedName, 'tv');
    assert.deepEqual(merged.devices[KEY].ips.map(entry => entry.address), [ADDRESS, '192.168.1.60']);
});

test('12: an ambiguous owner does not merge', () => {
    const seeded = inventoryOf({
        [`ip:${ADDRESS}`]: record(`ip:${ADDRESS}`, {
            ips: [{ address: ADDRESS, lastSeen: T0 }],
        }),
        [KEY]: record(KEY, {
            ips: [{ address: ADDRESS, lastSeen: T0 + MINUTE }],
        }),
        [OTHER_MAC]: record(OTHER_MAC, {
            ips: [{ address: ADDRESS, lastSeen: T0 + MINUTE }],
        }),
    });

    const next = run(seeded, [], T0 + 2 * MINUTE);
    assert.ok(next.devices[`ip:${ADDRESS}`], 'the ip record must survive');
    assert.equal(addressOwner(next, ADDRESS, T0 + 2 * MINUTE), null);
});

test('a MAC record that is already approved keeps its approval', () => {
    const seeded = inventoryOf({
        [`ip:${ADDRESS}`]: record(`ip:${ADDRESS}`, {
            ips: [{ address: ADDRESS, lastSeen: T0 }],
            approval: 'rejected',
        }),
        [KEY]: record(KEY, {
            ips: [{ address: ADDRESS, lastSeen: T0 + MINUTE }],
            approval: 'approved',
        }),
    });

    const merged = run(seeded, [], T0 + 2 * MINUTE);
    assert.equal(merged.devices[KEY].approval, 'approved');
});

test('10: an address belongs to the latest claim, ties have no owner', () => {
    const later = inventoryOf({
        [KEY]: record(KEY, { ips: [{ address: ADDRESS, lastSeen: T0 }] }),
        [OTHER_MAC]: record(OTHER_MAC, { ips: [{ address: ADDRESS, lastSeen: T0 + MINUTE }] }),
    });

    assert.equal(addressOwner(later, ADDRESS)?.key, OTHER_MAC);

    const view = deviceAddressView(later, KEY, T0 + MINUTE);
    assert.deepEqual(view.seen, [ADDRESS]);
    assert.deepEqual(view.blockable, []);
    assert.deepEqual(view.taken, [ADDRESS]);

    const tie = inventoryOf({
        [KEY]: record(KEY, { ips: [{ address: ADDRESS, lastSeen: T0 }] }),
        [OTHER_MAC]: record(OTHER_MAC, { ips: [{ address: ADDRESS, lastSeen: T0 }] }),
    });
    assert.equal(addressOwner(tie, ADDRESS), null);
    assert.deepEqual(deviceAddressView(tie, KEY, T0).blockable, []);
});

test('10: an address merely unseen is still owned, only a recent one is blockable', () => {
    const inventory = inventoryOf({
        [KEY]: record(KEY, { ips: [{ address: ADDRESS, lastSeen: T0 }] }),
    });

    assert.equal(addressOwner(inventory, ADDRESS)?.key, KEY);

    const stale = deviceAddressView(inventory, KEY, T0 + 25 * HOUR);
    assert.deepEqual(stale.blockable, []);
    assert.deepEqual(stale.seen, []);
    assert.deepEqual(stale.taken, []);

    const fresh = deviceAddressView(inventory, KEY, T0 + HOUR);
    assert.deepEqual(fresh.blockable, [ADDRESS]);
});

test('17: the owner helper is what an ip: incident is attributed to', () => {
    const inventory = inventoryOf({
        [KEY]: record(KEY, { ips: [{ address: ADDRESS, lastSeen: T0 }] }),
        [OTHER_MAC]: record(OTHER_MAC, { ips: [{ address: ADDRESS, lastSeen: T0 + MINUTE }] }),
    });

    // The later record owns the address, so an ip:<address> incident counts
    // there and not on the older record.
    assert.equal(addressOwner(inventory, ADDRESS)?.key, OTHER_MAC);
    assert.notEqual(addressOwner(inventory, ADDRESS)?.key, KEY);
});

test('the cap drops the oldest unapproved devices without user data first', () => {
    const devices = {};
    for (let index = 0; index < 2000; index++) {
        const key = `mac:${index.toString(16).padStart(12, '0')}`;
        devices[key] = record(key, {
            observedName: `device ${index}`,
            ips: [{ address: `10.0.0.${index % 250}`, lastSeen: T0 - 1000 + index }],
            firstSeen: T0 - 1000 + index,
            lastSeen: T0 - 1000 + index,
        });
    }
    devices['mac:000000000000'] = {
        ...devices['mac:000000000000'],
        customName: 'important',
        lastSeen: T0 - 5000,
    };

    const next = run(
        inventoryOf(devices),
        [observation({ key: 'mac:fffffffffff1', ip: '192.168.1.99' })],
        T0 + MINUTE
    );

    assert.equal(Object.keys(next.devices).length, 2000);
    assert.ok(next.devices['mac:fffffffffff1']);
    assert.ok(next.devices['mac:000000000000'], 'device with user data was dropped');
    assert.equal(next.devices['mac:000000000001'], undefined);
});

test('prototype keys never reach the inventory or the prototype', () => {
    const inventory = run(empty(), [
        observation({ key: '__proto__', ip: '192.168.1.50' }),
        observation({ key: 'constructor', ip: '192.168.1.51' }),
        observation({ key: 'ip:192.168.1.52', ip: '192.168.1.52' }),
    ]);

    assert.deepEqual(Object.keys(inventory.devices).sort(), [
        'ip:192.168.1.50',
        'ip:192.168.1.51',
        'ip:192.168.1.52',
    ]);
    assert.equal(Object.prototype.polluted, undefined);
    assert.equal(getDeviceRecord(inventory, '__proto__'), null);
    assert.equal(getDeviceRecord(inventory, 'constructor'), null);
    assert.equal(getDeviceRecord(inventory, 'prototype'), null);
});

test('restore keeps valid records, migrates bare strings and ignores garbage', () => {
    const restored = restoreDeviceInventory({
        version: 1,
        createdAt: T0,
        devices: {
            '__proto__': { key: '__proto__', approval: 'approved' },
            [KEY]: {
                key: KEY,
                customName: 'PC\n',
                observedName: 'pc',
                // Old format: bare strings.
                ips: ['192.168.1.50', 'not-an-ip'],
                approval: 'rejected',
                type: 'nonsense',
                sources: ['dns', 'nope'],
                firstSeen: T0,
                lastSeen: T0,
                baseline: true,
            },
            'ip:192.168.1.51': 'garbage',
        },
    });

    assert.deepEqual(Object.keys(restored.devices), [KEY]);
    const device = restored.devices[KEY];
    assert.equal(device.customName, 'PC');
    assert.deepEqual(device.ips, [{ address: '192.168.1.50', lastSeen: T0 }]);
    assert.equal(device.type, null);
    assert.deepEqual(device.sources, ['dns']);
    assert.equal(device.approval, 'rejected');

    assert.deepEqual(restoreDeviceInventory({ version: 2 }), empty());
    assert.deepEqual(restoreDeviceInventory(null), empty());
});

test('updateDevice validates every provided field and never touches access', () => {
    const inventory = run(empty(), [observation()]);

    assert.deepEqual(updateDevice(inventory, 'mac:ffffffffffff', {}), {
        error: 'unknown_device',
    });
    assert.deepEqual(updateDevice(inventory, KEY, { customName: 'x'.repeat(65) }), {
        error: 'invalid_custom_name',
    });
    assert.deepEqual(updateDevice(inventory, KEY, { customName: 42 }), {
        error: 'invalid_custom_name',
    });
    assert.deepEqual(updateDevice(inventory, KEY, { owner: 'x'.repeat(65) }), {
        error: 'invalid_owner',
    });
    assert.deepEqual(updateDevice(inventory, KEY, { notes: 'x'.repeat(501) }), {
        error: 'invalid_notes',
    });
    assert.deepEqual(updateDevice(inventory, KEY, { type: 'fridge' }), {
        error: 'invalid_type',
    });
    assert.deepEqual(updateDevice(inventory, KEY, { approval: 'maybe' }), {
        error: 'invalid_approval',
    });

    const updated = updateDevice(inventory, KEY, {
        customName: '  Laptop  ',
        owner: 'Anna',
        notes: 'line 1\nline 2',
        type: 'computer',
        approval: 'approved',
    });
    assert.ok(!('error' in updated));
    const device = updated.inventory.devices[KEY];
    assert.equal(device.customName, 'Laptop');
    assert.equal(device.owner, 'Anna');
    assert.equal(device.notes, 'line 1\nline 2');
    assert.equal(device.type, 'computer');
    assert.equal(device.approval, 'approved');

    const same = updateDevice(updated.inventory, KEY, { customName: 'Laptop' });
    assert.ok(!('error' in same));
    assert.equal(same.inventory, updated.inventory);

    const cleared = updateDevice(updated.inventory, KEY, { type: null });
    assert.ok(!('error' in cleared));
    assert.equal(cleared.inventory.devices[KEY].type, null);
});

test('16: rejecting a device only changes its approval, nothing else', () => {
    const inventory = run(empty(), [observation()]);
    const before = JSON.stringify(inventory.devices[KEY]);
    const rejected = updateDevice(inventory, KEY, { approval: 'rejected' });

    assert.ok(!('error' in rejected));
    assert.equal(rejected.inventory.devices[KEY].approval, 'rejected');
    assert.equal(
        JSON.stringify({ ...rejected.inventory.devices[KEY], approval: 'new' }),
        before
    );
});

test('deleteDevice removes the record and reports an unknown key', () => {
    const inventory = run(empty(), [observation()]);

    const next = deleteDevice(inventory, KEY);
    assert.ok(next);
    assert.deepEqual(Object.keys(next.devices), []);

    assert.equal(deleteDevice(inventory, 'mac:ffffffffffff'), null);
});

test('approveAllDevices approves only the untouched devices', () => {
    let inventory = run(empty(), [observation()]);
    inventory = updateDevice(inventory, KEY, { approval: 'rejected' }).inventory;
    inventory = run(inventory, [observation({ key: OTHER_MAC })], T0 + MINUTE);

    const next = approveAllDevices(inventory);
    assert.equal(next.devices[KEY].approval, 'rejected');
    assert.equal(next.devices[OTHER_MAC].approval, 'approved');

    assert.equal(approveAllDevices(next), next);
});

test('the file is written 0600 and unchanged inventories are not rewritten', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'device-inventory-'));
    const filePath = path.join(dir, 'device-inventory.json');

    const next = await updateDeviceInventory(
        inventory => run(inventory, [observation()]),
        filePath
    );
    assert.ok(next);

    const stats = await fs.stat(filePath);
    assert.equal(stats.mode & 0o777, 0o600);

    const skipped = await updateDeviceInventory(inventory => {
        const after = run(inventory, [observation()], T0 + MINUTE);
        return after === inventory ? null : after;
    }, filePath);
    assert.equal(skipped, null);

    const loaded = await loadDeviceInventory(filePath);
    assert.deepEqual(loaded, next);
});

// ==================== identity regressions (part 2 A) ====================

test('A1: an ip: record never competes with a MAC record', () => {
    const seeded = inventoryOf({
        [KEY]: record(KEY, { ips: [{ address: ADDRESS, lastSeen: T0 }] }),
        [`ip:${ADDRESS}`]: record(`ip:${ADDRESS}`, {
            ips: [{ address: ADDRESS, lastSeen: T0 + 5 * MINUTE }],
        }),
    });

    // The newer placeholder does not take the address from the MAC.
    assert.equal(addressOwner(seeded, ADDRESS, T0 + 5 * MINUTE)?.key, KEY);
    assert.equal(isAddressTakenByOther(seeded, KEY, ADDRESS, T0, T0 + 5 * MINUTE), false);
    assert.equal(
        isAddressTakenByOther(seeded, `ip:${ADDRESS}`, ADDRESS, T0 + 5 * MINUTE, T0 + 5 * MINUTE),
        true
    );

    const view = deviceAddressView(seeded, `ip:${ADDRESS}`, T0 + 5 * MINUTE);
    assert.deepEqual(view?.taken, [ADDRESS]);
    assert.deepEqual(view?.blockable, []);
});

test('A1: an ip: record owns only while no MAC was seen within 24 h', () => {
    const seeded = inventoryOf({
        [KEY]: record(KEY, { ips: [{ address: ADDRESS, lastSeen: T0 }] }),
        [`ip:${ADDRESS}`]: record(`ip:${ADDRESS}`, {
            ips: [{ address: ADDRESS, lastSeen: T0 + MINUTE }],
        }),
    });

    // The MAC is 23 h old: still its address.
    assert.equal(addressOwner(seeded, ADDRESS, T0 + 23 * HOUR)?.key, KEY);
    // After 25 h without seeing the MAC, the placeholder may own it.
    assert.equal(
        addressOwner(seeded, ADDRESS, T0 + 25 * HOUR)?.key,
        `ip:${ADDRESS}`
    );
});

test('A2: an ip: observation is applied to the MAC, no placeholder is created', () => {
    const inventory = run(
        empty(),
        [
            observation({ key: `ip:${ADDRESS}`, source: 'dns', name: 'dns-name', seenAt: T0 }),
            observation({ key: KEY, source: 'arp', name: 'nas', seenAt: T0 + 15_000 }),
        ],
        T0 + MINUTE
    );

    assert.deepEqual(Object.keys(inventory.devices), [KEY]);
    const device = inventory.devices[KEY];
    assert.equal(device.observedName, 'nas');
    assert.deepEqual(device.ips.map(entry => entry.address), [ADDRESS]);
    assert.ok(device.sources.includes('dns'));
    assert.ok(device.sources.includes('arp'));
});

test('A2: an ip: observation follows a recent MAC that already exists', () => {
    let inventory = run(empty(), [observation({ source: 'arp', seenAt: T0 })], T0);
    inventory = run(
        inventory,
        [
            observation({
                key: `ip:${ADDRESS}`,
                source: 'dns',
                name: 'dns-name',
                seenAt: T0 + 10 * HOUR,
            }),
        ],
        T0 + 10 * HOUR
    );

    assert.deepEqual(Object.keys(inventory.devices), [KEY]);
    assert.ok(inventory.devices[KEY].sources.includes('dns'));
    assert.equal(inventory.devices[KEY].ips[0].lastSeen, T0 + 10 * HOUR);
});

test('A2: a tie between two MAC records drops the ip: observation', () => {
    const seeded = inventoryOf({
        [KEY]: record(KEY, { ips: [{ address: ADDRESS, lastSeen: T0 }] }),
        [OTHER_MAC]: record(OTHER_MAC, { ips: [{ address: ADDRESS, lastSeen: T0 }] }),
    });

    const next = run(
        seeded,
        [
            observation({
                key: `ip:${ADDRESS}`,
                source: 'dns',
                seenAt: T0 + MINUTE,
            }),
        ],
        T0 + MINUTE
    );

    assert.equal(next.devices[`ip:${ADDRESS}`], undefined);
    assert.deepEqual(Object.keys(next.devices).sort(), [OTHER_MAC, KEY].sort());
});

test('A3: an existing ip: record merges into the MAC whatever its lastSeen is', () => {
    const seeded = inventoryOf({
        [KEY]: record(KEY, {
            ips: [{ address: ADDRESS, lastSeen: T0 }],
            observedName: 'nas',
        }),
        [`ip:${ADDRESS}`]: record(`ip:${ADDRESS}`, {
            ips: [{ address: ADDRESS, lastSeen: T0 + 10 * HOUR }],
            customName: 'Living room TV',
            approval: 'approved',
        }),
    });

    const merged = run(seeded, [], T0 + 20 * HOUR);
    assert.equal(merged.devices[`ip:${ADDRESS}`], undefined);
    assert.equal(merged.devices[KEY].customName, 'Living room TV');
    assert.equal(merged.devices[KEY].approval, 'approved');
});

test('A4: the same observations in any order give the same devices', () => {
    const observations = [
        observation({ key: KEY, source: 'arp', name: 'nas', seenAt: T0 }),
        observation({
            key: `ip:${ADDRESS}`,
            source: 'dns',
            name: 'nas.local',
            seenAt: T0 + 15_000,
        }),
        observation({
            key: OTHER_MAC,
            ip: '192.168.1.51',
            source: 'adguard',
            name: 'printer',
            seenAt: T0 + 30_000,
        }),
    ];

    const forward = run(empty(), observations, T0 + MINUTE);
    const backward = run(empty(), [...observations].reverse(), T0 + MINUTE);
    const shuffled = run(empty(), [observations[1], observations[2], observations[0]], T0 + MINUTE);

    const shape = inventory =>
        JSON.stringify(
            Object.keys(inventory.devices)
                .sort()
                .map(key => [key, inventory.devices[key]])
        );

    assert.equal(shape(forward), shape(backward));
    assert.equal(shape(forward), shape(shuffled));
    assert.equal(forward.devices[`ip:${ADDRESS}`], undefined);
});

test('A6: loopback, unspecified, multicast and broadcast never create a device', () => {
    for (const address of [
        '127.0.0.1',
        '127.1.2.3',
        '0.0.0.0',
        '::',
        '::1',
        '224.0.0.1',
        '239.255.255.250',
        'ff02::1',
        '255.255.255.255',
        '::ffff:127.0.0.1',
    ]) {
        assert.equal(isUsableAddress(address), false, address);
        const inventory = run(
            empty(),
            [observation({ key: `ip:${address}`, ip: address, source: 'dns' })],
            T0
        );
        assert.deepEqual(Object.keys(inventory.devices), [], address);
    }

    // A normal private address still works.
    assert.equal(isUsableAddress('192.168.1.50'), true);
    assert.equal(isUsableAddress('fd00::50'), true);
});

async function inMemoryBackend() {
    const state = {
        rules: [],
        allowed: [],
        disallowed: [],
        blocked: [],
        alias: [],
    };
    return {
        state,
        backend: {
            getCustomRules: async () => [...state.rules],
            addCustomRule: async rule => {
                state.rules.push(rule);
            },
            removeCustomRule: async rule => {
                state.rules = state.rules.filter(item => item !== rule);
            },
            getAccessList: async () => ({
                allowed_clients: [...state.allowed],
                disallowed_clients: [...state.disallowed],
                blocked_hosts: [...state.blocked],
            }),
            setAccessList: async list => {
                state.allowed = [...list.allowed_clients];
                state.disallowed = [...list.disallowed_clients];
                state.blocked = [...list.blocked_hosts];
            },
            listAliasAddresses: async () => [...state.alias],
            addAliasAddress: async (alias, address) => {
                state.alias.push(address);
            },
            removeAliasAddress: async (alias, address) => {
                state.alias = state.alias.filter(item => item !== address);
            },
        },
    };
}

test('A5: a block of the MAC survives ip: DNS observations; a move releases it', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'device-block-'));
    const filePath = path.join(dir, 'device-blocks.json');
    const { state, backend } = await inMemoryBackend();

    let inventory = run(
        empty(),
        [observation({ key: KEY, source: 'arp', name: 'nas', seenAt: T0 })],
        T0
    );

    const store = createResponseActions({
        filePath,
        backend,
        now: () => T0,
        createId: () => 'block-1',
        normalizeDomain: value => value.toLowerCase(),
        registrableDomain: value => value,
        lookupDevice: (key, now) => {
            const found = getDeviceRecord(inventory, key);
            if (!found) return null;
            const view = deviceAddressView(inventory, found.key, now);
            if (!view) return null;
            return {
                key: found.key,
                label: found.customName || found.observedName || found.key,
                seen: view.seen,
                blockable: view.blockable,
                taken: view.taken,
            };
        },
        getProtection: () => ({ ignoredIps: [], opnsenseHostIps: [], networkIps: [] }),
        getAlias: () => null,
    });

    const created = await store.create({
        kind: 'deviceDns',
        target: KEY,
        durationMinutes: null,
        createdBy: 'tester',
        requesterIp: '192.168.1.99',
    });
    assert.ok(!('error' in created), `unexpected error: ${created.error}`);
    assert.deepEqual(state.disallowed, [ADDRESS]);

    // Ten minutes of DNS queries that only know the IP.
    for (let minute = 1; minute <= 10; minute++) {
        const now = T0 + minute * MINUTE;
        inventory = run(
            inventory,
            [
                observation({
                    key: `ip:${ADDRESS}`,
                    source: 'dns',
                    name: 'nas.local',
                    seenAt: now,
                }),
            ],
            now
        );
        await store.reconcile(now);
    }

    assert.deepEqual(Object.keys(inventory.devices), [KEY]);
    assert.deepEqual(state.disallowed, [ADDRESS]);
    const blocks = await store.list();
    assert.equal(blocks.length, 1);
    assert.equal(blocks[0].target, KEY);
    assert.deepEqual(blocks[0].applied, [ADDRESS]);

    // The address really moves to another MAC: the old block lets it go.
    const movedAt = T0 + 11 * MINUTE;
    inventory = run(
        inventory,
        [
            observation({
                key: OTHER_MAC,
                source: 'arp',
                name: 'nas-new',
                seenAt: movedAt,
            }),
        ],
        movedAt
    );
    await store.reconcile(movedAt);

    assert.equal(addressOwner(inventory, ADDRESS, movedAt)?.key, OTHER_MAC);
    assert.deepEqual(state.disallowed, []);
    const afterMove = await store.list();
    assert.equal(afterMove.length, 1);
    assert.deepEqual(afterMove[0].applied, []);
    assert.deepEqual(Object.keys(inventory.devices).sort(), [OTHER_MAC, KEY].sort());
});

test('a new address-only device never merges into a MAC that left the address long ago', () => {
    const now = 1_800_000_000_000;
    const old = now - 60 * 24 * 60 * 60 * 1000;
    const seen = (key, seenAt, source) => ({
        key, ip: '192.168.1.77', name: '', vendor: '', source, seenAt,
    });

    const before = applyObservations({
        inventory: createEmptyDeviceInventory(),
        observations: [seen('mac:aabbcc000099', old, 'arp')],
        now: old,
    });
    const after = applyObservations({
        inventory: before,
        observations: [seen('ip:192.168.1.77', now, 'dns')],
        now,
    });

    assert.deepEqual(Object.keys(after.devices).sort(), ['ip:192.168.1.77', 'mac:aabbcc000099']);
    assert.equal(after.devices['mac:aabbcc000099'].ips[0].lastSeen, old);
});
