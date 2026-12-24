import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { isValidSid } from '../lib/opnsense.ts';
import {
    createIdsRuleStore,
    extractIdsSid,
    restoreIdsRuleFile,
} from '../lib/ids-rules.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');

function rule(sid, enabled, overrides = {}) {
    return {
        sid,
        msg: `Rule ${sid}`,
        source: 'etpro',
        enabled,
        action: 'alert',
        enabledDefault: '1',
        actionDefault: 'alert',
        classtype: 'trojan-activity',
        ...overrides,
    };
}

function makeBackend(initial = {}) {
    const state = {
        rules: new Map(Object.entries(initial.rules ?? { 200: rule('200', true) })),
        mode: initial.mode ?? 'detect',
        calls: [],
        failToggle: false,
        failFetch: false,
        // Fails exactly the second fetchRule (the verifying one), then behaves.
        failSecondFetch: false,
        // Fails every fetchRule after the first (initial) one.
        failAfterFirstFetch: false,
        fetchCount: 0,
        failReload: false,
        // When true, the toggle succeeds but `enabled` never changes.
        toggleNoop: false,
        // The toggle throws but the write still lands (timeout after write).
        toggleThrowsButApplies: false,
    };
    const backend = {
        state,
        fetchRule: async sid => {
            state.calls.push(['fetchRule', sid]);
            const index = state.fetchCount++;
            if (state.failFetch) throw Object.assign(new Error('boom'), { status: 500 });
            if (state.failAfterFirstFetch && index >= 1) {
                throw Object.assign(new Error('boom'), { status: 500 });
            }
            if (state.failSecondFetch && index === 1) {
                throw Object.assign(new Error('boom'), { status: 500 });
            }
            return state.rules.get(sid) ?? null;
        },
        fetchMode: async () => state.mode,
        setRuleEnabled: async (sid, enabled) => {
            state.calls.push(['setRuleEnabled', sid, enabled]);
            if (state.toggleThrowsButApplies) {
                const current = state.rules.get(sid);
                if (current) state.rules.set(sid, { ...current, enabled });
                throw Object.assign(new Error('timeout'), { status: 500 });
            }
            if (state.failToggle) throw Object.assign(new Error('denied'), { status: 403 });
            if (state.toggleNoop) return;
            const current = state.rules.get(sid);
            if (current) state.rules.set(sid, { ...current, enabled });
        },
        reloadRules: async () => {
            state.calls.push(['reloadRules']);
            if (state.failReload) throw new Error('reload failed');
        },
    };
    return backend;
}

async function setup(options = {}) {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ids-rules-'));
    const filePath = path.join(dir, 'ids-rules.json');
    const backend = options.backend ?? makeBackend(options.initial);
    const store = createIdsRuleStore({
        filePath,
        backend,
        now: () => T0,
        log: () => undefined,
    });
    return { store, backend, filePath };
}

async function readFile(filePath) {
    return JSON.parse(await fs.readFile(filePath, 'utf-8'));
}

test('isValidSid only accepts 1-10 digits', () => {
    assert.equal(isValidSid('200'), true);
    assert.equal(isValidSid('1234567890'), true);
    assert.equal(isValidSid('12345678901'), false);
    assert.equal(isValidSid('20a'), false);
    assert.equal(isValidSid(''), false);
    assert.equal(isValidSid(200), false);
    assert.equal(isValidSid(null), false);
});

test('extractIdsSid takes the sid only from ids incident details', () => {
    assert.equal(
        extractIdsSid({ type: 'ids', id: 'inc-1', details: { sid: 200 } }),
        '200'
    );
    assert.equal(
        extractIdsSid({ type: 'ids', details: { sid: '201' } }),
        '201'
    );
    assert.equal(extractIdsSid({ type: 'ids', details: { sid: 'x' } }), null);
    assert.equal(extractIdsSid({ type: 'dns', details: { sid: 200 } }), null);
    assert.equal(extractIdsSid({ type: 'ids', details: {} }), null);
    assert.equal(extractIdsSid({ type: 'ids' }), null);
    assert.equal(extractIdsSid(null), null);
    assert.equal(extractIdsSid('200'), null);
});

test('disabling persists the entry before the toggle and reloads', async () => {
    const { store, backend, filePath } = await setup();

    const result = await store.disable({ sid: '200', disabledBy: 'admin', incidentId: 'inc-1' });

    assert.ok(!('error' in result));
    assert.equal(result.reloaded, true);
    assert.equal(result.entry.sid, '200');
    assert.equal(result.entry.disabledBy, 'admin');
    assert.equal(result.entry.incidentId, 'inc-1');
    assert.equal(result.entry.reloaded, true);
    assert.equal(backend.state.rules.get('200').enabled, false);
    assert.deepEqual(
        backend.state.calls.map(call => call[0]),
        ['fetchRule', 'setRuleEnabled', 'fetchRule', 'reloadRules']
    );
    const stored = await readFile(filePath);
    assert.equal(stored.version, 1);
    assert.equal(stored.entries.length, 1);
    assert.equal((await fs.stat(filePath)).mode & 0o777, 0o600);
});

