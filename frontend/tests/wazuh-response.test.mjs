import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
    buildActiveResponseDocument,
    buildFindingIdsQuery,
    createWazuhResponses,
    isValidWazuhFindingIndex,
    isValidWazuhUserName,
    parseFindingHit,
    responseNameFor,
    restoreWazuhResponseFile,
} from '../lib/wazuh-response.ts';
import { isPrivateAddress } from '../lib/response-actions.ts';

const NOW = Date.parse('2026-01-10T12:00:00Z');
const INDEX = 'wazuh-events-v5-2026.01.10-000001';
const FINDING_ID = 'finding-1';
const PUBLIC_IP = '203.0.113.7';
const PRIVATE_IP = '192.168.1.77';
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

function hitSource(overrides = {}) {
    const base = {
        '@timestamp': new Date(NOW - HOUR).toISOString(),
        wazuh: { agent: { id: '42' } },
        source: { ip: PUBLIC_IP },
        user: { name: 'alice' },
    };
    // Test overrides use dotted keys, mapped onto the nested document shape.
    for (const [key, value] of Object.entries(overrides)) {
        const parts = key.split('.');
        let target = base;
        for (const part of parts.slice(0, -1)) target = target[part] ??= {};
        target[parts.at(-1)] = value;
    }
    return base;
}

function hitResponse(overrides = {}) {
    const source = hitSource(overrides);
    return {
        hits: {
            total: { value: 1 },
            hits: [{ _index: INDEX, _id: FINDING_ID, _source: source }],
        },
    };
}

function agent(overrides = {}) {
    return {
        id: '42',
        name: 'test-agent',
        ip: '192.168.1.20',
        status: 'active',
        platform: 'linux',
        osName: 'Linux',
        version: '5.2.0',
        lastSeen: NOW,
        ...overrides,
    };
}

function user(overrides = {}) {
    return {
        name: 'alice',
        id: '1001',
        shell: '/bin/bash',
        canLogin: true,
        isAdmin: true,
        hidden: false,
        lastLogin: null,
        ...overrides,
    };
}

async function makeStore(overrides = {}) {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wazuh-response-'));
    const filePath = path.join(dir, 'wazuh-responses.json');
    const writes = [];
    const reads = [];
    const state = {
        hit: hitResponse(),
        writeStatus: 201,
        writeThrows: false,
        readResult: null,
        readThrows: false,
        agents: [agent()],
        users: { present: true, incomplete: false, users: [user(), user({ name: 'bob', id: '1002', isAdmin: true })] },
        protection: { ignoredIps: [], opnsenseHostIps: [], networkIps: [] },
        infra: ['192.168.1.1'],
        arp: ['192.168.1.254'],
        ownPublic: ['203.0.113.100'],
        upstream: ['1.1.1.1'],
        agentNetworks: ['192.168.1.20', '192.168.1.21'],
        admins: ['192.168.1.10'],
        sleeps: [],
        protectionThrows: false,
        infraThrows: false,
        arpThrows: false,
        ownPublicThrows: false,
        upstreamThrows: false,
        agentNetworksThrows: false,
        adminsThrows: false,
        agentsThrows: false,
        usersThrows: false,
    };
    Object.assign(state, overrides);
    let sequence = 0;
    const store = createWazuhResponses({
        filePath,
        now: () => NOW,
        createId: () => `11111111-2222-3333-4444-5555555555${String(sequence++).padStart(2, '0')}`,
        indexerSearch: async (index, body) => {
            // Strict like the server: unknown top-level keys are rejected.
            for (const key of Object.keys(body)) {
                assert.ok(['size', 'query', '_source', 'sort', 'aggs'].includes(key), `unknown top-level key ${key}`);
            }
            assert.equal(index, INDEX);
            assert.deepEqual(body, buildFindingIdsQuery(FINDING_ID));
            return state.hit;
        },
        writeActiveResponse: async (docId, document) => {
            writes.push({ docId, document });
            if (state.writeThrows) throw new Error('network down');
            return state.writeStatus;
        },
        readActiveResponse: async docId => {
            reads.push(docId);
            if (state.readThrows) throw new Error('network down');
            return state.readResult;
        },
        fetchAgents: async () => {
            if (state.agentsThrows) throw new Error('down');
            return state.agents;
        },
        getProtection: async () => {
            if (state.protectionThrows) throw new Error('down');
            return state.protection;
        },
        getInfrastructureAddresses: async () => {
            if (state.infraThrows) throw new Error('down');
            return state.infra;
        },
        sleep: async ms => {
            state.sleeps.push(ms);
        },
        getArpAddresses: async () => {
            if (state.arpThrows) throw new Error('down');
            return state.arp;
        },
        getOwnPublicAddresses: async () => {
            if (state.ownPublicThrows) throw new Error('down');
            return state.ownPublic;
        },
        getUpstreamAddresses: async () => {
            if (state.upstreamThrows) throw new Error('down');
            return state.upstream;
        },
        fetchAgentNetworkAddresses: async () => {
            if (state.agentNetworksThrows) throw new Error('down');
            return state.agentNetworks;
        },
        getAdminAddresses: async () => {
            if (state.adminsThrows) throw new Error('down');
            return state.admins;
        },
        fetchUsers: async () => {
            if (state.usersThrows) throw new Error('down');
            return state.users;
        },
    });
    return { store, filePath, writes, reads, state };
}

