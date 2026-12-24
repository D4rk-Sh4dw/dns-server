import test from 'node:test';
import assert from 'node:assert/strict';

import {
    buildGroupsQuery,
    buildGroupsSupportQuery,
    fetchWazuhGroups,
    groupFolder,
    parseGroupsResponse,
    parseGroupsSupport,
    ruleTitleWithoutPath,
} from '../lib/wazuh-groups.ts';
import { folderCoversSubfolders, mutePathClause } from '../lib/wazuh-folder.ts';
import { emptyWazuhNoiseContext } from '../lib/wazuh-noise.ts';

const BASE = Date.parse('2026-01-10T12:00:00Z');

function bucket(key, docCount, extra = {}) {
    return { key, doc_count: docCount, ...extra };
}

function timeBucket(ms) {
    return { value: ms, value_as_string: new Date(ms).toISOString() };
}

function ruleBucket(overrides = {}) {
    return {
        key: 'rule-1',
        doc_count: 10,
        level: { buckets: [bucket('high', 10)] },
        title: { buckets: [bucket('File modified - /srv/app/config.yml', 10)] },
        integration: { buckets: [bucket('wazuh-fim', 10)] },
        technique: { buckets: [bucket('T1070', 5), bucket('garbage', 5)] },
        first_seen: timeBucket(BASE - 5000),
        last_seen: timeBucket(BASE),
        ...overrides,
    };
}

function groupsAnswer(rules, overrides = {}) {
    return {
        _shards: { total: 1, failed: 0 },
        timed_out: false,
        aggregations: {
            by_agent: {
                sum_other_doc_count: 0,
                buckets: [
                    {
                        key: '1',
                        doc_count: 10,
                        agent_name: { buckets: [bucket('pc', 10)] },
                        by_rule: { sum_other_doc_count: 0, buckets: rules },
                    },
                    ...(overrides.extraAgents ?? []),
                ],
            },
            ...(overrides.aggregations ?? {}),
        },
    };
}

test('the folder of a file path follows the volume and segment rules', () => {
    assert.equal(groupFolder('/etc/passwd'), '/etc');
    assert.equal(groupFolder('/etc/ssh/sshd_config'), '/etc/ssh');
    assert.equal(groupFolder('/'), '/');
    assert.equal(groupFolder('/top.txt'), '/');
    assert.equal(groupFolder('/a/b/c/d/e/f.txt'), '/a/b/c/d');
    assert.equal(
        groupFolder('/var/lib/docker/volumes/db/_data/postgres/base/1'),
        '/var/lib/docker/volumes/db/_data'
    );
    // An inner "volumes" directory must not win over the real data root.
    assert.equal(
        groupFolder('/mnt/volumes/docker_data/volumes/example_db/_data/x/y'),
        '/mnt/volumes/docker_data/volumes/example_db/_data'
    );
    assert.equal(
        groupFolder('/mnt/data/volumes/_data/x'),
        '/mnt/data/volumes/_data'
    );
    assert.equal(groupFolder('volumes/db/_data/x'), '/');
    assert.equal(groupFolder(''), '/');
});

test('a file finding is split per folder and keeps its count', () => {
    const paths = {
        buckets: [
            bucket('/srv/app/config.yml', 1, {
                first_seen: timeBucket(BASE - 4000),
                last_seen: timeBucket(BASE - 1000),
            }),
            bucket('/srv/app/data/db.sqlite', 2, {
                first_seen: timeBucket(BASE - 3000),
                last_seen: timeBucket(BASE),
            }),
            bucket('/var/lib/docker/volumes/db/_data/pg/x', 1, {
                first_seen: timeBucket(BASE - 2000),
                last_seen: timeBucket(BASE - 500),
            }),
        ],
        // Documents beyond the 200 path buckets.
        sum_other_doc_count: 4,
    };

    const parsed = parseGroupsResponse(groupsAnswer([ruleBucket({ paths })]));
    assert.equal(parsed.truncated, true);

    const byFolder = new Map(parsed.groups.map(group => [group.folder, group]));
    assert.deepEqual([...byFolder.keys()].sort(), [
        '/srv/app',
        '/srv/app/data',
        '/var/lib/docker/volumes/db/_data',
        null,
    ]);

    const app = byFolder.get('/srv/app');
    assert.equal(app.count, 1);
    assert.equal(app.title, 'File modified');
    assert.deepEqual(app.examplePaths, ['/srv/app/config.yml']);
    assert.equal(app.firstSeen, BASE - 4000);
    assert.equal(app.lastSeen, BASE - 1000);
    assert.equal(app.agentName, 'pc');
    assert.deepEqual(app.techniques, ['T1070']);
    assert.equal(app.integration, 'wazuh-fim');

    const data = byFolder.get('/srv/app/data');
    assert.equal(data.count, 2);
    assert.deepEqual(data.examplePaths, ['/srv/app/data/db.sqlite']);
    // The path suffix is removed once per rule, for every folder.
    assert.equal(data.title, 'File modified');

    const volume = byFolder.get('/var/lib/docker/volumes/db/_data');
    assert.equal(volume.count, 1);
    assert.equal(volume.title, 'File modified');

    // 10 documents - 4 path docs - 4 beyond the cap = 2 without file.path.
    const leftovers = byFolder.get(null);
    assert.equal(leftovers.count, 6);
    assert.equal(leftovers.title, 'File modified');
    assert.deepEqual(leftovers.examplePaths, []);
    // A leftover must not be mutable: it would hide the whole rule.
    assert.equal(leftovers.mutable, false);
    assert.equal(app.mutable, true);
});

