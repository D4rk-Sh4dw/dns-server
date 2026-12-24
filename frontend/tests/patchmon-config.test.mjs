import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
    getDefaultPatchmonConfig,
    isPrivateIpv4Address,
    isValidCaPem,
    isValidPatchmonUrl,
    loadPatchmonConfig,
    mergePatchmonConfig,
    normalizePatchmonUrl,
    savePatchmonConfig,
    toPublicPatchmonConfig,
} from '../lib/patchmon-config.ts';
import { createCertificate } from './wazuh-utils.mjs';

function stored(overrides = {}) {
    return {
        ...getDefaultPatchmonConfig(),
        url: 'https://192.168.1.20:8443',
        apiKey: 'key-1',
        apiSecret: 'api-secret',
        username: 'dashboard',
        password: 'user-secret',
        ...overrides,
    };
}

function mergeOk(base, input) {
    const result = mergePatchmonConfig(base, input);
    assert.ok(!('error' in result), `unexpected error: ${result.error}`);
    return result.config;
}

async function tempFile() {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'patchmon-config-'));
    return path.join(dir, 'patchmon.json');
}

test('the default config is empty and the public view has no secrets', () => {
    const config = getDefaultPatchmonConfig();
    assert.deepEqual(config, {
        url: '',
        apiKey: '',
        apiSecret: '',
        username: '',
        password: '',
        caPem: '',
        skipTlsVerify: false,
    });
    assert.deepEqual(toPublicPatchmonConfig(null), {
        url: '',
        apiKey: '',
        hasApiSecret: false,
        username: '',
        hasPassword: false,
        hasCa: false,
        skipTlsVerify: false,
    });
    const view = toPublicPatchmonConfig(stored());
    assert.equal(view.hasApiSecret, true);
    assert.equal(view.hasPassword, true);
    const json = JSON.stringify(view);
    assert.ok(!json.includes('api-secret'));
    assert.ok(!json.includes('user-secret'));
});

test('an absent or empty secret keeps the stored one', () => {
    const base = stored();
    assert.equal(mergeOk(base, {}).apiSecret, 'api-secret');
    assert.equal(mergeOk(base, {}).password, 'user-secret');
    assert.equal(mergeOk(base, { apiSecret: '', password: '  ' }).apiSecret, 'api-secret');
    assert.equal(mergeOk(base, { apiSecret: '', password: '  ' }).password, 'user-secret');
});

test('null deletes and a string replaces a secret', () => {
    const deleted = mergeOk(stored(), { apiSecret: null, password: null });
    assert.equal(deleted.apiSecret, '');
    assert.equal(deleted.password, '');
    const replaced = mergeOk(stored(), { apiSecret: 'new-api', password: 'new-user' });
    assert.equal(replaced.apiSecret, 'new-api');
    assert.equal(replaced.password, 'new-user');
});

test('an origin change drops the kept apiSecret and password', () => {
    const moved = mergeOk(stored(), { url: 'https://192.168.1.21:8443' });
    assert.equal(moved.apiSecret, '');
    assert.equal(moved.password, '');
    const withNew = mergeOk(stored(), {
        url: 'https://192.168.1.21:8443',
        apiSecret: 'fresh-api',
        password: 'fresh-user',
    });
    assert.equal(withNew.apiSecret, 'fresh-api');
    assert.equal(withNew.password, 'fresh-user');
    // Same origin, trailing slash only: secrets stay.
    assert.equal(mergeOk(stored(), { url: 'https://192.168.1.20:8443/' }).apiSecret, 'api-secret');
});

test('changing username without a new password drops the kept password', () => {
    const renamed = mergeOk(stored(), { username: 'other' });
    assert.equal(renamed.password, '');
    assert.equal(renamed.apiSecret, 'api-secret');
    assert.equal(mergeOk(stored(), { username: 'other', password: 'fresh' }).password, 'fresh');
    assert.equal(mergeOk(stored(), { username: 'dashboard' }).password, 'user-secret');
});

test('changing apiKey without a new apiSecret drops the kept apiSecret', () => {
    const rotated = mergeOk(stored(), { apiKey: 'key-2' });
    assert.equal(rotated.apiSecret, '');
    assert.equal(rotated.password, 'user-secret');
    assert.equal(mergeOk(stored(), { apiKey: 'key-2', apiSecret: 'fresh' }).apiSecret, 'fresh');
    assert.equal(mergeOk(stored(), { apiKey: 'key-1' }).apiSecret, 'api-secret');
});

