import test from 'node:test';
import assert from 'node:assert/strict';

import {
    certificateLevel,
    collectCertificateTargets,
    devicesForCertificateScan,
    evaluateCertificate,
    failedCertificateState,
    isCertificateUnchecked,
    isRefusedCertificateAddress,
    isValidCertificateHost,
} from '../lib/exposure-certs.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');
const DAY = 24 * 60 * 60 * 1000;

function observed(overrides = {}) {
    return {
        host: 'nas.example.com',
        port: 443,
        subject: 'nas.example.com',
        sans: ['nas.example.com'],
        issuer: 'Example CA',
        validTo: T0 + 30 * DAY,
        selfSigned: false,
        nameMatches: true,
        fingerprint: 'fp-1',
        ...overrides,
    };
}

test('certificate levels are expired high, <=7 days medium, <=warnDays low', () => {
    assert.equal(certificateLevel(T0 - 1, T0, 21), 'high');
    assert.equal(certificateLevel(T0 + 7 * DAY, T0, 21), 'medium');
    assert.equal(certificateLevel(T0 + 8 * DAY, T0, 21), 'low');
    assert.equal(certificateLevel(T0 + 22 * DAY, T0, 21), null);
});

test('the same certificate level is reported only once', () => {
    const first = evaluateCertificate({
        previous: null,
        observed: observed({ validTo: T0 + 5 * DAY }),
        now: T0,
        warnDays: 21,
    });
    assert.equal(first.finding?.type, 'certificateExpiring');
    assert.equal(first.finding?.severity, 'medium');
    assert.equal(first.finding?.deviceKey, 'network');

    const second = evaluateCertificate({
        previous: first.next,
        observed: observed({ validTo: T0 + 5 * DAY }),
        now: T0 + DAY,
        warnDays: 21,
    });
    assert.equal(second.finding, null);
    assert.equal(second.next.reportedLevel, 'medium');

    const expired = evaluateCertificate({
        previous: second.next,
        observed: observed({ validTo: T0 - DAY }),
        now: T0 + 2 * DAY,
        warnDays: 21,
    });
    assert.equal(expired.finding?.severity, 'high');
});

test('a self-signed certificate is shown but never reported', () => {
    const result = evaluateCertificate({
        previous: null,
        observed: observed({ selfSigned: true, validTo: T0 - DAY }),
        now: T0,
        warnDays: 21,
    });
    assert.equal(result.finding, null);
    assert.equal(result.next.selfSigned, true);
});

test('loopback, link-local, unspecified and multicast are refused', () => {
    for (const address of [
        '127.0.0.1',
        '127.10.0.1',
        '169.254.1.1',
        '0.0.0.0',
        '224.0.0.1',
        '::1',
        '::',
        'fe80::1',
        'ff02::1',
    ]) {
        assert.equal(isRefusedCertificateAddress(address), true, address);
    }
    assert.equal(isRefusedCertificateAddress('192.168.1.20'), false);
    assert.equal(isRefusedCertificateAddress('93.184.216.34'), false);
});

test('certificate targets merge configured and scanned TLS ports', () => {
    const targets = collectCertificateTargets({
        configured: [{ host: 'nas.example.com', port: 443 }],
        devices: [
            {
                deviceKey: 'mac:1',
                deviceName: 'PC',
                address: '192.168.1.20',
                baselineAt: T0,
                lastScanAt: T0,
                lastResult: 'ok',
                ports: [
                    { port: 443, firstSeen: T0, lastSeen: T0, misses: 0 },
                    { port: 80, firstSeen: T0, lastSeen: T0, misses: 0 },
                    { port: 8443, firstSeen: T0, lastSeen: T0, misses: 0 },
                ],
            },
        ],
        includeFromPortScan: true,
    });

    assert.deepEqual(targets, [
        { host: 'nas.example.com', port: 443 },
        { host: '192.168.1.20', port: 443 },
        { host: '192.168.1.20', port: 8443 },
    ]);
});

test('invalid hosts are rejected before any socket is opened', () => {
    assert.equal(isValidCertificateHost('example.com'), true);
    assert.equal(isValidCertificateHost('192.168.1.10'), true);
    assert.equal(isValidCertificateHost('https://example.com'), false);
    assert.equal(isValidCertificateHost('example.com/path'), false);
    assert.equal(isValidCertificateHost('user@example.com'), false);
    assert.deepEqual(
        collectCertificateTargets({
            configured: [{ host: 'https://example.com', port: 443 }],
            devices: [],
            includeFromPortScan: false,
        }),
        []
    );
});

test('a target whose first check fails is stored visible but without data', () => {
    const failed = failedCertificateState({
        previous: null,
        host: 'nas.example.com',
        port: 443,
        code: 'handshake_failed',
        now: T0,
    });
    assert.equal(failed.id, 'nas.example.com:443');
    assert.equal(failed.lastError, 'handshake_failed');
    assert.equal(failed.fingerprint, '');
    assert.equal(failed.validTo, 0);
    assert.equal(isCertificateUnchecked(failed), true);
});

test('only current and still owned port-scan devices feed certificate targets', () => {
    const base = {
        deviceKey: 'mac:1',
        deviceName: 'PC',
        address: '192.168.1.20',
        baselineAt: T0,
        lastScanAt: T0,
        lastResult: 'ok',
        ports: [],
    };
    const devices = [
        base,
        { ...base, deviceKey: 'mac:2', address: '192.168.1.21', lastResult: 'unreachable' },
        { ...base, deviceKey: 'mac:3', address: '192.168.1.22', lastScanAt: T0 - 3 * DAY },
        { ...base, deviceKey: 'mac:4', address: '192.168.1.23' },
    ];
    const result = devicesForCertificateScan({
        devices,
        intervalHours: 24,
        now: T0,
        ownerOf: address => (address === '192.168.1.23' ? 'mac:other' : 'mac:1'),
    });
    assert.deepEqual(
        result.map(device => device.deviceKey),
        ['mac:1']
    );
});
