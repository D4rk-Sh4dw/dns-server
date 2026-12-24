import test from 'node:test';
import assert from 'node:assert/strict';

import {
    SEARCH_EXPORT_PAGE_SIZE,
    buildHistogramQuery,
    buildSearchCsv,
    buildSearchQuery,
    escapeCsvValue,
    fetchSearchExport,
    fetchWazuhSearch,
    fetchWazuhSearchDetail,
    isValidIpFilter,
    isValidSearchIndex,
    parseHistogramResponse,
    parseSearchBody,
    parseSearchResponse,
    searchTextError,
    searchTextWords,
    validateSearchFilters,
} from '../lib/wazuh-search.ts';
import { translations } from '../lib/translations.ts';
import { findingRealShape, findingUnknownLevelRealShape } from './fixtures/wazuh-real-shapes.mjs';

const NOW = Date.parse('2026-01-10T12:00:00Z');
const SINCE = NOW - 24 * 60 * 60 * 1000;

function filters(overrides = {}) {
    return {
        agentId: null,
        sinceMs: SINCE,
        untilMs: NOW,
        levels: [],
        integration: null,
        ruleTitle: null,
        user: null,
        ip: null,
        filePath: null,
        process: null,
        text: null,
        ...overrides,
    };
}

test('search query: sort, search_after and capped total, never from/size paging', () => {
    const query = buildSearchQuery(filters({ levels: ['high'] }), [NOW, 'abc-1']);
    assert.equal(query.size, 50);
    assert.equal(query.track_total_hits, 10_000);
    assert.deepEqual(query.sort, [
        { '@timestamp': { order: 'desc', numeric_type: 'date' } },
        { _id: 'asc' },
    ]);
    // search_after takes back exactly the returned [ms, id] pair.
    assert.deepEqual(query.search_after, [NOW, 'abc-1']);
    assert.equal('from' in query, false);
    const json = JSON.stringify(query);
    assert.ok(json.includes('"case_insensitive":true'));
});

test('search query: ip exact and CIDR match source, related and destination', () => {
    for (const ip of ['192.168.1.10', '192.168.1.0/24', '10.0.0.0/8']) {
        const query = buildSearchQuery(filters({ ip }));
        assert.deepEqual(query.query.bool.filter.at(-1), {
            bool: {
                should: [
                    { term: { 'source.ip': ip } },
                    { term: { 'related.ip': ip } },
                    { term: { 'destination.ip': ip } },
                ],
                minimum_should_match: 1,
            },
        });
        assert.equal(JSON.stringify(query).includes('ip_range'), false);
    }
});

test('search query: free text is a word AND of keyword wildcards plus message match', () => {
    const query = buildSearchQuery(filters({ text: 'failed login' }));
    const clause = query.query.bool.filter.find(entry => entry.bool?.must);
    assert.ok(clause, 'free text clause present');
    assert.equal(JSON.stringify(query).includes('simple_query_string'), false);
    assert.equal(JSON.stringify(query).includes('wazuh.rule.description'), false);
    assert.equal(JSON.stringify(query).includes('event.original'), false);
    assert.equal(clause.bool.must.length, 2, 'one clause per word');
    for (const wordClause of clause.bool.must) {
        assert.equal(wordClause.bool.should.length, 8, '7 keyword fields plus message');
        assert.ok(wordClause.bool.should.some(entry => entry.match?.message));
        assert.ok(wordClause.bool.should.some(entry => entry.wildcard?.['wazuh.rule.title']?.case_insensitive));
        assert.ok(wordClause.bool.should.some(entry => entry.wildcard?.['event.reason']));
        assert.ok(wordClause.bool.should.some(entry => entry.wildcard?.['process.command_line']));
    }
    assert.deepEqual(
        clause.bool.must.map(wordClause => wordClause.bool.should[0].wildcard['wazuh.rule.title'].value),
        ['*failed*', '*login*']
    );
    // At most 5 words.
    assert.deepEqual(searchTextWords('one two three four five six seven'), ['one', 'two', 'three', 'four', 'five']);
});

test('search query: file path prefix, wildcard escaping, process and integration', () => {
    const query = buildSearchQuery(filters({
        filePath: '/etc/ssh/', process: 'sshd', integration: 'wazuh-fim', ruleTitle: 'a*b?c\\d',
    }));
    const json = JSON.stringify(query);
    assert.ok(json.includes('"prefix":{"file.path":"/etc/ssh/"}'));
    assert.ok(json.includes('*a\\\\*b\\\\?c\\\\\\\\d*'));
});

