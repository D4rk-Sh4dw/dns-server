import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
    buildCandidateQuery,
    buildExceptionCheck,
    buildImportantQuery,
    buildPreviewQuery,
    createWazuhExceptionStore,
    deriveCandidate,
    isDefiniteRejection,
    parseCandidateDocs,
    parsePreview,
    parseWazuhExceptionInput,
    restoreWazuhExceptionFile,
    WazuhExceptionFileError,
} from '../lib/wazuh-exceptions.ts';

const UUID = '123e4567-e89b-12d3-a456-426614174000';

function doc(overrides = {}) {
    // Overrides use dotted keys and are expanded into nested _source objects.
    const nested = {};
    const setPath = (key, value) => {
        const parts = key.split('.');
        let target = nested;
        for (const part of parts.slice(0, -1)) target = target[part] ??= {};
        target[parts.at(-1)] = value;
    };
    setPath('wazuh.agent.id', '001');
    setPath('wazuh.integration.name', 'auditd');
    setPath('wazuh.rule.id', '550');
    setPath('wazuh.rule.level', 'medium');
    setPath('wazuh.rule.title', 'Test rule');
    setPath('event.action', 'file-access');
    setPath('process.executable', '/usr/bin/tool');
    setPath('user.name', 'alice');
    setPath('file.path', '/data/file.txt');
    for (const [key, value] of Object.entries(overrides)) setPath(key, value);
    return { _source: { '@timestamp': '2026-01-01T00:00:00.000Z', ...nested } };
}

function rawDocs(docs) {
    return { hits: { total: { value: docs.length }, hits: docs } };
}

const INPUT = { agentId: '001', ruleId: '550', folder: null, narrow: [] };

test('buildExceptionCheck only returns the NOT form', () => {
    assert.equal(
        buildExceptionCheck({ agentId: '001', integration: 'auditd', action: 'file-access' }),
        "NOT ($wazuh.agent.id == '001' AND $wazuh.integration.name == 'auditd' AND $event.action == 'file-access')"
    );
    assert.equal(
        buildExceptionCheck({
            agentId: '001',
            integration: 'wazuh-fim',
            action: 'added',
            processExecutable: '/usr/bin/tool',
            userName: 'alice',
            folder: '/data',
        }),
        "NOT ($wazuh.agent.id == '001' AND $wazuh.integration.name == 'wazuh-fim' AND $event.action == 'added' AND $process.executable == '/usr/bin/tool' AND $user.name == 'alice' AND starts_with($file.path, '/data/'))"
    );
    for (const fields of [
        { agentId: "001'", integration: 'auditd', action: 'x' },
        { agentId: '001', integration: 'auditd', action: 'x\\y' },
        { agentId: '', integration: 'auditd', action: 'x' },
        { agentId: '001', integration: 'auditd', action: 'x'.repeat(201) },
        { agentId: '001', integration: 'auditd', action: 'x', folder: '/data/../etc' },
    ]) {
        assert.equal(buildExceptionCheck(fields), null);
    }
});

test('parseWazuhExceptionInput takes only the four browser fields', () => {
    assert.deepEqual(
        parseWazuhExceptionInput({
            agentId: '001',
            ruleId: '550',
            folder: '/data/',
            narrow: ['process', 'process', 'user'],
            integration: 'ignored',
        }),
        { agentId: '001', ruleId: '550', folder: '/data', narrow: ['process', 'user'] }
    );
    assert.deepEqual(parseWazuhExceptionInput({ agentId: '001', ruleId: '550' }), INPUT);
    for (const value of [
        { agentId: 'x', ruleId: '550' },
        { agentId: '001', ruleId: '550', narrow: ['folder'] },
        { agentId: '001', ruleId: '550', folder: 'relative' },
        null,
    ]) {
        assert.equal(parseWazuhExceptionInput(value), null);
    }
});

