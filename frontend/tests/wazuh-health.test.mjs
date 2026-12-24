import test from 'node:test';
import assert from 'node:assert/strict';

import {
    computeDiskGrowth,
    diskState,
    emptyHealthIncidentState,
    evaluateHealth,
    parseAllocation,
    parseClusterHealthcheck,
    parseClusterStatus,
    parseCtiConsumers,
    parseIndexerHealth,
    parseLastEventTimes,
    planHealthIncidents,
    recordHealthSample,
    rulesState,
} from '../lib/wazuh-health.ts';
import {
    allocationResponse,
    clusterHealthcheckResponse,
    clusterStatusResponse,
    ctiConsumersResponse,
} from './fixtures/wazuh-real-shapes.mjs';

const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_700_000_000_000;

const okRules = { status: 'ready', localOffset: 1, remoteOffset: 1, updatedAt: null, pendingSyncPhases: 0 };

function report(overrides = {}) {
    return evaluateHealth({
        manager: { state: 'ok', detail: 'running' },
        indexer: { state: 'ok', detail: 'green' },
        disk: { usedBytes: 1, totalBytes: 2, usedPercent: 50 },
        rules: okRules,
        samples: [],
        lastEventByAgent: {},
        agents: [],
        now: NOW,
        ...overrides,
    });
}

test('real cluster answers: running yes and no failed healthcheck items', () => {
    assert.deepEqual(parseClusterStatus(clusterStatusResponse), { state: 'ok', detail: 'running' });
    assert.equal(parseClusterStatus({ data: { running: 'no' }, error: 0 }).state, 'problem');
    assert.equal(parseClusterStatus({ data: { running: 'yes' }, error: 1 }).state, 'problem');
    assert.equal(parseClusterStatus(null).state, 'unknown');
    assert.equal(parseClusterStatus({}).state, 'unknown');
    assert.deepEqual(parseClusterHealthcheck(clusterHealthcheckResponse), {
        state: 'ok',
        detail: 'healthy',
    });
    assert.equal(
        parseClusterHealthcheck({ ...clusterHealthcheckResponse, data: { ...clusterHealthcheckResponse.data, total_failed_items: 1 } }).state,
        'problem'
    );
    assert.equal(parseClusterHealthcheck({ error: 1 }).state, 'problem');
    assert.equal(parseClusterHealthcheck(null).state, 'unknown');
});

test('indexer yellow is info, red is a problem', () => {
    assert.equal(parseIndexerHealth({ status: 'green' }).state, 'ok');
    assert.equal(parseIndexerHealth({ status: 'yellow' }).state, 'info');
    assert.equal(parseIndexerHealth({ status: 'red' }).state, 'problem');
    assert.equal(parseIndexerHealth({}).state, 'unknown');
    assert.equal(parseIndexerHealth(null).state, 'unknown');
});

test('allocation sums flat string rows and skips UNASSIGNED', () => {
    assert.deepEqual(parseAllocation(allocationResponse), {
        usedBytes: 52064268288,
        totalBytes: 70564560896,
        usedPercent: (52064268288 / 70564560896) * 100,
    });
    assert.equal(diskState(parseAllocation(allocationResponse)), 'ok');
    assert.equal(diskState({ usedBytes: 1, totalBytes: 1, usedPercent: 79 }), 'ok');
    assert.equal(diskState({ usedBytes: 1, totalBytes: 1, usedPercent: 80 }), 'warn');
    assert.equal(diskState({ usedBytes: 1, totalBytes: 1, usedPercent: 88 }), 'problem');
    assert.equal(diskState({ usedBytes: null, totalBytes: null, usedPercent: null }), 'unknown');
    assert.deepEqual(parseAllocation(null), { usedBytes: null, totalBytes: null, usedPercent: null });
});

test('growth needs 24 h of samples, then reports bytes per day and days until full', () => {
    const samples = [
        { at: NOW - 2 * DAY, usedBytes: 100, totalBytes: 200 },
        { at: NOW - DAY, usedBytes: 150, totalBytes: 200 },
        { at: NOW, usedBytes: 200, totalBytes: 200 },
    ];
    const growth = computeDiskGrowth(samples, 1000, NOW);
    assert.equal(growth.available, true);
    assert.equal(growth.bytesPerDay, 50);
    assert.equal(growth.daysUntilFull, 16);
    assert.equal(
        computeDiskGrowth([{ at: NOW - 1000, usedBytes: 1, totalBytes: 2 }], 10, NOW).available,
        false
    );
    assert.equal(computeDiskGrowth([], 10, NOW).available, false);
});

