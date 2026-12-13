import test from 'node:test';
import assert from 'node:assert/strict';

import { normalizeTechnitiumLease } from '../lib/dhcp-leases.ts';

test('normalizeTechnitiumLease maps the real API fields', () => {
    const lease = normalizeTechnitiumLease({
        scope: 'LAN',
        type: 'Dynamic',
        hardwareAddress: 'AA-BB-CC-DD-EE-01',
        address: '192.168.1.20',
        hostName: 'printer',
        leaseObtained: '2026-01-01T10:00:00Z',
        leaseExpires: '2026-01-02T10:00:00Z',
    });

    assert.deepEqual(lease, {
        scope: 'LAN',
        ipAddress: '192.168.1.20',
        hardwareAddress: 'AA-BB-CC-DD-EE-01',
        hostname: 'printer',
        expiresAt: '2026-01-02T10:00:00Z',
        isReserved: false,
    });
});

test('normalizeTechnitiumLease turns a null hostName into an empty string', () => {
    const lease = normalizeTechnitiumLease({
        scope: 'LAN',
        type: 'Dynamic',
        hardwareAddress: 'AA-BB-CC-DD-EE-02',
        address: '192.168.1.21',
        hostName: null,
        leaseExpires: '2026-01-02T10:00:00Z',
    });

    assert.equal(lease.hostname, '');
});

test('normalizeTechnitiumLease accepts the old spellings too', () => {
    const lease = normalizeTechnitiumLease({
        scope: 'LAN',
        ipAddress: '192.168.1.22',
        hardwareAddress: 'AA-BB-CC-DD-EE-03',
        hostname: 'laptop',
        expiresAt: '2026-01-02T10:00:00Z',
        isReserved: true,
    });

    assert.equal(lease.ipAddress, '192.168.1.22');
    assert.equal(lease.hostname, 'laptop');
    assert.equal(lease.expiresAt, '2026-01-02T10:00:00Z');
    assert.equal(lease.isReserved, true);
});

test('normalizeTechnitiumLease detects reserved leases case-insensitively', () => {
    const reserved = normalizeTechnitiumLease({
        scope: 'LAN',
        type: 'rEsErVeD',
        hardwareAddress: 'AA-BB-CC-DD-EE-04',
        address: '192.168.1.23',
        hostName: 'nas',
        leaseExpires: '2026-01-02T10:00:00Z',
    });

    assert.equal(reserved.isReserved, true);
});

test('normalizeTechnitiumLease tolerates garbage', () => {
    const lease = normalizeTechnitiumLease(null);
    assert.equal(lease.ipAddress, '');
    assert.equal(lease.hostname, '');
    assert.equal(lease.isReserved, false);
    assert.equal(normalizeTechnitiumLease('nope').hardwareAddress, '');
});
