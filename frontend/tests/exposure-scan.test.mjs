import test from 'node:test';
import assert from 'node:assert/strict';

import {
    collectDeviceTargets,
    evaluatePortScan,
    isProbeableIpv4,
    newOpenPorts,
    pruneDeviceStates,
    riskyPorts,
    runPortScanDevices,
} from '../lib/exposure-scan.ts';
import { portSeverity } from '../lib/exposure-types.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');
const HOUR = 60 * 60 * 1000;

function record(key, address, lastSeen = T0) {
    return {
        key,
        customName: '',
        observedName: key,
        ips: [{ address, lastSeen }],
        vendor: '',
        randomMac: false,
        type: null,
        owner: '',
        notes: '',
        approval: 'new',
        baseline: false,
        firstSeen: T0,
        lastSeen,
        sources: ['arp'],
    };
}

function inventory(records) {
    const devices = {};
    for (const item of records) devices[item.key] = item;
    return { version: 1, createdAt: T0, devices };
}

function device(overrides = {}) {
    return {
        deviceKey: 'mac:001122334455',
        deviceName: 'Laptop',
        address: '192.168.1.20',
        baselineAt: T0,
        lastScanAt: T0,
        lastResult: 'ok',
        ports: [],
        ...overrides,
    };
}

test('only private IPv4 addresses are probeable', () => {
    assert.equal(isProbeableIpv4('192.168.1.20'), true);
    assert.equal(isProbeableIpv4('10.0.0.5'), true);
    assert.equal(isProbeableIpv4('172.16.0.5'), true);
    assert.equal(isProbeableIpv4('100.64.0.5'), true);
    assert.equal(isProbeableIpv4('127.0.0.1'), false);
    assert.equal(isProbeableIpv4('169.254.1.1'), false);
    assert.equal(isProbeableIpv4('8.8.8.8'), false);
    assert.equal(isProbeableIpv4('fd00::1'), false);
});

test('targets come only from recently owned private addresses', () => {
    const laptop = record('mac:001122334455', '192.168.1.20');
    const old = record('mac:001122334466', '192.168.1.21', T0 - 25 * HOUR);
    const loopback = record('mac:001122334477', '127.0.0.1');
    const publicIp = record('mac:001122334488', '8.8.8.8');

    const targets = collectDeviceTargets({
        inventory: inventory([laptop, old, loopback, publicIp]),
        now: T0,
        ownAddresses: [],
        ownerOf: (address, at) =>
            [laptop, old, loopback, publicIp].find(item =>
                item.ips.some(entry => entry.address === address && at - entry.lastSeen <= 24 * HOUR)
            ) ?? null,
    });

    assert.deepEqual(targets.map(target => target.address), ['192.168.1.20']);
    assert.equal(targets[0].deviceKey, 'mac:001122334455');
});

test('own interface addresses and excluded devices are skipped', () => {
    const one = record('mac:001122334455', '192.168.1.20');
    const two = record('mac:001122334466', '192.168.1.21');
    const ownerOf = address =>
        [one, two].find(item => item.ips.some(entry => entry.address === address)) ?? null;

    assert.deepEqual(
        collectDeviceTargets({
            inventory: inventory([one, two]),
            now: T0,
            ownAddresses: ['192.168.1.20'],
            ownerOf,
        }).map(target => target.address),
        ['192.168.1.21']
    );

    assert.deepEqual(
        collectDeviceTargets({
            inventory: inventory([one, two]),
            now: T0,
            excludedKeys: ['mac:001122334466'],
            ownerOf,
        }).map(target => target.address),
        ['192.168.1.20']
    );
});

test('an address whose owner changed is not a target', () => {
    const one = record('mac:001122334455', '192.168.1.20');
    const other = record('mac:ffffffffffff', '192.168.1.20');

    const targets = collectDeviceTargets({
        inventory: inventory([one]),
        now: T0,
        ownerOf: () => other,
    });

    assert.deepEqual(targets, []);
});

test('the first successful scan is the baseline and stays silent', () => {
    const scan = new Map([
        [445, 'open'],
        [80, 'closed'],
        [22, 'unknown'],
    ]);
    const result = evaluatePortScan({
        previous: null,
        deviceKey: 'mac:001122334455',
        deviceName: 'Laptop',
        address: '192.168.1.20',
        scan,
        now: T0,
        ownerStillMatches: true,
    });

    assert.equal(result.findings.length, 0);
    assert.equal(result.next.baselineAt, T0);
    assert.deepEqual(result.next.ports.map(entry => entry.port), [445]);
});