test('hourly samples are de-duplicated and older than 7 days are dropped', () => {
    const kept = recordHealthSample(
        [{ at: NOW - 8 * DAY, usedBytes: 1, totalBytes: 2 }],
        { at: NOW, usedBytes: 3, totalBytes: 4 },
        NOW
    );
    assert.equal(kept.length, 1);
    const replaced = recordHealthSample(
        [{ at: NOW - 1000, usedBytes: 1, totalBytes: 2 }],
        { at: NOW, usedBytes: 3, totalBytes: 4 },
        NOW
    );
    assert.equal(replaced.length, 1);
    assert.equal(replaced[0].usedBytes, 3);
});

test('cti consumers aggregate all consumer docs; pending phases are arrays', () => {
    assert.deepEqual(parseCtiConsumers(null), {
        status: null,
        localOffset: null,
        remoteOffset: null,
        updatedAt: null,
        pendingSyncPhases: null,
    });
    const parsed = parseCtiConsumers(ctiConsumersResponse);
    assert.equal(parsed.status, 'ready');
    assert.equal(parsed.localOffset, 9);
    assert.equal(parsed.remoteOffset, 1702);
    assert.equal(parsed.pendingSyncPhases, 0);
    assert.equal(parsed.updatedAt, Date.parse('2026-01-02T23:11:39.055Z'));
    assert.equal(rulesState(parsed), 'warn'); // local behind remote across consumers
    const behind = parseCtiConsumers({
        hits: {
            hits: [
                {
                    _source: {
                        name: 'ruleset',
                        status: 'ready',
                        local_offset: 1702,
                        remote_offset: 1702,
                        pending_sync_phases: ['phase-1'],
                        updated_at: '2026-01-02T23:11:39.055Z',
                    },
                },
            ],
        },
    });
    assert.equal(behind.pendingSyncPhases, 1);
    assert.equal(rulesState(behind), 'problem');
    assert.equal(rulesState(parseCtiConsumers(null)), 'unknown');
});

test('last event times come from the aggregation only', () => {
    assert.deepEqual(
        parseLastEventTimes({
            aggregations: { by_agent: { buckets: [{ key: '001', latest: { value: 42 } }, { key: 'x' }] } },
        }),
        { '001': 42 }
    );
    assert.deepEqual(parseLastEventTimes(null), {});
});

test('evaluateHealth collects problems; quiet agents are only a hint', () => {
    const quiet = report({
        agents: [{ id: '001', status: 'active' }, { id: '002', status: 'active' }],
        lastEventByAgent: { '002': NOW - 1000 },
    });
    assert.deepEqual(quiet.quietAgents, ['001']);
    assert.deepEqual(quiet.problems, []);
    const diskProblem = report({
        disk: { usedBytes: 90, totalBytes: 100, usedPercent: 90 },
    });
    assert.deepEqual(diskProblem.problems, ['disk']);
    // Unknown last-event query: no agent is blamed.
    const unknown = report({
        agents: [{ id: '001', status: 'active' }],
        lastEventByAgentKnown: false,
    });
    assert.deepEqual(unknown.quietAgents, []);
});

test('incidents need two failed rounds, one per cause, and resolve on recovery', () => {
    const bad = report({ manager: { state: 'problem', detail: 'unhealthy' } });
    const first = planHealthIncidents(emptyHealthIncidentState(), bad, NOW);
    assert.equal(first.findings.length, 0);
    const second = planHealthIncidents(first.next, bad, NOW);
    assert.equal(second.findings.length, 1);
    assert.equal(second.findings[0].type, 'wazuhHealth');
    assert.equal(second.findings[0].subject, 'manager');
    const third = planHealthIncidents(second.next, bad, NOW);
    assert.equal(third.findings.length, 0);
    const recovered = planHealthIncidents(third.next, report(), NOW);
    assert.deepEqual(recovered.resolved, ['manager']);
    assert.equal(recovered.findings.length, 0);
});

test('manager, indexer and disk failing together create one unreachable incident', () => {
    const down = report({
        manager: { state: 'unknown', detail: 'no_answer' },
        indexer: { state: 'unknown', detail: 'no_answer' },
        disk: { usedBytes: null, totalBytes: null, usedPercent: null },
    });
    const first = planHealthIncidents(emptyHealthIncidentState(), down, NOW);
    assert.equal(first.findings.length, 0);
    const second = planHealthIncidents(first.next, down, NOW);
    assert.equal(second.findings.length, 1);
    assert.equal(second.findings[0].subject, 'unreachable');
    const recovered = planHealthIncidents(second.next, report(), NOW);
    assert.deepEqual(recovered.resolved, ['unreachable']);
});