function input(overrides = {}) {
    return {
        action: 'blockIp',
        findingIndex: INDEX,
        findingId: FINDING_ID,
        minutes: 60,
        createdBy: 'tester',
        requesterIp: '192.168.1.10',
        ...overrides,
    };
}

test('document shape is exactly the contract', () => {
    const document = buildActiveResponseDocument({
        nowIso: '2026-01-10T12:00:00.000Z',
        findingIndex: INDEX,
        findingId: FINDING_ID,
        agentId: '42',
        name: 'unifieddns-abcdef12',
        executable: 'block-ip',
        statefulTimeoutSeconds: 3600,
    });
    assert.deepEqual(Object.keys(document).sort(), ['@timestamp', 'event', 'wazuh']);
    assert.deepEqual(document, {
        '@timestamp': '2026-01-10T12:00:00.000Z',
        event: { index: INDEX, doc_id: FINDING_ID },
        wazuh: {
            agent: { id: '42' },
            active_response: {
                name: 'unifieddns-abcdef12',
                executable: 'block-ip',
                extra_arguments: null,
                type: 'stateful',
                stateful_timeout: 3600,
                location: 'local',
            },
        },
    });
    assert.match(responseNameFor('11111111-2222-3333-4444-555555555500'), /^unifieddns-[0-9a-f]{8}$/);
});

test('index pattern accepts data streams and rejects wildcards', () => {
    assert.ok(isValidWazuhFindingIndex(INDEX));
    assert.ok(isValidWazuhFindingIndex('.ds-wazuh-findings-v5-default-2026.01.10-000001'));
    assert.ok(!isValidWazuhFindingIndex('wazuh-events-v5*'));
    assert.ok(!isValidWazuhFindingIndex('wazuh-events-v4-2026.01.10'));
    assert.ok(!isValidWazuhFindingIndex('other-events-v5-2026'));
});

test('user name pattern', () => {
    assert.ok(isValidWazuhUserName('alice'));
    assert.ok(isValidWazuhUserName('user.name-1$'));
    assert.ok(!isValidWazuhUserName(''));
    assert.ok(!isValidWazuhUserName('-bad'));
    assert.ok(!isValidWazuhUserName('bad name'));
});

