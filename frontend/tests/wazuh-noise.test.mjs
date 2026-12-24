import test from 'node:test';
import assert from 'node:assert/strict';

import {
    buildDockerdPidsQuery,
    buildEfiCandidatesQuery,
    buildEfiVerifyQuery,
    EFI_HIDDEN_FILES_PATTERN,
    efiHitsAreKnownNoise,
    emptyWazuhNoiseContext,
    noiseCountFilters,
    noiseExclusionQuery,
    noiseKindClause,
    parseDockerdPids,
    parseEfiCandidateAgents,
    parseEfiVerification,
} from '../lib/wazuh-noise.ts';
import { fetchWazuhNoiseContext, resetWazuhCaches } from '../lib/wazuh-client.ts';
import { createCertificate, json, startHttpsServer } from './wazuh-utils.mjs';

const CERT = await createCertificate();
const CRITICAL = {
    term: { 'wazuh.rule.level': { value: 'critical', case_insensitive: true } },
};

function contextWithPids(pidsByAgent) {
    const context = emptyWazuhNoiseContext();
    for (const [agentId, pids] of Object.entries(pidsByAgent)) context.dockerPids.set(agentId, pids);
    return context;
}

function indexerConfig(url) {
    return {
        apiUrl: url,
        apiUser: 'wazuh',
        apiPassword: 'manager-password',
        indexerUrl: url,
        indexerUser: 'admin',
        indexerPassword: 'indexer-password',
        caPem: CERT.cert,
        skipTlsVerify: false,
        agentAddress: 'localhost',
    };
}

test('every noise filter carries the critical guard', () => {
    const context = contextWithPids({ '1': [42] });
    context.efiNoiseAgents.add('1');

    const query = noiseExclusionQuery(context);
    assert.ok(query);
    assert.deepEqual(query.bool.must_not[0], CRITICAL);

    for (const { filter } of noiseCountFilters(context)) {
        assert.deepEqual(filter.bool.must_not[0], CRITICAL);
    }

    assert.ok(noiseExclusionQuery(context));

    // Without prep data only the globally applicable kinds remain.
    const bare = noiseExclusionQuery(emptyWazuhNoiseContext());
    assert.ok(bare);
    const bareText = JSON.stringify(bare);
    assert.ok(!bareText.includes('process.parent.pid'));
    assert.ok(!bareText.includes('/boot/efi'));
});

test('the firewall noise needs a known dockerd parent pid, never the name iptables', () => {
    const context = contextWithPids({ '1': [42] });
    const clause = noiseKindClause('docker_firewall', context);
    assert.ok(clause);

    const text = JSON.stringify(clause);
    assert.ok(text.includes('"wazuh.agent.id":"1"'));
    assert.ok(text.includes('"wazuh.integration.name":"auditd"'));
    assert.ok(text.includes('"process.parent.pid":[42]'));
    assert.ok(text.includes('firewall-rule-added'));
    assert.ok(text.includes('firewall-rule-modified'));
    assert.ok(text.includes('firewall-rule-deleted'));
    assert.ok(!text.includes('iptables'));

    // A document with an unknown parent pid (99) is not matched by this list.
    assert.ok(!JSON.stringify(clause).includes('"99"'));

    // No known pid for the agent: nothing is noise for it.
    assert.equal(noiseKindClause('docker_firewall', context, '2'), null);
    assert.equal(noiseKindClause('docker_firewall', emptyWazuhNoiseContext()), null);
});

test('docker and database file wildcards cover the known paths but not volumes', () => {
    const docker = JSON.stringify(noiseKindClause('docker_files', emptyWazuhNoiseContext()));
    assert.ok(docker.includes('*/overlay2/*'));
    assert.ok(docker.includes('.*/containers/[0-9a-f]{64}/.*'));
    assert.ok(docker.includes('*/network/files/local-kv.db'));
    assert.ok(!docker.includes('volumes'));

    const database = JSON.stringify(noiseKindClause('database_files', emptyWazuhNoiseContext()));
    assert.ok(database.includes('*/pg_wal/*'));
    assert.ok(database.includes('*-wal'));
    assert.ok(database.includes('*-shm'));
    assert.ok(database.includes('*-journal'));
});

test('the interface noise is only dockerd on veth interfaces', () => {
    const text = JSON.stringify(noiseKindClause('docker_network', emptyWazuhNoiseContext()));
    assert.ok(text.includes('/usr/bin/dockerd'));
    assert.ok(text.includes('network-interface-modified'));
    assert.ok(text.includes('"prefix":{"interface.name":"veth"}'));
});