test('ip validation: IPv4, IPv6, CIDR and refusals', () => {
    assert.equal(isValidIpFilter('192.168.1.10'), true);
    assert.equal(isValidIpFilter('192.168.1.0/24'), true);
    assert.equal(isValidIpFilter('10.0.0.0/8'), true);
    assert.equal(isValidIpFilter('::1'), true);
    assert.equal(isValidIpFilter('2001:db8::1/64'), true);
    assert.equal(isValidIpFilter('192.168.1.300'), false);
    assert.equal(isValidIpFilter('192.168.1.0/33'), false);
    assert.equal(isValidIpFilter('2001:db8::1/129'), false);
    assert.equal(isValidIpFilter('not-an-ip'), false);
    assert.equal(isValidIpFilter('192.168.1.1/'), false);
    assert.equal(isValidIpFilter(''), false);
});

test('validateSearchFilters refuses bad agents, ranges, ips and free text', () => {
    assert.equal(validateSearchFilters(filters()), true);
    assert.equal(validateSearchFilters(filters({ agentId: '001' })), true);
    assert.equal(validateSearchFilters(filters({ agentId: '1' })), false);
    assert.equal(validateSearchFilters(filters({ agentId: 'x' })), false);
    assert.equal(validateSearchFilters(filters({ untilMs: SINCE })), false);
    assert.equal(validateSearchFilters(filters({ sinceMs: NOW - 91 * 24 * 3600 * 1000 })), false);
    assert.equal(validateSearchFilters(filters({ ip: 'bad' })), false);
    assert.equal(validateSearchFilters(filters({ levels: ['unknown'] })), false);
    assert.equal(validateSearchFilters(filters({ text: 'good words' })), true);
    assert.equal(validateSearchFilters(filters({ text: 'ab' })), false, 'word shorter than 3');
    assert.equal(validateSearchFilters(filters({ text: 'failed login', sinceMs: NOW - 8 * 24 * 3600 * 1000 })), false, 'text over 7 days');
    assert.equal(searchTextError(filters({ text: 'ab' })), 'text_too_short');
    assert.equal(searchTextError(filters({ text: 'failed login', sinceMs: NOW - 8 * 24 * 3600 * 1000 })), 'text_range_too_large');
    assert.equal(searchTextError(filters({ text: 'failed login' })), null);
});

test('parseSearchBody: presets, custom up to 90 days, after, export and refusals', () => {
    const preset = parseSearchBody({ range: '7d', levels: ['high', 'critical'] }, NOW);
    assert.equal(preset.ok, true);
    assert.equal(preset.filters.untilMs, NOW);
    assert.equal(preset.filters.sinceMs, NOW - 7 * 24 * 3600 * 1000);
    assert.deepEqual(preset.filters.levels, ['high', 'critical']);
    assert.equal(preset.searchAfter, null);
    assert.equal(preset.export, false);

    const custom = parseSearchBody({
        range: 'custom', from: NOW - 90 * 24 * 3600 * 1000, to: NOW, agentId: '001',
        searchAfter: [NOW - 1000, 'hit-1'], export: true,
        user: 'alice', ip: '192.168.1.0/24',
    }, NOW);
    assert.equal(custom.ok, true);
    assert.deepEqual(custom.searchAfter, [NOW - 1000, 'hit-1']);
    assert.equal(custom.export, true);
    assert.equal(custom.filters.user, 'alice');
    assert.equal(custom.filters.ip, '192.168.1.0/24');
    // Free text is allowed within 7 days.
    assert.equal(parseSearchBody({ range: '24h', text: 'failed login' }, NOW).ok, true);

    assert.equal(parseSearchBody({ range: 'custom', from: NOW - 91 * 24 * 3600 * 1000, to: NOW }, NOW).ok, false);
    assert.equal(parseSearchBody({ range: 'custom', from: NOW, to: NOW }, NOW).ok, false);
    assert.equal(parseSearchBody({ range: 'custom', from: NOW - 1000, to: NOW + 1000 }, NOW).ok, false);
    assert.equal(parseSearchBody({ range: '7d', agentId: '1' }, NOW).ok, false);
    assert.equal(parseSearchBody({ range: '7d', ip: '999.1.1.1' }, NOW).ok, false);
    assert.equal(parseSearchBody({ range: '7d', levels: ['bogus'] }, NOW).ok, false);
    assert.equal(parseSearchBody({ range: 'year' }, NOW).ok, false);
    assert.equal(parseSearchBody(null, NOW).ok, false);
    assert.equal(parseSearchBody({ range: '7d', searchAfter: ['soon', 'hit-1'] }, NOW).ok, false);
    assert.deepEqual(parseSearchBody({ range: '7d', text: 'ab' }, NOW), { ok: false, error: 'text_too_short' });
    assert.deepEqual(
        parseSearchBody({ range: '30d', text: 'failed login' }, NOW),
        { ok: false, error: 'text_range_too_large' }
    );
    // A preset range ignores from/to values.
    assert.equal(parseSearchBody({ range: '24h', from: 'bad' }, NOW).ok, true);
});