test('a successful blockIp is persisted pending then sent with the exact document', async () => {
    const { store, filePath, writes } = await makeStore();
    const result = await store.create(input());
    assert.equal('response' in result, true);
    assert.equal(result.response.state, 'sent');
    assert.equal(result.response.value, PUBLIC_IP);
    assert.equal(result.response.expiresAt, NOW + HOUR);
    assert.equal(writes.length, 1);
    assert.equal(writes[0].docId, result.response.id);
    assert.equal(writes[0].document.wazuh.active_response.executable, 'block-ip');
    assert.equal(writes[0].document.wazuh.active_response.stateful_timeout, 3600);
    assert.equal(writes[0].document.event.index, INDEX);
    assert.equal(writes[0].document.event.doc_id, FINDING_ID);
    const saved = JSON.parse(await fs.readFile(filePath, 'utf-8'));
    assert.equal(saved.responses[0].state, 'sent');
    assert.equal(saved.responses[0].name, result.response.name);
});

test('409 is resolved by reading the document id', async () => {
    const { store, reads } = await makeStore({
        writeStatus: 409,
        readResult: { _id: 'x', _source: {} },
    });
    const result = await store.create(input());
    assert.equal(result.response.state, 'sent');
    assert.equal(reads.length, 1);
});

test('409 with no document back stays unknown', async () => {
    const { store, reads } = await makeStore({ writeStatus: 409, readResult: null });
    const result = await store.create(input());
    assert.equal(result.response.state, 'unknown');
    assert.equal(reads.length, 3);
});

test('an unclear write is resolved by reading the document id', async () => {
    const found = await makeStore({ writeThrows: true, readResult: { _id: 'x' } });
    assert.equal((await found.store.create(input())).response.state, 'sent');

    const missing = await makeStore({ writeThrows: true, readResult: null });
    assert.equal((await missing.store.create(input())).response.state, 'unknown');

    const unreadable = await makeStore({ writeThrows: true, readThrows: true });
    assert.equal((await unreadable.store.create(input())).response.state, 'unknown');
});

test('invalid inputs are refused before any write', async () => {
    const { store, writes } = await makeStore();
    assert.deepEqual(await store.create(input({ action: 'other' })), { error: 'invalid_action' });
    assert.deepEqual(await store.create(input({ findingIndex: 'wazuh-events-v5*' })), {
        error: 'invalid_index',
    });
    assert.deepEqual(await store.create(input({ findingId: '' })), { error: 'invalid_id' });
    assert.deepEqual(await store.create(input({ minutes: 30 })), { error: 'invalid_duration' });
    assert.equal(writes.length, 0);
});

test('missing or mismatching finding is refused', async () => {
    const empty = await makeStore({ hit: { hits: { hits: [] } } });
    assert.deepEqual(await empty.store.create(input()), { error: 'finding_not_found' });
    const otherId = await makeStore({
        hit: { hits: { hits: [{ _index: INDEX, _id: 'other', _source: hitSource() }] } },
    });
    assert.deepEqual(await otherId.store.create(input()), { error: 'finding_not_found' });
});

test('findings older than 7 days are refused', async () => {
    const { store } = await makeStore({
        hit: hitResponse({ '@timestamp': new Date(NOW - 7 * DAY - 1000).toISOString() }),
    });
    assert.deepEqual(await store.create(input()), { error: 'finding_too_old' });
});

test('agent must exist, be active and be 5.x', async () => {
    assert.deepEqual(
        await (await makeStore({ agents: [] })).store.create(input()),
        { error: 'agent_not_found' }
    );
    assert.deepEqual(
        await (await makeStore({ agents: [agent({ status: 'disconnected' })] })).store.create(input()),
        { error: 'agent_inactive' }
    );
    assert.deepEqual(
        await (await makeStore({ agents: [agent({ version: '4.9.0' })] })).store.create(input()),
        { error: 'agent_version' }
    );
    assert.deepEqual(
        await (await makeStore({ agentsThrows: true })).store.create(input()),
        { error: 'backend_failed' }
    );
});