test('a rule without path buckets becomes one folderless group', () => {
    const parsed = parseGroupsResponse(
        groupsAnswer([
            ruleBucket({
                doc_count: 3,
                paths: { buckets: [], sum_other_doc_count: 0 },
            }),
        ])
    );
    assert.equal(parsed.groups.length, 1);
    assert.equal(parsed.groups[0].folder, null);
    assert.equal(parsed.groups[0].count, 3);
    assert.equal(parsed.groups[0].level, 'high');
    assert.equal(parsed.truncated, false);
});

test('groups sort by level then newest and cap at 200', () => {
    const rules = [
        ruleBucket({
            key: 'medium-rule',
            doc_count: 1,
            level: { buckets: [bucket('medium', 1)] },
            paths: { buckets: [], sum_other_doc_count: 0 },
        }),
        ruleBucket({
            key: 'critical-old',
            doc_count: 1,
            level: { buckets: [bucket('critical', 1)] },
            last_seen: timeBucket(BASE - 9000),
            paths: { buckets: [], sum_other_doc_count: 0 },
        }),
        ruleBucket({
            key: 'critical-new',
            doc_count: 1,
            level: { buckets: [bucket('Critical', 1)] },
            last_seen: timeBucket(BASE),
            paths: { buckets: [], sum_other_doc_count: 0 },
        }),
    ];
    const parsed = parseGroupsResponse(groupsAnswer(rules));
    assert.deepEqual(
        parsed.groups.map(group => group.ruleId),
        ['critical-new', 'critical-old', 'medium-rule']
    );

    const many = Array.from({ length: 205 }, (_, index) =>
        ruleBucket({
            key: `rule-${index}`,
            doc_count: 1,
            paths: { buckets: [], sum_other_doc_count: 0 },
        })
    );
    const capped = parseGroupsResponse(groupsAnswer(many));
    assert.equal(capped.groups.length, 200);
    assert.equal(capped.truncated, true);
});

test('capped agent and rule aggregations mark the list as truncated', () => {
    const cappedAgents = groupsAnswer([ruleBucket({ paths: { buckets: [] } })], {
        extraAgents: [],
    });
    cappedAgents.aggregations.by_agent.sum_other_doc_count = 3;
    assert.equal(parseGroupsResponse(cappedAgents).truncated, true);

    const cappedRules = groupsAnswer([
        ruleBucket({ paths: { buckets: [] } }),
    ]);
    cappedRules.aggregations.by_agent.buckets[0].by_rule.sum_other_doc_count = 2;
    assert.equal(parseGroupsResponse(cappedRules).truncated, true);

    const timedOut = groupsAnswer([ruleBucket({ paths: { buckets: [] } })]);
    timedOut.timed_out = true;
    assert.equal(parseGroupsResponse(timedOut).truncated, true);

    const failedShards = groupsAnswer([ruleBucket({ paths: { buckets: [] } })]);
    failedShards._shards.failed = 1;
    assert.equal(parseGroupsResponse(failedShards).truncated, true);
});