test('disabling an already-disabled rule creates no entry', async () => {
    const { store, filePath } = await setup({
        initial: { rules: { 200: rule('200', false) } },
    });

    const result = await store.disable({ sid: '200', disabledBy: 'admin' });

    assert.deepEqual(result, { error: 'already_disabled' });
    await assert.rejects(fs.readFile(filePath, 'utf-8'));
});

test('disabling an unknown sid is not_found', async () => {
    const { store } = await setup();
    assert.deepEqual(await store.disable({ sid: '999', disabledBy: 'admin' }), {
        error: 'not_found',
    });
});

test('a toggle that did not apply is not_applied and rolls back', async () => {
    const { store, backend, filePath } = await setup();
    backend.state.toggleNoop = true;

    const result = await store.disable({ sid: '200', disabledBy: 'admin' });

    assert.deepEqual(result, { error: 'not_applied' });
    assert.equal(backend.state.rules.get('200').enabled, true);
    assert.deepEqual((await readFile(filePath)).entries, []);
});

test('a failed toggle rolls back and reports forbidden for 403', async () => {
    const { store, backend, filePath } = await setup();
    backend.state.failToggle = true;

    const result = await store.disable({ sid: '200', disabledBy: 'admin' });

    assert.deepEqual(result, { error: 'forbidden' });
    assert.deepEqual((await readFile(filePath)).entries, []);
});

test('a reload failure keeps the entry with reloaded=false', async () => {
    const { store, backend, filePath } = await setup();
    backend.state.failReload = true;

    const result = await store.disable({ sid: '200', disabledBy: 'admin' });

    assert.ok(!('error' in result));
    assert.equal(result.reloaded, false);
    const stored = await readFile(filePath);
    assert.equal(stored.entries.length, 1);
    assert.equal(stored.entries[0].reloaded, false);

    backend.state.failReload = false;
    const reapplied = await store.reload('200');
    assert.deepEqual(reapplied, { ok: true, reloaded: true });
    assert.equal((await readFile(filePath)).entries[0].reloaded, true);
});

test('reload marks pending entries reloaded and drops confirmed-enabled ones', async () => {
    const { store, backend, filePath } = await setup({
        initial: {
            rules: { 200: rule('200', true), 201: rule('201', true) },
        },
    });
    await store.disable({ sid: '200', disabledBy: 'admin' });
    await store.disable({ sid: '201', disabledBy: 'admin' });
    // Rule 201 was switched back on by hand; 200 is still off.
    backend.state.rules.set('201', rule('201', true));

    const result = await store.reload();
    assert.deepEqual(result, { ok: true, reloaded: true });
    const stored = await readFile(filePath);
    assert.deepEqual(
        stored.entries.map(entry => [entry.sid, entry.reloaded]),
        [['200', true]]
    );
});

test('reload keeps an entry whose rule lookup fails and marks it reloaded', async () => {
    const { store, backend } = await setup();
    backend.state.failReload = true;
    await store.disable({ sid: '200', disabledBy: 'admin' });
    backend.state.failReload = false;
    backend.state.failFetch = true;

    assert.deepEqual(await store.reload(), { ok: true, reloaded: true });
    const entries = await store.list();
    assert.equal(entries.length, 1);
    assert.equal(entries[0].reloaded, true);
});

test('reload with a failing backend reports unreachable and keeps entries', async () => {
    const { store, backend } = await setup();
    await store.disable({ sid: '200', disabledBy: 'admin' });
    backend.state.failReload = true;
    assert.deepEqual(await store.reload(), { error: 'unreachable' });
    assert.equal((await store.list()).length, 1);
});

test('a toggle throw after the write landed is settled by re-reading: success', async () => {
    const { store, backend } = await setup();
    backend.state.toggleThrowsButApplies = true;

    const result = await store.disable({ sid: '200', disabledBy: 'admin' });

    assert.ok(!('error' in result));
    assert.equal(result.reloaded, true);
    assert.equal(backend.state.rules.get('200').enabled, false);
    assert.equal((await store.list()).length, 1);
});

test('a failed verifying re-read is settled by one more re-read', async () => {
    const { store, backend } = await setup();
    // The first verifying fetchRule throws; the rule really is disabled.
    backend.state.failSecondFetch = true;

    const result = await store.disable({ sid: '200', disabledBy: 'admin' });

    assert.ok(!('error' in result));
    assert.equal(result.reloaded, true);
    assert.deepEqual(
        backend.state.calls.map(call => call[0]),
        ['fetchRule', 'setRuleEnabled', 'fetchRule', 'fetchRule', 'reloadRules']
    );
});

test('an unsettleable outcome keeps the entry with reloaded:false', async () => {
    const { store, backend, filePath } = await setup();
    backend.state.toggleThrowsButApplies = true;
    backend.state.failAfterFirstFetch = true;

    const result = await store.disable({ sid: '200', disabledBy: 'admin' });

    assert.deepEqual(result, { error: 'unreachable' });
    const stored = await readFile(filePath);
    assert.equal(stored.entries.length, 1);
    assert.equal(stored.entries[0].reloaded, false);
});

