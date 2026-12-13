import test from 'node:test';
import assert from 'node:assert/strict';

import {
    buildUnblockRule,
    decideVerdict,
    findClient,
    findZone,
    isValidClient,
    isVersionAtLeast,
    normalizeDomain,
    parseCheckHostResult,
    parseForwardRule,
    parseTtl,
    selectUpstreams,
    selectUpstreamsForClient,
    toTechnitiumTarget,
} from '../lib/dns-diagnosis.ts';

test('normalizeDomain accepts plain names and URLs', () => {
    assert.equal(normalizeDomain('Example.COM.'), 'example.com');
    assert.equal(normalizeDomain('  example.com  '), 'example.com');
    assert.equal(normalizeDomain('https://Example.com/path?x=1#top'), 'example.com');
    assert.equal(normalizeDomain('example.com/path'), 'example.com');
    assert.equal(normalizeDomain('printer'), 'printer');
    assert.equal(normalizeDomain('my_host.example.com'), 'my_host.example.com');
});

test('normalizeDomain converts IDNs to punycode', () => {
    assert.equal(normalizeDomain('münchen.de'), 'xn--mnchen-3ya.de');
    assert.equal(normalizeDomain('Bücher.example'), 'xn--bcher-kva.example');
});

test('normalizeDomain rejects injection attempts', () => {
    assert.equal(normalizeDomain('a.com^$client=x'), null);
    assert.equal(normalizeDomain('a.com\n||b.com^'), null);
    assert.equal(normalizeDomain('a.com$important'), null);
    assert.equal(normalizeDomain('a.com,client=1.2.3.4'), null);
    assert.equal(normalizeDomain('a.com|b.com'), null);
    assert.equal(normalizeDomain('a b.com'), null);
    assert.equal(normalizeDomain('a.com/../b'), 'a.com');
    assert.equal(normalizeDomain('a.com?x=1'), 'a.com');
});

test('normalizeDomain rejects IPs and malformed names', () => {
    assert.equal(normalizeDomain('1.2.3.4'), null);
    assert.equal(normalizeDomain('::1'), null);
    assert.equal(normalizeDomain('fe80::1'), null);
    assert.equal(normalizeDomain(''), null);
    assert.equal(normalizeDomain('   '), null);
    assert.equal(normalizeDomain('a..com'), null);
    assert.equal(normalizeDomain(`${'a'.repeat(64)}.com`), null);
    assert.equal(normalizeDomain(`${'a'.repeat(63)}.com`), `${'a'.repeat(63)}.com`);
    assert.equal(normalizeDomain('a'.repeat(300)), null);
});

test('isValidClient accepts IPs and lowercase ClientIDs', () => {
    assert.equal(isValidClient('192.168.1.5'), true);
    assert.equal(isValidClient('fe80::1'), true);
    assert.equal(isValidClient('fe80::1%eth0'), false);
    assert.equal(isValidClient('my-device'), true);
    assert.equal(isValidClient('a'), true);
    assert.equal(isValidClient('My-Device'), false);
    assert.equal(isValidClient('-nope'), false);
    assert.equal(isValidClient('nope-'), false);
    assert.equal(isValidClient(''), false);
    assert.equal(isValidClient('1.2.3.999'), false);
});

test('buildUnblockRule builds global and per-client rules', () => {
    assert.equal(buildUnblockRule('example.com'), '@@||example.com^$important');
    assert.equal(
        buildUnblockRule('Example.com', { address: '192.168.1.5' }),
        '@@||example.com^$important,client=192.168.1.5'
    );
    assert.equal(
        buildUnblockRule('example.com', { address: '192.168.1.5', name: 'Living Room' }),
        "@@||example.com^$important,client='Living Room'"
    );
    assert.equal(
        buildUnblockRule('example.com', { address: '192.168.1.5', name: "Bob's, TV" }),
        '@@||example.com^$important,client=192.168.1.5'
    );
    assert.throws(() => buildUnblockRule('a.com^$client=x'));
    assert.throws(() => buildUnblockRule('example.com', { address: 'not an ip' }));
});

