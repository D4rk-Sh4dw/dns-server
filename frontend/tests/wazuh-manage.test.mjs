import test from 'node:test';
import assert from 'node:assert/strict';

import {
    cancelDeleteByQueryTask,
    countFindingsOlderThan,
    createWazuhGroup,
    deleteWazuhAgent,
    deleteWazuhGroup,
    deleteWazuhIndex,
    deleteFindingsOlderThan,
    fetchDeleteByQueryTask,
    fetchWazuhAgents,
    fetchWazuhFindingsStreams,
    fetchWazuhGroupList,
    fetchWazuhHealth,
    fetchWazuhIntegrations,
    fetchWazuhOutdatedIds,
    fetchWazuhStorage,
    getWazuhAgentConf,
    putWazuhAgentConf,
    resetWazuhCaches,
    restartWazuhAgent,
    setWazuhIntegrationEnabled,
    upgradeWazuhAgent,
    WazuhError,
} from '../lib/wazuh-client.ts';

const REAL_TASK_ID = 'oTUltX4IQMOUUVeiohTt8A:12345';
import { createCertificate, json, startHttpsServer, text } from './wazuh-utils.mjs';
import {
    agentsOutdatedResponse,
    agentsResponse,
    allocationResponse,
    catIndicesResponse,
    clusterHealthcheckResponse,
    clusterStatusResponse,
    ctiConsumersResponse,
    dataStreamResponse,
    groupsResponse,
    integrationSearchResponse,
    integrationSource,
    UUID_DOCKER,
    UUID_NGINX,
    UUID_WAZUH_CORE,
} from './fixtures/wazuh-real-shapes.mjs';

const CERT = await createCertificate();

function config(overrides = {}) {
    return {
        apiUrl: 'https://localhost:1',
        apiUser: 'wazuh',
        apiPassword: 'manager-password',
        indexerUrl: 'https://localhost:1',
        indexerUser: 'admin',
        indexerPassword: 'indexer-password',
        caPem: CERT.cert,
        skipTlsVerify: false,
        agentAddress: 'localhost',
        ...overrides,
    };
}

function basic(user, password) {
    return `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`;
}

function managerAndIndexerHandler() {
    const state = { integrationEnabled: true };
    return (req, res, body) => {
        if (req.url.startsWith('/security/user/authenticate')) {
            text(res, 200, 't'.repeat(20) + '1');
            return;
        }
        if (req.headers.authorization === basic('admin', 'indexer-password')) {
            if (req.url.includes('wazuh-threatintel-integrations')) {
                json(res, 200, integrationSearchResponse);
                return;
            }
            if (req.url.includes('/_plugins/_content_manager/integrations/')) {
                const put = JSON.parse(body);
                state.integrationEnabled = put.resource.enabled;
                assert.equal('date' in put.resource.metadata, false);
                assert.deepEqual(Object.keys(put.resource).sort(), [
                    'category',
                    'decoders',
                    'enabled',
                    'kvdbs',
                    'metadata',
                    'rules',
                ]);
                assert.equal('id' in put.resource, false);
                assert.equal('mode' in put.resource, false);
                json(res, 200, { message: 'ok' });
                return;
            }
            if (req.url === '/_data_stream') {
                json(res, 200, dataStreamResponse);
                return;
            }
            if (req.url === '/_cat/indices?format=json&bytes=b&h=index,store.size,docs.count') {
                json(res, 200, catIndicesResponse);
                return;
            }
            if (req.url.startsWith('/_cat/allocation')) {
                json(res, 200, allocationResponse);
                return;
            }
            if (req.url.startsWith('/wazuh-findings-v5-security/_delete_by_query')) {
                const requestBody = JSON.parse(body);
                assert.equal(requestBody.query.range['@timestamp'].lt, 1_700_000_000_000);
                assert.equal(requestBody.query.range['@timestamp'].format, 'epoch_millis');
                json(res, 201, { task: REAL_TASK_ID });
                return;
            }
            if (req.url === '/_tasks/oTUltX4IQMOUUVeiohTt8A%3A12345') {
                json(res, 200, { task: { id: REAL_TASK_ID, status: 'COMPLETED' } });
                return;
            }
            if (req.url.startsWith('/_tasks/') && req.url.endsWith('/_cancel')) {
                json(res, 200, { ok: true });
                return;
            }
            if (req.url.startsWith('/wazuh-findings-v5*')) {
                const requestBody = JSON.parse(body);
                assert.equal(requestBody.query.range['@timestamp'].lt, 1_700_000_000_000);
                assert.equal(requestBody.query.range['@timestamp'].format, 'epoch_millis');
                json(res, 200, { hits: { total: { value: 42 }, hits: [] } });
                return;
            }
            json(res, 404, { error: 'no' });
            return;
        }
        if (!req.headers.authorization?.startsWith('Bearer ')) {
            json(res, 401, { error: 1 });
            return;
        }
        if (req.url.startsWith('/agents/outdated')) {
            json(res, 200, agentsOutdatedResponse);
            return;
        }
        if (req.url.startsWith('/agents?')) {
            if (req.method === 'GET') {
                assert.ok(req.url.includes(',group'), 'group field is requested');
                json(res, 200, agentsResponse);
                return;
            }
            const params = new URL(req.url, 'https://localhost').searchParams;
            assert.equal(params.get('status'), 'all');
            assert.equal(params.get('older_than'), '0s');
            assert.equal(params.get('purge'), 'true');
            json(res, 200, { data: { affected_items: [{ id: '001' }] } });
            return;
        }
        if (req.url === '/agents/001/restart') {
            json(res, 200, { data: { affected_items: [{ id: '001' }] } });
            return;
        }
        if (req.url.startsWith('/agents/upgrade?')) {
            assert.equal(new URL(req.url, 'https://localhost').searchParams.get('agents_list'), '001');
            json(res, 200, { data: { affected_items: [{ task_id: 'task-9' }] } });
            return;
        }
        if (req.url.startsWith('/groups?')) {
            json(res, 200, groupsResponse);
            return;
        }
        if (req.url === '/groups') {
            assert.deepEqual(JSON.parse(body), { group_id: 'servers' });
            json(res, 200, { data: { affected_items: [{ name: 'servers' }] } });
            return;
        }
        if (req.url === '/groups/servers/files/agent.conf?raw=true') {
            text(res, 200, '<agent_config></agent_config>', 'text/plain');
            return;
        }
        if (req.url === '/groups/servers/configuration') {
            assert.equal(req.headers['content-type'], 'application/xml');
            json(res, 200, { data: { affected_items: [{ group_id: 'servers' }] } });
            return;
        }
        json(res, 404, { error: 1 });
    };
}