test('deriveCandidate needs uniform mandatory fields and offers uniform narrow values', () => {
    const derived = deriveCandidate(INPUT, parseCandidateDocs(rawDocs([doc(), doc()])));
    assert.equal(derived.ok, true);
    assert.deepEqual(derived.candidate.available, { process: '/usr/bin/tool', user: 'alice' });
    assert.deepEqual(derived.candidate.fields, {
        agentId: '001',
        integration: 'auditd',
        action: 'file-access',
    });

    const narrowed = deriveCandidate(
        { ...INPUT, narrow: ['process'] },
        parseCandidateDocs(rawDocs([doc(), doc()]))
    );
    assert.equal(narrowed.candidate.fields.processExecutable, '/usr/bin/tool');

    assert.equal(
        deriveCandidate(INPUT, parseCandidateDocs(rawDocs([doc(), doc({ 'event.action': 'other' })]))).error,
        'not_uniform'
    );
    assert.equal(
        deriveCandidate(INPUT, parseCandidateDocs(rawDocs([doc({ 'wazuh.rule.level': 'high' })]))).error,
        'level_too_high'
    );
    assert.equal(
        deriveCandidate(
            INPUT,
            parseCandidateDocs(rawDocs([doc({ 'wazuh.integration.name': 'wazuh-rootcheck' })]))
        ).error,
        'protected_source'
    );
    assert.equal(
        deriveCandidate(
            INPUT,
            parseCandidateDocs(rawDocs([doc({ 'wazuh.integration.name': 'wazuh-fim' })]))
        ).error,
        'missing_folder'
    );
    assert.equal(deriveCandidate(INPUT, []).error, 'no_findings');
    assert.equal(
        deriveCandidate(
            { ...INPUT, narrow: ['process'] },
            parseCandidateDocs(rawDocs([doc(), doc({ 'process.executable': '/usr/bin/other' })]))
        ).error,
        'not_uniform'
    );
});

test('deriveCandidate refuses protected folders like the ignore-path check', () => {
    const docs = parseCandidateDocs(rawDocs([doc(), doc()]));
    for (const folder of ['/', '/etc', '//etc', '/var/ossec/agent', '/proc/self']) {
        assert.equal(
            deriveCandidate({ ...INPUT, folder }, docs).error,
            'protected_source',
            folder
        );
    }
    assert.deepEqual(
        parseWazuhExceptionInput({ agentId: '001', ruleId: '550', folder: '//etc' }).folder,
        '/etc'
    );
    const ok = deriveCandidate({ ...INPUT, folder: '/data//sub' }, docs);
    assert.equal(ok.ok, true);
    assert.equal(ok.candidate.fields.folder, '/data/sub');
});

test('deriveCandidate accepts informational as a level below low', () => {
    const derived = deriveCandidate(
        INPUT,
        parseCandidateDocs(rawDocs([doc({ 'wazuh.rule.level': 'informational' }), doc({ 'wazuh.rule.level': 'Informational' })]))
    );
    assert.equal(derived.ok, true);
    assert.equal(derived.candidate.level, 'informational');
});

test('deriveCandidate takes title and level from the documents; unknown level is refused', () => {
    const mixed = deriveCandidate(
        INPUT,
        parseCandidateDocs(rawDocs([doc({ 'wazuh.rule.level': 'bogus' }), doc()]))
    );
    assert.equal(mixed.error, 'unknown_level');
    const titled = deriveCandidate(
        INPUT,
        parseCandidateDocs(rawDocs([doc({ 'wazuh.rule.title': '' }), doc({ 'wazuh.rule.title': 'Second title' })]))
    );
    assert.equal(titled.ok, true);
    assert.equal(titled.candidate.title, 'Second title');
    assert.equal(titled.candidate.level, 'medium');
});

test('isDefiniteRejection separates HTTP 4xx from timeouts and 5xx', () => {
    assert.equal(isDefiniteRejection(Object.assign(new Error('x'), { status: 403 })), true);
    assert.equal(isDefiniteRejection({ code: 'missing_permission' }), true);
    assert.equal(isDefiniteRejection(Object.assign(new Error('x'), { status: 500 })), false);
    assert.equal(isDefiniteRejection(Object.assign(new Error('x'), { status: 429 })), false);
    assert.equal(isDefiniteRejection(new Error('request timed out')), false);
    assert.equal(isDefiniteRejection({ code: 'unreachable' }), false);
});

test('candidate and preview queries use the folder prefix', () => {
    const query = buildCandidateQuery({ ...INPUT, folder: '/data' });
    assert.deepEqual(query.query.bool.filter[2], { prefix: { 'file.path': '/data/' } });
    const preview = buildPreviewQuery({ agentId: '001', integration: 'auditd', action: 'file-access' }, 0, 1);
    assert.equal(preview.track_total_hits, true);
    assert.equal(
        buildImportantQuery({ agentId: '001', integration: 'auditd', action: 'file-access' }, 0, 1)
            .track_total_hits,
        true
    );
    assert.equal(preview.aggs.by_rule.terms.field, 'wazuh.rule.id');
    const parsed = parsePreview(
        {
            hits: { total: { value: 5 } },
            aggregations: {
                by_rule: {
                    buckets: [
                        { key: '550', doc_count: 3, title: { buckets: [{ key: 'Test rule' }] } },
                        { key: '551', doc_count: 2, title: { buckets: [{ key: 'Other rule' }] } },
                    ],
                },
            },
        },
        '550'
    );
    assert.deepEqual(parsed, { count: 5, otherRules: [{ ruleId: '551', title: 'Other rule', count: 2 }] });
});