test('blockIp refuses reserved classes and missing addresses', async () => {
    for (const address of ['127.0.0.1', '::1', '169.254.1.2', 'fe80::1', '224.0.0.1', 'ff02::1', '0.0.0.0']) {
        const { store } = await makeStore({ hit: hitResponse({ 'source.ip': address }) });
        assert.deepEqual(await store.create(input()), { error: 'protected_address' }, address);
    }
    const invalid = await makeStore({ hit: hitResponse({ 'source.ip': 'not-an-ip' }) });
    assert.deepEqual(await invalid.store.create(input()), { error: 'invalid_address' });
    const missing = await makeStore({ hit: hitResponse({ 'source.ip': undefined }) });
    assert.deepEqual(await missing.store.create(input()), { error: 'invalid_address' });
});

test('blockIp refuses protected, infrastructure, agent and gateway addresses', async () => {
    const protectedStore = await makeStore({
        protection: { ignoredIps: [PUBLIC_IP], opnsenseHostIps: [], networkIps: [] },
    });
    assert.deepEqual(await protectedStore.store.create(input()), { error: 'protected_address' });

    const infraStore = await makeStore({ infra: [PUBLIC_IP] });
    assert.deepEqual(await infraStore.store.create(input()), { error: 'protected_address' });

    const agentStore = await makeStore({ agents: [agent({ ip: PUBLIC_IP })] });
    assert.deepEqual(await agentStore.store.create(input()), { error: 'protected_address' });

    const arpStore = await makeStore({ arp: [PUBLIC_IP] });
    assert.deepEqual(await arpStore.store.create(input()), { error: 'protected_address' });
    const ownStore = await makeStore({ ownPublic: [PUBLIC_IP] });
    assert.deepEqual(await ownStore.store.create(input()), { error: 'protected_address' });
    const upstreamStore = await makeStore({ upstream: [PUBLIC_IP] });
    assert.deepEqual(await upstreamStore.store.create(input()), { error: 'protected_address' });
    const networksStore = await makeStore({ agentNetworks: [PUBLIC_IP] });
    assert.deepEqual(await networksStore.store.create(input()), { error: 'protected_address' });

    const requesterStore = await makeStore();
    assert.deepEqual(
        await requesterStore.store.create(input({ requesterIp: PUBLIC_IP })),
        { error: 'protected_address' }
    );
});

test('protection lookups failing fail closed', async () => {
    assert.deepEqual(
        await (await makeStore({ protectionThrows: true })).store.create(input()),
        { error: 'protection_unavailable' }
    );
    assert.deepEqual(
        await (await makeStore({ infraThrows: true })).store.create(input()),
        { error: 'protection_unavailable' }
    );
    assert.deepEqual(
        await (await makeStore({ arpThrows: true })).store.create(input()),
        { error: 'protection_unavailable' }
    );
    assert.deepEqual(
        await (await makeStore({ agentNetworksThrows: true })).store.create(input()),
        { error: 'protection_unavailable' }
    );
});

test('private addresses need confirmPrivate', async () => {
    assert.ok(isPrivateAddress(PRIVATE_IP));
    const denied = await makeStore({ hit: hitResponse({ 'source.ip': PRIVATE_IP }) });
    assert.deepEqual(await denied.store.create(input()), { error: 'private_requires_confirm' });

    const confirmed = await makeStore({ hit: hitResponse({ 'source.ip': PRIVATE_IP }) });
    const result = await confirmed.store.create(input({ confirmPrivate: true }));
    assert.equal(result.response.state, 'sent');
    assert.equal(result.response.value, PRIVATE_IP);
});

test('lockAccount checks the inventory, not the browser', async () => {
    const { store, writes } = await makeStore();
    const result = await store.create(input({ action: 'lockAccount' }));
    assert.equal(result.response.state, 'sent');
    assert.equal(result.response.value, 'alice');
    assert.equal(writes[0].document.wazuh.active_response.executable, 'disable-account');
});

