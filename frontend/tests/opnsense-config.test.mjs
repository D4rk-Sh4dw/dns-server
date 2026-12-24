import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
    getDefaultOpnsenseConfig,
    loadOpnsenseConfig,
    mergeOpnsenseConfig,
    saveOpnsenseConfig,
    toPublicOpnsenseConfig,
} from '../lib/opnsense-config.ts';

function stored(overrides = {}) {
    return {
        ...getDefaultOpnsenseConfig(),
        url: 'https://192.168.1.1',
        key: 'opn-key',
        secret: 'opn-secret',
        ...overrides,
    };
}

function mergeOk(base, input) {
    const result = mergeOpnsenseConfig(base, input);
    assert.ok(!('error' in result), `unexpected error: ${result.error}`);
    return result.config;
}

async function tempFile() {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'opnsense-config-'));
    return path.join(dir, 'opnsense.json');
}

test('the default config is empty and the public view never carries secrets', () => {
    const config = getDefaultOpnsenseConfig();
    assert.equal(config.url, '');
    assert.equal(config.backend, 'kea');
    assert.equal(config.skip_ssl_verify, false);
    assert.equal(config.blockAlias, '');
    assert.equal(config.attackerAlias, '');

    assert.deepEqual(toPublicOpnsenseConfig(null), {
        url: '',
        backend: 'kea',
        skip_ssl_verify: false,
        blockAlias: '',
        attackerAlias: '',
        hasKey: false,
        hasSecret: false,
    });
});

test('the public view has flags instead of the key and secret', () => {
    const view = toPublicOpnsenseConfig(
        stored({ skip_ssl_verify: true, blockAlias: 'DASHBOARD_BLOCKED' })
    );

    assert.deepEqual(Object.keys(view).sort(), [
        'attackerAlias',
        'backend',
        'blockAlias',
        'hasKey',
        'hasSecret',
        'skip_ssl_verify',
        'url',
    ]);
    assert.equal(view.hasKey, true);
    assert.equal(view.hasSecret, true);
    assert.equal(view.blockAlias, 'DASHBOARD_BLOCKED');

    const text = JSON.stringify(view);
    assert.ok(!text.includes('opn-key'));
    assert.ok(!text.includes('opn-secret'));
});

test('an absent or empty secret keeps the stored one', () => {
    const base = stored();

    const omitted = mergeOk(base, { url: 'https://192.168.1.1', backend: 'kea' });
    assert.equal(omitted.key, 'opn-key');
    assert.equal(omitted.secret, 'opn-secret');

    const blank = mergeOk(base, { url: 'https://192.168.1.1', key: '', secret: '  ' });
    assert.equal(blank.key, 'opn-key');
    assert.equal(blank.secret, 'opn-secret');
});

test('null deletes and a string replaces a secret', () => {
    const base = stored();

    const deleted = mergeOk(base, { key: null, secret: null });
    assert.equal(deleted.key, '');
    assert.equal(deleted.secret, '');

    const replaced = mergeOk(base, { key: 'new-key', secret: 'new-secret' });
    assert.equal(replaced.key, 'new-key');
    assert.equal(replaced.secret, 'new-secret');
});

test('an origin change drops the stored credentials', () => {
    const base = stored();

    const moved = mergeOk(base, { url: 'https://192.168.1.2' });
    assert.equal(moved.url, 'https://192.168.1.2');
    assert.equal(moved.key, '');
    assert.equal(moved.secret, '');
});

test('a blank secret plus a foreign URL is refused', () => {
    const result = mergeOk(stored(), {
        url: 'https://attacker.example.com',
        secret: '',
    });

    assert.equal(result.key, '');
    assert.equal(result.secret, '');
});

test('a new origin with new credentials is accepted', () => {
    const result = mergeOk(stored(), {
        url: 'https://192.168.1.2',
        key: 'other-key',
        secret: 'other-secret',
    });

    assert.equal(result.url, 'https://192.168.1.2');
    assert.equal(result.key, 'other-key');
    assert.equal(result.secret, 'other-secret');
});

test('a path change on the same origin keeps the credentials', () => {
    const result = mergeOk(stored(), { url: 'https://192.168.1.1/' });

    assert.equal(result.url, 'https://192.168.1.1');
    assert.equal(result.key, 'opn-key');
    assert.equal(result.secret, 'opn-secret');
});

test('the URL must be http(s) without credentials', () => {
    for (const url of [
        '',
        'not a url',
        'ftp://192.168.1.1',
        'https://user:secret@192.168.1.1',
        'https://',
    ]) {
        const result = mergeOpnsenseConfig(stored(), { url });
        assert.deepEqual(result, { error: 'invalid_url' }, `expected invalid_url for ${url}`);
    }
});