test('parseForwardRule parses forwarding lines', () => {
    assert.deepEqual(parseForwardRule('[/a.com/b.com/]1.1.1.1 8.8.8.8'), {
        domains: ['a.com', 'b.com'],
        servers: ['1.1.1.1', '8.8.8.8'],
        raw: '[/a.com/b.com/]1.1.1.1 8.8.8.8',
    });
    assert.deepEqual(parseForwardRule('[//]1.1.1.1'), {
        domains: [''],
        servers: ['1.1.1.1'],
        raw: '[//]1.1.1.1',
    });
    assert.deepEqual(parseForwardRule('[/*.example.com/]#'), {
        domains: ['*.example.com'],
        servers: ['#'],
        raw: '[/*.example.com/]#',
    });
    assert.equal(parseForwardRule('1.1.1.1'), null);
    assert.equal(parseForwardRule('[/a.com/'), null);
});

test('selectUpstreams uses the plain default upstreams', () => {
    assert.deepEqual(selectUpstreams('example.com', ['1.1.1.1', '8.8.8.8']), {
        servers: ['1.1.1.1', '8.8.8.8'],
        matchedRule: null,
    });
});

test('selectUpstreams matches parent domains and the most specific rule', () => {
    const lines = ['[/example.com/]2.2.2.2', '[/sub.example.com/]3.3.3.3'];

    assert.deepEqual(selectUpstreams('example.com', lines), {
        servers: ['2.2.2.2'],
        matchedRule: '[/example.com/]2.2.2.2',
    });
    assert.deepEqual(selectUpstreams('a.sub.example.com', lines), {
        servers: ['3.3.3.3'],
        matchedRule: '[/sub.example.com/]3.3.3.3',
    });
    assert.deepEqual(selectUpstreams('other.org', [...lines, '1.1.1.1']), {
        servers: ['1.1.1.1'],
        matchedRule: null,
    });
});

test('selectUpstreams wildcards exclude the apex', () => {
    const lines = ['[/*.example.com/]9.9.9.9', '1.1.1.1'];

    assert.deepEqual(selectUpstreams('example.com', lines), {
        servers: ['1.1.1.1'],
        matchedRule: null,
    });
    assert.deepEqual(selectUpstreams('www.example.com', lines), {
        servers: ['9.9.9.9'],
        matchedRule: '[/*.example.com/]9.9.9.9',
    });
});

test('selectUpstreams reports the non-wildcard rule for the apex', () => {
    const lines = ['[/example.com/]2.2.2.2', '[/*.example.com/]9.9.9.9'];

    assert.deepEqual(selectUpstreams('example.com', lines), {
        servers: ['2.2.2.2'],
        matchedRule: '[/example.com/]2.2.2.2',
    });
    // Both rules apply to subdomains and accumulate on the reserved entry.
    assert.deepEqual(selectUpstreams('www.example.com', lines), {
        servers: ['2.2.2.2', '9.9.9.9'],
        matchedRule: '[/*.example.com/]9.9.9.9',
    });
});

test('selectUpstreams lowercases rule domains', () => {
    assert.deepEqual(selectUpstreams('example.com', ['[/EXAMPLE.COM/]2.2.2.2']), {
        servers: ['2.2.2.2'],
        matchedRule: '[/EXAMPLE.COM/]2.2.2.2',
    });
});

