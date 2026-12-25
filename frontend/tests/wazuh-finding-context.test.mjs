import test from 'node:test';
import assert from 'node:assert/strict';

import {
    assessOccurrence,
    buildContextItemsQuery,
    buildContextStatsQuery,
    buildHiddenNoiseQuery,
    buildOtherDevicesQuery,
    buildSequenceNoiseCandidatesQuery,
    buildSurroundingQuery,
    distinguishingField,
    fetchWazuhFindingContext,
    findingContextSearchHref,
    findingContextExclusion,
    parseContextStats,
    parseFindingContextBody,
    parseOccurrence,
    parseOtherDevices,
    parseSurrounding,
} from '../lib/wazuh-finding-context.ts';
import {
    buildSequenceLookupQuery,
    isSequenceDockerNoise,
    parseSequenceLookup,
    parseSequenceNoiseCandidates,
    emptyWazuhNoiseContext,
} from '../lib/wazuh-noise.ts';
import { parseSearchResponse } from '../lib/wazuh-search.ts';
import { translations } from '../lib/translations.ts';

const NOW = Date.parse('2026-01-10T12:00:00Z');
const SINCE = NOW - 7 * 24 * 60 * 60 * 1000;
const ISO = new Date(NOW).toISOString();

function promiscuousDoc(overrides = {}) {
    return {
        _id: 'prom-1',
        _index: '.ds-wazuh-findings-v5-system-activity-000001',
        sort: [NOW, 'prom-1'],
        _source: {
            '@timestamp': ISO,
            wazuh: {
                agent: { id: '001', name: 'server' },
                rule: { level: 'high', title: 'Network interface entered promiscuous mode', id: '8110' },
                integration: { name: 'auditd' },
            },
            interface: { name: 'veth0a1b2c3' },
            process: {
                name: 'dockerd',
                pid: 1005,
                parent: { pid: 1 },
                executable: '/usr/bin/dockerd',
                command_line: '/usr/bin/dockerd --password=hunter2',
            },
            user: { effective: { name: 'root' }, name: 'root' },
            event: {
                action: 'network-interface-modified',
                reason: 'entered promiscuous mode (prom=256 old_prom=0)',
                outcome: 'success',
                sequence: 977303,
                code: 'ANOM_PROMISCUOUS',
                start: ISO,
                original: 'type=NETFILTER_MSG msg=promiscuous',
            },
            ...overrides,
        },
    };
}

function hitFrom(doc) {
    return parseSearchResponse({ hits: { total: 1, hits: [doc] } }).hits[0];
}

const input = { agentId: '001', ruleId: '8110', folder: null, sinceMs: SINCE, untilMs: NOW };

test('parseFindingContextBody: valid inputs and refusals', () => {
    const ok = parseFindingContextBody({ agentId: '001', ruleId: '8110', folder: null, sinceMs: SINCE, untilMs: NOW }, NOW);
    assert.equal(ok.ok, true);
    assert.equal(ok.request.folder, null);
    assert.equal(ok.request.searchAfter, null);
    assert.equal(parseFindingContextBody({ ...input, folder: '/etc/ssh/' }, NOW).request.folder, '/etc/ssh');
    assert.equal(parseFindingContextBody({ ...input, folder: '/' }, NOW).request.folder, '/');
    assert.equal(parseFindingContextBody({ ...input, searchAfter: [NOW - 1, 'hit-1'] }, NOW).ok, true);

    assert.equal(parseFindingContextBody({ ...input, agentId: '1' }, NOW).ok, false);
    assert.equal(parseFindingContextBody({ ...input, agentId: 'abc' }, NOW).ok, false);
    assert.equal(parseFindingContextBody({ ...input, ruleId: 'bad/id' }, NOW).ok, false);
    assert.equal(parseFindingContextBody({ ...input, ruleId: '' }, NOW).ok, false);
    assert.equal(parseFindingContextBody({ ...input, folder: 'relative' }, NOW).ok, false);
    assert.equal(parseFindingContextBody({ ...input, folder: 42 }, NOW).ok, false);
    assert.equal(parseFindingContextBody({ ...input, untilMs: SINCE }, NOW).ok, false);
    assert.equal(parseFindingContextBody({ ...input, untilMs: NOW + 1 }, NOW).ok, false);
    assert.equal(parseFindingContextBody({ ...input, sinceMs: NOW - 91 * 24 * 3600 * 1000 }, NOW).ok, false);
    assert.equal(parseFindingContextBody({ ...input, searchAfter: [NOW, 'a/b'] }, NOW).ok, false);
    assert.equal(parseFindingContextBody(null, NOW).ok, false);
    assert.deepEqual(parseFindingContextBody({}, NOW), { ok: false, error: 'invalid_input' });
});