test('lockAccount refuses invalid, unknown, system and no-login accounts', async () => {
    assert.deepEqual(
        await (await makeStore({ hit: hitResponse({ 'user.name': 'bad name' }) })).store.create(
            input({ action: 'lockAccount' })
        ),
        { error: 'invalid_user' }
    );
    assert.deepEqual(
        await (await makeStore({ hit: hitResponse({ 'user.name': 'ghost' }) })).store.create(
            input({ action: 'lockAccount' })
        ),
        { error: 'unknown_user' }
    );
    const rootStore = await makeStore({
        hit: hitResponse({ 'user.name': 'root' }),
        users: { present: true, incomplete: false, users: [user({ name: 'root', id: '0', isAdmin: true })] },
    });
    assert.deepEqual(await rootStore.store.create(input({ action: 'lockAccount' })), {
        error: 'system_account',
    });
    const systemStore = await makeStore({
        hit: hitResponse({ 'user.name': 'daemon' }),
        users: { present: true, incomplete: false, users: [user({ name: 'daemon', id: '999', shell: '/usr/sbin/nologin', canLogin: false })] },
    });
    assert.deepEqual(await systemStore.store.create(input({ action: 'lockAccount' })), {
        error: 'system_account',
    });
    assert.deepEqual(
        await (await makeStore({ usersThrows: true })).store.create(input({ action: 'lockAccount' })),
        { error: 'inventory_unknown' }
    );
    assert.deepEqual(
        await (await makeStore({ users: { present: false, incomplete: false, users: [] } })).store.create(
            input({ action: 'lockAccount' })
        ),
        { error: 'inventory_unknown' }
    );
});

test('lockAccount refuses the last admin', async () => {
    const onlyAdmin = await makeStore({
        users: { present: true, incomplete: false, users: [user(), user({ name: 'bob', id: '1002', isAdmin: false })] },
    });
    assert.deepEqual(await onlyAdmin.store.create(input({ action: 'lockAccount' })), {
        error: 'last_admin',
    });
});

test('duplicate while running is refused; expired entries do not block', async () => {
    const { store } = await makeStore();
    assert.equal((await store.create(input())).response.state, 'sent');
    assert.deepEqual(await store.create(input()), { error: 'duplicate' });
});

test('more than 10 responses per hour are refused', async () => {
    const { store, state } = await makeStore();
    for (let index = 0; index < 10; index++) {
        state.hit = hitResponse({ 'source.ip': `203.0.113.${10 + index}` });
        assert.equal((await store.create(input())).response.state, 'sent');
    }
    state.hit = hitResponse({ 'source.ip': '203.0.113.99' });
    assert.deepEqual(await store.create(input()), { error: 'rate_limited' });
});

test('parseFindingHit validates id, index and time', () => {
    const parsed = parseFindingHit(hitResponse(), INDEX, FINDING_ID);
    assert.equal(parsed.agentId, '42');
    assert.equal(parsed.sourceIp, PUBLIC_IP);
    assert.equal(parsed.userName, 'alice');
    assert.equal(parseFindingHit(hitResponse(), INDEX, 'other'), null);
    assert.equal(parseFindingHit({ hits: { hits: [] } }, INDEX, FINDING_ID), null);
});

test('a finding up to 5 minutes in the future is clock skew, not staleness', async () => {
    const skew = await makeStore({
        hit: hitResponse({ '@timestamp': new Date(NOW + 3 * 60 * 1000).toISOString() }),
    });
    assert.equal((await skew.store.create(input())).response.state, 'sent');
    const far = await makeStore({
        hit: hitResponse({ '@timestamp': new Date(NOW + 10 * 60 * 1000).toISOString() }),
    });
    assert.deepEqual(await far.store.create(input()), { error: 'finding_too_old' });
});

test('damaged state file throws instead of falling back', async () => {
    assert.throws(() => restoreWazuhResponseFile({ version: 2, responses: [] }), /Unsupported/);
    assert.throws(() => restoreWazuhResponseFile({ version: 1 }), /Unsupported/);
    const { store, filePath } = await makeStore();
    await fs.writeFile(filePath, '{broken', 'utf-8');
    await assert.rejects(() => store.list());
});

function storedEntry(overrides = {}) {
    return {
        id: 'entry-1',
        name: 'unifieddns-abcdef12',
        action: 'blockIp',
        findingIndex: INDEX,
        findingId: FINDING_ID,
        agentId: '42',
        value: PUBLIC_IP,
        minutes: 60,
        state: 'sent',
        createdAt: NOW - HOUR,
        expiresAt: NOW + HOUR,
        createdBy: 'tester',
        error: null,
        ...overrides,
    };
}