test('the backend must be kea or dnsmasq', () => {
    assert.deepEqual(mergeOpnsenseConfig(stored(), { backend: 'bind' }), {
        error: 'invalid_backend',
    });
    assert.equal(mergeOk(stored(), { backend: 'dnsmasq' }).backend, 'dnsmasq');
    assert.equal(mergeOk(stored(), { backend: undefined }).backend, 'kea');
});

test('the block alias is optional and strictly validated', () => {
    assert.equal(mergeOk(stored({ blockAlias: 'OLD' }), { blockAlias: '' }).blockAlias, '');
    assert.equal(
        mergeOk(stored(), { blockAlias: 'DashBoard_2' }).blockAlias,
        'DashBoard_2'
    );
    assert.equal(
        mergeOk(stored(), { blockAlias: 'a'.repeat(32) }).blockAlias,
        'a'.repeat(32)
    );
    assert.deepEqual(mergeOk(stored({ blockAlias: 'KEEP' }), {}).blockAlias, 'KEEP');

    for (const alias of ['1ALIAS', 'has space', 'a-b', 'a'.repeat(33), '_X']) {
        assert.deepEqual(
            mergeOpnsenseConfig(stored(), { blockAlias: alias }),
            { error: 'invalid_alias' },
            `expected invalid_alias for ${alias}`
        );
    }
});

test('the attacker alias is validated like the block alias and must differ', () => {
    assert.equal(mergeOk(stored(), { attackerAlias: 'Attacker_1' }).attackerAlias, 'Attacker_1');
    assert.equal(
        mergeOk(stored({ attackerAlias: 'KEEP' }), {}).attackerAlias,
        'KEEP'
    );
    assert.equal(mergeOk(stored({ attackerAlias: 'KEEP' }), { attackerAlias: '' }).attackerAlias, '');
    assert.deepEqual(mergeOpnsenseConfig(stored(), { attackerAlias: 'bad alias' }), {
        error: 'invalid_alias',
    });
    assert.deepEqual(
        mergeOpnsenseConfig(stored({ blockAlias: 'SAME' }), { attackerAlias: 'SAME' }),
        { error: 'alias_conflict' }
    );
    assert.deepEqual(
        mergeOpnsenseConfig(stored({ attackerAlias: 'SAME' }), { blockAlias: 'SAME' }),
        { error: 'alias_conflict' }
    );
    // An empty alias never conflicts.
    assert.equal(mergeOk(stored({ blockAlias: 'SAME' }), { attackerAlias: '' }).attackerAlias, '');
});

test('load drops an invalid or conflicting attacker alias', async () => {
    const filePath = await tempFile();
    await fs.writeFile(
        filePath,
        JSON.stringify({
            url: 'https://192.168.1.1',
            key: 'k',
            secret: 's',
            backend: 'kea',
            blockAlias: 'SAME',
            attackerAlias: 'SAME',
        })
    );
    const config = await loadOpnsenseConfig(filePath);
    assert.ok(config);
    assert.equal(config.blockAlias, 'SAME');
    assert.equal(config.attackerAlias, '');
});

test('save writes 0600 and load reads it back', async () => {
    const filePath = await tempFile();
    const config = stored({ skip_ssl_verify: true, blockAlias: 'DASHBOARD_BLOCKED' });

    await saveOpnsenseConfig(config, filePath);

    const stats = await fs.stat(filePath);
    assert.equal(stats.mode & 0o777, 0o600);

    assert.deepEqual(await loadOpnsenseConfig(filePath), config);
});

test('load treats a missing, incomplete or corrupt file as not configured', async () => {
    const filePath = await tempFile();
    assert.equal(await loadOpnsenseConfig(filePath), null);

    await fs.writeFile(filePath, '{"url":"https://192.168.1.1","backend":"kea"}');
    assert.equal(await loadOpnsenseConfig(filePath), null);

    await fs.writeFile(filePath, '{not json');
    assert.equal(await loadOpnsenseConfig(filePath), null);
});

test('load drops an invalid alias instead of dropping the whole connection', async () => {
    const filePath = await tempFile();
    await fs.writeFile(
        filePath,
        JSON.stringify({ url: 'https://192.168.1.1', key: 'k', secret: 's', backend: 'kea', blockAlias: 'bad alias' })
    );

    const config = await loadOpnsenseConfig(filePath);
    assert.ok(config);
    assert.equal(config.blockAlias, '');
});