test('scope queries: folder clause, exclusion and sort', () => {
    const exclusion = { term: { 'wazuh.rule.level': 'critical' } };
    const plain = buildContextItemsQuery(input, null);
    assert.equal(JSON.stringify(plain).includes('file.path'), false);
    assert.equal('must_not' in plain.query.bool, false);
    assert.deepEqual(plain.sort, [{ '@timestamp': { order: 'desc', numeric_type: 'date' } }, { _id: 'asc' }]);

    const folder = buildContextItemsQuery({ ...input, folder: '/etc/ssh' }, exclusion);
    assert.ok(JSON.stringify(folder).includes('/etc/ssh/[^/]+'));
    assert.deepEqual(folder.query.bool.must_not, [exclusion]);

    const cut = buildContextItemsQuery({ ...input, folder: '/a/b/c/d' }, null);
    assert.ok(JSON.stringify(cut).includes('"prefix":{"file.path":"/a/b/c/d/"}'));

    const stats = buildContextStatsQuery(input, null);
    assert.equal(stats.size, 0);
    assert.ok(stats.aggs.over_time);
    assert.equal(buildHiddenNoiseQuery(input, emptyWazuhNoiseContext(), []).query.bool.filter.length, 4, 'range, agent, rule and noise clause');
    assert.equal(buildOtherDevicesQuery(input, null).aggs.by_agent.terms.field, 'wazuh.agent.id');
    assert.ok(JSON.stringify(buildSequenceNoiseCandidatesQuery(input, null)).includes('"prefix":{"interface.name":"veth"}'));
});

test('findingContextExclusion combines noise and mutes', () => {
    assert.equal(findingContextExclusion(emptyWazuhNoiseContext(), [], '001') !== null, true, 'docker_network always applies');
    const withMute = findingContextExclusion(emptyWazuhNoiseContext(), [{ id: 'm1', agentId: '001', ruleId: '8110', folder: null, title: 'x', createdAt: 1 }], '001');
    assert.ok(JSON.stringify(withMute).includes('"wazuh.agent.id":"001"'));
});

test('parseContextStats: total, first/last and sorted histogram', () => {
    const parsed = parseContextStats({
        hits: { total: { value: 5, relation: 'eq' } },
        aggregations: {
            first_seen: { value: SINCE },
            last_seen: { value_as_string: ISO },
            over_time: { buckets: [{ key: NOW, doc_count: 2 }, { key: SINCE, doc_count: 3 }] },
        },
    });
    assert.equal(parsed.count, 5);
    assert.equal(parsed.firstSeen, SINCE);
    assert.equal(parsed.lastSeen, NOW);
    assert.deepEqual(parsed.buckets, [{ keyMs: SINCE, count: 3 }, { keyMs: NOW, count: 2 }]);
    assert.deepEqual(parseContextStats(null), { count: 0, firstSeen: 0, lastSeen: 0, buckets: [] });
});

test('parseOccurrence: full promiscuous fixture, masked command line', () => {
    const occurrence = parseOccurrence(hitFrom(promiscuousDoc()));
    assert.equal(occurrence.program.name, 'dockerd');
    assert.equal(occurrence.program.executable, '/usr/bin/dockerd');
    assert.equal(occurrence.program.pid, 1005);
    assert.equal(occurrence.program.parentPid, 1);
    assert.equal(occurrence.program.commandLine, '/usr/bin/dockerd --password=***');
    assert.equal(occurrence.program.fromSystem, false);
    assert.equal(occurrence.user, 'root');
    assert.equal(occurrence.interfaceName, 'veth0a1b2c3');
    assert.equal(occurrence.outcome, 'success');
    assert.equal(occurrence.action, 'network-interface-modified');
    assert.match(occurrence.reason, /promiscuous/);
    assert.equal(occurrence.sequence, '977303');
    assert.equal(occurrence.hasProcess, true);
});