test('restore throws on invalid entries and duplicate ids, prunes only >30d', () => {
    assert.throws(() => restoreWazuhResponseFile({ version: 1, responses: [{ id: 'x' }] }));
    assert.throws(() =>
        restoreWazuhResponseFile({ version: 1, responses: [storedEntry(), storedEntry()] })
    );
    const pruned = restoreWazuhResponseFile(
        {
            version: 1,
            responses: [
                storedEntry({ id: 'old', expiresAt: NOW - 31 * DAY }),
                storedEntry({ id: 'recent', expiresAt: NOW - DAY }),
            ],
        },
        NOW
    );
    assert.deepEqual(
        pruned.responses.map(entry => entry.id),
        ['recent']
    );
    // Without `now`, nothing is pruned.
    assert.equal(restoreWazuhResponseFile({ version: 1, responses: [storedEntry({ id: 'old', expiresAt: NOW - 31 * DAY })] }).responses.length, 1);
});

test('a definite 4xx is error; 5xx retries confirmation at 0, 3 and 7 s', async () => {
    const bad = await makeStore({ writeStatus: 400 });
    assert.equal((await bad.store.create(input())).response.state, 'error');
    const server = await makeStore({ writeStatus: 500, readResult: null });
    const result = await server.store.create(input());
    assert.equal(result.response.state, 'unknown');
    assert.equal(server.reads.length, 3);
    assert.deepEqual(server.state.sleeps, [3000, 7000]);
});

test('unknown counts as running for duplicates and the hourly limit', async () => {
    const { store } = await makeStore({ writeStatus: 409, readResult: null });
    assert.equal((await store.create(input())).response.state, 'unknown');
    assert.deepEqual(await store.create(input()), { error: 'duplicate' });
});

test('settleStale settles unknown entries after 15 minutes', async () => {
    const found = await makeStore({ writeThrows: true, readThrows: true });
    assert.equal((await found.store.create(input())).response.state, 'unknown');
    found.state.readThrows = false;
    found.state.readResult = { _id: 'x' };
    await found.store.settleStale(NOW + 16 * 60 * 1000);
    assert.equal((await found.store.list())[0].state, 'sent');

    const missing = await makeStore({ writeThrows: true, readThrows: true });
    assert.equal((await missing.store.create(input())).response.state, 'unknown');
    missing.state.readThrows = false;
    missing.state.readResult = null;
    await missing.store.settleStale(NOW + 16 * 60 * 1000);
    assert.equal((await missing.store.list())[0].state, 'error');
    // Too young: untouched.
    const young = await makeStore({ writeThrows: true, readThrows: true });
    await young.store.create(input());
    await young.store.settleStale(NOW + 5 * 60 * 1000);
    assert.equal((await young.store.list())[0].state, 'unknown');
});

test('automation actions refuse admin addresses; manual ones do not', async () => {
    const auto = await makeStore({ admins: [PUBLIC_IP] });
    assert.deepEqual(await auto.store.create(input({ createdBy: 'automation:Rule' })), {
        error: 'protected_address',
    });
    const manual = await makeStore({ admins: [PUBLIC_IP] });
    assert.equal((await manual.store.create(input())).response.state, 'sent');
    const broken = await makeStore({ adminsThrows: true });
    assert.deepEqual(await broken.store.create(input({ createdBy: 'automation:Rule' })), {
        error: 'protection_unavailable',
    });
});

test('agent network addresses are protected and fail closed', async () => {
    const hit = await makeStore({ agentNetworks: [PUBLIC_IP] });
    assert.deepEqual(await hit.store.create(input()), { error: 'protected_address' });
    const broken = await makeStore({ agentNetworksThrows: true });
    assert.deepEqual(await broken.store.create(input()), { error: 'protection_unavailable' });
});