test('a new port is reported only after a second open connect', () => {
    const previous = device({ ports: [{ port: 445, firstSeen: T0, lastSeen: T0, misses: 0 }] });
    const scan = new Map([
        [445, 'open'],
        [3389, 'open'],
    ]);

    assert.deepEqual(newOpenPorts(previous, scan), [3389]);

    const unconfirmed = evaluatePortScan({
        previous,
        deviceKey: previous.deviceKey,
        deviceName: previous.deviceName,
        address: previous.address,
        scan,
        confirmedOpen: new Set(),
        now: T0 + HOUR,
        ownerStillMatches: true,
    });
    assert.equal(unconfirmed.findings.length, 0);
    assert.deepEqual(unconfirmed.next.ports.map(entry => entry.port), [445]);

    const confirmed = evaluatePortScan({
        previous,
        deviceKey: previous.deviceKey,
        deviceName: previous.deviceName,
        address: previous.address,
        scan,
        confirmedOpen: new Set([3389]),
        now: T0 + HOUR,
        ownerStillMatches: true,
    });
    assert.equal(confirmed.findings.length, 1);
    assert.equal(confirmed.findings[0].type, 'newOpenPort');
    assert.equal(confirmed.findings[0].subject, 'tcp/3389');
    assert.equal(confirmed.findings[0].severity, 'medium');
    assert.deepEqual(confirmed.next.ports.map(entry => entry.port), [445, 3389]);
});

test('port severity uses the documented high and medium lists', () => {
    assert.equal(portSeverity(23), 'high');
    assert.equal(portSeverity(2375), 'high');
    assert.equal(portSeverity(5555), 'high');
    assert.equal(portSeverity(445), 'medium');
    assert.equal(portSeverity(3389), 'medium');
    assert.equal(portSeverity(80), 'low');

    const risky = riskyPorts(device({ ports: [
        { port: 80, firstSeen: T0, lastSeen: T0, misses: 0 },
        { port: 445, firstSeen: T0, lastSeen: T0, misses: 0 },
        { port: 23, firstSeen: T0, lastSeen: T0, misses: 0 },
    ] }));
    assert.deepEqual(risky.map(entry => entry.port), [23, 445]);
});

test('an unreachable device keeps its stored ports', () => {
    const previous = device({ ports: [{ port: 445, firstSeen: T0, lastSeen: T0, misses: 0 }] });
    const scan = new Map([
        [445, 'unknown'],
        [80, 'unknown'],
    ]);

    const result = evaluatePortScan({
        previous,
        deviceKey: previous.deviceKey,
        deviceName: previous.deviceName,
        address: previous.address,
        scan,
        now: T0 + HOUR,
        ownerStillMatches: true,
    });

    assert.equal(result.next.lastResult, 'unreachable');
    assert.deepEqual(result.next.ports, previous.ports);
    assert.equal(result.findings.length, 0);
});

test('a stored port is removed only after two reachable misses', () => {
    const previous = device({ ports: [{ port: 445, firstSeen: T0, lastSeen: T0, misses: 0 }] });
    const closed = new Map([
        [445, 'closed'],
        [80, 'closed'],
    ]);

    const first = evaluatePortScan({
        previous,
        deviceKey: previous.deviceKey,
        deviceName: previous.deviceName,
        address: previous.address,
        scan: closed,
        now: T0 + HOUR,
        ownerStillMatches: true,
    });
    assert.deepEqual(first.next.ports.map(entry => entry.port), [445]);
    assert.equal(first.next.ports[0].misses, 1);

    const second = evaluatePortScan({
        previous: first.next,
        deviceKey: previous.deviceKey,
        deviceName: previous.deviceName,
        address: previous.address,
        scan: closed,
        now: T0 + 2 * HOUR,
        ownerStillMatches: true,
    });
    assert.deepEqual(second.next.ports, []);
});

test('a changed owner drops the result', () => {
    const previous = device({ ports: [{ port: 445, firstSeen: T0, lastSeen: T0, misses: 0 }] });
    const result = evaluatePortScan({
        previous,
        deviceKey: previous.deviceKey,
        deviceName: previous.deviceName,
        address: previous.address,
        scan: new Map([[445, 'open'], [3389, 'open']]),
        confirmedOpen: new Set([3389]),
        now: T0 + HOUR,
        ownerStillMatches: false,
    });

    assert.equal(result.findings.length, 0);
    assert.deepEqual(result.next.ports, previous.ports);
});

