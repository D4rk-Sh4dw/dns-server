import test from 'node:test';
import assert from 'node:assert/strict';

import { deviceIncidentCounts, incidentCounts } from '../lib/device-views.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');
const KEY = 'mac:aabbccddeeff';
const OTHER = 'mac:001122334455';
const ADDRESS = '192.168.1.50';

function incident(overrides = {}) {
    return {
        id: 'incident-1',
        type: 'malware',
        severity: 'high',
        deviceKey: KEY,
        deviceName: 'laptop',
        ip: ADDRESS,
        subject: 'evil.example',
        details: {},
        count: 1,
        firstSeen: T0,
        lastSeen: T0,
        status: 'open',
        notifiedAt: null,
        ...overrides,
    };
}

function device(key, addresses) {
    return {
        key,
        customName: '',
        observedName: 'device',
        ips: addresses.map(address => ({ address, lastSeen: T0 })),
        vendor: '',
        randomMac: false,
        type: null,
        owner: '',
        notes: '',
        approval: 'new',
        baseline: true,
        firstSeen: T0,
        lastSeen: T0,
        sources: ['arp'],
    };
}

function zero() {
    return { high: 0, medium: 0, low: 0 };
}

test('17: open incidents are counted by severity and status', () => {
    const counts = incidentCounts([
        incident({ id: '1', severity: 'high' }),
        incident({ id: '2', severity: 'medium' }),
        incident({ id: '3', severity: 'medium' }),
        incident({ id: '4', severity: 'low', status: 'acknowledged' }),
    ]);

    assert.deepEqual(counts.get(KEY), { high: 1, medium: 2, low: 0 });
});

test('17: a MAC incident always counts for its own device', () => {
    const counts = incidentCounts([incident({ severity: 'medium' })]);
    const view = deviceIncidentCounts(device(KEY, [ADDRESS]), counts, () => null);

    assert.deepEqual(view, { high: 0, medium: 1, low: 0 });
});

test('17: an ip: incident counts only for the current owner', () => {
    const counts = incidentCounts([
        incident({ id: 'ip', deviceKey: `ip:${ADDRESS}`, severity: 'high' }),
    ]);
    const records = [device(KEY, [ADDRESS]), device(OTHER, [ADDRESS])];

    const owned = deviceIncidentCounts(records[0], counts, address =>
        address === ADDRESS ? KEY : null
    );
    assert.deepEqual(owned, { high: 1, medium: 0, low: 0 });

    const notOwned = deviceIncidentCounts(records[1], counts, address =>
        address === ADDRESS ? KEY : null
    );
    assert.deepEqual(notOwned, zero());
});

test('17: an ambiguous address (no owner) is attributed to nobody', () => {
    const counts = incidentCounts([
        incident({ id: 'ip', deviceKey: `ip:${ADDRESS}`, severity: 'high' }),
    ]);

    assert.deepEqual(
        deviceIncidentCounts(device(KEY, [ADDRESS]), counts, () => null),
        zero()
    );
    assert.deepEqual(
        deviceIncidentCounts(device(`ip:${ADDRESS}`, [ADDRESS]), counts, () => null),
        zero()
    );
});