test('malformed group answers never throw', () => {
    for (const raw of [null, undefined, 'nope', 42, {}, { aggregations: 'x' }]) {
        assert.deepEqual(parseGroupsResponse(raw), { groups: [], truncated: false });
    }

    const parsed = parseGroupsResponse({
        aggregations: {
            by_agent: {
                buckets: [
                    'garbage',
                    {
                        key: '9',
                        by_rule: {
                            buckets: [
                                'garbage',
                                { key: '', doc_count: 1 },
                                {
                                    key: 'rule-9',
                                    doc_count: 'many',
                                    level: { buckets: [{ key: 'weird' }] },
                                    title: { buckets: [{ key: 42 }] },
                                    technique: { buckets: 'x' },
                                    paths: {
                                        buckets: [
                                            { key: 42, doc_count: 1 },
                                            { key: '/etc/a.conf', doc_count: -1 },
                                        ],
                                        sum_other_doc_count: 'x',
                                    },
                                },
                            ],
                        },
                    },
                ],
            },
        },
    });
    assert.equal(parsed.groups.length, 1);
    assert.equal(parsed.groups[0].ruleId, 'rule-9');
    assert.equal(parsed.groups[0].level, 'medium');
    assert.equal(parsed.groups[0].title, '');
    assert.equal(parsed.groups[0].count, 0);
    assert.deepEqual(parsed.groups[0].examplePaths, ['/etc/a.conf']);
});

test('the path suffix is removed once per rule title', () => {
    assert.equal(ruleTitleWithoutPath('File modified - /etc/passwd'), 'File modified');
    assert.equal(ruleTitleWithoutPath('File modified - /a/b - /c'), 'File modified');
    assert.equal(ruleTitleWithoutPath('File modified'), 'File modified');
    assert.equal(ruleTitleWithoutPath(' - /etc/passwd'), ' - /etc/passwd');
});

test('critical and leftover groups are not mutable, covered folders are marked', () => {
    const parsed = parseGroupsResponse(
        groupsAnswer([
            ruleBucket({
                key: 'critical-rule',
                doc_count: 1,
                level: { buckets: [bucket('critical', 1)] },
                paths: {
                    buckets: [bucket('/etc/passwd', 1)],
                    sum_other_doc_count: 0,
                },
            }),
            ruleBucket({
                key: 'leftover-rule',
                doc_count: 3,
                title: { buckets: [bucket('File modified - /srv/a', 3)] },
                paths: {
                    buckets: [bucket('/srv/a/x', 1)],
                    sum_other_doc_count: 1,
                },
            }),
        ])
    );

    const critical = parsed.groups.find(group => group.ruleId === 'critical-rule');
    assert.equal(critical.mutable, false);

    const leftovers = parsed.groups.filter(group => group.ruleId === 'leftover-rule');
    const folderGroup = leftovers.find(group => group.folder !== null);
    const leftover = leftovers.find(group => group.folder === null);
    assert.equal(folderGroup.mutable, true);
    assert.equal(folderGroup.title, 'File modified');
    assert.equal(leftover.mutable, false);
    assert.equal(leftover.title, 'File modified');
});

test('muting a plain folder covers direct children only', () => {
    assert.equal(folderCoversSubfolders('/etc'), false);
    assert.equal(folderCoversSubfolders('/etc/ssh'), false);
    assert.equal(folderCoversSubfolders('/a/b/c/d'), true);
    assert.equal(folderCoversSubfolders('/var/lib/docker/volumes/db/_data'), true);
    assert.equal(folderCoversSubfolders('/'), false);

    assert.deepEqual(mutePathClause('/etc'), {
        regexp: { 'file.path': '/etc/[^/]+' },
    });
    assert.deepEqual(mutePathClause('/'), {
        regexp: { 'file.path': '/[^/]+' },
    });
    assert.deepEqual(mutePathClause('/a/b/c/d'), {
        prefix: { 'file.path': '/a/b/c/d/' },
    });
    assert.deepEqual(mutePathClause('/var/lib/docker/volumes/db/_data'), {
        prefix: { 'file.path': '/var/lib/docker/volumes/db/_data/' },
    });

    // Lucene metacharacters in a folder are literal.
    assert.deepEqual(mutePathClause('/srv/a+b (x)'), {
        regexp: { 'file.path': '/srv/a\\+b \\(x\\)/[^/]+' },
    });
});

