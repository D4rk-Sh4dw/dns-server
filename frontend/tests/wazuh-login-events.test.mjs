import test from 'node:test';
import assert from 'node:assert/strict';

import {
    buildAgentNetworksQuery,
    buildLoginEventsQuery,
    parseAgentNetworksResponse,
    parseLoginEventsResponse,
} from '../lib/wazuh-inventory.ts';
import { parseFindingsResponse } from '../lib/wazuh-client.ts';

test('login events carry index, id, user, source and outcome', () => {
    const events = parseLoginEventsResponse({
        hits: {
            hits: [
                {
                    _index: 'wazuh-events-v5-2026.01.10-000001',
                    _id: 'doc-1',
                    _source: {
                        '@timestamp': '2026-01-10T11:00:00Z',
                        user: { name: 'alice' },
                        source: { ip: '203.0.113.7' },
                        event: { outcome: 'failure' },
                    },
                },
                {
                    _index: 'wazuh-events-v5-2026.01.10-000001',
                    _id: 'doc-2',
                    _source: {
                        '@timestamp': '2026-01-10T10:00:00Z',
                        user: { name: 'bob' },
                        event: { outcome: 'success' },
                    },
                },
                { _index: 'x', _id: 'bad', _source: { user: { name: 'eve' } } },
            ],
        },
    });
    assert.equal(events.length, 2);
    assert.equal(events[0].id, 'doc-1');
    assert.equal(events[0].source, '203.0.113.7');
    assert.equal(events[0].outcome, 'failure');
    assert.equal(events[1].source, null);
});

test('login events query is scoped to one agent and authentication logins', () => {
    const query = buildLoginEventsQuery('42', 1000, 2000);
    assert.equal(query.query.bool.filter[1].term['event.category'].value, 'authentication');
    assert.equal(query.query.bool.filter[3].term['wazuh.agent.id'], '42');
});

test('agent network addresses use a composite aggregation on network.ip', () => {
    const query = buildAgentNetworksQuery();
    assert.equal(query.size, 0);
    assert.equal(
        query.aggs.networks.composite.sources[0].network_ip.terms.field,
        'network.ip'
    );
    assert.deepEqual(
        parseAgentNetworksResponse({
            _shards: { failed: 0 },
            aggregations: {
                networks: {
                    buckets: [
                        { key: { network_ip: '192.168.1.20' } },
                        { key: { network_ip: '192.168.1.20' } },
                        { key: { network_ip: 'fd00::1' } },
                    ],
                },
            },
        }),
        ['192.168.1.20', 'fd00::1']
    );
    assert.throws(() =>
        parseAgentNetworksResponse({ _shards: { failed: 1 }, aggregations: { networks: { buckets: [] } } })
    );
});

test('findings carry index, source ip and user name', () => {
    const result = parseFindingsResponse({
        hits: {
            hits: [
                {
                    _index: 'wazuh-findings-v5-2026.01.10-000001',
                    _id: 'finding-1',
                    _source: {
                        '@timestamp': '2026-01-10T11:00:00Z',
                        wazuh: {
                            agent: { id: '42', name: 'test-agent' },
                            rule: { id: '5710', level: 'high', title: 'SSH brute force', category: 'attack' },
                        },
                        source: { ip: '203.0.113.7' },
                        user: { name: 'alice' },
                    },
                },
            ],
        },
    });
    assert.equal(result.findings.length, 1);
    assert.equal(result.findings[0].index, 'wazuh-findings-v5-2026.01.10-000001');
    assert.equal(result.findings[0].sourceIp, '203.0.113.7');
    assert.equal(result.findings[0].userName, 'alice');
});
