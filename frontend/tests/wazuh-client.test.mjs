import test from 'node:test';
import assert from 'node:assert/strict';

import {
    buildVulnerabilityHitsQuery,
    buildWazuhOverview,
    computeWazuhAgentLight,
    createWazuhActiveResponse,
    getWazuhActiveResponse,
    createWazuhEnrollmentToken,
    fetchVulnerabilityRecords,
    fetchWazuhFindings,
    fetchWazuhFindingsCounts,
    fetchWazuhInventoryAgents,
    fetchWazuhSca,
    fetchWazuhVulnerabilities,
    fetchWazuhVulnerabilityCounts,
    loadWazuhAgentDetail,
    parseFindingsCounts,
    parseInventoryAgents,
    mapWazuhError,
    parseFindingsResponse,
    parseScaResponse,
    parseVulnerabilitiesResponse,
    parseVulnerabilityCounts,
    resetWazuhCaches,
    testWazuhIndexer,
    testWazuhManager,
    WazuhError,
    wazuhErrorNumber,
} from '../lib/wazuh-client.ts';
import { summarizeBody } from '../lib/audit-log.ts';
import { createCertificate, json, startHttpsServer, text } from './wazuh-utils.mjs';

const CERT = await createCertificate();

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

function basic(user, password) {
    return `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`;
}

function managerHandler({
    version = 'v5.0.0',
    authStatus = 200,
    rejectFirstToken = false,
    rejectAllTokens = false,
    enrollmentError = null,
    agentsStatus = 404,
    agents = [],
    token = `enroll-${'a'.repeat(30)}`,
} = {}) {
    let authCount = 0;
    return (req, res, body) => {
        if (req.url.startsWith('/security/user/authenticate')) {
            authCount += 1;
            if (authStatus !== 200) {
                json(res, authStatus, { error: 0 });
                return;
            }
            if (req.headers.authorization !== basic('wazuh', 'manager-password')) {
                json(res, 401, { error: 0 });
                return;
            }
            text(res, 200, `${'t'.repeat(20)}${authCount}`);
            return;
        }

        const bearer = req.headers.authorization ?? '';
        if (
            rejectAllTokens ||
            bearer === `Bearer ${'t'.repeat(20)}1` && rejectFirstToken
        ) {
            json(res, 401, { error: 1 });
            return;
        }
        if (!bearer.startsWith('Bearer ')) {
            json(res, 401, { error: 1 });
            return;
        }

        if (req.url === '/') {
            json(res, 200, { data: { title: 'Wazuh API', api_version: version } });
            return;
        }

        if (req.url.startsWith('/agents?')) {
            // Wazuh 5.0 refuses the bare object field `os` with error 1724.
            const select = new URL(req.url, 'https://localhost').searchParams.get('select');
            if (select.split(',').includes('os')) {
                json(res, 400, { error: 1724 });
                return;
            }
            if (agentsStatus !== 200) {
                json(res, agentsStatus, { error: 1 });
                return;
            }
            json(res, 200, {
                data: { affected_items: agents, total_affected_items: agents.length },
            });
            return;
        }

        if (req.url === '/agents/enrollment-tokens') {
            if (enrollmentError !== null) {
                json(res, 400, { error: enrollmentError, message: 'refused' });
                return;
            }
            assert.equal(JSON.parse(body).description, 'DNS dashboard');
            json(res, 200, {
                data: { token, expires: '2026-01-11T00:00:00Z', address: 'localhost' },
            });
            return;
        }

        json(res, 404, { error: 1 });
    };
}

test('an error carries a code only, never a password or a response body', () => {
    const error = new WazuhError('bad_credentials');
    assert.equal(error.message, 'bad_credentials');
    assert.equal(error.code, 'bad_credentials');
    assert.deepEqual(JSON.parse(JSON.stringify({ error: error.code })), {
        error: 'bad_credentials',
    });
    for (const secret of ['manager-password', 'indexer-password', 'BEGIN CERTIFICATE']) {
        assert.ok(!JSON.stringify({ error: error.code }).includes(secret));
    }
});

test('the manager is reached with the CA from the config, per request', async () => {
    resetWazuhCaches();
    const server = await startHttpsServer(managerHandler(), CERT);
    try {
        const result = await testWazuhManager(config({ apiUrl: server.url }));
        assert.deepEqual(result, { ok: true, apiVersion: '5.0.0' });
    } finally {
        await server.close();
    }
});

test('an untrusted certificate maps to tls_untrusted', async () => {
    resetWazuhCaches();
    const server = await startHttpsServer(managerHandler(), CERT);
    try {
        const result = await testWazuhManager(
            config({ apiUrl: server.url, caPem: '' })
        );
        assert.deepEqual(result, { ok: false, code: 'tls_untrusted' });
    } finally {
        await server.close();
    }
});

test('skipTlsVerify is used for this request only', async () => {
    resetWazuhCaches();
    const server = await startHttpsServer(managerHandler(), CERT);
    try {
        const result = await testWazuhManager(
            config({ apiUrl: server.url, caPem: '', skipTlsVerify: true })
        );
        assert.equal(result.ok, true);
        // The process-wide setting is untouched.
        assert.equal(process.env.NODE_TLS_REJECT_UNAUTHORIZED, undefined);
    } finally {
        await server.close();
    }
});