test('agent 000 and bad ids are refused before any request', async () => {
    await assert.rejects(restartWazuhAgent(config(), '000'), error => error instanceof WazuhError);
    await assert.rejects(restartWazuhAgent(config(), '1'), error => error instanceof WazuhError);
    await assert.rejects(deleteWazuhGroup(config(), 'default'), error => error instanceof WazuhError);
    await assert.rejects(deleteWazuhIndex(config(), 'wazuh-findings-v5-*'), error => error instanceof WazuhError);
    await assert.rejects(putWazuhAgentConf(config(), '<agent_config/>', 'bad/name'));
    await assert.rejects(deleteFindingsOlderThan(config(), 'wazuh-findings-v5', 90));
});

test('restart, upgrade, delete and group calls use the real manager shapes', async () => {
    resetWazuhCaches();
    const server = await startHttpsServer(managerAndIndexerHandler(), CERT);
    try {
        const cfg = config({ apiUrl: server.url });
        assert.deepEqual(await fetchWazuhOutdatedIds(cfg), ['001']);
        const agents = await fetchWazuhAgents(cfg);
        assert.deepEqual(agents[0].groups, ['default', 'servers']);
        await restartWazuhAgent(cfg, '001');
        assert.equal(await upgradeWazuhAgent(cfg, '001'), 'task-9');
        await deleteWazuhAgent(cfg, '001');
        assert.deepEqual(await fetchWazuhGroupList(cfg), ['default']);
        await createWazuhGroup(cfg, 'servers');
        assert.equal(await getWazuhAgentConf(cfg, 'servers'), '<agent_config></agent_config>');
        await putWazuhAgentConf(cfg, '<agent_config/>', 'servers');
    } finally {
        await server.close();
    }
});

test('integration toggle verifies by re-reading the document.enabled flag', async () => {
    resetWazuhCaches();
    const server = await startHttpsServer(managerAndIndexerHandler(), CERT);
    try {
        const cfg = config({ apiUrl: server.url, indexerUrl: server.url });
        const found = await fetchWazuhIntegrations(cfg);
        assert.deepEqual(found.map(row => row.title), ['docker', 'nginx', 'wazuh-core']);
        await setWazuhIntegrationEnabled(cfg, UUID_NGINX, false, {
            attempts: 2,
            delayMs: 0,
            sleep: async () => {},
        });
    } finally {
        await server.close();
    }
});