test('selectUpstreams handles "#" entries and unqualified names', () => {
    const lines = ['[/example.com/]#', '1.1.1.1'];

    assert.deepEqual(selectUpstreams('www.example.com', lines), {
        servers: ['1.1.1.1'],
        matchedRule: '[/example.com/]#',
    });
    assert.deepEqual(selectUpstreams('printer', ['[//]10.0.0.1', '1.1.1.1']), {
        servers: ['10.0.0.1'],
        matchedRule: '[//]10.0.0.1',
    });
    // Unqualified names do not apply to multi-label hosts.
    assert.deepEqual(selectUpstreams('a.printer', ['[//]10.0.0.1', '1.1.1.1']), {
        servers: ['1.1.1.1'],
        matchedRule: null,
    });
});

test('selectUpstreams accumulates rules and ignores comments', () => {
    assert.deepEqual(
        selectUpstreams('example.com', [
            '# a comment',
            '',
            '[/example.com/]1.1.1.1',
            '[/example.com/]2.2.2.2',
        ]),
        {
            servers: ['1.1.1.1', '2.2.2.2'],
            matchedRule: '[/example.com/]2.2.2.2',
        }
    );
});

test('selectUpstreamsForClient prefers client lines and falls back', () => {
    assert.deepEqual(
        selectUpstreamsForClient('example.com', ['4.4.4.4'], ['1.1.1.1']),
        { servers: ['4.4.4.4'], matchedRule: null, source: 'client' }
    );
    assert.deepEqual(
        selectUpstreamsForClient('example.com', [], ['1.1.1.1']),
        { servers: ['1.1.1.1'], matchedRule: null, source: 'global' }
    );
});

test('toTechnitiumTarget converts upstreams', () => {
    assert.deepEqual(toTechnitiumTarget('1.1.1.1', []), {
        server: '1.1.1.1',
        protocol: 'Udp',
        isTechnitium: false,
    });
    assert.deepEqual(toTechnitiumTarget('1.1.1.1:5353', []), {
        server: '1.1.1.1:5353',
        protocol: 'Udp',
        isTechnitium: false,
    });
    assert.deepEqual(toTechnitiumTarget('udp://1.1.1.1:53', []), {
        server: '1.1.1.1:53',
        protocol: 'Udp',
        isTechnitium: false,
    });
    assert.deepEqual(toTechnitiumTarget('tcp://1.1.1.1', []), {
        server: '1.1.1.1',
        protocol: 'Tcp',
        isTechnitium: false,
    });
    assert.deepEqual(toTechnitiumTarget('tls://dns.google', []), {
        server: 'dns.google',
        protocol: 'Tls',
        isTechnitium: false,
    });
    assert.deepEqual(toTechnitiumTarget('quic://dns.adguard.com:853', []), {
        server: 'dns.adguard.com:853',
        protocol: 'Quic',
        isTechnitium: false,
    });
    assert.deepEqual(toTechnitiumTarget('https://dns.google/dns-query', []), {
        server: 'https://dns.google/dns-query',
        protocol: 'Https',
        isTechnitium: false,
    });
    assert.deepEqual(toTechnitiumTarget('[::1]:53', []), {
        server: '[::1]:53',
        protocol: 'Udp',
        isTechnitium: false,
    });
    assert.deepEqual(toTechnitiumTarget('2001:db8::1', []), {
        server: '2001:db8::1',
        protocol: 'Udp',
        isTechnitium: false,
    });
    assert.deepEqual(toTechnitiumTarget('2620:fe::fe', []), {
        server: '2620:fe::fe',
        protocol: 'Udp',
        isTechnitium: false,
    });
    assert.deepEqual(toTechnitiumTarget('tls://2001:db8::1', []), {
        server: '2001:db8::1',
        protocol: 'Tls',
        isTechnitium: false,
    });

    const hosts = ['dns-technitium', '172.25.0.101'];
    assert.deepEqual(toTechnitiumTarget('dns-technitium:53', hosts), {
        server: 'this-server',
        protocol: 'Udp',
        isTechnitium: true,
    });
    assert.deepEqual(toTechnitiumTarget('172.25.0.101', hosts), {
        server: 'this-server',
        protocol: 'Udp',
        isTechnitium: true,
    });

    assert.equal(toTechnitiumTarget('sdns://AQMAAAAAAAAA', []), null);
    assert.equal(toTechnitiumTarget('h3://dns.google/dns-query', []), null);
    assert.equal(toTechnitiumTarget('#', []), null);
    assert.equal(toTechnitiumTarget('', []), null);
    assert.equal(toTechnitiumTarget('dns.google:bad', []), null);
});