test('url rules: https anywhere, http only for a literal private IPv4', () => {
    assert.equal(isValidPatchmonUrl('https://patchmon.example.com'), true);
    assert.equal(isValidPatchmonUrl('https://192.168.1.20:8443'), true);
    assert.equal(isValidPatchmonUrl('http://192.168.1.20:8443'), true);
    assert.equal(isValidPatchmonUrl('http://10.0.0.5'), true);
    assert.equal(isValidPatchmonUrl('http://172.16.0.5'), true);
    assert.equal(isValidPatchmonUrl('http://172.31.255.1'), true);
    assert.equal(isValidPatchmonUrl('http://127.0.0.1:8443'), true);

    for (const url of [
        '',
        'not a url',
        'http://8.8.8.8',
        'http://172.32.0.1',
        'http://patchmon.example.com',
        'http://[::1]',
        'https://user:secret@192.168.1.20',
        'https://192.168.1.20/?x=1',
        'https://192.168.1.20/#frag',
        'ftp://192.168.1.20',
    ]) {
        assert.equal(isValidPatchmonUrl(url), false, url);
        assert.deepEqual(mergePatchmonConfig(stored(), { url }), { error: 'invalid_url' });
    }
    assert.equal(isPrivateIpv4Address('172.15.0.1'), false);
    assert.equal(isPrivateIpv4Address('256.1.1.1'), false);
});

test('trailing slashes and a trailing /api/v1 are removed', () => {
    assert.equal(normalizePatchmonUrl('https://h/api/v1/'), 'https://h');
    assert.equal(normalizePatchmonUrl('https://h/api/v1'), 'https://h');
    assert.equal(normalizePatchmonUrl('https://h///'), 'https://h');
    assert.equal(normalizePatchmonUrl('https://h/sub/api/v1'), 'https://h/sub');
    assert.equal(mergeOk(stored(), { url: 'https://192.168.1.20:8443/api/v1/' }).url, 'https://192.168.1.20:8443');
});

test('apiKey is required, username may stay empty, CA is validated', async () => {
    assert.deepEqual(mergePatchmonConfig(stored(), { apiKey: '' }), { error: 'invalid_api_key' });
    assert.equal(mergeOk(stored(), { username: '' }).username, '');
    const { cert } = await createCertificate();
    assert.equal(isValidCaPem(cert), true);
    assert.equal(isValidCaPem('garbage'), false);
    assert.equal(mergeOk(stored(), { caPem: cert }).caPem, cert.trim());
    assert.deepEqual(mergePatchmonConfig(stored(), { caPem: 'garbage' }), { error: 'invalid_ca' });
    assert.equal(mergeOk(stored({ caPem: cert }), { caPem: '' }).caPem, cert);
    assert.equal(mergeOk(stored({ caPem: cert }), { caPem: null }).caPem, '');
});

test('save writes 0600 and load reads it back', async () => {
    const filePath = await tempFile();
    const config = stored();
    await savePatchmonConfig(config, filePath);
    assert.equal((await fs.stat(filePath)).mode & 0o777, 0o600);
    assert.deepEqual(await loadPatchmonConfig(filePath), config);
});

test('load treats missing, incomplete or corrupt files as not configured', async () => {
    const filePath = await tempFile();
    assert.equal(await loadPatchmonConfig(filePath), null);
    await fs.writeFile(filePath, JSON.stringify({ url: 'https://192.168.1.20:8443', apiKey: 'k' }));
    assert.equal(await loadPatchmonConfig(filePath), null);
    await fs.writeFile(filePath, '{not json');
    assert.equal(await loadPatchmonConfig(filePath), null);
});

test('load keeps a read-only config without username and password', async () => {
    const filePath = await tempFile();
    await fs.writeFile(
        filePath,
        JSON.stringify({
            url: 'https://192.168.1.20:8443',
            apiKey: 'key-1',
            apiSecret: 'api-secret',
            username: '',
            password: '',
            caPem: '',
            skipTlsVerify: false,
        })
    );
    const config = await loadPatchmonConfig(filePath);
    assert.ok(config);
    assert.equal(config.username, '');
    assert.equal(config.password, '');
});
