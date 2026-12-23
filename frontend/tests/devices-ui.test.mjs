import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

import {
    BLOCK_ERROR_KEYS,
    BLOCK_STATE_KEYS,
    DEVICE_ERROR_KEYS,
    activeDeviceBlocks,
    blockErrorKey,
    blockState,
    blockableIncidentDomain,
    countNewDevices,
    deviceDisplayName,
    deviceErrorKey,
    deviceMac,
    filterDevices,
    formatRemaining,
    incidentSummary,
    isBlockVisible,
    isDomainName,
    isIpAddress,
    isNewDevice,
    sortDevices,
} from '../app/devices/helpers.ts';
import { translations } from '../lib/translations.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

function device(key, overrides = {}) {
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
        baseline: false,
        firstSeen: T0,
        lastSeen: T0,
        sources: [],
        openIncidents: { high: 0, medium: 0, low: 0 },
        blocks: [],
        ...overrides,
    };
}

function block(overrides = {}) {
    return {
        id: 'block-1',
        kind: 'deviceDns',
        target: 'mac:aabbccddeeff',
        label: 'Laptop',
        applied: ['192.168.1.50'],
        alias: '',
        createdAt: T0,
        expiresAt: T0 + HOUR,
        createdBy: 'admin',
        lastError: null,
        ...overrides,
    };
}

function t(key, args = []) {
    let value = translations.en[key] ?? key;
    for (let index = 0; index < args.length; index++) {
        value = value.replace(`{${index}}`, String(args[index]));
    }
    return value;
}

/** Reads a union of string literals from a source file. */
async function unionValues(file, typeName) {
    const source = await fs.readFile(new URL(file, import.meta.url), 'utf8');
    const match = new RegExp(`export type ${typeName} =([\\s\\S]*?);`).exec(source);
    assert.ok(match, `${typeName} not found in ${file}`);
    return [...match[1].matchAll(/'([a-z_]+)'/g)].map(entry => entry[1]);
}

test('sorting puts new non-baseline devices first, then recent activity', () => {
    const devices = [
        device('mac:000000000001', { lastSeen: T0 + 100 * MINUTE }),
        device('mac:000000000002', { lastSeen: T0 + 10 * MINUTE }),
        device('mac:000000000003', {
            lastSeen: T0 + 5 * MINUTE,
            baseline: true,
        }),
        device('mac:000000000004', {
            lastSeen: T0 + 50 * MINUTE,
            approval: 'approved',
        }),
    ];

    assert.deepEqual(
        sortDevices(devices).map(entry => entry.key),
        ['mac:000000000001', 'mac:000000000002', 'mac:000000000004', 'mac:000000000003']
    );
});

test('only new, non-baseline devices count as new', () => {
    const devices = [
        device('mac:000000000001'),
        device('mac:000000000002', { baseline: true }),
        device('mac:000000000003', { approval: 'approved' }),
    ];
    assert.equal(isNewDevice(devices[0]), true);
    assert.equal(isNewDevice(devices[1]), false);
    assert.equal(isNewDevice(devices[2]), false);
    assert.equal(countNewDevices(devices), 1);
});

test('search matches name, IP, MAC, vendor and owner', () => {
    const devices = [
        device('mac:aabbccddeeff', {
            customName: 'Living room TV',
            ips: [{ address: '192.168.1.50', lastSeen: T0 }],
            vendor: 'Acme',
            owner: 'Anna',
        }),
        device('ip:192.168.2.10', {
            observedName: 'printer',
            vendor: 'Other',
            owner: 'Ben',
        }),
    ];

    const search = value =>
        filterDevices(devices, { search: value, approval: 'all', type: 'all' }).map(
            entry => entry.key
        );

    assert.deepEqual(search('living'), ['mac:aabbccddeeff']);
    assert.deepEqual(search('192.168.2.10'), ['ip:192.168.2.10']);
    assert.deepEqual(search('aa:bb:cc:dd:ee:ff'), ['mac:aabbccddeeff']);
    assert.deepEqual(search('acme'), ['mac:aabbccddeeff']);
    assert.deepEqual(search('ben'), ['ip:192.168.2.10']);
});