async function tempStore(backend, extra = {}) {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wazuh-exceptions-'));
    return createWazuhExceptionStore({
        filePath: path.join(dir, 'wazuh-exceptions.json'),
        backend,
        createId: () => 'local-1',
        randomHex: () => '0123abcd',
        ...extra,
    });
}

function findingBackend(docs = [doc(), doc()]) {
    const calls = { created: [], deleted: [], counts: [] };
    let filter = null;
    const backend = {
        calls,
        async searchFindings(body) {
            if (body.size === 100) return rawDocs(docs);
            if (body.aggs?.by_rule) {
                return {
                    hits: { total: { value: docs.length } },
                    aggregations: {
                        by_rule: {
                            buckets: [
                                { key: '550', doc_count: docs.length, title: { buckets: [{ key: 'Test rule' }] } },
                            ],
                        },
                    },
                };
            }
            // Important query.
            return { hits: { total: { value: 0 } } };
        },
        async countEvents(since, until) {
            calls.counts.push([since, until]);
            return 50;
        },
        async createFilter(body) {
            calls.created.push(body);
            filter = { id: UUID, name: body.resource.name, enabled: true, check: body.resource.check };
            return UUID;
        },
        async deleteFilter(id) {
            calls.deleted.push(id);
            filter = null;
        },
        async findFilterByName(name) {
            return filter && filter.name === name ? filter : null;
        },
    };
    return backend;
}

test('create persists pending before POST and stores the baseline', async () => {
    let now = 1_700_000_000_000;
    const backend = findingBackend();
    const originalCreate = backend.createFilter;
    let seenPending = null;
    backend.createFilter = async body => {
        const filePath = backend.filePath;
        seenPending = JSON.parse(await fs.readFile(filePath, 'utf-8'));
        return originalCreate(body);
    };
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wazuh-exceptions-'));
    const filePath = path.join(dir, 'wazuh-exceptions.json');
    backend.filePath = filePath;
    const explicit = createWazuhExceptionStore({
        filePath,
        backend,
        now: () => now,
        createId: () => 'local-1',
        randomHex: () => '0123abcd',
    });
    const result = await explicit.create(INPUT, 'tester');
    assert.equal(result.ok, true);
    assert.equal(result.exception.status, 'active');
    assert.equal(result.exception.filterId, UUID);
    assert.equal(result.exception.filterName, 'filter/unifieddns-0123abcd/0');
    assert.equal(result.exception.baselineCount, 50);
    assert.ok(seenPending.exceptions[0].status === 'pending' && seenPending.exceptions[0].filterId === null);
    assert.ok(backend.calls.created[0].resource.check.startsWith('NOT ('));
    assert.equal(backend.calls.created[0].resource.name, 'filter/unifieddns-0123abcd/0');
});

test('create refuses when the conditions cover a high finding', async () => {
    const backend = findingBackend();
    backend.searchFindings = async body => {
        if (body.size === 100) return rawDocs([doc(), doc()]);
        if (body.query.bool.should) return { hits: { total: { value: 1 } } };
        return { hits: { total: { value: 0 } } };
    };
    const store = await tempStore(backend);
    assert.deepEqual(await store.create(INPUT, 'tester'), { ok: false, error: 'covers_important' });
    assert.deepEqual(await store.list(), []);
});

test('an unclear create is settled by the unique filter name', async () => {
    const backend = findingBackend();
    backend.createFilter = async body => {
        backend.filterFallback = {
            id: UUID,
            name: body.resource.name,
            enabled: true,
            check: body.resource.check,
        };
        throw new Error('request timed out');
    };
    backend.findFilterByName = async name =>
        backend.filterFallback && backend.filterFallback.name === name ? backend.filterFallback : null;
    const store = await tempStore(backend);
    const result = await store.create(INPUT, 'tester');
    assert.equal(result.ok, true);
    assert.equal(result.exception.status, 'active');
    assert.equal(result.exception.filterId, UUID);
});