test('parseOccurrence: missing process and null fields stay missing', () => {
    const { process, ...rest } = promiscuousDoc()._source;
    void process;
    const occurrence = parseOccurrence(hitFrom({ ...promiscuousDoc(), _source: rest }));
    assert.equal(occurrence.program, null);
    assert.equal(occurrence.hasProcess, false);
    assert.equal(occurrence.sequence, '977303');
    assert.equal(occurrence.interfaceName, 'veth0a1b2c3');

    const bare = parseOccurrence(hitFrom({
        _id: 'bare-1',
        _index: '.ds-wazuh-findings-v5-other-000001',
        _source: { '@timestamp': ISO, wazuh: { rule: { level: 'low' } }, file: { path: null }, destination: { ip: null } },
    }));
    assert.equal(bare.program, null);
    assert.equal(bare.user, null);
    assert.equal(bare.interfaceName, null);
    assert.equal(bare.filePath, null);
    assert.equal(bare.destinationIp, null);
    assert.equal(bare.sequence, null);
});

function occ(overrides = {}) {
    return {
        time: NOW, title: 'Network interface entered promiscuous mode', level: 'high',
        program: null, user: null, interfaceName: null, filePath: null,
        sourceIp: null, destinationIp: null, outcome: null, action: 'network-interface-modified',
        reason: 'entered promiscuous mode', sequence: null, hasProcess: false, ...overrides,
    };
}
function program(name, executable) {
    return { name, executable, pid: 1, parentPid: 1, parentName: '', commandLine: '', fromSystem: false };
}

test('assessOccurrence: dockerd on Docker interfaces is harmless', () => {
    for (const iface of ['veth0a1b2c3', 'br-abc123', 'docker0']) {
        const result = assessOccurrence(occ({ program: program('dockerd', '/usr/bin/dockerd'), interfaceName: iface }));
        assert.equal(result.verdict, 'harmless', iface);
        assert.equal(result.reasonKey, 'wazuh.context.assessment_docker_reason');
    }
});

test('assessOccurrence: sniffer or physical interface needs checking', () => {
    for (const name of ['tcpdump', 'tshark', 'wireshark', 'dumpcap', 'ettercap']) {
        assert.equal(assessOccurrence(occ({ program: program(name, `/usr/bin/${name}`), interfaceName: 'veth0a1b2c3' })).verdict, 'review', name);
    }
    assert.equal(assessOccurrence(occ({ program: program('dockerd', '/usr/bin/dockerd'), interfaceName: 'eth0' })).verdict, 'review');
    assert.equal(assessOccurrence(occ({ program: program('nginx', '/usr/sbin/nginx'), interfaceName: 'eth0' })).reasonKey, 'wazuh.context.assessment_physical_reason');
});

test('assessOccurrence: vulnerability-detected is a package match, not an attack', () => {
    const result = assessOccurrence(occ({
        action: 'vulnerability-detected',
        reason: '',
        title: 'High severity vulnerability detected - CVE-2013-7445',
        interfaceName: null,
    }));
    assert.deepEqual(result, { verdict: 'review', reasonKey: 'wazuh.context.assessment_vulnerability_reason' });
    // Before the promiscuous check: even a promiscuous-looking occurrence wins here.
    assert.equal(
        assessOccurrence(occ({ action: 'vulnerability-detected' })).reasonKey,
        'wazuh.context.assessment_vulnerability_reason'
    );
    assert.ok(translations.en['wazuh.context.assessment_vulnerability_reason']);
    assert.ok(translations.de['wazuh.context.assessment_vulnerability_reason']);
});

test('assessOccurrence: everything else is unclear, never guessed', () => {
    assert.equal(assessOccurrence(occ({ program: program('nginx', '/usr/sbin/nginx'), interfaceName: 'veth0a1b2c3' })).verdict, 'unclear');
    assert.equal(assessOccurrence(occ({ interfaceName: 'veth0a1b2c3' })).verdict, 'unclear', 'no process');
    assert.equal(assessOccurrence(occ({ program: program('dockerd', '/usr/bin/dockerd'), interfaceName: null })).verdict, 'unclear');
    assert.equal(assessOccurrence(occ({ program: program('dockerd', '/usr/bin/dockerd'), interfaceName: 'veth1', action: 'file-modified', reason: '', title: 'File changed' })).verdict, 'unclear');
});