test('a confirmed-enabled re-read removes only this sid entry', async () => {
    const { store, backend } = await setup({
        initial: {
            rules: { 200: rule('200', true), 201: rule('201', true) },
        },
    });
    await store.disable({ sid: '201', disabledBy: 'admin' });
    backend.state.failToggle = true;

    const result = await store.disable({ sid: '200', disabledBy: 'admin' });

    assert.deepEqual(result, { error: 'forbidden' });
    assert.deepEqual(
        (await store.list()).map(entry => entry.sid),
        ['201']
    );
});

test('enable on an already-enabled rule with reloaded:false reloads before dropping', async () => {
    const { store, backend } = await setup();
    backend.state.failReload = true;
    await store.disable({ sid: '200', disabledBy: 'admin' });
    backend.state.failReload = false;
    // Rule switched back on by hand, apply still pending.
    backend.state.rules.set('200', rule('200', true));

    backend.state.failReload = true;
    const failed = await store.enable('200');
    assert.deepEqual(failed, { ok: true, sid: '200', reloaded: false });
    assert.equal((await store.list()).length, 1);

    backend.state.failReload = false;
    const result = await store.enable('200');
    assert.deepEqual(result, { ok: true, sid: '200', reloaded: true });
    assert.deepEqual(await store.list(), []);
});

test('disableByIncident uses only the incident sid', async () => {
    const { store } = await setup();
    const result = await store.disableByIncident(
        { type: 'ids', id: 'inc-9', details: { sid: 200 } },
        'admin'
    );
    assert.ok(!('error' in result));
    assert.equal(result.entry.incidentId, 'inc-9');

    const bad = await store.disableByIncident(
        { type: 'dns', id: 'inc-10', details: { sid: 200 } },
        'admin'
    );
    assert.deepEqual(bad, { error: 'invalid_input' });
});

test('re-enable only works for own entries and removes the entry', async () => {
    const { store } = await setup();
    assert.deepEqual(await store.enable('200'), { error: 'not_found' });

    await store.disable({ sid: '200', disabledBy: 'admin' });
    const result = await store.enable('200');
    assert.deepEqual(result, { ok: true, sid: '200', reloaded: true });
    assert.deepEqual(await store.list(), []);
});

test('re-enabling a rule already on in OPNsense just drops the entry', async () => {
    const { store, backend } = await setup();
    await store.disable({ sid: '200', disabledBy: 'admin' });
    backend.state.rules.set('200', rule('200', true));

    const result = await store.enable('200');
    assert.deepEqual(result, { ok: true, sid: '200', reloaded: true });
    assert.deepEqual(await store.list(), []);
});

test('re-enable that does not apply keeps the entry', async () => {
    const { store, backend } = await setup();
    await store.disable({ sid: '200', disabledBy: 'admin' });
    backend.state.toggleNoop = true;

    assert.deepEqual(await store.enable('200'), { error: 'not_applied' });
    assert.equal((await store.list()).length, 1);
});

test('a damaged state file raises and is never overwritten', async () => {
    const { store, filePath } = await setup();
    await fs.writeFile(filePath, '{not json');
    await assert.rejects(store.list(), error => error.name === 'IdsRuleFileError');
    assert.equal(await fs.readFile(filePath, 'utf-8'), '{not json');

    await fs.writeFile(filePath, JSON.stringify({ version: 2, entries: [] }));
    await assert.rejects(store.disable({ sid: '200', disabledBy: 'admin' }), error =>
        error.name === 'IdsRuleFileError'
    );
    assert.equal(
        await fs.readFile(filePath, 'utf-8'),
        JSON.stringify({ version: 2, entries: [] })
    );
});

test('restoreIdsRuleFile throws on invalid entries and duplicate sids', () => {
    const valid = {
        sid: '200',
        msg: 'm',
        source: 's',
        disabledAt: 1,
        disabledBy: 'admin',
        incidentId: null,
        reloaded: false,
    };
    assert.equal(restoreIdsRuleFile({ version: 1, entries: [valid] }).entries.length, 1);
    assert.throws(
        () =>
            restoreIdsRuleFile({
                version: 1,
                entries: [valid, { ...valid, sid: 'bad' }],
            }),
        error => error.name === 'IdsRuleFileError'
    );
    assert.throws(
        () => restoreIdsRuleFile({ version: 1, entries: ['junk'] }),
        error => error.name === 'IdsRuleFileError'
    );
    assert.throws(
        () => restoreIdsRuleFile({ version: 1, entries: [valid, valid] }),
        error => error.name === 'IdsRuleFileError'
    );
    assert.throws(() => restoreIdsRuleFile({ version: 1, entries: {} }));
});

test('listCurrent reports unknown for a failing lookup instead of failing', async () => {
    const { store, backend } = await setup();
    await store.disable({ sid: '200', disabledBy: 'admin' });
    backend.state.failFetch = true;
    const current = await store.listCurrent();
    assert.equal(current.length, 1);
    assert.equal(current[0].current, 'unknown');
    assert.equal(await store.getMode(), 'detect');
});