test('EFI hits are noise only when every fetched line is the known false positive', () => {
    const good = "Files hidden inside directory '/boot/efi/EFI/BOOT'. Link count does not match number of files (2,1).";
    const goodRoot = "Files hidden inside directory '/boot/efi'. Link count does not match number of files (3,1).";
    const bad = "Files hidden inside directory '/boot/efi/EFI/secret'. Link count does not match number of files (2,1).\u0000malware";

    assert.ok(EFI_HIDDEN_FILES_PATTERN.test(good));
    assert.ok(EFI_HIDDEN_FILES_PATTERN.test(goodRoot));
    assert.ok(!EFI_HIDDEN_FILES_PATTERN.test(bad));

    assert.equal(efiHitsAreKnownNoise(2, [good, goodRoot]), true);
    // One different line refuses the whole agent.
    assert.equal(efiHitsAreKnownNoise(2, [good, bad]), false);
    // More hits than the verification can read refuse the agent.
    assert.equal(efiHitsAreKnownNoise(201, [good]), false);
    assert.equal(efiHitsAreKnownNoise(0, []), false);
    // Fewer fetched lines than the reported total cannot prove anything.
    assert.equal(efiHitsAreKnownNoise(2, [good]), false);
});

test('the preparatory answers are parsed defensively', () => {
    assert.deepEqual(
        [...parseDockerdPids({
            aggregations: {
                by_agent: {
                    buckets: [
                        { key: '1', pids: { buckets: [{ key: '42' }, { key: '99' }, { key: '42' }] } },
                        { key: 'nope', pids: { buckets: [{ key: '1' }] } },
                        'garbage',
                    ],
                },
            },
        })],
        [['1', [42, 99]]]
    );
    assert.equal(parseDockerdPids(null).size, 0);

    assert.deepEqual(
        parseEfiCandidateAgents({
            aggregations: { by_agent: { buckets: [{ key: '3' }, { key: '3' }, { key: 7 }] } },
        }),
        ['3', '7']
    );
    assert.deepEqual(parseEfiCandidateAgents('nope'), []);

    const parsed = parseEfiVerification({
        hits: {
            total: { value: 1, relation: 'eq' },
            hits: [
                { _source: { 'event.original': 'line a' } },
                { _source: { event: { original: 'line b' } } },
                'garbage',
            ],
        },
    });
    assert.equal(parsed.total, 1);
    assert.deepEqual(parsed.originals, ['line a', 'line b']);
    assert.equal(parsed.partial, false);

    assert.deepEqual(parseEfiVerification({}), {
        total: 0,
        originals: [],
        partial: false,
    });
    assert.deepEqual(parseDockerdPids({ hits: 'nope' }).size, 0);
    assert.deepEqual(parseEfiCandidateAgents({ aggregations: { by_agent: { buckets: 'x' } } }), []);
});

test('numeric aggregation keys are read, not dropped', () => {
    // process.pid is numeric in the real index: bucket keys are JSON numbers.
    const pids = parseDockerdPids({
        aggregations: {
            by_agent: {
                buckets: [
                    { key: 1, pids: { buckets: [{ key: 4242 }, { key: '4711' }] } },
                ],
            },
        },
    });
    assert.deepEqual([...pids], [['1', [4242, 4711]]]);

    assert.deepEqual(
        parseEfiCandidateAgents({ aggregations: { by_agent: { buckets: [{ key: 7 }] } } }),
        ['7']
    );
});

test('docker and database noise never matches below a system directory', () => {
    for (const kind of ['docker_files', 'database_files']) {
        const clause = noiseKindClause(kind, emptyWazuhNoiseContext());
        assert.deepEqual(
            clause.bool.must_not.map(entry => entry.prefix['file.path']),
            ['/etc/', '/usr/', '/bin/', '/sbin/', '/lib', '/boot/', '/root/', '/opt/'],
            kind
        );
    }
});

test('a partial EFI answer is never noise', () => {
    const good = "Files hidden inside directory '/boot/efi/EFI/BOOT'. Link count does not match number of files (2,1).";
    assert.equal(efiHitsAreKnownNoise(1, [good]), true);
    assert.equal(efiHitsAreKnownNoise(1, [good], true), false);

    const failedShard = parseEfiVerification({
        _shards: { total: 2, failed: 1 },
        hits: { total: 1, hits: [{ _source: { 'event.original': good } }] },
    });
    assert.equal(failedShard.partial, true);
    assert.equal(
        efiHitsAreKnownNoise(failedShard.total, failedShard.originals, failedShard.partial),
        false
    );

    const timedOut = parseEfiVerification({
        timed_out: true,
        hits: { total: 1, hits: [{ _source: { 'event.original': good } }] },
    });
    assert.equal(timedOut.partial, true);
    assert.equal(
        efiHitsAreKnownNoise(timedOut.total, timedOut.originals, timedOut.partial),
        false
    );
});