test('approval and type filters combine', () => {
    const devices = [
        device('a', { approval: 'new', type: 'phone' }),
        device('b', { approval: 'approved', type: 'phone' }),
        device('c', { approval: 'approved', type: 'printer' }),
    ];

    assert.deepEqual(
        filterDevices(devices, { search: '', approval: 'approved', type: 'all' }).map(
            entry => entry.key
        ),
        ['b', 'c']
    );
    assert.deepEqual(
        filterDevices(devices, { search: '', approval: 'all', type: 'phone' }).map(
            entry => entry.key
        ),
        ['a', 'b']
    );
    assert.deepEqual(
        filterDevices(devices, { search: '', approval: 'approved', type: 'phone' }).map(
            entry => entry.key
        ),
        ['b']
    );
});

test('display name falls back from custom name to observed name to address', () => {
    assert.equal(
        deviceDisplayName(
            device('mac:aabbccddeeff', {
                customName: 'Desk',
                observedName: 'laptop',
                ips: [{ address: '192.168.1.50', lastSeen: T0 }],
            })
        ),
        'Desk'
    );
    assert.equal(
        deviceDisplayName(
            device('mac:aabbccddeeff', {
                observedName: 'laptop',
                ips: [{ address: '192.168.1.50', lastSeen: T0 }],
            })
        ),
        'laptop'
    );
    assert.equal(
        deviceDisplayName(
            device('mac:aabbccddeeff', {
                ips: [{ address: '192.168.1.50', lastSeen: T0 }],
            })
        ),
        '192.168.1.50'
    );
    assert.equal(deviceMac('mac:aabbccddeeff'), 'AA:BB:CC:DD:EE:FF');
    assert.equal(deviceMac('ip:192.168.1.50'), null);
});

test('block state covers applying, failed removal, waiting and expiry', () => {
    const now = T0 + MINUTE;
    assert.equal(blockState(block(), now), 'active');
    assert.equal(blockState(block({ lastError: 'pending' }), now), 'applying');
    assert.equal(blockState(block({ lastError: 'apply_failed' }), now), 'applying');
    assert.equal(blockState(block({ lastError: 'remove_failed' }), now), 'remove_failed');
    assert.equal(blockState(block({ applied: [] }), now), 'awaiting_address');
    assert.equal(blockState(block({ expiresAt: T0 }), now), 'expired');
    assert.equal(
        blockState(block({ kind: 'domain', applied: [] }), now),
        'active'
    );

    assert.equal(isBlockVisible(block(), now), true);
    assert.equal(isBlockVisible(block({ expiresAt: T0 }), now), false);
    assert.equal(
        isBlockVisible(block({ expiresAt: T0, lastError: 'remove_failed' }), now),
        true
    );
});

test('remaining time is rounded up and never negative', () => {
    assert.equal(formatRemaining(null, T0, t), translations.en['blocks.remaining_forever']);
    assert.equal(
        formatRemaining(T0 + 30 * 1000, T0, t),
        translations.en['blocks.remaining_minutes'].replace('{0}', '1')
    );
    assert.equal(
        formatRemaining(T0 + 90 * MINUTE, T0, t),
        translations.en['blocks.remaining_hours'].replace('{0}', '2')
    );
    assert.equal(
        formatRemaining(T0 + 50 * HOUR, T0, t),
        translations.en['blocks.remaining_days'].replace('{0}', '3')
    );
    assert.equal(formatRemaining(T0 - MINUTE, T0, t), translations.en['blocks.state_expired']);
});

test('only visible device blocks of one device are listed', () => {
    const now = T0 + MINUTE;
    const blocks = [
        block({ id: 'dns' }),
        block({ id: 'old', expiresAt: T0 }),
        block({ id: 'other-target', target: 'mac:001122334455' }),
        block({ id: 'domain', kind: 'domain', target: 'mac:aabbccddeeff' }),
        block({ id: 'internet', kind: 'deviceInternet' }),
    ];

    assert.deepEqual(
        activeDeviceBlocks(blocks, 'mac:aabbccddeeff', now).map(entry => entry.id),
        ['dns', 'internet']
    );
});