test('an unverified integration toggle is pending after the poll budget, not an error', async () => {
    resetWazuhCaches();
    const server = await startHttpsServer(managerAndIndexerHandler(), CERT);
    try {
        const cfg = config({ apiUrl: server.url, indexerUrl: server.url });
        // The search fixture still reports nginx as disabled, so enabling
        // cannot be verified within the poll budget.
        const result = await setWazuhIntegrationEnabled(cfg, UUID_NGINX, true, {
            attempts: 2,
            delayMs: 0,
            sleep: async () => {},
        });
        assert.equal(result, 'pending');
    } finally {
        await server.close();
    }
});

test('locked titles are refused against the re-read document, not the uuid', async () => {
    resetWazuhCaches();
    const handler = (req, res) => {
        if (req.headers.authorization === basic('admin', 'indexer-password')) {
            json(res, 200, {
                hits: {
                    hits: [
                        {
                            _source: integrationSource({
                                id: UUID_WAZUH_CORE,
                                title: 'wazuh-core',
                                category: 'network-activity',
                                enabled: true,
                            }),
                        },
                    ],
                },
            });
            return;
        }
        json(res, 404, { error: 'no' });
    };
    const server = await startHttpsServer(handler, CERT);
    try {
        const cfg = config({ apiUrl: server.url, indexerUrl: server.url });
        await assert.rejects(
            setWazuhIntegrationEnabled(cfg, UUID_WAZUH_CORE, false, { sleep: async () => {} }),
            error => error instanceof WazuhError && error.code === 'locked_source'
        );
    } finally {
        await server.close();
    }
});

test('health fetch uses the real cluster, allocation and cti shapes', async () => {
    resetWazuhCaches();
    const handler = (req, res) => {
        if (req.url.startsWith('/security/user/authenticate')) {
            text(res, 200, 't'.repeat(20) + '1');
            return;
        }
        if (req.headers.authorization === basic('admin', 'indexer-password')) {
            if (req.url === '/_cluster/health') {
                json(res, 200, { status: 'yellow' });
                return;
            }
            if (req.url.startsWith('/_cat/allocation')) {
                json(res, 200, allocationResponse);
                return;
            }
            if (req.url.includes('.wazuh-cti-consumers')) {
                json(res, 200, ctiConsumersResponse);
                return;
            }
            json(res, 404, { error: 'no' });
            return;
        }
        if (req.url === '/cluster/status') {
            json(res, 200, clusterStatusResponse);
            return;
        }
        if (req.url === '/cluster/healthcheck') {
            json(res, 200, clusterHealthcheckResponse);
            return;
        }
        json(res, 404, { error: 1 });
    };
    const server = await startHttpsServer(handler, CERT);
    try {
        const cfg = config({ apiUrl: server.url, indexerUrl: server.url });
        const report = await fetchWazuhHealth(cfg, Date.now(), []);
        assert.equal(report.manager.state, 'ok');
        assert.equal(report.indexer.state, 'info');
        assert.equal(Math.round(report.disk.usedPercent), 74);
        assert.equal(report.rules.state, 'warn');
        assert.deepEqual(report.problems, []);
    } finally {
        await server.close();
    }
});

test('storage fetch, findings streams and delete_by_query task polling', async () => {
    resetWazuhCaches();
    const server = await startHttpsServer(managerAndIndexerHandler(), CERT);
    try {
        const cfg = config({ apiUrl: server.url, indexerUrl: server.url });
        const streams = await fetchWazuhFindingsStreams(cfg);
        assert.equal(streams[0], 'wazuh-findings-v5-access-management');
        assert.equal(streams.includes('wazuh-findings-v5'), false);
        const storage = await fetchWazuhStorage(cfg);
        assert.deepEqual(storage.findingsStreams, streams);
        assert.equal(storage.families.find(f => f.family === 'rules').indices, 1);
        assert.equal(
            await deleteFindingsOlderThan(cfg, 'wazuh-findings-v5-security', 1_700_000_000_000),
            REAL_TASK_ID
        );
        assert.equal(await fetchDeleteByQueryTask(cfg, REAL_TASK_ID), 'completed');
        // A 404 (e.g. after an indexer restart) is 'lost', not a thrown error.
        assert.equal(await fetchDeleteByQueryTask(cfg, 'oTUltX4IQMOUUVeiohTt8A:99999'), 'lost');
        assert.equal(await countFindingsOlderThan(cfg, 1_700_000_000_000), 42);
        await cancelDeleteByQueryTask(cfg, REAL_TASK_ID);
        // Old-style ids are refused before any request.
        await assert.rejects(fetchDeleteByQueryTask(cfg, 'dbq-task-1'), error => error instanceof WazuhError);
        await assert.rejects(cancelDeleteByQueryTask(cfg, 'dbq-task-1'), error => error instanceof WazuhError);
    } finally {
        await server.close();
    }
});