function hitDoc(overrides = {}) {
    return {
        _id: 'hit-1',
        _index: '.ds-wazuh-findings-v5-system-activity-000001',
        sort: [NOW - 1000, 'hit-1'],
        _source: {
            '@timestamp': new Date(NOW - 1000).toISOString(),
            wazuh: {
                agent: { id: '001', name: 'server' },
                rule: { level: 'high', title: 'Failed login', id: '5710' },
                integration: { name: 'wazuh-sshd' },
            },
            source: { ip: '192.168.1.10' },
            destination: { ip: null },
            user: { name: 'alice' },
            process: { name: 'sshd' },
            file: { path: null },
            event: { reason: 'Authentication failed', original: 'Jan 10 Failed password for alice' },
            message: 'Failed password for alice',
        },
        ...overrides,
    };
}

test('parseSearchResponse: real shape, fields, reason/message, capped total and next cursor', () => {
    const parsed = parseSearchResponse({
        hits: {
            total: { value: 10_000, relation: 'gte' },
            hits: Array.from({ length: 50 }, (_, i) => hitDoc({ _id: `hit-${i}`, sort: [NOW - i, `hit-${i}`] })),
        },
    });
    assert.equal(parsed.hits.length, 50);
    assert.equal(parsed.total, 10_000);
    assert.equal(parsed.totalCapped, true);
    assert.deepEqual(parsed.nextSearchAfter, [NOW - 49, 'hit-49']);
    const first = parsed.hits[0];
    assert.equal(first.original, 'Jan 10 Failed password for alice');
    assert.equal(first.reason, 'Authentication failed');
    assert.equal(first.message, 'Failed password for alice');
    assert.equal(first.destinationIp, null);
    assert.ok(first.fields.some(field => field.key === 'event.original'));
    assert.ok(first.fields.some(field => field.key === '@timestamp'));
});

test('parseSearchResponse: real fixture masks command_line and drops process.args', () => {
    const parsed = parseSearchResponse({ hits: { total: 1, hits: [findingRealShape] } });
    assert.equal(parsed.hits.length, 1);
    const hit = parsed.hits[0];
    assert.equal(hit.index, '.ds-wazuh-findings-v5-system-activity-000001');
    assert.equal(hit.commandLine, 'sshd -D -p22 --password=***');
    assert.ok(hit.fields.some(field => field.key === 'process.command_line' && field.value === 'sshd -D -p22 --password=***'));
    assert.equal(hit.fields.some(field => field.key === 'process.args'), false);
    assert.equal(hit.reason, 'Authentication failed');
    assert.equal(hit.message, 'Failed password for alice from 192.168.1.10');
});

test('parseSearchResponse: unknown level and missing title stay visible', () => {
    const parsed = parseSearchResponse({
        hits: { total: 2, hits: [findingUnknownLevelRealShape, hitDoc({ _source: { '@timestamp': new Date(NOW).toISOString(), wazuh: { rule: { level: 'low' } } } })] },
    });
    assert.equal(parsed.hits.length, 2, 'no hit is dropped');
    assert.equal(parsed.hits[0].level, 'info');
    assert.equal(parsed.hits[0].title, 'Ohne Titel');
    assert.equal(parsed.hits[1].title, 'Ohne Titel');
    assert.equal(parsed.nextSearchAfter, null, 'a short page has no next cursor');
    assert.equal(parsed.total, 2);
    assert.equal(parsed.totalCapped, false);
});

test('parseSearchResponse: bad hits without id/source are skipped', () => {
    const parsed = parseSearchResponse({
        hits: { total: 1, hits: [null, 'garbage', hitDoc({ _id: '' })] },
    });
    assert.equal(parsed.hits.length, 0);
});

test('histogram query uses extended_bounds and parse', () => {
    const query = buildHistogramQuery(filters());
    assert.equal(query.size, 0);
    assert.equal(query.aggs.over_time.date_histogram.fixed_interval, '1h');
    assert.deepEqual(query.aggs.over_time.date_histogram.extended_bounds, { min: SINCE, max: NOW });
    assert.equal('extend_bounds' in query.aggs.over_time.date_histogram, false);
    assert.deepEqual(parseHistogramResponse({
        aggregations: { over_time: { buckets: [
            { key: NOW, doc_count: 2 }, { key_as_string: new Date(NOW - 3600_000).toISOString(), doc_count: 1 }, { key: 'bad', doc_count: 9 },
        ] } },
    }), [
        { keyMs: NOW - 3600_000, count: 1 },
        { keyMs: NOW, count: 2 },
    ]);
});

