import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
    getDefaultWazuhConfig,
    isValidAgentAddress,
    isValidCaPem,
    loadWazuhConfig,
    mergeWazuhConfig,
    saveWazuhConfig,
    toPublicWazuhConfig,
} from '../lib/wazuh-config.ts';
import { createCertificate } from './wazuh-utils.mjs';

function stored(overrides = {}) {
    return {
        ...getDefaultWazuhConfig(),
        apiUrl: 'https://192.168.1.30:55000',
        apiUser: 'wazuh',
        apiPassword: 'manager-secret',
        indexerUrl: 'https://192.168.1.30:9200',
        indexerUser: 'admin',
        indexerPassword: 'indexer-secret',
        agentAddress: '192.168.1.30',
        ...overrides,
    };
}

function mergeOk(base, input) {
    const result = mergeWazuhConfig(base, input);
    assert.ok(!('error' in result), `unexpected error: ${result.error}`);
    return result.config;
}

async function tempFile() {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wazuh-config-'));
    return path.join(dir, 'wazuh.json');
}

test('the default config is empty and the public view has no secrets', () => {
    const config = getDefaultWazuhConfig();
    assert.equal(config.apiUrl, '');
    assert.equal(config.indexerUrl, '');
    assert.equal(config.skipTlsVerify, false);
    assert.equal(config.agentAddress, '');

    assert.deepEqual(toPublicWazuhConfig(null), {
        apiUrl: '',
        apiUser: '',
        hasApiPassword: false,
        indexerUrl: '',
        indexerUser: '',
        hasIndexerPassword: false,
        hasCa: false,
        skipTlsVerify: false,
        agentAddress: '',
        dashboardUrl: '',
    });
});

test('the public view contains flags instead of passwords and the CA', async () => {
    const { cert } = await createCertificate();
    const view = toPublicWazuhConfig(stored({ caPem: cert }));

    assert.equal(view.hasApiPassword, true);
    assert.equal(view.hasIndexerPassword, true);
    assert.equal(view.hasCa, true);

    const json = JSON.stringify(view);
    for (const secret of ['manager-secret', 'indexer-secret', 'BEGIN CERTIFICATE']) {
        assert.ok(!json.includes(secret), `public view leaked ${secret}`);
    }
});

test('an absent or empty secret keeps the stored one', () => {
    const base = stored();

    const omitted = mergeOk(base, {});
    assert.equal(omitted.apiPassword, 'manager-secret');
    assert.equal(omitted.indexerPassword, 'indexer-secret');

    const blank = mergeOk(base, { apiPassword: '', indexerPassword: '  ' });
    assert.equal(blank.apiPassword, 'manager-secret');
    assert.equal(blank.indexerPassword, 'indexer-secret');
});

test('null deletes and a string replaces a secret', () => {
    const deleted = mergeOk(stored(), { apiPassword: null, indexerPassword: null });
    assert.equal(deleted.apiPassword, '');
    assert.equal(deleted.indexerPassword, '');

    const replaced = mergeOk(stored(), {
        apiPassword: 'new-manager',
        indexerPassword: 'new-indexer',
    });
    assert.equal(replaced.apiPassword, 'new-manager');
    assert.equal(replaced.indexerPassword, 'new-indexer');
});

test('an origin change of the manager drops only the manager password', () => {
    const moved = mergeOk(stored(), { apiUrl: 'https://192.168.1.31:55000' });

    assert.equal(moved.apiUrl, 'https://192.168.1.31:55000');
    assert.equal(moved.apiPassword, '');
    // Same indexer origin: the indexer password stays.
    assert.equal(moved.indexerPassword, 'indexer-secret');
});

test('an origin change of the indexer drops only the indexer password', () => {
    const moved = mergeOk(stored(), { indexerUrl: 'https://192.168.1.32:9200' });

    assert.equal(moved.indexerPassword, '');
    assert.equal(moved.apiPassword, 'manager-secret');
});

test('a new origin with new credentials is accepted', () => {
    const moved = mergeOk(stored(), {
        apiUrl: 'https://192.168.1.31:55000',
        apiPassword: 'other-manager',
    });
    assert.equal(moved.apiPassword, 'other-manager');
});

test('a path change on the same origin keeps the password', () => {
    const moved = mergeOk(stored(), { apiUrl: 'https://192.168.1.30:55000/' });
    assert.equal(moved.apiUrl, 'https://192.168.1.30:55000');
    assert.equal(moved.apiPassword, 'manager-secret');
});

test('only https URLs without credentials are accepted', () => {
    for (const apiUrl of [
        '',
        'not a url',
        'http://192.168.1.30:55000',
        'https://user:secret@192.168.1.30:55000',
        'https://',
    ]) {
        assert.deepEqual(mergeWazuhConfig(stored(), { apiUrl }), {
            error: 'invalid_api_url',
        });
    }

    for (const indexerUrl of ['http://192.168.1.30:9200', 'ftp://x', 'https://u:p@x']) {
        assert.deepEqual(mergeWazuhConfig(stored(), { indexerUrl }), {
            error: 'invalid_indexer_url',
        });
    }
});