test('remove adopts the remote id and deletes only on name and check match', async () => {
    const backend = findingBackend();
    const store = await tempStore(backend);
    const created = await store.create(INPUT, 'tester');
    assert.equal(created.ok, true);
    // The search returns a different id than stored, but name and check
    // match: adopt the remote id and delete it.
    backend.findFilterByName = async () => ({
        id: '99999999-9999-9999-9999-999999999999',
        name: created.exception.filterName,
        enabled: true,
        check: created.exception.check,
    });
    assert.deepEqual(await store.remove(created.exception.id), { ok: true, id: created.exception.id });
    assert.deepEqual(backend.calls.deleted, ['99999999-9999-9999-9999-999999999999']);
    assert.deepEqual(await store.list(), []);
    assert.deepEqual(await store.remove('missing'), { ok: false, error: 'not_found' });

    // A mismatched check is refused and the entry is kept.
    const backend2 = findingBackend();
    const store2 = await tempStore(backend2);
    const created2 = await store2.create(INPUT, 'tester');
    backend2.findFilterByName = async name => ({
        id: UUID,
        name,
        enabled: true,
        check: 'NOT (something else)',
    });
    assert.deepEqual(await store2.remove(created2.exception.id), { ok: false, error: 'name_mismatch' });
    assert.equal((await store2.list()).length, 1);
});

async function writeEntryFile(filePath, entry) {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, JSON.stringify({ version: 1, exceptions: [entry] }), { mode: 0o600 });
}

test('remove looks up even pending entries with filterId null', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wazuh-exceptions-'));
    const filePath = path.join(dir, 'wazuh-exceptions.json');
    const check = buildExceptionCheck({ agentId: '001', integration: 'auditd', action: 'file-access' });
    await writeEntryFile(filePath, {
        id: 'pending-1',
        filterId: null,
        filterName: 'filter/unifieddns-abcdef01/0',
        check,
        title: 'Test rule',
        agentId: '001',
        ruleId: '550',
        fields: { agentId: '001', integration: 'auditd', action: 'file-access' },
        createdAt: 1_700_000_000_000,
        createdBy: 'tester',
        status: 'pending',
        baselineCount: 50,
    });
    const backend = findingBackend();
    backend.findFilterByName = async name =>
        name === 'filter/unifieddns-abcdef01/0'
            ? { id: UUID, name, enabled: true, check }
            : null;
    const store = createWazuhExceptionStore({ filePath, backend });
    assert.deepEqual(await store.remove('pending-1'), { ok: true, id: 'pending-1' });
    assert.deepEqual(backend.calls.deleted, [UUID]);
    assert.deepEqual(await store.list(), []);
});

test('remove still calls deleteFilter when the search finds nothing but an id is known', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wazuh-exceptions-'));
    const filePath = path.join(dir, 'wazuh-exceptions.json');
    const check = buildExceptionCheck({ agentId: '001', integration: 'auditd', action: 'file-access' });
    await writeEntryFile(filePath, {
        id: 'known-1',
        filterId: UUID,
        filterName: 'filter/unifieddns-abcdef01/0',
        check,
        title: 'Test rule',
        agentId: '001',
        ruleId: '550',
        fields: { agentId: '001', integration: 'auditd', action: 'file-access' },
        createdAt: 1_700_000_000_000,
        createdBy: 'tester',
        status: 'active',
        baselineCount: 50,
    });
    const backend = findingBackend();
    backend.findFilterByName = async () => null;
    const store = createWazuhExceptionStore({ filePath, backend });
    assert.deepEqual(await store.remove('known-1'), { ok: true, id: 'known-1' });
    assert.deepEqual(backend.calls.deleted, [UUID]);
});

test('a damaged exceptions file raises and is not overwritten', async () => {
    assert.throws(() => restoreWazuhExceptionFile({ version: 2, exceptions: [] }), WazuhExceptionFileError);
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wazuh-exceptions-'));
    const filePath = path.join(dir, 'wazuh-exceptions.json');
    await fs.writeFile(filePath, 'not json', { mode: 0o600 });
    const store = createWazuhExceptionStore({
        filePath,
        backend: findingBackend(),
    });
    await assert.rejects(() => store.list(), WazuhExceptionFileError);
    assert.equal(await fs.readFile(filePath, 'utf-8'), 'not json');
});

