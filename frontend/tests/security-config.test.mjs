import test from 'node:test';
import assert from 'node:assert/strict';

import {
    getDefaultSecurityConfig,
    mergeSecurityConfig,
} from '../lib/security-config.ts';

function stored(overrides = {}) {
    const base = getDefaultSecurityConfig();
    return {
        ...base,
        ...overrides,
        detectors: { ...base.detectors, ...(overrides.detectors ?? {}) },
        ignoredIps: overrides.ignoredIps ?? [...base.ignoredIps],
    };
}

function mergeOk(base, input) {
    const result = mergeSecurityConfig(base, input);
    assert.ok(!('error' in result), `unexpected error: ${result.error}`);
    return result.config;
}

test('defaults match the documented monitor settings', () => {
    const config = getDefaultSecurityConfig();
    assert.equal(config.enabled, true);
    assert.deepEqual(config.detectors, {
        malware: true,
        bypass: true,
        tunneling: true,
        anomaly: true,
        newDomains: true,
        opnsenseIds: true,
        opnsenseFirewall: true,
    });
    assert.equal(config.learningDays, 7);
    assert.equal(config.quietDeviceMaxDomains, 30);
    assert.equal(config.burstThreshold, 40);
    assert.equal(config.retentionDays, 30);
    assert.equal(config.notifyMinSeverity, 'medium');
    assert.deepEqual(config.ignoredIps, []);
});

test('merges detectors and ignores unknown keys', () => {
    const config = mergeOk(stored(), {
        enabled: false,
        detectors: { malware: false, unknown: false },
        learningDays: 14,
        future: 'ignored',
    });

    assert.equal(config.enabled, false);
    assert.equal(config.detectors.malware, false);
    assert.equal(config.detectors.bypass, true);
    assert.equal(config.learningDays, 14);
});

test('accepts every documented range boundary', () => {
    const base = stored();

    assert.equal(mergeOk(base, { learningDays: 1 }).learningDays, 1);
    assert.equal(mergeOk(base, { learningDays: 30 }).learningDays, 30);
    assert.equal(mergeOk(base, { quietDeviceMaxDomains: 5 }).quietDeviceMaxDomains, 5);
    assert.equal(mergeOk(base, { quietDeviceMaxDomains: 200 }).quietDeviceMaxDomains, 200);
    assert.equal(mergeOk(base, { burstThreshold: 10 }).burstThreshold, 10);
    assert.equal(mergeOk(base, { burstThreshold: 500 }).burstThreshold, 500);
    assert.equal(mergeOk(base, { retentionDays: 1 }).retentionDays, 1);
    assert.equal(mergeOk(base, { retentionDays: 365 }).retentionDays, 365);
    assert.equal(mergeOk(base, { notifyMinSeverity: 'low' }).notifyMinSeverity, 'low');
    assert.equal(mergeOk(base, { notifyMinSeverity: 'high' }).notifyMinSeverity, 'high');
});

test('rejects out-of-range and non-integer numbers with the documented codes', () => {
    const base = stored();

    assert.equal(mergeSecurityConfig(base, { learningDays: 0 }).error, 'invalid_learning_days');
    assert.equal(mergeSecurityConfig(base, { learningDays: 31 }).error, 'invalid_learning_days');
    assert.equal(mergeSecurityConfig(base, { learningDays: 1.5 }).error, 'invalid_learning_days');
    assert.equal(mergeSecurityConfig(base, { learningDays: '' }).error, 'invalid_learning_days');
    assert.equal(mergeSecurityConfig(base, { quietDeviceMaxDomains: 4 }).error, 'invalid_quiet_limit');
    assert.equal(mergeSecurityConfig(base, { quietDeviceMaxDomains: 201 }).error, 'invalid_quiet_limit');
    assert.equal(mergeSecurityConfig(base, { burstThreshold: 9 }).error, 'invalid_burst_threshold');
    assert.equal(mergeSecurityConfig(base, { burstThreshold: 501 }).error, 'invalid_burst_threshold');
    assert.equal(mergeSecurityConfig(base, { retentionDays: 0 }).error, 'invalid_retention');
    assert.equal(mergeSecurityConfig(base, { retentionDays: 366 }).error, 'invalid_retention');
    assert.equal(mergeSecurityConfig(base, { notifyMinSeverity: 'critical' }).error, 'invalid_severity');
});

test('trims and deduplicates ignored IP addresses', () => {
    const config = mergeOk(stored(), {
        ignoredIps: [' 192.168.1.1 ', '192.168.1.1', '2001:db8::1', '10.0.0.5'],
    });

    assert.deepEqual(config.ignoredIps, ['192.168.1.1', '2001:db8::1', '10.0.0.5']);
});

test('rejects invalid ignored IP addresses', () => {
    const base = stored();

    assert.equal(mergeSecurityConfig(base, { ignoredIps: ['not-an-ip'] }).error, 'invalid_ip');
    assert.equal(mergeSecurityConfig(base, { ignoredIps: ['192.168.1.1', ''] }).error, 'invalid_ip');
    assert.equal(mergeSecurityConfig(base, { ignoredIps: ['192.168.1.1', 42] }).error, 'invalid_ip');
    assert.equal(mergeSecurityConfig(base, { ignoredIps: '192.168.1.1' }).error, 'invalid_ip');
});

test('caps the ignored IP list at 100 entries', () => {
    const base = stored();
    const hundred = Array.from({ length: 100 }, (_, index) => `10.0.0.${index}`);

    assert.equal(mergeOk(base, { ignoredIps: hundred }).ignoredIps.length, 100);

    const tooMany = [...hundred, '10.0.1.1'];
    assert.equal(mergeSecurityConfig(base, { ignoredIps: tooMany }).error, 'invalid_ip');
});

test('keeps the stored ignored IPs when the input omits them', () => {
    const base = stored({ ignoredIps: ['10.0.0.1'] });
    const config = mergeOk(base, { enabled: false });
    assert.deepEqual(config.ignoredIps, ['10.0.0.1']);
});

test('does not mutate the stored config', () => {
    const base = stored({ ignoredIps: ['10.0.0.1'], detectors: { malware: true } });
    const before = JSON.stringify(base);

    mergeSecurityConfig(base, {
        ignoredIps: ['10.0.0.2'],
        detectors: { malware: false },
        learningDays: 3,
    });

    assert.equal(JSON.stringify(base), before);
});
