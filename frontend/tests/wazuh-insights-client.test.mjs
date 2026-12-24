import test from 'node:test';
import assert from 'node:assert/strict';

import {
    buildWazuhExclusion,
    computeWazuhAgentLight,
    fetchWazuhFindingsCounts,
    loadWazuhOverview,
    parseFindingsCounts,
    parseInventoryAgents,
    parseVulnerabilityCounts,
    resetWazuhCaches,
} from '../lib/wazuh-client.ts';
import { emptyWazuhNoiseContext } from '../lib/wazuh-noise.ts';
import {
    createCertificate,
    fieldOf,
    json,
    matchesQuery,
    startHttpsServer,
    text,
} from './wazuh-utils.mjs';

const CERT = await createCertificate();
const T0 = Date.parse('2026-01-10T12:00:00Z');

function config(overrides = {}) {
    return {
        apiUrl: 'https://localhost:1',
        apiUser: 'wazuh',
        apiPassword: 'manager-password',
        indexerUrl: '',
        indexerUser: '',
        indexerPassword: '',
        caPem: CERT.cert,
        skipTlsVerify: false,
        agentAddress: 'localhost',
        ...overrides,
    };
}

function indexerConfig(url) {
    return config({
        apiUrl: url,
        indexerUrl: url,
        indexerUser: 'admin',
        indexerPassword: 'indexer-password',
    });
}

function countsAnswer(docs, query) {
    const byAgent = new Map();
    for (const doc of docs) {
        if (!matchesQuery(query.query, doc)) continue;
        const agentId = String(fieldOf(doc, 'wazuh.agent.id'));
        const entry = byAgent.get(agentId) ?? { critical: 0, high: 0 };
        const level = String(fieldOf(doc, 'wazuh.rule.level')).toLowerCase();
        if (level === 'critical') entry.critical += 1;
        if (level === 'high') entry.high += 1;
        byAgent.set(agentId, entry);
    }
    return {
        _shards: { total: 1, failed: 0 },
        timed_out: false,
        aggregations: {
            by_agent: {
                sum_other_doc_count: 0,
                buckets: [...byAgent].map(([key, counts]) => ({
                    key,
                    critical: { doc_count: counts.critical },
                    high: { doc_count: counts.high },
                })),
            },
        },
    };
}

function firewallDoc(overrides = {}) {
    return {
        '@timestamp': T0 - 1000,
        'wazuh.agent.id': '1',
        'wazuh.agent.name': 'pc',
        'wazuh.rule.id': 'rule-1',
        'wazuh.rule.level': 'high',
        'wazuh.rule.title': 'Firewall rule added',
        'wazuh.integration.name': 'auditd',
        'event.action': 'firewall-rule-added',
        'process.parent.pid': '42',
        ...overrides,
    };
}

test('only noise stays green; one real high finding is yellow', async () => {
    resetWazuhCaches();
    const context = emptyWazuhNoiseContext();
    context.dockerPids.set('1', [42]);

    const noise = firewallDoc();
    const real = firewallDoc({ 'process.parent.pid': '99' });

    let docs = [noise];
    const server = await startHttpsServer((req, res, body) => {
        const query = JSON.parse(body);
        json(res, 200, countsAnswer(docs, query));
    }, CERT);

    try {
        const exclusion = buildWazuhExclusion(context, []);
        const noiseCounts = await fetchWazuhFindingsCounts(
            indexerConfig(server.url),
            null,
            exclusion
        );
        assert.deepEqual(
            noiseCounts.byAgent.get('1') ?? { critical: 0, high: 0 },
            { critical: 0, high: 0 }
        );

        const light = computeWazuhAgentLight({
            status: 'active',
            lastSeen: T0,
            now: T0,
            indexerConfigured: true,
            agentId: '1',
            findings: noiseCounts,
            vulnerabilities: { present: true, incomplete: false, byAgent: new Map([['1', { critical: 0, high: 0 }]]) },
            inventory: { present: true, incomplete: false, agents: new Set(['1']) },
        });
        assert.equal(light.light, 'green');

        docs = [noise, real];
        const mixed = await fetchWazuhFindingsCounts(
            indexerConfig(server.url),
            null,
            exclusion
        );
        assert.deepEqual(mixed.byAgent.get('1'), { critical: 0, high: 1 });
    } finally {
        await server.close();
    }
});