test('a certificate for another name maps to tls_wrong_host', async () => {
    resetWazuhCaches();
    const server = await startHttpsServer(managerHandler(), CERT);
    try {
        const result = await testWazuhManager(
            config({ apiUrl: server.wrongHostUrl })
        );
        assert.deepEqual(result, { ok: false, code: 'tls_wrong_host' });
    } finally {
        await server.close();
    }
});

test('network errors map to their codes', async () => {
    assert.equal(mapWazuhError({ code: 'ECONNREFUSED' }), 'unreachable');
    assert.equal(mapWazuhError({ code: 'ETIMEDOUT' }), 'unreachable');
    assert.equal(mapWazuhError({ code: 'ENOTFOUND' }), 'unreachable');
    assert.equal(mapWazuhError({ code: 'CERT_HAS_EXPIRED' }), 'tls_untrusted');
    assert.equal(mapWazuhError({ code: 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' }), 'tls_untrusted');
    assert.equal(mapWazuhError({ code: 'DEPTH_ZERO_SELF_SIGNED_CERT' }), 'tls_untrusted');
    assert.equal(mapWazuhError({ code: 'ERR_TLS_CERT_ALTNAME_INVALID' }), 'tls_wrong_host');

    resetWazuhCaches();
    const result = await testWazuhManager(
        config({ apiUrl: 'https://localhost:1' })
    );
    assert.deepEqual(result, { ok: false, code: 'unreachable' });
});

test('HTTP status codes map to bad_credentials, missing_permission and rate_limited', async () => {
    for (const [status, code] of [
        [401, 'bad_credentials'],
        [403, 'missing_permission'],
        [429, 'rate_limited'],
    ]) {
        resetWazuhCaches();
        const server = await startHttpsServer(managerHandler({ authStatus: status }), CERT);
        try {
            const result = await testWazuhManager(config({ apiUrl: server.url }));
            assert.deepEqual(result, { ok: false, code }, String(status));
        } finally {
            await server.close();
        }
    }
});

test('anything but Wazuh 5 is unsupported_version', async () => {
    resetWazuhCaches();
    const server = await startHttpsServer(managerHandler({ version: 'v4.9.0' }), CERT);
    try {
        const result = await testWazuhManager(config({ apiUrl: server.url }));
        assert.deepEqual(result, { ok: false, code: 'unsupported_version' });
    } finally {
        await server.close();
    }
});

test('a 401 refreshes the token exactly once', async () => {
    resetWazuhCaches();
    const server = await startHttpsServer(managerHandler({ rejectFirstToken: true }), CERT);
    try {
        const result = await testWazuhManager(config({ apiUrl: server.url }));
        assert.equal(result.ok, true);

        const authCalls = server.calls.filter(call =>
            call.url.startsWith('/security/user/authenticate')
        );
        assert.equal(authCalls.length, 2);

        // The fresh token is reused; no third authentication.
        const again = await testWazuhManager(config({ apiUrl: server.url }));
        assert.equal(again.ok, true);
        assert.equal(
            server.calls.filter(call => call.url.startsWith('/security/user/authenticate'))
                .length,
            2
        );
    } finally {
        await server.close();
    }
});

test('a second 401 is the end: no endless refresh', async () => {
    resetWazuhCaches();
    const server = await startHttpsServer(managerHandler({ rejectAllTokens: true }), CERT);
    try {
        const result = await testWazuhManager(config({ apiUrl: server.url }));
        assert.deepEqual(result, { ok: false, code: 'bad_credentials' });
        assert.equal(
            server.calls.filter(call => call.url.startsWith('/security/user/authenticate'))
                .length,
            2
        );
    } finally {
        await server.close();
    }
});

test('the enrollment token is returned once, with the fixed body, and never logged', async () => {
    resetWazuhCaches();
    const server = await startHttpsServer(managerHandler(), CERT);
    const logged = [];
    const original = { log: console.log, error: console.error, warn: console.warn, info: console.info };
    console.log = (...args) => logged.push(args.join(' '));
    console.error = (...args) => logged.push(args.join(' '));
    console.warn = (...args) => logged.push(args.join(' '));
    console.info = (...args) => logged.push(args.join(' '));

    try {
        const result = await createWazuhEnrollmentToken(config({ apiUrl: server.url }));

        assert.equal(result.token, `enroll-${'a'.repeat(30)}`);
        assert.equal(result.address, 'localhost');
        assert.equal(result.expires, '2026-01-11T00:00:00Z');

        const call = server.calls.find(entry => entry.url === '/agents/enrollment-tokens');
        assert.ok(call);
        assert.deepEqual(JSON.parse(call.body), {
            address: 'localhost',
            ttl: '24h',
            max_uses: 1,
            embed_ca: true,
            description: 'DNS dashboard',
        });

        // The token is not written to any log line.
        assert.ok(!logged.join('\n').includes(result.token));

        // The audit summary never keeps a token either.
        const summary = summarizeBody({ token: 'super-secret-token', name: 'pc' });
        assert.deepEqual(summary, { name: 'pc', otherFields: 1 });
        assert.ok(!JSON.stringify(summary).includes('super-secret-token'));
    } finally {
        console.log = original.log;
        console.error = original.error;
        console.warn = original.warn;
        console.info = original.info;
        await server.close();
    }
});

test('Wazuh 1768 and 9025 mean the address is not in the certificate', async () => {
    for (const number of [1768, 9025]) {
        resetWazuhCaches();
        const server = await startHttpsServer(
            managerHandler({ enrollmentError: number }),
            CERT
        );
        try {
            await assert.rejects(
                () => createWazuhEnrollmentToken(config({ apiUrl: server.url })),
                error =>
                    error instanceof WazuhError &&
                    error.code === 'address_not_in_certificate'
            );
        } finally {
            await server.close();
        }
    }

    assert.equal(wazuhErrorNumber('{"error":1768}'), 1768);
    assert.equal(wazuhErrorNumber('{"data":{"failed_items":[{"error":{"code":9025}}]}}'), 9025);
    assert.equal(wazuhErrorNumber('{"error":0}'), null);
    assert.equal(wazuhErrorNumber('not json'), null);
});

test('the indexer is off unless all three values are set', async () => {
    resetWazuhCaches();
    assert.deepEqual(await testWazuhIndexer(config()), {
        ok: false,
        code: 'not_configured',
    });
});

function indexResponse(extra = {}) {
    return {
        _shards: { total: 1, failed: 0 },
        timed_out: false,
        ...extra,
    };
}

function indexerHandler(bodies, options = {}) {
    return (req, res, body) => {
        const query = body ? JSON.parse(body) : null;
        bodies.push({ url: req.url, body: query });

        if (req.url.includes('wazuh-states-inventory-packages')) {
            json(
                res,
                200,
                indexResponse({
                    aggregations: {
                        by_agent: {
                            sum_other_doc_count: 0,
                            buckets: (options.inventoryAgents ?? ['1']).map(key => ({
                                key,
                                doc_count: 4,
                            })),
                        },
                    },
                })
            );
            return;
        }

        if (req.url.includes('wazuh-states-vulnerabilities')) {
            if (query?.aggs?.by_agent?.aggs?.critical) {
                json(
                    res,
                    200,
                    indexResponse({
                        aggregations: {
                            by_agent: {
                                sum_other_doc_count: 0,
                                buckets: (options.vulnerabilityAgents ?? ['1']).map(key => ({
                                    key,
                                    critical: {
                                        doc_count: 2,
                                        packages: { value: 2 },
                                    },
                                    high: { doc_count: 1, packages: { value: 1 } },
                                })),
                            },
                        },
                    })
                );
                return;
            }

            json(
                res,
                200,
                indexResponse({
                    hits: { hits: [] },
                    aggregations: {
                        by_agent: {
                            sum_other_doc_count: 0,
                            buckets: [
                                {
                                    key: '1',
                                    by_package: {
                                        buckets: [
                                            {
                                                key: 'openssl',
                                                doc_count: 3,
                                                worst_severity: {
                                                    buckets: [
                                                        { key: 'High', doc_count: 2 },
                                                        { key: 'Critical', doc_count: 1 },
                                                    ],
                                                },
                                                cves: {
                                                    buckets: [
                                                        { key: 'CVE-2024-1234', doc_count: 1 },
                                                        { key: 'not-a-cve', doc_count: 1 },
                                                    ],
                                                },
                                                version: {
                                                    hits: {
                                                        hits: [
                                                            {
                                                                _source: {
                                                                    package: {
                                                                        version: '1.2.3',
                                                                    },
                                                                },
                                                            },
                                                        ],
                                                    },
                                                },
                                            },
                                        ],
                                    },
                                },
                            ],
                        },
                    },
                })
            );
            return;
        }

        if (req.url.includes('wazuh-states-sca')) {
            json(
                res,
                200,
                indexResponse({
                    hits: {
                        hits: [
                            {
                                _source: {
                                    wazuh: { agent: { id: '1' } },
                                    check: {
                                        id: 'CIS-1',
                                        name: 'SSH root login',
                                        remediation: 'Set PermitRootLogin to no',
                                    },
                                },
                            },
                        ],
                    },
                })
            );
            return;
        }

        // Findings: a size 0 answer with an aggregation is the counting query.
        if (query?.size === 0 && query?.aggs?.by_agent) {
            json(
                res,
                200,
                indexResponse({
                    aggregations: {
                        by_agent: {
                            sum_other_doc_count: 0,
                            buckets: (options.findingAgents ?? ['1']).map(key => ({
                                key,
                                critical: { doc_count: options.findingCritical ?? 2 },
                                high: { doc_count: options.findingHigh ?? 3 },
                            })),
                        },
                    },
                })
            );
            return;
        }

        json(
            res,
            200,
            indexResponse({
                hits: {
                    hits: (options.findingHits ?? [
                        {
                            _id: 'doc-1',
                            _source: {
                                '@timestamp': '2026-01-01T00:00:00Z',
                                wazuh: {
                                    agent: { id: '1', name: 'pc' },
                                    rule: {
                                        id: '5710',
                                        level: 'critical',
                                        title: 'Test rule',
                                        category: 'syslog',
                                        mitre: { technique: { id: ['T1110.001'] } },
                                    },
                                },
                            },
                        },
                    ]),
                },
            })
        );
    };
}

test('the indexer queries are fixed, case-insensitive and count by agent', async () => {
    resetWazuhCaches();
    const bodies = [];
    const server = await startHttpsServer(indexerHandler(bodies), CERT);
    const indexerConfig = config({
        apiUrl: server.url,
        indexerUrl: server.url,
        indexerUser: 'admin',
        indexerPassword: 'indexer-password',
    });

    try {
        const findings = await fetchWazuhFindings(indexerConfig, '12');
        assert.equal(findings.findings.length, 1);
        assert.equal(findings.findings[0].level, 'critical');
        assert.deepEqual(findings.findings[0].techniques, ['T1110.001']);

        const counts = await fetchWazuhFindingsCounts(indexerConfig, '12');
        assert.deepEqual(counts.byAgent.get('1'), { critical: 2, high: 3 });
        assert.equal(counts.present, true);
        assert.equal(counts.incomplete, false);

        const vulnerabilityCounts = await fetchWazuhVulnerabilityCounts(indexerConfig, '12');
        assert.deepEqual(vulnerabilityCounts.byAgent.get('1'), { critical: 2, high: 1 });

        const inventory = await fetchWazuhInventoryAgents(indexerConfig, '12');
        assert.deepEqual([...inventory.agents], ['1']);

        const vulnerabilities = await fetchWazuhVulnerabilities(indexerConfig, '12');
        assert.deepEqual(vulnerabilities.packages, [
            {
                agentId: '1',
                packageName: 'openssl',
                packageVersion: '1.2.3',
                worst: 'critical',
                cveIds: ['CVE-2024-1234'],
                count: 3,
            },
        ]);

        const checks = await fetchWazuhSca(indexerConfig, '12');
        assert.deepEqual(checks, [
            {
                agentId: '1',
                checkId: 'CIS-1',
                title: 'SSH root login',
                remediation: 'Set PermitRootLogin to no',
            },
        ]);

        assert.equal(bodies.length, 6);
        const byUrl = suffix => bodies.find(entry => entry.url.includes(suffix));

        const findingQuery = bodies.find(
            entry => entry.url.includes('wazuh-findings-v5*') && entry.body.size === 200
        );
        const findingCountQuery = bodies.find(
            entry => entry.url.includes('wazuh-findings-v5*') && entry.body.size === 0
        );
        const vulnerabilityQuery = bodies.find(
            entry =>
                entry.url.includes('wazuh-states-vulnerabilities*') &&
                entry.body.aggs?.by_agent?.aggs?.by_package
        );
        const vulnerabilityCountQuery = bodies.find(
            entry =>
                entry.url.includes('wazuh-states-vulnerabilities*') &&
                entry.body.aggs?.by_agent?.aggs?.critical
        );
        const scaQuery = byUrl('wazuh-states-sca*');
        const inventoryQuery = byUrl('wazuh-states-inventory-packages*');

        assert.ok(findingQuery);
        assert.ok(
            findingQuery.body._source.includes('source.ip'),
            'findings query must request source.ip'
        );
        assert.ok(
            findingQuery.body._source.includes('user.name'),
            'findings query must request user.name'
        );
        assert.ok(findingQuery.url.includes('ignore_unavailable=true'));
        assert.ok(findingQuery.url.includes('allow_no_indices=true'));
        assert.deepEqual(findingQuery.body.query.bool.filter[1], {
            bool: {
                should: [
                    {
                        term: {
                            'wazuh.rule.level': {
                                value: 'critical',
                                case_insensitive: true,
                            },
                        },
                    },
                    {
                        term: {
                            'wazuh.rule.level': {
                                value: 'high',
                                case_insensitive: true,
                            },
                        },
                    },
                    {
                        term: {
                            'wazuh.rule.level': {
                                value: 'medium',
                                case_insensitive: true,
                            },
                        },
                    },
                ],
                minimum_should_match: 1,
            },
        });
        assert.deepEqual(findingQuery.body.query.bool.filter[2], {
            term: { 'wazuh.agent.id': '12' },
        });
        assert.deepEqual(findingQuery.body.query.bool.filter[0], {
            range: { '@timestamp': { gte: 'now-7d', lte: 'now' } },
        });

        assert.ok(findingCountQuery);
        assert.equal(findingCountQuery.body.aggs.by_agent.terms.size, 5000);
        assert.deepEqual(findingCountQuery.body.aggs.by_agent.aggs.critical, {
            filter: {
                term: {
                    'wazuh.rule.level': { value: 'critical', case_insensitive: true },
                },
            },
        });
        assert.deepEqual(findingCountQuery.body.aggs.by_agent.aggs.high, {
            filter: {
                term: {
                    'wazuh.rule.level': { value: 'high', case_insensitive: true },
                },
            },
        });

        assert.ok(vulnerabilityQuery);
        assert.deepEqual(vulnerabilityQuery.body.query.bool.must_not, [
            { term: { 'vulnerability.under_evaluation': true } },
        ]);
        assert.deepEqual(vulnerabilityQuery.body.query.bool.should, [
            {
                term: {
                    'vulnerability.severity': {
                        value: 'critical',
                        case_insensitive: true,
                    },
                },
            },
            {
                term: {
                    'vulnerability.severity': {
                        value: 'high',
                        case_insensitive: true,
                    },
                },
            },
        ]);

        assert.ok(vulnerabilityCountQuery);
        assert.equal(vulnerabilityCountQuery.body.aggs.by_agent.terms.size, 5000);
        assert.deepEqual(
            vulnerabilityCountQuery.body.aggs.by_agent.aggs.critical.aggs.packages,
            { cardinality: { field: 'package.name' } }
        );

        assert.ok(inventoryQuery);
        assert.equal(inventoryQuery.body.aggs.by_agent.terms.size, 5000);
        assert.deepEqual(inventoryQuery.body.query.bool.filter, [
            { term: { 'wazuh.agent.id': '12' } },
        ]);

        assert.ok(scaQuery);
        assert.deepEqual(scaQuery.body.query.bool.filter[0], {
            term: {
                'check.result': { value: 'Failed', case_insensitive: true },
            },
        });
    } finally {
        await server.close();
    }
});

test('vulnerability hits query: page 5000, nested _source, under_evaluation included', () => {
    const query = buildVulnerabilityHitsQuery('002', null);
    assert.equal(query.size, 5000);
    assert.ok(query._source.includes('vulnerability.score.base'));
    assert.ok(query._source.includes('vulnerability.scanner.condition'));
    assert.ok(query._source.includes('vulnerability.detected_at'));
    assert.ok(query._source.includes('vulnerability.published_at'));
    assert.ok(query._source.includes('vulnerability.under_evaluation'));
    assert.ok(query._source.includes('host.os.kernel'));
    assert.equal('must_not' in query.query.bool, false);
    const paged = buildVulnerabilityHitsQuery(null, [1, 'abc']);
    assert.deepEqual(paged.search_after, [1, 'abc']);
});

test('vulnerability records are cached 5 minutes per agent filter, one shared request', async () => {
    resetWazuhCaches();
    const handler = (req, res, body) => {
        const parsed = JSON.parse(body || '{}');
        if (parsed.search_after) {
            json(res, 200, { _shards: { total: 1, failed: 0 }, hits: { total: { value: 1, relation: 'eq' }, hits: [] } });
        } else {
            json(res, 200, {
                _shards: { total: 1, failed: 0 },
                hits: {
                    total: { value: 1, relation: 'eq' },
                    hits: [{ _id: 'a', sort: [1, 'a'], _source: { wazuh: { agent: { id: '002', name: 'x' } }, package: { name: 'openssl', version: '1' }, vulnerability: { id: 'CVE-2026-0001', severity: 'high', score: { base: 7.5, version: '3.0' }, scanner: { condition: 'Fixed in 2' }, detected_at: '2026-01-02T00:00:00Z', published_at: '2026-01-01T00:00:00Z' } } }],
                },
            });
        }
    };
    const server = await startHttpsServer(handler, CERT);
    try {
        const indexerConfig = config({
            apiUrl: server.url, indexerUrl: server.url, indexerUser: 'admin', indexerPassword: 'indexer-password',
        });
        const first = await fetchVulnerabilityRecords(indexerConfig, '002', 1000);
        assert.equal(first.records.length, 1);
        assert.equal(first.records[0].scoreBase, 7.5);
        const calls = server.calls.filter(call => call.url.includes('_search')).length;
        const second = await fetchVulnerabilityRecords(indexerConfig, '002', 1000 + 60_000);
        assert.equal(second.records.length, 1);
        assert.equal(server.calls.filter(call => call.url.includes('_search')).length, calls);
        // A different agent filter is a different cache entry.
        await fetchVulnerabilityRecords(indexerConfig, '001', 1000 + 60_000);
        assert.ok(server.calls.filter(call => call.url.includes('_search')).length > calls);
        // After 5 minutes the entry expires.
        await fetchVulnerabilityRecords(indexerConfig, '002', 1000 + 5 * 60_000 + 1);
        assert.ok(server.calls.filter(call => call.url.includes('_search')).length > calls + 1);
    } finally {
        await server.close();
    }
});

test('the indexer test uses an empty findings query', async () => {
    resetWazuhCaches();
    const bodies = [];
    const server = await startHttpsServer(indexerHandler(bodies), CERT);
    try {
        const result = await testWazuhIndexer(
            config({
                apiUrl: server.url,
                indexerUrl: server.url,
                indexerUser: 'admin',
                indexerPassword: 'indexer-password',
            })
        );
        assert.equal(result.ok, true);
        assert.equal(bodies[0].body.size, 0);
        assert.deepEqual(bodies[0].body.query.bool.filter[0], {
            term: {
                'wazuh.rule.level': { value: 'critical', case_insensitive: true },
            },
        });
    } finally {
        await server.close();
    }
});

test('missing indices and incomplete answers are detected', () => {
    const missing = parseFindingsCounts({
        _shards: { total: 0, failed: 0 },
        timed_out: false,
        aggregations: { by_agent: { sum_other_doc_count: 0, buckets: [] } },
    });
    assert.equal(missing.present, false);
    assert.equal(missing.incomplete, false);

    const timedOut = parseFindingsCounts({
        _shards: { total: 2, failed: 0 },
        timed_out: true,
        aggregations: { by_agent: { sum_other_doc_count: 0, buckets: [] } },
    });
    assert.equal(timedOut.present, true);
    assert.equal(timedOut.incomplete, true);

    const capped = parseFindingsCounts({
        _shards: { total: 2, failed: 0 },
        timed_out: false,
        aggregations: { by_agent: { sum_other_doc_count: 1, buckets: [] } },
    });
    assert.equal(capped.incomplete, true);

    const failedShard = parseFindingsCounts({
        _shards: { total: 2, failed: 1 },
        timed_out: false,
        aggregations: { by_agent: { sum_other_doc_count: 0, buckets: [] } },
    });
    assert.equal(failedShard.incomplete, true);

    const inventory = parseInventoryAgents({
        _shards: { total: 0, failed: 0 },
        aggregations: { by_agent: { sum_other_doc_count: 0, buckets: [] } },
    });
    assert.equal(inventory.present, false);

    assert.deepEqual(
        parseVulnerabilityCounts({
            _shards: { total: 1, failed: 0 },
            aggregations: {
                by_agent: {
                    sum_other_doc_count: 0,
                    buckets: [
                        {
                            key: '1',
                            critical: { doc_count: 2, packages: { value: 2 } },
                            high: { doc_count: 1, packages: { value: 1 } },
                        },
                    ],
                },
            },
        }).byAgent.get('1'),
        { critical: 2, high: 1 }
    );
});

test('one agent light calculation covers >100 agents, missing data and inventory', () => {
    const now = Date.parse('2026-01-10T12:00:00Z');
    const base = {
        status: 'active',
        lastSeen: now,
        now,
        indexerConfigured: true,
        agentId: '150',
        findings: {
            present: true,
            incomplete: false,
            byAgent: new Map([['150', { critical: 1, high: 0 }]]),
        },
        vulnerabilities: {
            present: true,
            incomplete: false,
            byAgent: new Map([['150', { critical: 0, high: 0 }]]),
        },
        inventory: {
            present: true,
            incomplete: false,
            agents: new Set(['150']),
        },
    };

    const red = computeWazuhAgentLight(base);
    assert.equal(red.light, 'red');
    assert.equal(red.hasIndexerData, true);
    assert.equal(red.criticalFindings, 1);

    // Beyond the first 100 agents: the size-5000 bucket still counts it.
    const beyond = computeWazuhAgentLight({
        ...base,
        findings: { ...base.findings, byAgent: new Map([['150', { critical: 0, high: 0 }]]) },
    });
    assert.equal(beyond.light, 'green');
    assert.equal(beyond.hasIndexerData, true);

    // Incomplete answer: an agent with its own bucket keeps its evidence.
    const ownEvidence = computeWazuhAgentLight({
        ...base,
        findings: { ...base.findings, incomplete: true },
    });
    assert.equal(ownEvidence.light, 'red');
    assert.equal(ownEvidence.hasIndexerData, false);

    // Incomplete answer without own evidence: grey, never green.
    const noEvidence = computeWazuhAgentLight({
        ...base,
        findings: {
            present: true,
            incomplete: true,
            byAgent: new Map(),
        },
        vulnerabilities: {
            present: true,
            incomplete: false,
            byAgent: new Map(),
        },
    });
    assert.equal(noEvidence.light, 'grey');
    assert.equal(noEvidence.hasIndexerData, false);
    assert.equal(noEvidence.sentenceKey, 'wazuh.sentence.no_data');

    // A known critical finding stays visible although another index is missing.
    const partial = computeWazuhAgentLight({
        ...base,
        vulnerabilities: { present: false, incomplete: false, byAgent: new Map() },
    });
    assert.equal(partial.light, 'red');
    assert.equal(partial.criticalFindings, 1);

    // A missing index is never green for anybody.
    const missingIndex = computeWazuhAgentLight({
        ...base,
        findings: { ...base.findings, byAgent: new Map() },
        vulnerabilities: { present: false, incomplete: false, byAgent: new Map() },
    });
    assert.equal(missingIndex.light, 'grey');
    assert.equal(missingIndex.hasIndexerData, false);

    // No package document for this agent: not inventoried, so grey.
    const notInventoried = computeWazuhAgentLight({
        ...base,
        findings: { ...base.findings, byAgent: new Map() },
        vulnerabilities: { ...base.vulnerabilities, byAgent: new Map() },
        inventory: { present: true, incomplete: false, agents: new Set() },
    });
    assert.equal(notInventoried.light, 'grey');
    assert.equal(notInventoried.sentenceKey, 'wazuh.sentence.no_data');

    // Indexer off: its own sentence, still never green.
    const off = computeWazuhAgentLight({
        ...base,
        indexerConfigured: false,
        findings: { present: false, incomplete: false, byAgent: new Map() },
        vulnerabilities: { present: false, incomplete: false, byAgent: new Map() },
        inventory: { present: false, incomplete: false, agents: new Set() },
    });
    assert.equal(off.light, 'grey');
    assert.equal(off.sentenceKey, 'wazuh.sentence.no_indexer_data');

    // Everything complete, zero problems and inventoried: green.
    const green = computeWazuhAgentLight({
        ...base,
        findings: { ...base.findings, byAgent: new Map([['150', { critical: 0, high: 0 }]]) },
    });
    assert.equal(green.light, 'green');
});

test('vulnerable programs are filtered to critical/high and sorted worst first', async () => {
    resetWazuhCaches();
    const handler = (req, res, body) => {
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
                            os: { name: 'Ubuntu', version: '24.04', platform: 'ubuntu' },
                        },
                    ],
                    total_affected_items: 1,
                },
            });
            return;
        }

        const query = body ? JSON.parse(body) : null;
        if (req.url.includes('wazuh-states-inventory-packages')) {
            json(res, 200, indexResponse({
                aggregations: { by_agent: { sum_other_doc_count: 0, buckets: [{ key: '1', doc_count: 1 }] } },
            }));
            return;
        }
        if (req.url.includes('wazuh-states-sca')) {
            json(res, 200, indexResponse({ hits: { hits: [] } }));
            return;
        }
        if (req.url.includes('wazuh-states-vulnerabilities')) {
            if (query?.aggs?.by_agent?.aggs?.critical) {
                json(res, 200, indexResponse({
                    aggregations: {
                        by_agent: {
                            sum_other_doc_count: 0,
                            buckets: [{ key: '1', critical: { doc_count: 1, packages: { value: 1 } }, high: { doc_count: 1, packages: { value: 1 } } }],
                        },
                    },
                }));
                return;
            }
            const pkg = (name, severity) => ({
                key: name,
                doc_count: 1,
                worst_severity: { buckets: [{ key: severity, doc_count: 1 }] },
                cves: { buckets: [] },
                version: { hits: { hits: [{ _source: { package: { version: '1.0' } } }] } },
            });
            json(res, 200, indexResponse({
                hits: { hits: [] },
                aggregations: {
                    by_agent: {
                        sum_other_doc_count: 0,
                        buckets: [
                            {
                                key: '1',
                                by_package: {
                                    // Deliberately high first: the display sorts.
                                    buckets: [pkg('zlib', 'High'), pkg('openssl', 'Critical')],
                                },
                            },
                        ],
                    },
                },
            }));
            return;
        }
        if (query?.size === 0 && query?.aggs?.by_agent) {
            json(res, 200, indexResponse({
                aggregations: {
                    by_agent: {
                        sum_other_doc_count: 0,
                        buckets: [{ key: '1', critical: { doc_count: 0 }, high: { doc_count: 0 } }],
                    },
                },
            }));
            return;
        }
        json(res, 200, indexResponse({ hits: { hits: [] } }));
    };

    const server = await startHttpsServer(handler, CERT);
    try {
        const overview = await buildWazuhOverview(
            config({
                apiUrl: server.url,
                indexerUrl: server.url,
                indexerUser: 'admin',
                indexerPassword: 'indexer-password',
            }),
            Date.parse('2026-01-10T12:00:00Z')
        );
        assert.deepEqual(
            overview.vulnerablePackages.map(pkg => [pkg.packageName, pkg.worst]),
            [
                ['openssl', 'critical'],
                ['zlib', 'high'],
            ]
        );
    } finally {
        await server.close();
    }
});

