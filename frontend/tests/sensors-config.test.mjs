import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
    getDefaultSensorsConfig,
    loadSensorsConfig,
    mergeSensorsConfig,
    parseIpv4Range,
    saveSensorsConfig,
} from '../lib/sensors-config.ts';

async function tempDir() {
    return fs.mkdtemp(path.join(os.tmpdir(), 'sensors-config-'));
}

function merge(input, stored = getDefaultSensorsConfig()) {
    const result = mergeSensorsConfig(stored, input);
    assert.ok(!('error' in result), JSON.stringify(result));
    return result.config;
}

test('all sensor parts are off by default', () => {
    const config = getDefaultSensorsConfig();
    assert.equal(config.honeypot.enabled, false);
    assert.deepEqual(config.honeypot.services, []);
    assert.deepEqual(config.honeypot.ignoredSources, []);
    assert.equal(config.syslog.enabled, false);
    assert.deepEqual(config.syslog.allowedSources, []);
    assert.equal(config.uploads.enabled, false);
    assert.equal(config.report.enabled, false);
    assert.equal(config.report.weekday, 1);
    assert.equal(config.report.hour, 8);
});

test('syslog cannot be enabled without an allowlist', () => {
    const result = mergeSensorsConfig(getDefaultSensorsConfig(), {
        syslog: { enabled: true, allowedSources: [] },
    });
    assert.deepEqual(result, { error: 'invalid_allowed_sources' });
});

test('the allowlist rejects the whole internet and prefixes below /8', () => {
    for (const source of ['0.0.0.0/0', '0.0.0.0/8', '10.0.0.0/7', '10.0.0.0/4']) {
        assert.equal(parseIpv4Range(source), null, source);
        const result = mergeSensorsConfig(getDefaultSensorsConfig(), {
            syslog: { enabled: true, allowedSources: [source] },
        });
        assert.deepEqual(result, { error: 'invalid_allowed_sources' }, source);
    }
    assert.ok(parseIpv4Range('10.0.0.0/8'));
    assert.ok(parseIpv4Range('192.168.1.0/24'));
    assert.ok(parseIpv4Range('127.0.0.1'));
    assert.equal(parseIpv4Range('2001:db8::/32'), null);
    assert.equal(parseIpv4Range('999.1.1.1'), null);
});

test('the allowlist accepts valid IPv4 and CIDR networks', () => {
    const config = merge({
        syslog: { enabled: true, allowedSources: ['192.168.1.0/24', '10.0.0.5'] },
    });
    assert.deepEqual(config.syslog.allowedSources, ['192.168.1.0/24', '10.0.0.5']);
});

test('honeypot services are a validated subset', () => {
    const config = merge({ honeypot: { enabled: true, services: ['ssh', 'ftp'] } });
    assert.deepEqual(config.honeypot.services, ['ssh', 'ftp']);

    const unknown = mergeSensorsConfig(getDefaultSensorsConfig(), {
        honeypot: { services: ['smtp'] },
    });
    assert.deepEqual(unknown, { error: 'invalid_services' });
});

test('ignoredSources accepts at most 50 IP addresses', () => {
    const many = Array.from({ length: 51 }, (_, index) => `192.168.1.${index + 1}`);
    const tooMany = mergeSensorsConfig(getDefaultSensorsConfig(), {
        honeypot: { ignoredSources: many },
    });
    assert.deepEqual(tooMany, { error: 'invalid_ignored_sources' });

    const invalid = mergeSensorsConfig(getDefaultSensorsConfig(), {
        honeypot: { ignoredSources: ['not-an-ip'] },
    });
    assert.deepEqual(invalid, { error: 'invalid_ignored_sources' });

    const ok = merge({ honeypot: { ignoredSources: ['192.168.1.5', 'fd00::1'] } });
    assert.deepEqual(ok.honeypot.ignoredSources, ['192.168.1.5', 'fd00::1']);
});

test('report weekday and hour are validated', () => {
    assert.deepEqual(
        mergeSensorsConfig(getDefaultSensorsConfig(), { report: { weekday: 7 } }),
        { error: 'invalid_weekday' }
    );
    assert.deepEqual(
        mergeSensorsConfig(getDefaultSensorsConfig(), { report: { hour: 24 } }),
        { error: 'invalid_hour' }
    );
    const config = merge({ report: { enabled: true, weekday: 0, hour: 0 } });
    assert.equal(config.report.weekday, 0);
    assert.equal(config.report.hour, 0);
});

test('a missing config file uses the defaults', async () => {
    const dir = await tempDir();
    const file = path.join(dir, 'missing.json');
    assert.deepEqual(await loadSensorsConfig(file), getDefaultSensorsConfig());
});

test('a corrupt config file falls back to defaults and is not overwritten', async () => {
    const dir = await tempDir();
    const file = path.join(dir, 'sensors-config.json');
    await fs.writeFile(file, '{not json', 'utf-8');
    const loaded = await loadSensorsConfig(file);
    assert.deepEqual(loaded, getDefaultSensorsConfig());
    assert.equal(await fs.readFile(file, 'utf-8'), '{not json');
});

test('saving writes the config with mode 0600 through a temp file', async () => {
    const dir = await tempDir();
    const file = path.join(dir, 'nested', 'sensors-config.json');
    const config = getDefaultSensorsConfig();
    config.honeypot.enabled = true;
    config.honeypot.services = ['ssh'];
    await saveSensorsConfig(config, file);
    const mode = (await fs.stat(file)).mode & 0o777;
    assert.equal(mode, 0o600);
    assert.deepEqual(await loadSensorsConfig(file), config);
    const files = await fs.readdir(path.dirname(file));
    assert.deepEqual(files, ['sensors-config.json']);
});