test('fetchWazuhSearch validates before calling the injected search', async () => {
    let called = false;
    await assert.rejects(
        () => fetchWazuhSearch(async () => { called = true; return {}; }, filters({ agentId: 'x' })),
        /invalid_filters/
    );
    assert.equal(called, false);
});

test('detail index must be a real backing index', () => {
    assert.equal(isValidSearchIndex('.ds-wazuh-findings-v5-system-activity-000001'), true);
    assert.equal(isValidSearchIndex('.ds-wazuh-findings-v5-access-management-000042'), true);
    assert.equal(isValidSearchIndex('wazuh-findings-v5-system-activity-000001'), false, 'no leading dot');
    assert.equal(isValidSearchIndex('.ds-wazuh-findings-v5-system-activity-1'), false, 'generation needs 6 digits');
    assert.equal(isValidSearchIndex('.ds-wazuh-findings-v5-System-000001'), false, 'stream is lowercase');
    assert.equal(isValidSearchIndex('wazuh-findings-v5*'), false);
    assert.equal(isValidSearchIndex('wazuh-states-inventory-processes*'), false);
    assert.equal(isValidSearchIndex('.ds-wazuh-events-v5-system-activity-000001'), false);
    assert.equal(isValidSearchIndex('bad/index'), false);
});

test('detail fetcher validates index and id and uses an ids query', async () => {
    const seen = [];
    const hit = await fetchWazuhSearchDetail(async (index, body) => {
        seen.push([index, body]);
        return { hits: { total: 1, hits: [hitDoc()] } };
    }, '.ds-wazuh-findings-v5-system-activity-000001', 'hit-1');
    assert.equal(hit.id, 'hit-1');
    assert.deepEqual(seen[0][1].query, { ids: { values: ['hit-1'] } });
    await assert.rejects(() => fetchWazuhSearchDetail(async () => ({}), 'bad/index', 'x'), /invalid_id/);
    await assert.rejects(() => fetchWazuhSearchDetail(async () => ({}), '.ds-wazuh-findings-v5-system-activity-000001', 'a/b'), /invalid_id/);
    await assert.rejects(() => fetchWazuhSearchDetail(async () => ({}), 'wazuh-findings-v5-2026.01.10', 'hit-1'), /invalid_id/);
});

test('CSV: formula injection, quoting, columns and masked command line', () => {
    assert.equal(escapeCsvValue('=2+2'), `'=2+2`);
    assert.equal(escapeCsvValue('+cmd'), `'+cmd`);
    assert.equal(escapeCsvValue('-2'), `'-2`);
    assert.equal(escapeCsvValue('@SUM'), `'@SUM`);
    assert.equal(escapeCsvValue('  =x'), `'  =x`);
    assert.equal(escapeCsvValue('a,b'), '"a,b"');
    assert.equal(escapeCsvValue('say "hi"'), '"say ""hi"""');
    assert.equal(escapeCsvValue('plain'), 'plain');
    const csv = buildSearchCsv([{ ...parseSearchResponse({ hits: { total: 1, hits: [findingRealShape] } }).hits[0], title: '=evil' }]);
    assert.ok(csv.startsWith('time,agent_id,'));
    assert.ok(csv.includes("'=evil"));
    assert.ok(csv.includes('command_line'));
    assert.ok(csv.includes('sshd -D -p22 --password=***'));
    assert.equal(csv.includes('hunter2'), false);
});

test('export pages through search_after with pages of 1000 and stops at the cap', async () => {
    assert.equal(SEARCH_EXPORT_PAGE_SIZE, 1000);
    let calls = 0;
    const search = async (_index, body) => {
        calls += 1;
        assert.equal(body.size, 1000, 'export requests pages of 1000');
        const after = Array.isArray(body.search_after) ? body.search_after : null;
        const page = after ? 2 : 1;
        return {
            hits: {
                total: 100,
                hits: Array.from({ length: 1000 }, (_, i) => hitDoc({ _id: `p${page}-${i}`, sort: [NOW - page * 1000 - i, `p${page}-${i}`] })),
            },
        };
    };
    const rows = await fetchSearchExport(search, filters(), 60);
    assert.equal(rows.length, 60);
    assert.equal(calls, 1, 'first 1000-page already covers the cap');
});

test('search translations exist in en and de, German over-10000 text', () => {
    for (const key of ['wazuh.search.title', 'wazuh.search.over_total', 'nav.wazuh_search', 'wazuh.search.ip_hint', 'wazuh.search.text_too_short', 'wazuh.search.text_range_too_large', 'wazuh.search.detail_wazuh_says']) {
        assert.ok(translations.en[key], key);
        assert.ok(translations.de[key], key);
    }
    assert.equal(translations.de['wazuh.search.over_total'], 'über {0} Funde');
    assert.equal(translations.de['wazuh.search.detail_wazuh_says'], 'Was Wazuh dazu schreibt');
});