test('a failing agent list is reported as a manager failure', async () => {
    resetWazuhCaches();
    const server = await startHttpsServer(managerHandler({ agentsStatus: 403 }), CERT);
    try {
        const overview = await buildWazuhOverview(config({ apiUrl: server.url }));
        assert.deepEqual(overview.manager, { ok: false, code: 'missing_permission' });
        assert.deepEqual(overview.agents, []);
        assert.equal(overview.indexer.configured, false);
    } finally {
        await server.close();
    }
});

test('the detail page uses the same count data as the overview', async () => {
    resetWazuhCaches();
    const handler = (req, res, body) => {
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
                            os: { name: 'Ubuntu', version: '24.04', platform: 'ubuntu' },
                        },
                    ],
                    total_affected_items: 1,
                },
            });
            return;
        }

        const query = body ? JSON.parse(body) : null;
        if (req.url.includes('wazuh-states-inventory-packages')) {
            json(res, 200, indexResponse({
                aggregations: { by_agent: { sum_other_doc_count: 0, buckets: [{ key: '1', doc_count: 1 }] } },
            }));
            return;
        }
        if (req.url.includes('wazuh-states-vulnerabilities')) {
            json(res, 200, indexResponse({
                hits: { hits: [] },
                aggregations: {
                    by_agent: {
                        sum_other_doc_count: 0,
                        buckets: query?.aggs?.by_agent?.aggs?.critical
                            ? [{ key: '1', critical: { doc_count: 0, packages: { value: 0 } }, high: { doc_count: 0, packages: { value: 0 } } }]
                            : [],
                    },
                },
            }));
            return;
        }
        if (req.url.includes('wazuh-states-sca')) {
            json(res, 200, indexResponse({ hits: { hits: [] } }));
            return;
        }
        if (query?.size === 0 && query?.aggs?.by_agent) {
            json(res, 200, indexResponse({
                aggregations: {
                    by_agent: {
                        sum_other_doc_count: 0,
                        buckets: [{ key: '1', critical: { doc_count: 1 }, high: { doc_count: 0 } }],
                    },
                },
            }));
            return;
        }
        // The capped display list is empty, but the counts say critical = 1.
        json(res, 200, indexResponse({ hits: { hits: [] } }));
    };

    const server = await startHttpsServer(handler, CERT);
    try {
        const detail = await loadWazuhAgentDetail(
            config({
                apiUrl: server.url,
                indexerUrl: server.url,
                indexerUser: 'admin',
                indexerPassword: 'indexer-password',
            }),
            '1',
            Date.parse('2026-01-10T12:00:00Z')
        );
        assert.ok(detail);
        assert.deepEqual(detail.findings, []);
        assert.equal(detail.light, 'red');
        assert.equal(detail.hasIndexerData, true);
    } finally {
        await server.close();
    }
});