test('sequence lookup query: +-60 s, agent and sequence term', () => {
    const query = buildSequenceLookupQuery('001', 977303, NOW);
    assert.deepEqual(query.query.bool.filter[0], { range: { '@timestamp': { gte: NOW - 60000, lte: NOW + 60000 } } });
    assert.ok(JSON.stringify(query).includes('"wazuh.agent.id":"001"'));
    assert.ok(JSON.stringify(query).includes('"event.sequence":977303'));
    assert.equal(buildSequenceLookupQuery('1', 977303, NOW), null);
    assert.equal(buildSequenceLookupQuery('001', '', NOW), null);
});

test('parseSequenceLookup and isSequenceDockerNoise', () => {
    const lookup = parseSequenceLookup({
        hits: { hits: [{ _source: { process: { name: 'dockerd', executable: '/usr/bin/dockerd', pid: 1005, parent: { pid: 1 } } } }] },
    });
    assert.equal(lookup.dockerd, true);
    assert.equal(lookup.process.pid, 1005);
    assert.equal(parseSequenceLookup({ hits: { hits: [{ _source: { process: { name: 'nginx' } } }] } }).dockerd, false);
    assert.deepEqual(parseSequenceLookup({}), { process: null, dockerd: false });

    const candidate = { sequence: '977303', interfaceName: 'veth0a1b2c3', action: 'network-interface-modified', reason: 'promiscuous', time: NOW, hasProcess: false };
    assert.equal(isSequenceDockerNoise(candidate, lookup), true);
    assert.equal(isSequenceDockerNoise({ ...candidate, hasProcess: true }, lookup), false);
    assert.equal(isSequenceDockerNoise({ ...candidate, interfaceName: 'eth0' }, lookup), false);
    assert.equal(isSequenceDockerNoise(candidate, { dockerd: false }), false);
});

test('parseSequenceNoiseCandidates: only veth findings with a sequence', () => {
    const parsed = parseSequenceNoiseCandidates({
        hits: { hits: [
            { _source: { '@timestamp': ISO, interface: { name: 'veth1' }, event: { sequence: 42, action: 'network-interface-modified' } } },
            { _source: { '@timestamp': ISO, interface: { name: 'eth0' }, event: { sequence: 43 } } },
            { _source: { '@timestamp': ISO, interface: { name: 'veth2' } } },
            { _source: { '@timestamp': ISO, interface: { name: 'veth3' }, event: { sequence: 44 }, process: { name: 'dockerd' } } },
        ] },
    });
    assert.equal(parsed.length, 2);
    assert.equal(parsed[0].sequence, '42');
    assert.equal(parsed[1].hasProcess, true);
});

test('distinguishingField prefers the interface, then file and process', () => {
    assert.deepEqual(distinguishingField(hitFrom(promiscuousDoc())), { key: 'interface.name', value: 'veth0a1b2c3' });
    const fileHit = hitFrom({
        _id: 'f1', _index: '.ds-wazuh-findings-v5-other-000001',
        _source: { '@timestamp': ISO, wazuh: { rule: { level: 'low', title: 'x', id: '1' } }, file: { path: '/etc/passwd' } },
    });
    assert.deepEqual(distinguishingField(fileHit), { key: 'file.path', value: '/etc/passwd' });
    assert.equal(distinguishingField(hitFrom({ _id: 'x', _index: '.ds-wazuh-findings-v5-other-000001', _source: { '@timestamp': ISO } })), null);
});

test('surrounding query excludes the group folder and parses capped by title', () => {
    const query = buildSurroundingQuery({ ...input, folder: '/etc/ssh' }, NOW, null);
    assert.deepEqual(query.query.bool.filter[0], { range: { '@timestamp': { gte: NOW - 120000, lte: NOW + 120000 } } });
    assert.ok(JSON.stringify(query).includes('wazuh-fim'));
    assert.ok(JSON.stringify(query).includes('/etc/ssh/[^/]+'));
    const parsed = parseSurrounding({
        aggregations: { by_title: { buckets: Array.from({ length: 10 }, (_, i) => ({ key: `Title ${i}`, doc_count: 10 - i })) } },
    });
    assert.equal(parsed.length, 8);
    assert.equal(parsed[0].title, 'Title 0');
    assert.deepEqual(parseSurrounding({}), []);
});