test('findClient prefers exact ids, then CIDR specificity, then MAC', () => {
    const clients = [
        { name: 'Network', ids: ['192.168.1.0/24'] },
        { name: 'Exact', ids: ['192.168.1.5'] },
        { name: 'Host', ids: ['192.168.2.0/24', '192.168.2.7/32'] },
        { name: 'Mac', ids: ['aa-bb-cc-dd-ee-ff'] },
    ];

    assert.equal(findClient('192.168.1.5', clients, {})?.name, 'Exact');
    assert.equal(findClient('192.168.2.9', clients, {})?.name, 'Host');
    assert.equal(
        findClient('10.0.0.7', clients, { '10.0.0.7': 'AA:BB:CC:DD:EE:FF' })?.name,
        'Mac'
    );
    // One MAC can be leased to several IPs.
    const ipToMac = {
        '10.0.0.7': 'AA:BB:CC:DD:EE:FF',
        '10.0.0.8': 'AA:BB:CC:DD:EE:FF',
    };
    assert.equal(findClient('10.0.0.7', clients, ipToMac)?.name, 'Mac');
    assert.equal(findClient('10.0.0.8', clients, ipToMac)?.name, 'Mac');
    assert.equal(findClient('10.9.9.9', clients, {}), null);
});

test('findZone returns the longest suffix and skips internal/empty zones', () => {
    const zones = [
        { name: 'com', type: 'Primary' },
        { name: 'example.com', type: 'Primary' },
        { name: 'sub.example.com', type: 'Forwarder' },
        { name: 'internal.example.com', type: 'Primary', internal: true },
        { name: '', type: 'Primary' },
    ];

    assert.equal(findZone('a.sub.example.com', zones)?.name, 'sub.example.com');
    assert.equal(findZone('example.com', zones)?.name, 'example.com');
    assert.equal(findZone('other.org', zones), null);
    assert.equal(
        findZone('internal.example.com', [
            { name: 'internal.example.com', type: 'Primary', internal: true },
        ]),
        null
    );
    assert.equal(
        findZone('a.internal.example.com', zones)?.name,
        'example.com'
    );
});

test('isVersionAtLeast compares versions and tolerates garbage', () => {
    assert.equal(isVersionAtLeast('v0.107.58', 'v0.107.58'), true);
    assert.equal(isVersionAtLeast('v0.107.60', 'v0.107.58'), true);
    assert.equal(isVersionAtLeast('v0.107.57', 'v0.107.58'), false);
    assert.equal(isVersionAtLeast('0.108.0', 'v0.107.58'), true);
    assert.equal(isVersionAtLeast('not-a-version', 'v0.107.58'), true);
});