test('malformed finding documents are skipped, clipped and cleaned', () => {
    const result = parseFindingsResponse({
        hits: {
            hits: [
                {
                    _id: 'good',
                    _source: {
                        '@timestamp': '2026-01-01T00:00:00Z',
                        wazuh: {
                            agent: { id: '1', name: 'pc\u0000name' },
                            rule: {
                                id: '100',
                                level: 'High',
                                title: `${'x'.repeat(400)}\u0000${'y'.repeat(20)}`,
                                category: 42,
                                mitre: {
                                    technique: {
                                        id: ['T1110.001', 'T9999', 'garbage', 42],
                                    },
                                },
                            },
                        },
                        source: { ip: '203.0.113.9' },
                        user: { name: 'alice' },
                    },
                },
                { _source: { wazuh: { rule: { level: 42 } } } },
                { _source: { wazuh: { rule: { level: 'low', title: 'not collected' } } } },
                { _id: 'no-source' },
                'garbage',
            ],
        },
        aggregations: {
            by_agent_level: {
                buckets: [
                    {
                        key: '1',
                        level: {
                            buckets: [
                                { key: 'critical', doc_count: 2 },
                                { key: 'weird', doc_count: 4 },
                                { key: 'high', doc_count: 'x' },
                            ],
                        },
                    },
                    'garbage',
                ],
            },
        },
    });

    assert.equal(result.findings.length, 1);
    const finding = result.findings[0];
    assert.equal(finding.level, 'high');
    assert.equal(finding.title.length, 300);
    assert.ok(!finding.title.includes('\u0000'));
    assert.equal(finding.agentName, 'pc name');
    assert.equal(finding.sourceIp, '203.0.113.9');
    assert.equal(finding.userName, 'alice');
    assert.deepEqual(finding.techniques, ['T1110.001', 'T9999']);
    assert.deepEqual(result.byAgentLevel['1'], {
        critical: 2,
        high: 0,
        medium: 0,
        low: 0,
        info: 0,
        informational: 0,
    });
});