test('a critical finding stays counted although it matches noise and a mute', async () => {
    resetWazuhCaches();
    const context = emptyWazuhNoiseContext();
    context.dockerPids.set('1', [42]);

    const docs = [
        // Critical and otherwise "Docker noise": still counted.
        firewallDoc({ 'wazuh.rule.level': 'critical' }),
        // Known noise.
        firewallDoc({ 'wazuh.rule.level': 'high' }),
        // Muted: a direct child of /etc.
        firewallDoc({ 'wazuh.rule.level': 'high', 'process.parent.pid': '99', 'file.path': '/etc/passwd' }),
        // Not muted: the folder itself, a subfolder and a sibling folder.
        firewallDoc({ 'wazuh.rule.level': 'high', 'process.parent.pid': '99', 'file.path': '/etc' }),
        firewallDoc({ 'wazuh.rule.level': 'high', 'process.parent.pid': '99', 'file.path': '/etc/ssh/sshd_config' }),
        firewallDoc({ 'wazuh.rule.level': 'high', 'process.parent.pid': '99', 'file.path': '/etcetera/x' }),
    ];

    const server = await startHttpsServer((req, res, body) => {
        json(res, 200, countsAnswer(docs, JSON.parse(body)));
    }, CERT);

    try {
        const exclusion = buildWazuhExclusion(context, [
            {
                id: 'm1',
                agentId: '1',
                ruleId: 'rule-1',
                folder: '/etc',
                title: 'Firewall rule added',
                createdAt: 1,
            },
        ]);
        const counts = await fetchWazuhFindingsCounts(indexerConfig(server.url), null, exclusion);
        // Critical always stays; only the direct child of /etc is hidden.
        assert.deepEqual(counts.byAgent.get('1'), { critical: 1, high: 3 });

        const light = computeWazuhAgentLight({
            status: 'active',
            lastSeen: T0,
            now: T0,
            indexerConfigured: true,
            agentId: '1',
            findings: counts,
            vulnerabilities: { present: true, incomplete: false, byAgent: new Map([['1', { critical: 0, high: 0 }]]) },
            inventory: { present: true, incomplete: false, agents: new Set(['1']) },
        });
        assert.equal(light.light, 'red');
    } finally {
        await server.close();
    }
});

// ---- overview: noise counts, groups, mute cache key ----

function overviewHandler(calls) {
    const groupBucket = {
        key: 'rule-1',
        doc_count: 2,
        level: { buckets: [{ key: 'high', doc_count: 2 }] },
        title: { buckets: [{ key: 'Firewall rule added', doc_count: 2 }] },
        integration: { buckets: [{ key: 'auditd', doc_count: 2 }] },
        technique: { buckets: [] },
        first_seen: { value: T0 - 5000 },
        last_seen: { value: T0 - 1000 },
        paths: { buckets: [], sum_other_doc_count: 0 },
    };

    return (req, res, body) => {
        if (req.url.startsWith('/security/user/authenticate')) {
            text(res, 200, `${'t'.repeat(20)}1`);
            return;
        }
        if (req.url === '/') {
            json(res, 200, { data: { api_version: 'v5.0.0' } });
            return;
        }
        if (req.url.startsWith('/agents?')) {
            json(res, 200, {
                data: {
                    affected_items: [
                        {
                            id: '1',
                            name: 'pc',
                            ip: '192.168.1.50',
                            status: 'active',
                            lastKeepAlive: '2026-01-10T12:00:00Z',
                            os: { name: 'Ubuntu', platform: 'ubuntu' },
                            version: '5.0.0',
                        },
                    ],
                    total_affected_items: 1,
                },
            });
            return;
        }

        const query = JSON.parse(body);
        calls.push(query);

        if (req.url.includes('wazuh-findings-v5*')) {
            if (query.aggs?.by_agent?.aggs?.pids) {
                json(res, 200, { aggregations: { by_agent: { buckets: [] } } });
                return;
            }
            if (query._source) {
                json(res, 200, { hits: { total: { value: 0 }, hits: [] } });
                return;
            }
            if (query.aggs?.noise_by_agent) {
                json(res, 200, {
                    aggregations: {
                        noise_by_agent: {
                            buckets: [
                                {
                                    key: '1',
                                    kinds: { buckets: { docker_firewall: { doc_count: 3 } } },
                                },
                            ],
                        },
                        muted: { doc_count: 1 },
                    },
                });
                return;
            }
            if (query.aggs?.by_agent?.aggs?.critical) {
                json(res, 200, {
                    _shards: { total: 1, failed: 0 },
                    aggregations: {
                        by_agent: {
                            sum_other_doc_count: 0,
                            buckets: [
                                { key: '1', critical: { doc_count: 0 }, high: { doc_count: 0 } },
                            ],
                        },
                    },
                });
                return;
            }
            if (query.aggs?.by_agent?.aggs?.by_rule) {
                const muted = JSON.stringify(query.query.bool.must_not ?? []).includes(
                    '"wazuh.rule.id":"rule-1"'
                );
                json(res, 200, {
                    _shards: { total: 1, failed: 0 },
                    timed_out: false,
                    aggregations: {
                        by_agent: {
                            sum_other_doc_count: 0,
                            buckets: [
                                {
                                    key: '1',
                                    doc_count: muted ? 0 : 2,
                                    agent_name: { buckets: [{ key: 'pc', doc_count: 2 }] },
                                    by_rule: {
                                        sum_other_doc_count: 0,
                                        buckets: muted ? [] : [groupBucket],
                                    },
                                },
                            ],
                        },
                    },
                });
                return;
            }
            // efi candidates
            json(res, 200, { aggregations: { by_agent: { buckets: [] } } });
            return;
        }

        if (req.url.includes('wazuh-states-inventory-packages')) {
            json(res, 200, {
                _shards: { total: 1, failed: 0 },
                aggregations: { by_agent: { sum_other_doc_count: 0, buckets: [{ key: '1' }] } },
            });
            return;
        }
        if (req.url.includes('wazuh-states-vulnerabilities')) {
            json(res, 200, {
                _shards: { total: 1, failed: 0 },
                hits: { hits: [] },
                aggregations: {
                    by_agent: {
                        sum_other_doc_count: 0,
                        buckets: query.aggs?.by_agent?.aggs?.critical
                            ? [{ key: '1', critical: { doc_count: 0, packages: { value: 0 } }, high: { doc_count: 0, packages: { value: 0 } } }]
                            : [],
                    },
                },
            });
            return;
        }
        if (req.url.includes('wazuh-states-sca')) {
            json(res, 200, { _shards: { total: 1, failed: 0 }, hits: { hits: [] } });
            return;
        }
        json(res, 200, { _shards: { total: 1, failed: 0 }, hits: { hits: [] } });
    };
}