test('the query shapes follow the fixed field names', () => {
    const pids = buildDockerdPidsQuery(Date.parse('2026-01-10T12:00:00Z'));
    assert.equal(pids.size, 0);
    assert.deepEqual(pids.query.bool.filter[1], {
        term: { 'process.executable': '/usr/bin/dockerd' },
    });
    assert.equal(pids.aggs.by_agent.aggs.pids.terms.size, 50);

    const candidates = buildEfiCandidatesQuery(1, 2);
    assert.equal(candidates.aggs.by_agent.terms.size, 50);

    const verify = buildEfiVerifyQuery('1', 1, 2);
    assert.equal(verify.size, 200);
    assert.deepEqual(verify._source, ['event.original']);
});

test('a failed preparatory query means no noise, never a failing overview', async () => {
    resetWazuhCaches();
    const server = await startHttpsServer((req, res) => {
        json(res, 500, { error: 1 });
    }, CERT);
    try {
        const context = await fetchWazuhNoiseContext(
            indexerConfig(server.url),
            Date.parse('2026-01-01T00:00:00Z'),
            Date.parse('2026-01-10T00:00:00Z')
        );
        assert.equal(context.dockerPids.size, 0);
        assert.equal(context.efiNoiseAgents.size, 0);
    } finally {
        await server.close();
    }
});

function noiseServer(handler) {
    return startHttpsServer((req, res, body) => {
        const query = JSON.parse(body);
        if (req.url.includes('wazuh-findings-v5*')) {
            handler(query, res);
            return;
        }
        json(res, 404, { error: 1 });
    }, CERT);
}

test('an agent with one differing EFI line is not noise', async () => {
    resetWazuhCaches();
    const good = "Files hidden inside directory '/boot/efi/EFI/BOOT'. Link count does not match number of files (2,1).";
    const bad = "Files hidden inside directory '/boot/efi/EFI/x'. Link count does not match number of files (3,1).\n/bin/evil";
    const server = await noiseServer((query, res) => {
        if (query.aggs?.by_agent?.aggs?.pids) {
            json(res, 200, { aggregations: { by_agent: { buckets: [] } } });
            return;
        }
        if (query._source) {
            json(res, 200, {
                hits: {
                    total: { value: 2, relation: 'eq' },
                    hits: [
                        { _source: { 'event.original': good } },
                        { _source: { 'event.original': bad } },
                    ],
                },
            });
            return;
        }
        json(res, 200, { aggregations: { by_agent: { buckets: [{ key: '5' }] } } });
    });

    try {
        const context = await fetchWazuhNoiseContext(indexerConfig(server.url), 1, 2);
        assert.equal(context.efiNoiseAgents.has('5'), false);
    } finally {
        await server.close();
    }
});

test('a fully verified EFI agent becomes noise and no critical is ever excluded', async () => {
    resetWazuhCaches();
    const good = "Files hidden inside directory '/boot/efi/EFI/BOOT'. Link count does not match number of files (2,1).";
    const server = await noiseServer((query, res) => {
        if (query.aggs?.by_agent?.aggs?.pids) {
            json(res, 200, {
                aggregations: {
                    by_agent: {
                        buckets: [{ key: '5', pids: { buckets: [{ key: '4711' }] } }],
                    },
                },
            });
            return;
        }
        if (query._source) {
            json(res, 200, {
                hits: {
                    total: { value: 1, relation: 'eq' },
                    hits: [{ _source: { 'event.original': good } }],
                },
            });
            return;
        }
        json(res, 200, { aggregations: { by_agent: { buckets: [{ key: '5' }] } } });
    });

    try {
        const context = await fetchWazuhNoiseContext(indexerConfig(server.url), 1, 2);
        assert.deepEqual([...context.efiNoiseAgents], ['5']);
        assert.deepEqual(context.dockerPids.get('5'), [4711]);

        const query = noiseExclusionQuery(context);
        assert.ok(JSON.stringify(query).includes('/boot/efi'));
        assert.deepEqual(query.bool.must_not[0], CRITICAL);
    } finally {
        await server.close();
    }
});