test('malformed vulnerability aggregations do not throw', () => {
    const result = parseVulnerabilitiesResponse({
        aggregations: {
            by_agent: {
                buckets: [
                    { key: '1', by_package: { buckets: 'nope' } },
                    {
                        key: '2',
                        by_package: {
                            buckets: [
                                { key: '', doc_count: 1 },
                                { key: 42, doc_count: 1 },
                                'garbage',
                                {
                                    key: 'libc',
                                    doc_count: -1,
                                    worst_severity: { buckets: [{ key: 'unknown' }, 'x'] },
                                    cves: { buckets: [{ key: 'CVE-2025-0001' }, { key: 'nope' }] },
                                    version: { hits: { hits: 'nope' } },
                                },
                            ],
                        },
                    },
                    'garbage',
                ],
            },
        },
    });

    assert.equal(result.packages.length, 1);
    assert.equal(result.packages[0].packageName, 'libc');
    assert.equal(result.packages[0].packageVersion, '');
    assert.equal(result.packages[0].worst, 'low');
    assert.deepEqual(result.packages[0].cveIds, ['CVE-2025-0001']);
    assert.equal(result.packages[0].count, 0);

    assert.deepEqual(parseVulnerabilitiesResponse({}), { packages: [] });
    assert.deepEqual(parseVulnerabilitiesResponse(null), { packages: [] });
});