test('safety watch removes only after two consecutive zero runs', async () => {
    let now = 1_700_000_000_000;
    const backend = findingBackend();
    let currentCount = 50;
    backend.countEvents = async () => currentCount;
    const store = await tempStore(backend, { now: () => now });
    const created = await store.create(INPUT, 'tester');
    assert.equal(created.ok, true);
    currentCount = 0;
    now += 16 * 60 * 1000;
    assert.deepEqual(await store.runSafetyWatch(now, true), {
        removed: false,
        removedIds: [],
        failingIds: [],
    });
    assert.deepEqual(await store.runSafetyWatch(now + 60 * 1000, true), {
        removed: true,
        removedIds: [created.exception.id],
        failingIds: [],
    });
    const entries = await store.list();
    assert.equal(entries[0].status, 'error');
    assert.equal(entries[0].errorReason, 'auto_removed');
    assert.deepEqual(backend.calls.deleted, [UUID]);
});

test('create retries the lookup with 0, 2, 4, 6 s and then activates', async () => {
    const backend = findingBackend();
    const delays = [];
    let lookups = 0;
    backend.createFilter = async body => {
        backend.pendingFilter = {
            id: UUID,
            name: body.resource.name,
            enabled: true,
            check: body.resource.check,
        };
        throw new Error('request timed out');
    };
    backend.findFilterByName = async name => {
        lookups += 1;
        return lookups >= 4 && backend.pendingFilter?.name === name ? backend.pendingFilter : null;
    };
    const store = await tempStore(backend, {
        sleep: async ms => {
            delays.push(ms);
        },
    });
    const result = await store.create(INPUT, 'tester');
    assert.equal(result.ok, true);
    assert.equal(result.exception.status, 'active');
    assert.equal(result.exception.filterId, UUID);
    assert.deepEqual(delays, [0, 2000, 4000, 6000]);
});

test('create drops the entry after a definite rejection, keeps pending after a timeout', async () => {
    const definite = findingBackend();
    definite.createFilter = async () => {
        throw Object.assign(new Error('forbidden'), { status: 403 });
    };
    definite.findFilterByName = async () => null;
    const definiteStore = await tempStore(definite, { sleep: async () => {} });
    assert.deepEqual(await definiteStore.create(INPUT, 'tester'), {
        ok: false,
        error: 'missing_permission',
    });
    assert.deepEqual(await definiteStore.list(), []);

    const timeout = findingBackend();
    timeout.createFilter = async () => {
        throw new Error('request timed out');
    };
    timeout.findFilterByName = async () => null;
    const timeoutStore = await tempStore(timeout, { sleep: async () => {} });
    const kept = await timeoutStore.create(INPUT, 'tester');
    assert.equal(kept.ok, false);
    assert.equal(kept.error, 'unreachable');
    const entries = await timeoutStore.list();
    assert.equal(entries.length, 1);
    assert.equal(entries[0].status, 'pending');
    assert.equal(entries[0].filterId, null);
});

test('settlePending activates found filters and drops old missing ones', async () => {
    const now = 1_700_000_000_000;
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wazuh-exceptions-'));
    const filePath = path.join(dir, 'wazuh-exceptions.json');
    const check = buildExceptionCheck({ agentId: '001', integration: 'auditd', action: 'file-access' });
    const base = {
        filterName: 'filter/unifieddns-abcdef01/0',
        check,
        title: 'Test rule',
        agentId: '001',
        ruleId: '550',
        fields: { agentId: '001', integration: 'auditd', action: 'file-access' },
        createdBy: 'tester',
        baselineCount: 50,
    };
    await fs.writeFile(
        filePath,
        JSON.stringify({
            version: 1,
            exceptions: [
                { ...base, id: 'old-1', filterId: null, status: 'pending', createdAt: now - 16 * 60 * 1000 },
                { ...base, id: 'new-1', filterId: null, status: 'pending', createdAt: now - 60 * 1000 },
            ],
        }),
        { mode: 0o600 }
    );
    const backend = findingBackend();
    backend.findFilterByName = async name => ({ id: UUID, name, enabled: true, check });
    const store = createWazuhExceptionStore({ filePath, backend });
    const settled = await store.settlePending(now);
    assert.deepEqual(settled, { activated: ['old-1', 'new-1'], dropped: [] });
    const entries = await store.list();
    assert.ok(entries.every(entry => entry.status === 'active' && entry.filterId === UUID));
    // With no live filter, the old entry is dropped and the fresh one kept.
    const dir2 = await fs.mkdtemp(path.join(os.tmpdir(), 'wazuh-exceptions-'));
    const filePath2 = path.join(dir2, 'wazuh-exceptions.json');
    await fs.writeFile(
        filePath2,
        JSON.stringify({
            version: 1,
            exceptions: [
                { ...base, id: 'old-1', filterId: null, status: 'pending', createdAt: now - 16 * 60 * 1000 },
                { ...base, id: 'new-1', filterId: null, status: 'pending', createdAt: now - 60 * 1000 },
            ],
        }),
        { mode: 0o600 }
    );
    const missing = findingBackend();
    missing.findFilterByName = async () => null;
    const store2 = createWazuhExceptionStore({ filePath: filePath2, backend: missing });
    assert.deepEqual(await store2.settlePending(now), { activated: [], dropped: ['old-1'] });
    assert.equal((await store2.list()).length, 1);
});