test('the overview groups, counts known noise and refreshes after a mute', async () => {
    resetWazuhCaches();
    const calls = [];
    const server = await startHttpsServer(overviewHandler(calls), CERT);
    const indexer = indexerConfig(server.url);
    const groupCalls = () =>
        calls.filter(query => query.aggs?.by_agent?.aggs?.by_rule).length;

    try {
        const first = await loadWazuhOverview(indexer, T0, { mutes: [] });
        assert.equal(first.groups.length, 1);
        assert.equal(first.groups[0].folder, null);
        assert.equal(first.groups[0].count, 2);
        assert.equal(first.groupsTruncated, false);
        assert.deepEqual(first.noise, [
            { agentId: '1', kind: 'docker_firewall', count: 3 },
        ]);
        assert.equal(first.mutedCount, 1);
        assert.deepEqual(first.mutes, []);
        assert.ok(Array.isArray(first.todos));

        // The counts query excludes noise and mutes but never critical.
        const countsQuery = calls.find(
            query => query.aggs?.by_agent?.aggs?.critical && query.size === 0
        );
        const filterText = JSON.stringify(countsQuery.query.bool.must_not);
        assert.ok(filterText.includes('"must_not":[{"term":{"wazuh.rule.level":{"value":"critical","case_insensitive":true}}}]'));

        const callsAfterFirst = groupCalls();
        const cached = await loadWazuhOverview(indexer, T0 + 1000, { mutes: [] });
        assert.equal(groupCalls(), callsAfterFirst);
        assert.equal(cached.groups.length, 1);

        const mute = {
            id: 'm1',
            agentId: '1',
            ruleId: 'rule-1',
            folder: null,
            title: 'Firewall rule added',
            createdAt: 1,
        };
        const muted = await loadWazuhOverview(indexer, T0 + 2000, { mutes: [mute] });
        assert.ok(groupCalls() > callsAfterFirst);
        assert.equal(muted.groups.length, 0);
        assert.deepEqual(muted.mutes, [mute]);
    } finally {
        await server.close();
    }
});


test('numeric aggregation keys are accepted by the other parsers too', () => {
    const counts = parseFindingsCounts({
        _shards: { total: 1, failed: 0 },
        timed_out: false,
        aggregations: {
            by_agent: {
                sum_other_doc_count: 0,
                buckets: [{ key: 5, critical: { doc_count: 1 }, high: { doc_count: 2 } }],
            },
        },
    });
    assert.deepEqual(counts.byAgent.get('5'), { critical: 1, high: 2 });

    const vulnerabilities = parseVulnerabilityCounts({
        _shards: { total: 1, failed: 0 },
        aggregations: {
            by_agent: {
                sum_other_doc_count: 0,
                buckets: [
                    {
                        key: 5,
                        critical: { packages: { value: 1 } },
                        high: { packages: { value: 2 } },
                    },
                ],
            },
        },
    });
    assert.deepEqual(vulnerabilities.byAgent.get('5'), { critical: 1, high: 2 });

    const inventory = parseInventoryAgents({
        _shards: { total: 1, failed: 0 },
        aggregations: { by_agent: { sum_other_doc_count: 0, buckets: [{ key: 5 }] } },
    });
    assert.deepEqual([...inventory.agents], ['5']);
});