test('decideVerdict applies the activity rules per reason', () => {
    const okAnswer = { rcode: 'NoError', records: [{ type: 'A', value: '1.2.3.4' }] };

    // Blocklist / invalid / CNAME need protection AND filtering.
    for (const filterReason of ['FilteredBlackList', 'FilteredInvalid']) {
        assert.equal(
            decideVerdict({
                filterReason,
                filteringEnabled: true,
                protectionEnabled: false,
                answer: okAnswer,
            }),
            'ok'
        );
        assert.equal(
            decideVerdict({
                filterReason,
                filteringEnabled: false,
                protectionEnabled: true,
                answer: okAnswer,
            }),
            'ok'
        );
        assert.equal(
            decideVerdict({
                filterReason,
                filteringEnabled: true,
                protectionEnabled: true,
                answer: okAnswer,
            }),
            'blocked'
        );
    }

    assert.equal(
        decideVerdict({
            filterReason: 'NotFilteredNotFound',
            filteringEnabled: false,
            protectionEnabled: true,
            blockedCname: true,
            answer: okAnswer,
        }),
        'ok'
    );
    assert.equal(
        decideVerdict({
            filterReason: 'NotFilteredNotFound',
            filteringEnabled: true,
            protectionEnabled: true,
            blockedCname: true,
            answer: okAnswer,
        }),
        'blocked'
    );

    // Safe browsing / parental / blocked services / SafeSearch only need protection.
    for (const filterReason of [
        'FilteredSafeBrowsing',
        'FilteredParental',
        'FilteredBlockedService',
    ]) {
        assert.equal(
            decideVerdict({
                filterReason,
                filteringEnabled: false,
                protectionEnabled: true,
                answer: okAnswer,
            }),
            'blocked'
        );
        assert.equal(
            decideVerdict({
                filterReason,
                filteringEnabled: true,
                protectionEnabled: false,
                answer: okAnswer,
            }),
            'ok'
        );
    }

    assert.equal(
        decideVerdict({
            filterReason: 'FilteredSafeSearch',
            filteringEnabled: false,
            protectionEnabled: true,
            answer: okAnswer,
        }),
        'safesearch'
    );

    // Rewrites only need filtering, not protection.
    for (const filterReason of ['Rewrite', 'RewriteEtcHosts', 'RewriteRule']) {
        assert.equal(
            decideVerdict({
                filterReason,
                filteringEnabled: true,
                protectionEnabled: false,
                answer: null,
            }),
            'rewritten'
        );
        assert.equal(
            decideVerdict({
                filterReason,
                filteringEnabled: false,
                protectionEnabled: true,
                answer: okAnswer,
            }),
            'ok'
        );
    }
});

test('decideVerdict covers the documented answers', () => {
    const base = { filteringEnabled: true, protectionEnabled: true };

    assert.equal(
        decideVerdict({ ...base, filterReason: 'FilteredBlackList', answer: null }),
        'blocked'
    );
    assert.equal(
        decideVerdict({ ...base, filterReason: 'FilteredSafeSearch', answer: null }),
        'safesearch'
    );
    assert.equal(
        decideVerdict({
            ...base,
            filterReason: 'NotFilteredNotFound',
            blockedCname: true,
            answer: null,
        }),
        'blocked'
    );
    assert.equal(
        decideVerdict({
            ...base,
            filterReason: 'NotFilteredNotFound',
            answer: { rcode: 'NxDomain', records: [] },
        }),
        'nxdomain'
    );
    assert.equal(
        decideVerdict({
            ...base,
            filterReason: 'NotFilteredNotFound',
            answer: { rcode: 'NoError', records: [] },
        }),
        'no_data'
    );
    assert.equal(
        decideVerdict({
            ...base,
            filterReason: 'NotFilteredNotFound',
            answer: { rcode: 'NoError', records: [{ type: 'A', value: '0.0.0.0' }] },
        }),
        'upstream_blocked'
    );
    assert.equal(
        decideVerdict({
            ...base,
            filterReason: 'NotFilteredNotFound',
            answer: { rcode: 'ServerFailure', records: [] },
        }),
        'resolve_failed'
    );
    assert.equal(
        decideVerdict({
            ...base,
            filterReason: null,
            answerError: 'connection refused',
            queried: true,
        }),
        'resolve_failed'
    );
    assert.equal(
        decideVerdict({
            ...base,
            filterReason: null,
            answerError: 'no queryable upstream',
            queried: false,
        }),
        'unknown'
    );
    assert.equal(
        decideVerdict({ ...base, filterReason: null, answer: null }),
        'unknown'
    );
    assert.equal(
        decideVerdict({
            ...base,
            filterReason: 'NotFilteredNotFound',
            answer: { rcode: 'NoError', records: [{ type: 'A', value: '1.2.3.4' }] },
        }),
        'ok'
    );

    // Without a filter check a successful resolution is never "ok".
    assert.equal(
        decideVerdict({
            ...base,
            filterReason: null,
            answer: { rcode: 'NoError', records: [{ type: 'A', value: '1.2.3.4' }] },
        }),
        'unknown'
    );
    assert.equal(
        decideVerdict({
            ...base,
            filterReason: null,
            answer: { rcode: 'NxDomain', records: [] },
        }),
        'nxdomain'
    );
    assert.equal(
        decideVerdict({
            ...base,
            filterReason: null,
            answer: { rcode: 'NoError', records: [{ type: 'A', value: '0.0.0.0' }] },
        }),
        'upstream_blocked'
    );
    assert.equal(
        decideVerdict({
            ...base,
            filterReason: null,
            answer: { rcode: 'NoError', records: [] },
        }),
        'no_data'
    );
});