test('safety watch keeps failed deletes active and retries them next run', async () => {
    let now = 1_700_000_000_000;
    const backend = findingBackend();
    let currentCount = 50;
    backend.countEvents = async () => currentCount;
    let deleteAttempts = 0;
    backend.deleteFilter = async id => {
        deleteAttempts += 1;
        if (deleteAttempts === 1) throw new Error('delete failed');
        backend.calls.deleted.push(id);
    };
    const store = await tempStore(backend, { now: () => now });
    const created = await store.create(INPUT, 'tester');
    assert.equal(created.ok, true);
    currentCount = 0;
    now += 16 * 60 * 1000;
    assert.deepEqual(await store.runSafetyWatch(now, true), {
        removed: false,
        removedIds: [],
        failingIds: [],
    });
    assert.deepEqual(await store.runSafetyWatch(now + 60 * 1000, true), {
        removed: false,
        removedIds: [],
        failingIds: [created.exception.id],
    });
    const afterFail = await store.list();
    assert.equal(afterFail[0].status, 'active');
    // Retried on the next run and really deleted now.
    assert.deepEqual(await store.runSafetyWatch(now + 2 * 60 * 1000, true), {
        removed: true,
        removedIds: [created.exception.id],
        failingIds: [],
    });
    const afterRetry = await store.list();
    assert.equal(afterRetry[0].status, 'error');
    assert.equal(afterRetry[0].errorReason, 'auto_removed');
});

test('safety watch also deletes pending entries with a live filter', async () => {
    let now = 1_700_000_000_000;
    const backend = findingBackend();
    let currentCount = 50;
    backend.countEvents = async () => currentCount;
    const store = await tempStore(backend, { now: () => now });
    const created = await store.create(INPUT, 'tester');
    assert.equal(created.ok, true);
    const check = buildExceptionCheck({ agentId: '001', integration: 'auditd', action: 'file-access' });
    // Add a pending entry whose filter exists remotely.
    const entries = await store.list();
    const pending = {
        id: 'pending-live',
        filterId: null,
        filterName: 'filter/unifieddns-abcdef01/0',
        check,
        title: 'Test rule',
        agentId: '001',
        ruleId: '550',
        fields: { agentId: '001', integration: 'auditd', action: 'file-access' },
        createdAt: now,
        createdBy: 'tester',
        status: 'pending',
        baselineCount: 50,
    };
    backend.findFilterByName = async name =>
        name === 'filter/unifieddns-abcdef01/0'
            ? { id: '22222222-2222-2222-2222-222222222222', name, enabled: true, check }
            : name === created.exception.filterName
              ? { id: UUID, name, enabled: true, check: created.exception.check }
              : null;
    backend.deleteFilter = async id => {
        backend.calls.deleted.push(id);
    };
    // Write the pending entry through a fresh file is not possible via the
    // store API, so exercise the same path with a dedicated store file.
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wazuh-exceptions-'));
    const ownPath = path.join(dir, 'wazuh-exceptions.json');
    await fs.writeFile(
        ownPath,
        JSON.stringify({ version: 1, exceptions: [...entries, pending] }),
        { mode: 0o600 }
    );
    const own = createWazuhExceptionStore({ filePath: ownPath, backend });
    currentCount = 0;
    now += 16 * 60 * 1000;
    await own.runSafetyWatch(now, true);
    const result = await own.runSafetyWatch(now + 60 * 1000, true);
    assert.deepEqual(result.removedIds.sort(), [created.exception.id, 'pending-live'].sort());
    assert.deepEqual(result.failingIds, []);
    assert.deepEqual(backend.calls.deleted.sort(), [
        UUID,
        '22222222-2222-2222-2222-222222222222',
    ]);
    const all = await own.list();
    assert.ok(all.every(entry => entry.status === 'error' && entry.errorReason === 'auto_removed'));
});