test('every API error code has a key and a translation in both languages', async () => {
    const blockCodes = await unionValues('../lib/response-actions.ts', 'BlockErrorCode');
    assert.ok(blockCodes.length >= 12);

    for (const code of blockCodes) {
        assert.ok(BLOCK_ERROR_KEYS[code], `missing key for ${code}`);
        const key = blockErrorKey(code);
        assert.equal(typeof translations.en[key], 'string', `missing en translation for ${code}`);
        assert.equal(typeof translations.de[key], 'string', `missing de translation for ${code}`);
    }

    const deviceCodes = await unionValues('../lib/device-inventory.ts', 'DeviceUpdateError');
    for (const code of deviceCodes) {
        assert.ok(DEVICE_ERROR_KEYS[code], `missing key for ${code}`);
        const key = deviceErrorKey(code);
        assert.equal(typeof translations.en[key], 'string', `missing en translation for ${code}`);
        assert.equal(typeof translations.de[key], 'string', `missing de translation for ${code}`);
    }

    // Route-only codes that are not part of BlockErrorCode.
    for (const code of ['block_file_invalid', 'unknown_block']) {
        assert.ok(BLOCK_ERROR_KEYS[code], `missing key for ${code}`);
        const key = blockErrorKey(code);
        assert.equal(typeof translations.en[key], 'string', `missing en translation for ${code}`);
        assert.equal(typeof translations.de[key], 'string', `missing de translation for ${code}`);
    }

    const fallback = blockErrorKey('something_new');
    assert.equal(typeof translations.en[fallback], 'string');
    assert.equal(typeof translations.de[fallback], 'string');
});

test('labels used by the block list exist in both languages', () => {
    for (const kind of ['domain', 'deviceDns', 'deviceInternet']) {
        assert.equal(typeof translations.en[`blocks.kind_${kind}`], 'string');
        assert.equal(typeof translations.de[`blocks.kind_${kind}`], 'string');
    }
    for (const state of Object.keys(BLOCK_STATE_KEYS)) {
        assert.equal(typeof translations.en[BLOCK_STATE_KEYS[state]], 'string');
        assert.equal(typeof translations.de[BLOCK_STATE_KEYS[state]], 'string');
    }
    for (const type of ['computer', 'phone', 'tablet', 'tv', 'iot', 'camera', 'printer', 'server', 'network', 'console', 'other']) {
        assert.equal(typeof translations.en[`devices.type.${type}`], 'string');
    }
    assert.equal(incidentSummary({ high: 0, medium: 0, low: 0 }, t), translations.en['devices.incidents_none']);
    assert.equal(incidentSummary({ high: 1, medium: 2, low: 0 }, t), '3 open');
});

test('a domain block is only offered for real incident domains', () => {
    assert.equal(
        blockableIncidentDomain({ type: 'malware', subject: 'Evil.Example.' }),
        'evil.example'
    );
    assert.equal(
        blockableIncidentDomain({ type: 'dnsDirect', subject: 'example.org' }),
        'example.org'
    );
    assert.equal(
        blockableIncidentDomain({ type: 'dnsDirect', subject: '192.168.1.1' }),
        null
    );
    assert.equal(
        blockableIncidentDomain({ type: 'loginAttack', subject: 'dashboard-login' }),
        null
    );
    assert.equal(
        blockableIncidentDomain({ type: 'ids', subject: 'ET SCAN Potential SSH Scan' }),
        null
    );
    assert.equal(blockableIncidentDomain({ type: 'newDomainBurst', subject: '' }), null);
    assert.equal(
        blockableIncidentDomain({ type: 'quietDeviceNewDomain', subject: 'fd00::1' }),
        null
    );

    assert.equal(isIpAddress('10.0.0.1'), true);
    assert.equal(isIpAddress('fd00::1'), true);
    assert.equal(isIpAddress('example.com'), false);
    assert.equal(isDomainName('example.com'), true);
    assert.equal(isDomainName('192.168.1.1'), false);
    assert.equal(isDomainName('not a domain'), false);
});