test('parseOtherDevices: own device excluded, sorted and capped', () => {
    const parsed = parseOtherDevices({
        aggregations: { by_agent: { buckets: [
            { key: '001', doc_count: 9 },
            { key: '002', doc_count: 2, name: { buckets: [{ key: 'other-device' }] } },
            { key: '003', doc_count: 5 },
            { key: 'bad', doc_count: 1 },
        ] } },
    }, '001');
    assert.deepEqual(parsed, [
        { agentId: '003', agentName: '', count: 5 },
        { agentId: '002', agentName: 'other-device', count: 2 },
    ]);
});

test('findingContextSearchHref carries agent, custom range and rule', () => {
    const href = findingContextSearchHref(input, { level: 'high', integration: 'auditd', title: 'Network interface entered promiscuous mode' });
    const url = new URL(href, 'http://localhost');
    assert.equal(url.searchParams.get('agent'), '001');
    assert.equal(url.searchParams.get('range'), 'custom');
    assert.equal(url.searchParams.get('from'), String(SINCE));
    assert.equal(url.searchParams.get('to'), String(NOW));
    assert.equal(url.searchParams.get('level'), 'high');
    assert.equal(url.searchParams.get('integration'), 'auditd');
});

function fakeSearch(handlers) {
    return async (index, body) => {
        for (const [testFn, answer] of handlers) {
            if (testFn(index, body)) return typeof answer === 'function' ? answer(index, body) : answer;
        }
        throw new Error(`unhandled query: ${index} ${JSON.stringify(body).slice(0, 160)}`);
    };
}

const statsAnswer = {
    hits: { total: { value: 3, relation: 'eq' } },
    aggregations: {
        first_seen: { value: SINCE }, last_seen: { value: NOW },
        over_time: { buckets: [{ key: SINCE, doc_count: 1 }, { key: NOW, doc_count: 2 }] },
    },
};
const otherAnswer = {
    aggregations: { by_agent: { buckets: [
        { key: '001', doc_count: 3 }, { key: '002', doc_count: 2, name: { buckets: [{ key: 'other-device' }] } },
    ] } },
};
const surroundingAnswer = { aggregations: { by_title: { buckets: [{ key: 'Other finding', doc_count: 2 }] } } };
const loginAnswer = {
    hits: { hits: [{ _id: 'login-1', _index: '.ds-wazuh-events-v5-system-activity-000001', _source: { '@timestamp': ISO, user: { name: 'alice' }, source: { ip: '192.168.1.10' }, event: { outcome: 'success' } } }] },
};
const dockerdLookupAnswer = {
    hits: { hits: [{ _source: { '@timestamp': ISO, process: { name: 'dockerd', executable: '/usr/bin/dockerd', pid: 1005, parent: { pid: 1 } } } }] },
};

