import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { createUnblockStore } from '../lib/temporary-unblocks.ts';

async function makeTempFile() {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'temporary-unblocks-'));
    return { dir, filePath: path.join(dir, 'temporary-unblocks.json') };
}

function makeStore(filePath, options = {}) {
    const rules = new Set(options.rules ?? []);
    let currentTime = options.now ?? 1_700_000_000_000;

    const store = createUnblockStore({
        filePath,
        getRules: async () => [...rules],
        addRule: options.addRule ?? (async rule => { rules.add(rule); }),
        removeRule: options.removeRule ?? (async rule => { rules.delete(rule); }),
        now: () => currentTime,
    });

    return {
        store,
        rules,
        advance(ms) {
            currentTime += ms;
        },
    };
}

async function readEntries(filePath) {
    const raw = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(raw);
}

test('expiry removes the AdGuard rule and the entry', async () => {
    const { filePath } = await makeTempFile();
    const { store, rules, advance } = makeStore(filePath);

    const result = await store.unblock({
        rule: '@@||example.com^$important',
        domain: 'example.com',
        clientLabel: null,
        durationMinutes: 60,
    });

    assert.equal(result.alreadyPermanent, false);
    assert.equal(result.entry?.domain, 'example.com');
    assert.equal(rules.size, 1);
    assert.equal((await store.list()).length, 1);

    advance(61 * 60_000);
    assert.equal(await store.expire(), 1);
    assert.equal(rules.size, 0);
    assert.deepEqual(await store.list(), []);
});

test('a pre-existing permanent rule is never removed', async () => {
    const { filePath } = await makeTempFile();
    const rule = '@@||example.com^$important';
    const { store, rules, advance } = makeStore(filePath, { rules: [rule] });

    const result = await store.unblock({
        rule,
        domain: 'example.com',
        clientLabel: null,
        durationMinutes: 60,
    });

    assert.equal(result.alreadyPermanent, true);
    assert.deepEqual(await store.list(), []);
    assert.equal(rules.has(rule), true);

    advance(61 * 60_000);
    assert.equal(await store.expire(), 0);
    assert.equal(rules.has(rule), true);
});

test('a failing removal keeps the entry for the next run', async () => {
    const { filePath } = await makeTempFile();
    let fail = true;
    const { store, rules, advance } = makeStore(filePath, {
        removeRule: async rule => {
            if (fail) throw new Error('AdGuard unavailable');
            rules.delete(rule);
        },
    });

    await store.unblock({
        rule: '@@||example.com^$important',
        domain: 'example.com',
        clientLabel: null,
        durationMinutes: 60,
    });

    advance(61 * 60_000);

    assert.equal(await store.expire(), 0);
    assert.equal((await store.list()).length, 1);

    fail = false;
    assert.equal(await store.expire(), 1);
    assert.deepEqual(await store.list(), []);
});

test('a failing add rolls the entry back', async () => {
    const { filePath } = await makeTempFile();
    const { store, rules } = makeStore(filePath, {
        addRule: async () => {
            throw new Error('AdGuard unavailable');
        },
    });

    await assert.rejects(() =>
        store.unblock({
            rule: '@@||example.com^$important',
            domain: 'example.com',
            clientLabel: null,
            durationMinutes: 60,
        })
    );

    assert.deepEqual(await readEntries(filePath), []);
    assert.equal(rules.size, 0);
});

test('a corrupt file throws and is left untouched', async () => {
    const { filePath } = await makeTempFile();
    await fs.writeFile(filePath, 'this is not json', 'utf-8');

    const { store } = makeStore(filePath);

    await assert.rejects(() => store.list());
    await assert.rejects(() =>
        store.unblock({
            rule: '@@||example.com^$important',
            domain: 'example.com',
            clientLabel: null,
            durationMinutes: 60,
        })
    );

    assert.equal(await fs.readFile(filePath, 'utf-8'), 'this is not json');
});

test('a permanent unblock overrides a temporary entry', async () => {
    const { filePath } = await makeTempFile();
    const { store, rules } = makeStore(filePath);
    const rule = '@@||example.com^$important';

    await store.unblock({
        rule,
        domain: 'example.com',
        clientLabel: null,
        durationMinutes: 60,
    });
    assert.equal((await store.list()).length, 1);

    const result = await store.unblock({
        rule,
        domain: 'example.com',
        clientLabel: null,
        durationMinutes: null,
    });

    assert.equal(result.alreadyPermanent, false);
    assert.deepEqual(await store.list(), []);
    assert.deepEqual(await readEntries(filePath), []);
    assert.equal(rules.has(rule), true);
});

test('temporary unblocks extend an existing entry', async () => {
    const { filePath } = await makeTempFile();
    const { store, advance } = makeStore(filePath);
    const rule = '@@||example.com^$important';

    const first = await store.unblock({
        rule,
        domain: 'example.com',
        clientLabel: null,
        durationMinutes: 60,
    });
    assert.ok(first.entry);

    advance(30 * 60_000);

    const second = await store.unblock({
        rule,
        domain: 'example.com',
        clientLabel: null,
        durationMinutes: 120,
    });

    assert.ok(second.entry);
    assert.equal(second.entry.id, first.entry.id);
    assert.ok(
        Date.parse(second.entry.expiresAt) > Date.parse(first.entry.expiresAt)
    );
    assert.equal((await store.list()).length, 1);
});

test('revoke removes the rule first and then the entry', async () => {
    const { filePath } = await makeTempFile();
    const { store, rules } = makeStore(filePath);

    const { entry } = await store.unblock({
        rule: '@@||example.com^$important',
        domain: 'example.com',
        clientLabel: '192.168.1.5',
        durationMinutes: 60,
    });
    assert.ok(entry);

    assert.equal(await store.revoke(entry.id), true);
    assert.equal(rules.size, 0);
    assert.deepEqual(await store.list(), []);
    assert.equal(await store.revoke(entry.id), false);
});

test('an unparsable expiry counts as expired', async () => {
    const { filePath } = await makeTempFile();
    const { store, rules } = makeStore(filePath);
    const rule = '@@||example.com^$important';

    await fs.writeFile(
        filePath,
        JSON.stringify([
            {
                id: 'broken',
                rule,
                domain: 'example.com',
                clientLabel: null,
                expiresAt: 'not-a-date',
            },
        ]),
        'utf-8'
    );
    rules.add(rule);

    assert.equal(await store.expire(), 1);
    assert.equal(rules.has(rule), false);
    assert.deepEqual(await store.list(), []);
});

test('concurrent unblocks do not lose entries', async () => {
    const { filePath } = await makeTempFile();
    const { store, rules } = makeStore(filePath);

    await Promise.all(
        Array.from({ length: 10 }, (_, index) =>
            store.unblock({
                rule: `@@||host${index}.example.com^$important`,
                domain: `host${index}.example.com`,
                clientLabel: null,
                durationMinutes: 60,
            })
        )
    );

    const entries = await store.list();
    assert.equal(entries.length, 10);
    assert.equal(rules.size, 10);
    assert.equal(new Set(entries.map(entry => entry.id)).size, 10);
});
