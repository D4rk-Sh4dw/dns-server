import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
    getDefaultExposureConfig,
    isPublicDomain,
    isValidExposureHost,
    loadExposureConfig,
    mergeExposureConfig,
    saveExposureConfig,
} from '../lib/exposure-config.ts';

function stored(overrides = {}) {
    return { ...getDefaultExposureConfig(), ...overrides };
}

function mergeOk(base, input) {
    const result = mergeExposureConfig(base, input);
    assert.ok(!('error' in result), `unexpected error: ${result.error}`);
    return result.config;
}

test('exposure defaults are all off', () => {
    const config = getDefaultExposureConfig();
    assert.deepEqual(config, {
        portScan: { enabled: false, intervalHours: 24, excludedKeys: [] },
        certificates: { enabled: false, targets: [], warnDays: 21 },
        portForwards: { enabled: false },
        danglingDns: { enabled: false },
        transparency: { enabled: false, domains: [] },
    });
});

test('merge accepts the documented values and ignores unknown keys', () => {
    const config = mergeOk(stored(), {
        portScan: { enabled: true, intervalHours: 6, excludedKeys: ['mac:aabbccddeeff'] },
        certificates: {
            enabled: true,
            targets: [{ host: 'nas.example.com', port: 443 }],
            warnDays: 30,
        },
        portForwards: { enabled: true },
        danglingDns: { enabled: true },
        transparency: { enabled: true, domains: ['example.com'] },
        future: 'ignored',
    });

    assert.equal(config.portScan.enabled, true);
    assert.equal(config.portScan.intervalHours, 6);
    assert.deepEqual(config.portScan.excludedKeys, ['mac:aabbccddeeff']);
    assert.deepEqual(config.certificates.targets, [{ host: 'nas.example.com', port: 443 }]);
    assert.equal(config.certificates.warnDays, 30);
    assert.equal(config.portForwards.enabled, true);
    assert.equal(config.danglingDns.enabled, true);
    assert.deepEqual(config.transparency.domains, ['example.com']);
});

test('merge rejects invalid intervals, targets, warn days and domains', () => {
    assert.equal(mergeExposureConfig(stored(), { portScan: { intervalHours: 12 } }).error, 'invalid_interval');
    assert.equal(
        mergeExposureConfig(stored(), { certificates: { targets: [{ host: 'http://x', port: 443 }] } }).error,
        'invalid_targets'
    );
    assert.equal(
        mergeExposureConfig(stored(), { certificates: { targets: [{ host: 'x.example', port: 0 }] } }).error,
        'invalid_targets'
    );
    assert.equal(mergeExposureConfig(stored(), { certificates: { warnDays: 0 } }).error, 'invalid_warn_days');
    assert.equal(mergeExposureConfig(stored(), { certificates: { warnDays: 91 } }).error, 'invalid_warn_days');
    assert.equal(
        mergeExposureConfig(stored(), { transparency: { domains: ['not a domain'] } }).error,
        'invalid_domains'
    );
    assert.equal(
        mergeExposureConfig(stored(), { transparency: { domains: ['localhost'] } }).error,
        'invalid_domains'
    );
});

test('target and domain limits are enforced', () => {
    const targets = Array.from({ length: 51 }, (_, index) => ({
        host: `host${index}.example.com`,
        port: 443,
    }));
    assert.equal(
        mergeExposureConfig(stored(), { certificates: { targets } }).error,
        'invalid_targets'
    );

    const domains = Array.from({ length: 11 }, (_, index) => `d${index}.example.com`);
    assert.equal(
        mergeExposureConfig(stored(), { transparency: { domains } }).error,
        'invalid_domains'
    );
});

test('host and domain validators reject schemes, paths and local names', () => {
    assert.equal(isValidExposureHost('nas.example.com'), true);
    assert.equal(isValidExposureHost('192.168.1.10'), true);
    assert.equal(isValidExposureHost('fd00::1'), true);
    assert.equal(isValidExposureHost('http://nas.example.com'), false);
    assert.equal(isValidExposureHost('nas.example.com/path'), false);
    assert.equal(isValidExposureHost('nas.example.com:443'), false);

    assert.equal(isPublicDomain('example.com'), true);
    assert.equal(isPublicDomain('sub.example.com'), false);
    assert.equal(isPublicDomain('printer.local'), false);
    assert.equal(isPublicDomain('192.168.1.1'), false);
    assert.equal(isPublicDomain('localhost'), false);
});

test('a missing config file loads as defaults and saving writes 0600', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'exposure-config-'));
    const filePath = path.join(dir, 'exposure-config.json');

    assert.deepEqual(await loadExposureConfig(filePath), getDefaultExposureConfig());

    await saveExposureConfig(
        mergeOk(stored(), { portScan: { enabled: true } }),
        filePath
    );
    assert.equal((await fs.stat(filePath)).mode & 0o777, 0o600);
    assert.equal((await loadExposureConfig(filePath)).portScan.enabled, true);
});