test('parseCheckHostResult reads cname and ip_addrs', () => {
    const parsed = parseCheckHostResult(
        {
            reason: 'Rewrite',
            rules: [{ text: '||ads.example^', filter_list_id: 5 }],
            service_name: '',
            cname: 'target.example.com',
            ip_addrs: ['203.0.113.5'],
            rewrite_target: 'ignored.example',
        },
        new Map([[5, 'My List']])
    );

    assert.equal(parsed.reason, 'Rewrite');
    assert.equal(parsed.serviceName, '');
    assert.deepEqual(parsed.rewriteTarget, ['target.example.com', '203.0.113.5']);
    assert.deepEqual(parsed.rules, [
        { text: '||ads.example^', listId: 5, listName: 'My List' },
    ]);
});

test('parseCheckHostResult leaves a missing filter_list_id as null', () => {
    const parsed = parseCheckHostResult({
        reason: 'FilteredBlockedService',
        rules: [{ text: 'blocked service' }],
        service_name: 'youtube',
        cname: '',
        ip_addrs: [],
    });

    assert.deepEqual(parsed.rules, [
        { text: 'blocked service', listId: null, listName: '' },
    ]);
    assert.deepEqual(parsed.rewriteTarget, []);

    assert.deepEqual(parseCheckHostResult(null), {
        reason: null,
        rules: [],
        serviceName: null,
        rewriteTarget: [],
    });
});

test('parseTtl parses the leading integer', () => {
    assert.equal(parseTtl('300 (5 mins)'), 300);
    assert.equal(parseTtl('0'), 0);
    assert.equal(parseTtl(42), 42);
    assert.equal(parseTtl(''), 0);
    assert.equal(parseTtl('n/a'), 0);
    assert.equal(parseTtl(undefined), 0);
});

test('decideVerdict: an answer that bypasses the Technitium zone is never ok or nxdomain', () => {
    const base = {
        filterReason: 'NotFilteredNotFound',
        protectionEnabled: true,
        filteringEnabled: true,
        zoneNotForwarded: true,
        queried: true,
    };
    const address = [{ type: 'A', value: '203.0.113.5' }];
    const answer = (rcode, records = []) => ({ ...base, answer: { rcode, records } });

    assert.equal(decideVerdict(answer('NoError', address)), 'zone_not_forwarded');
    assert.equal(decideVerdict(answer('NoError')), 'zone_not_forwarded');
    assert.equal(decideVerdict(answer('NxDomain')), 'zone_not_forwarded');
    assert.equal(decideVerdict(answer('ServerFailure')), 'resolve_failed');
    assert.equal(
        decideVerdict({ ...answer('NoError', address), filterReason: 'FilteredBlackList' }),
        'blocked'
    );
    assert.equal(
        decideVerdict({ ...answer('NoError', address), zoneNotForwarded: false }),
        'ok'
    );
});