test('the queue processes all owned devices with four workers', async () => {
    const targets = Array.from({ length: 8 }, (_, index) => ({
        deviceKey: `mac:${index}`,
        deviceName: `device-${index}`,
        address: `192.168.1.${20 + index}`,
    }));
    let active = 0;
    let max = 0;
    let calls = 0;

    const result = await runPortScanDevices({
        previous: {},
        targets,
        ports: [80],
        deadline: 1000,
        workers: 4,
        now: () => 0,
        delay: async () => undefined,
        loadOwner: async address => {
            const index = Number(address.split('.').pop()) - 20;
            return `mac:${index}`;
        },
        scanDevice: async () => {
            calls++;
            active++;
            max = Math.max(max, active);
            await new Promise(resolve => setTimeout(resolve, 5));
            active--;
            return new Map();
        },
    });

    assert.equal(calls, 8);
    assert.equal(max, 4);
    assert.equal(Object.keys(result.devices).length, 8);
    assert.equal(result.timedOut, false);
});

test('after the deadline no further device probe starts', async () => {
    const targets = Array.from({ length: 8 }, (_, index) => ({
        deviceKey: `mac:${index}`,
        deviceName: `device-${index}`,
        address: `192.168.1.${20 + index}`,
    }));
    let now = 0;
    let calls = 0;

    const result = await runPortScanDevices({
        previous: {},
        targets,
        ports: [80],
        deadline: 10,
        workers: 4,
        now: () => now,
        delay: async () => undefined,
        loadOwner: async address => {
            const index = Number(address.split('.').pop()) - 20;
            return `mac:${index}`;
        },
        scanDevice: async () => {
            calls++;
            now += 4;
            return new Map();
        },
    });

    assert.ok(calls <= 4);
    assert.ok(calls > 0);
    assert.equal(result.timedOut, true);
});

test('the confirmation pass does not start after the deadline', async () => {
    const previous = {
        'mac:0': device({ ports: [] }),
    };
    let now = 0;
    let calls = 0;

    const result = await runPortScanDevices({
        previous,
        targets: [{ deviceKey: 'mac:0', deviceName: 'device', address: '192.168.1.20' }],
        ports: [443],
        deadline: 100,
        workers: 1,
        now: () => now,
        delay: async () => {
            now = 200;
        },
        loadOwner: async () => 'mac:0',
        scanDevice: async () => {
            calls++;
            return new Map([[443, 'open']]);
        },
    });

    assert.equal(calls, 1);
    assert.equal(result.findings.length, 0);
    assert.equal(result.timedOut, true);
});

test('the owner is checked directly before each device', async () => {
    let calls = 0;
    let ownerChecks = 0;

    const result = await runPortScanDevices({
        previous: {},
        targets: [
            { deviceKey: 'mac:0', deviceName: 'one', address: '192.168.1.20' },
            { deviceKey: 'mac:1', deviceName: 'two', address: '192.168.1.21' },
        ],
        ports: [80],
        deadline: 1000,
        workers: 1,
        now: () => 0,
        delay: async () => undefined,
        loadOwner: async address => {
            ownerChecks++;
            return address === '192.168.1.20' ? 'mac:0' : 'mac:other';
        },
        scanDevice: async () => {
            calls++;
            return new Map();
        },
    });

    assert.equal(calls, 1);
    assert.ok(ownerChecks >= 2);
    assert.deepEqual(Object.keys(result.devices), ['mac:0']);
});

test('pruning removes devices that left the inventory or are excluded', () => {
    const one = record('mac:000000000001', '192.168.1.20');
    const two = record('mac:000000000002', '192.168.1.21');
    const kept = pruneDeviceStates({
        devices: {
            'mac:000000000001': device({ deviceKey: 'mac:000000000001' }),
            'mac:000000000002': device({ deviceKey: 'mac:000000000002' }),
            'mac:999999999999': device({ deviceKey: 'mac:999999999999' }),
        },
        inventory: inventory([one, two]),
        excludedKeys: ['mac:000000000002'],
    });
    assert.deepEqual(Object.keys(kept), ['mac:000000000001']);
});