test('fetchWazuhFindingContext: all blocks, sequence-hidden noise counted', async () => {
    const search = fakeSearch([
        [(index) => index === 'wazuh-events-v5*' && false, null],
        [(index, body) => index === 'wazuh-events-v5*' && body._source?.includes('user.name'), loginAnswer],
        [(index, body) => index === 'wazuh-events-v5*' && JSON.stringify(body).includes('"event.sequence"'), dockerdLookupAnswer],
        [(index, body) => index.startsWith('wazuh-findings') && body.aggs?.first_seen, statsAnswer],
        [(index, body) => index.startsWith('wazuh-findings') && body.aggs?.by_agent, otherAnswer],
        [(index, body) => index.startsWith('wazuh-findings') && body.aggs?.by_title, surroundingAnswer],
        [(index, body) => index.startsWith('wazuh-findings') && body.size === 50, {
            hits: { hits: [{ _source: { '@timestamp': ISO, interface: { name: 'veth9' }, event: { sequence: 977303, action: 'network-interface-modified', reason: 'promiscuous' } } }] },
        }],
        [(index, body) => index.startsWith('wazuh-findings') && body.size === 0 && !body.aggs, { hits: { total: { value: 4, relation: 'eq' } } }],
        [(index, body) => index.startsWith('wazuh-findings') && body.size === 10, { hits: { total: 1, hits: [promiscuousDoc()] } }],
    ]);
    const result = await fetchWazuhFindingContext(search, { ...input, searchAfter: null }, { noise: emptyWazuhNoiseContext(), mutes: [] });
    assert.equal(result.stats.available, true);
    assert.equal(result.stats.count, 3);
    assert.equal(result.items.hits.length, 1);
    assert.equal(result.latest.occurrence.program.name, 'dockerd');
    assert.equal(result.assessment.verdict, 'harmless');
    assert.deepEqual(result.otherDevices.devices, [{ agentId: '002', agentName: 'other-device', count: 2 }]);
    assert.equal(result.hiddenNoise.available, true);
    assert.equal(result.hiddenNoise.count, 5, '4 static + 1 via sequence');
    assert.deepEqual(result.surrounding.items, [{ title: 'Other finding', count: 2 }]);
    assert.equal(result.surrounding.logins.length, 1);
    assert.equal(result.surrounding.logins[0].user, 'alice');
});

test('fetchWazuhFindingContext: confirmed sequence-noise ids leave stats and items', async () => {
    const captured = [];
    const seqDoc = { ...promiscuousDoc(), _id: 'seq-1' };
    const search = fakeSearch([
        [(index, body) => index === 'wazuh-events-v5*' && body._source?.includes('user.name'), loginAnswer],
        [(index, body) => index === 'wazuh-events-v5*' && JSON.stringify(body).includes('"event.sequence"'), dockerdLookupAnswer],
        [(index, body) => body.aggs?.first_seen, (i, b) => { captured.push(b); return statsAnswer; }],
        [(index, body) => body.aggs?.by_agent, otherAnswer],
        [(index, body) => body.aggs?.by_title, surroundingAnswer],
        [(index, body) => body.size === 50, {
            hits: { hits: [{ _id: 'seq-1', _source: { '@timestamp': ISO, interface: { name: 'veth9' }, event: { sequence: 977303, action: 'network-interface-modified', reason: 'promiscuous' } } }] },
        }],
        [(index, body) => body.size === 0 && !body.aggs, { hits: { total: { value: 0, relation: 'eq' } } }],
        [(index, body) => body.size === 10, (i, b) => { captured.push(b); return { hits: { total: 2, hits: [seqDoc, promiscuousDoc()] } }; }],
    ]);
    const result = await fetchWazuhFindingContext(search, { ...input, searchAfter: null }, { noise: emptyWazuhNoiseContext(), mutes: [] });
    assert.equal(result.hiddenNoise.count, 1);
    assert.deepEqual(result.items.hits.map(hit => hit.id), ['prom-1'], 'the sequence-noise finding is gone from the list');
    assert.equal(captured.length, 2);
    for (const body of captured) {
        assert.ok(JSON.stringify(body).includes('"ids"'), 'stats/items exclude by id');
        assert.ok(JSON.stringify(body).includes('"seq-1"'));
    }
});

test('fetchWazuhFindingContext: program from the SYSCALL record when the finding has none', async () => {
    const { process, ...rest } = promiscuousDoc()._source;
    void process;
    const search = fakeSearch([
        [(index, body) => index === 'wazuh-events-v5*' && body._source?.includes('user.name'), loginAnswer],
        [(index, body) => index === 'wazuh-events-v5*' && JSON.stringify(body).includes('"event.sequence"'), dockerdLookupAnswer],
        [(index, body) => body.aggs?.first_seen, statsAnswer],
        [(index, body) => body.aggs?.by_agent, otherAnswer],
        [(index, body) => body.aggs?.by_title, surroundingAnswer],
        [(index, body) => body.size === 50, { hits: { hits: [] } }],
        [(index, body) => body.size === 0 && !body.aggs, { hits: { total: 0 } }],
        [(index, body) => body.size === 10, { hits: { total: 1, hits: [{ ...promiscuousDoc(), _source: rest }] } }],
    ]);
    const result = await fetchWazuhFindingContext(search, { ...input, searchAfter: null }, { noise: emptyWazuhNoiseContext() });
    assert.equal(result.latest.occurrence.program.name, 'dockerd');
    assert.equal(result.latest.occurrence.program.fromSystem, true);
    assert.equal(result.latest.occurrence.program.pid, 1005);
    assert.equal(result.assessment.verdict, 'harmless');
});