test('the group query has a fixed aggregation shape and the exclusions', () => {
    const noise = emptyWazuhNoiseContext();
    const query = buildGroupsQuery({ sinceMs: 1, untilMs: 2, noise });
    const rule = query.aggs.by_agent.aggs.by_rule.aggs;

    assert.equal(query.size, 0);
    assert.equal(query.aggs.by_agent.terms.size, 50);
    assert.equal(query.aggs.by_agent.aggs.by_rule.terms.size, 50);
    assert.deepEqual(rule.level.terms, { field: 'wazuh.rule.level', size: 1 });
    assert.deepEqual(rule.title.terms, { field: 'wazuh.rule.title', size: 1 });
    assert.deepEqual(rule.integration.terms, { field: 'wazuh.integration.name', size: 1 });
    assert.deepEqual(rule.technique.terms, { field: 'wazuh.rule.mitre.technique.id', size: 5 });
    assert.deepEqual(rule.paths.terms, { field: 'file.path', size: 200 });
    assert.deepEqual(rule.paths.aggs.first_seen, { min: { field: '@timestamp' } });
    assert.deepEqual(rule.paths.aggs.last_seen, { max: { field: '@timestamp' } });

    const levels = query.query.bool.filter[1].bool.should.map(entry => entry.term['wazuh.rule.level'].value);
    assert.deepEqual(levels, ['critical', 'high', 'medium']);
    // The global noise kinds are excluded and critical is never excluded.
    const exclusion = query.query.bool.must_not[0];
    assert.deepEqual(exclusion.bool.must_not[0], {
        term: { 'wazuh.rule.level': { value: 'critical', case_insensitive: true } },
    });

    const muted = buildGroupsQuery({
        sinceMs: 1,
        untilMs: 2,
        noise,
        mutes: [{ id: 'm1', agentId: '1', ruleId: 'rule-1', folder: '/etc', title: 'x', createdAt: 1 }],
    });
    const muteFilter = JSON.stringify(muted.query.bool.must_not);
    assert.ok(muteFilter.includes('"wazuh.agent.id":"1"'));
    assert.ok(muteFilter.includes('"wazuh.rule.id":"rule-1"'));
    assert.ok(muteFilter.includes('"regexp":{"file.path":"/etc/[^/]+"}'));
});

test('the support query counts noise per kind and the muted documents', () => {
    const noise = emptyWazuhNoiseContext();
    noise.dockerPids.set('1', [42]);
    const query = buildGroupsSupportQuery({ sinceMs: 1, untilMs: 2, noise, mutes: [] });
    const filters = query.aggs.noise_by_agent.aggs.kinds.filters.filters;

    assert.ok(filters.docker_firewall);
    // A document that matches an earlier kind is not counted twice.
    assert.ok(
        filters.docker_network.bool.must_not.length >= 2 ||
            JSON.stringify(filters.docker_network).includes('dockerd')
    );
    assert.deepEqual(query.aggs.muted, { filter: { match_none: {} } });

    const parsed = parseGroupsSupport({
        aggregations: {
            noise_by_agent: {
                buckets: [
                    {
                        key: '1',
                        kinds: {
                            buckets: {
                                docker_firewall: { doc_count: 4 },
                                docker_files: { doc_count: 0 },
                                unknown: { doc_count: 9 },
                            },
                        },
                    },
                    'garbage',
                ],
            },
            muted: { doc_count: 7 },
        },
    });
    assert.deepEqual(parsed.noise, [{ agentId: '1', kind: 'docker_firewall', count: 4 }]);
    assert.equal(parsed.mutedCount, 7);

    assert.deepEqual(parseGroupsSupport(null), { noise: [], mutedCount: 0 });
});

test('a failing support query loses counters but never the groups', async () => {
    const calls = [];
    const parsed = await fetchWazuhGroups(
        async body => {
            calls.push(body);
            if (body.aggs?.noise_by_agent) throw new Error('support failed');
            return groupsAnswer([
                ruleBucket({
                    doc_count: 2,
                    paths: { buckets: [], sum_other_doc_count: 0 },
                }),
            ]);
        },
        { sinceMs: 1, untilMs: 2, noise: emptyWazuhNoiseContext() }
    );
    assert.equal(calls.length, 2);
    assert.equal(parsed.groups.length, 1);
    assert.deepEqual(parsed.noise, []);
    assert.equal(parsed.mutedCount, 0);

    await assert.rejects(
        fetchWazuhGroups(async () => {
            throw new Error('indexer down');
        }, { sinceMs: 1, untilMs: 2, noise: emptyWazuhNoiseContext() })
    );
});