test('malformed SCA documents do not throw', () => {
    assert.deepEqual(
        parseScaResponse({
            hits: {
                hits: [
                    { _source: { wazuh: { agent: { id: 7 } }, check: { id: 1 } } },
                    'garbage',
                    { _source: { wazuh: { agent: { id: '1' } }, check: { id: 2 } } },
                ],
            },
        }),
        []
    );
    assert.deepEqual(parseScaResponse('nope'), []);
});

test('active responses use _create and an ids _search, never _doc', async () => {
    const bodies = [];
    let createStatus = 201;
    let searchHits = [{ _id: 'doc-1', _source: { wazuh: {} } }];
    const server = await startHttpsServer((req, res, body) => {
        const parsed = body ? JSON.parse(body) : null;
        bodies.push({ method: req.method, url: req.url, body: parsed });
        if (req.url.includes('wazuh-active-responses/_search')) {
            // Strict like the real indexer: unknown top-level keys -> 400.
            for (const key of Object.keys(parsed ?? {})) {
                if (!['size', 'query', '_source', 'sort', 'aggs'].includes(key)) {
                    json(res, 400, { error: `unknown key ${key}` });
                    return;
                }
            }
            json(res, 200, indexResponse({ hits: { hits: searchHits } }));
            return;
        }
        if (req.url.includes('wazuh-active-responses/_create/')) {
            json(res, createStatus, { result: 'created' });
            return;
        }
        json(res, 404, { error: 'not found' });
    }, CERT);
    const indexerConfig = config({
        apiUrl: server.url,
        indexerUrl: server.url,
        indexerUser: 'admin',
        indexerPassword: 'indexer-password',
    });
    try {
        assert.equal(
            await createWazuhActiveResponse(indexerConfig, 'doc-1', { '@timestamp': 'x' }),
            201
        );
        createStatus = 409;
        assert.equal(
            await createWazuhActiveResponse(indexerConfig, 'doc-1', { '@timestamp': 'x' }),
            409
        );
        createStatus = 500;
        assert.equal(
            await createWazuhActiveResponse(indexerConfig, 'doc-1', { '@timestamp': 'x' }),
            500
        );
        const found = await getWazuhActiveResponse(indexerConfig, 'doc-1');
        assert.equal(found._id, 'doc-1');
        searchHits = [];
        assert.equal(await getWazuhActiveResponse(indexerConfig, 'doc-2'), null);
        const search = bodies.find(entry => entry.url.includes('_search'));
        assert.equal(search.method, 'POST');
        assert.deepEqual(search.body, { size: 1, query: { ids: { values: ['doc-1'] } } });
        assert.ok(!bodies.some(entry => entry.url.includes('/_doc/')));
    } finally {
        await server.close();
    }
});