test('the indexer can be switched off and then needs no credentials', () => {
    const off = mergeOk(stored(), { indexerUrl: '', indexerPassword: null });
    assert.equal(off.indexerUrl, '');
    assert.equal(off.indexerPassword, '');

    // A URL without a password is stored, but the indexer stays unusable
    // until one is supplied.
    const withoutPassword = mergeOk(stored({ indexerPassword: '' }), {
        indexerUrl: 'https://192.168.1.30:9200',
    });
    assert.equal(withoutPassword.indexerUrl, 'https://192.168.1.30:9200');
    assert.equal(withoutPassword.indexerPassword, '');
});

test('the agent address is strictly an IP or a host name', () => {
    for (const value of [
        '192.168.1.30',
        'fd00::30',
        '[fd00::30]',
        'wazuh.example.com',
        'wazuh-manager',
        'a'.repeat(63),
    ]) {
        assert.equal(isValidAgentAddress(value), true, value);
        assert.equal(mergeOk(stored(), { agentAddress: value }).agentAddress, value);
    }

    for (const value of [
        '',
        'https://192.168.1.30',
        '192.168.1.30:55000',
        'host name',
        'host/name',
        'host_name',
        'host?x',
        '-host',
        'a'.repeat(254),
    ]) {
        assert.equal(isValidAgentAddress(value), false, value);
        assert.deepEqual(mergeWazuhConfig(stored(), { agentAddress: value }), {
            error: 'invalid_agent_address',
        });
    }
});

test('the CA must parse and may hold several certificates', async () => {
    const { cert } = await createCertificate();
    assert.equal(isValidCaPem(cert), true);
    assert.equal(isValidCaPem(cert + cert), true);
    assert.equal(mergeOk(stored(), { caPem: cert }).caPem, cert.trim());

    assert.equal(isValidCaPem('not a certificate'), false);
    assert.equal(isValidCaPem(''), false);
    assert.equal(isValidCaPem(`-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----`), false);

    const tooLarge = cert.replace(
        '-----END CERTIFICATE-----',
        `${'A'.repeat(33 * 1024)}\n-----END CERTIFICATE-----`
    );
    assert.equal(isValidCaPem(tooLarge), false);

    assert.deepEqual(mergeWazuhConfig(stored(), { caPem: 'garbage' }), {
        error: 'invalid_ca',
    });
});

test('an empty CA input keeps the stored certificate, null deletes it', async () => {
    const { cert } = await createCertificate();
    const base = stored({ caPem: cert });

    assert.equal(mergeOk(base, { caPem: '' }).caPem, cert);
    assert.equal(mergeOk(base, { caPem: null }).caPem, '');
});

test('save writes 0600 and load reads it back', async () => {
    const filePath = await tempFile();
    const config = stored();

    await saveWazuhConfig(config, filePath);
    const stats = await fs.stat(filePath);
    assert.equal(stats.mode & 0o777, 0o600);

    assert.deepEqual(await loadWazuhConfig(filePath), config);
});

test('load treats a missing, incomplete or corrupt file as not configured', async () => {
    const filePath = await tempFile();
    assert.equal(await loadWazuhConfig(filePath), null);

    await fs.writeFile(filePath, '{"apiUrl":"https://192.168.1.30:55000"}');
    assert.equal(await loadWazuhConfig(filePath), null);

    await fs.writeFile(filePath, '{not json');
    assert.equal(await loadWazuhConfig(filePath), null);
});

test('load drops a broken CA or indexer instead of the connection', async () => {
    const filePath = await tempFile();
    await fs.writeFile(
        filePath,
        JSON.stringify({
            apiUrl: 'https://192.168.1.30:55000',
            apiUser: 'wazuh',
            apiPassword: 'pw',
            indexerUrl: 'http://not-https',
            indexerUser: 'admin',
            indexerPassword: 'pw',
            caPem: 'garbage',
            skipTlsVerify: true,
            agentAddress: '192.168.1.30',
        })
    );

    const config = await loadWazuhConfig(filePath);
    assert.ok(config);
    assert.equal(config.caPem, '');
    assert.equal(config.indexerUrl, '');
    assert.equal(config.indexerPassword, '');
    assert.equal(config.skipTlsVerify, true);
});

test('dashboardUrl is an optional https link, empty stays valid', () => {
    assert.equal(mergeOk(stored(), { dashboardUrl: '' }).dashboardUrl, '');
    assert.equal(
        mergeOk(stored(), { dashboardUrl: 'https://192.168.1.30/' }).dashboardUrl,
        'https://192.168.1.30'
    );
    for (const dashboardUrl of [
        'http://192.168.1.30',
        'https://user:secret@192.168.1.30',
        'https://192.168.1.30/?x=1',
        'https://192.168.1.30/#frag',
    ]) {
        assert.deepEqual(mergeWazuhConfig(stored(), { dashboardUrl }), {
            error: 'invalid_dashboard_url',
        });
    }
    assert.equal(toPublicWazuhConfig(stored({ dashboardUrl: 'https://example.local' })).dashboardUrl, 'https://example.local');
});

test('old config files without dashboardUrl still load', async () => {
    const filePath = await tempFile();
    await fs.writeFile(
        filePath,
        JSON.stringify({
            apiUrl: 'https://192.168.1.30:55000',
            apiUser: 'wazuh',
            apiPassword: 'pw',
            indexerUrl: '',
            indexerUser: '',
            indexerPassword: '',
            caPem: '',
            skipTlsVerify: false,
            agentAddress: '192.168.1.30',
        })
    );
    const config = await loadWazuhConfig(filePath);
    assert.ok(config);
    assert.equal(config.dashboardUrl, '');
});