test('fetchWazuhFindingContext: sequence look-ups are capped at 20 and errors keep findings visible', async () => {
    let lookups = 0;
    const candidates = Array.from({ length: 25 }, (_, i) => ({
        _source: { '@timestamp': ISO, interface: { name: `veth${i}` }, event: { sequence: 1000 + i, action: 'network-interface-modified', reason: 'promiscuous' } },
    }));
    const search = fakeSearch([
        [(index, body) => index === 'wazuh-events-v5*' && body._source?.includes('user.name'), loginAnswer],
        [(index, body) => index === 'wazuh-events-v5*' && JSON.stringify(body).includes('"event.sequence"'), () => { lookups += 1; throw new Error('lookup failed'); }],
        [(index, body) => body.aggs?.first_seen, statsAnswer],
        [(index, body) => body.aggs?.by_agent, otherAnswer],
        [(index, body) => body.aggs?.by_title, surroundingAnswer],
        [(index, body) => body.size === 50, { hits: { hits: candidates } }],
        [(index, body) => body.size === 0 && !body.aggs, { hits: { total: 0 } }],
        [(index, body) => body.size === 10, { hits: { total: 1, hits: [promiscuousDoc()] } }],
    ]);
    const result = await fetchWazuhFindingContext(search, { ...input, searchAfter: null }, { noise: emptyWazuhNoiseContext() });
    assert.equal(lookups, 20);
    assert.equal(result.hiddenNoise.count, 0, 'failed look-ups never count as hidden');
    assert.equal(result.hiddenNoise.capped, true);
});

test('fetchWazuhFindingContext: one failing part does not break the others', async () => {
    const search = fakeSearch([
        [(index, body) => body.aggs?.first_seen, () => { throw new Error('stats failed'); }],
        [(index, body) => body.aggs?.by_agent, otherAnswer],
        [(index, body) => body.aggs?.by_title, surroundingAnswer],
        [(index, body) => body.size === 50, { hits: { hits: [] } }],
        [(index, body) => body.size === 0 && !body.aggs, { hits: { total: 0 } }],
        [(index, body) => body.size === 10, { hits: { total: 1, hits: [promiscuousDoc()] } }],
        [(index) => index === 'wazuh-events-v5*', { hits: { hits: [] } }],
    ]);
    const result = await fetchWazuhFindingContext(search, { ...input, searchAfter: null }, { noise: emptyWazuhNoiseContext() });
    assert.equal(result.stats.available, false);
    assert.equal(result.items.available, true);
    assert.equal(result.latest.available, true);
    assert.equal(result.otherDevices.available, true);
});

test('fetchWazuhFindingContext validates before calling search', async () => {
    let called = false;
    await assert.rejects(
        () => fetchWazuhFindingContext(async () => { called = true; return {}; }, { ...input, agentId: '1', searchAfter: null }, { noise: emptyWazuhNoiseContext() }),
        /invalid_input/
    );
    assert.equal(called, false);
});

test('context translations exist in en and de', () => {
    for (const key of ['wazuh.context.what_happened', 'wazuh.context.assessment_harmless', 'wazuh.context.assessment_review', 'wazuh.context.assessment_unclear', 'wazuh.context.how_often', 'wazuh.context.single_messages', 'wazuh.context.surrounding', 'wazuh.context.open_search', 'wazuh.context.open_device', 'wazuh.context.hidden_noise', 'wazuh.context.program_from_system', 'wazuh.context.unavailable']) {
        assert.ok(translations.en[key], `en ${key}`);
        assert.ok(translations.de[key], `de ${key}`);
    }
    assert.equal(translations.de['wazuh.context.assessment_harmless'], 'Wahrscheinlich harmlos');
    assert.equal(translations.de['wazuh.context.assessment_review'], 'Bitte prüfen');
});
