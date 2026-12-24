import test from 'node:test';
import assert from 'node:assert/strict';

import {
    isWazuhAgentOffline,
    planWazuhWatch,
    WAZUH_OFFLINE_AFTER_MS,
    WAZUH_WATCH_LAG_MS,
} from '../lib/wazuh-watch.ts';
import { emptyWazuhInsightsState } from '../lib/wazuh-insights-state.ts';

const NOW = Date.parse('2026-01-10T12:00:00Z');
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

function agent(overrides = {}) {
    return {
        id: '1',
        name: 'pc',
        ip: '192.168.1.50',
        status: 'active',
        platform: 'linux',
        osName: 'Ubuntu',
        version: '5.0.0',
        lastSeen: NOW,
        ...overrides,
    };
}

function group(overrides = {}) {
    return {
        key: '1:rule:/etc',
        agentId: '1',
        agentName: 'pc',
        ruleId: 'rule-1',
        title: 'File modified',
        level: 'high',
        techniques: [],
        integration: 'wazuh-fim',
        folder: '/etc',
        examplePaths: ['/etc/passwd'],
        count: 3,
        firstSeen: NOW - HOUR,
        lastSeen: NOW - 5 * 60 * 1000,
        ...overrides,
    };
}

function state(overrides = {}) {
    return { ...emptyWazuhInsightsState(), ...overrides };
}

const resolveDevice = agent => ({
    key: 'mac:001122334455',
    name: 'PC',
    ip: agent.ip,
});

test('the first run is silent and only records who is already offline', () => {
    const plan = planWazuhWatch({
        now: NOW,
        state: state({ cursorMs: null }),
        groups: [group()],
        agents: [
            agent(),
            agent({ id: '2', name: 'nas', status: 'disconnected', lastSeen: NOW - 3 * DAY }),
        ],
        resolveDevice,
    });

    assert.deepEqual(plan.findings, []);
    assert.equal(plan.cursorMs, NOW - WAZUH_WATCH_LAG_MS);
    assert.deepEqual(plan.offlineReported, ['2']);
});

test('a first run without the agent list keeps the cursor and retries', () => {
    const plan = planWazuhWatch({
        now: NOW,
        state: state({ cursorMs: null }),
        groups: [],
        agents: null,
        resolveDevice,
    });

    assert.deepEqual(plan.findings, []);
    // No baseline yet: the next round must still record the already silent
    // agents, otherwise they would later be reported as a new silence.
    assert.equal(plan.cursorMs, null);
    assert.deepEqual(plan.offlineReported, []);

    const next = planWazuhWatch({
        now: NOW + 5 * 60 * 1000,
        state: state({ cursorMs: plan.cursorMs }),
        groups: [],
        agents: [
            agent({ id: '2', name: 'nas', status: 'disconnected', lastSeen: NOW - 3 * DAY }),
        ],
        resolveDevice,
    });
    assert.deepEqual(next.findings, []);
    assert.equal(next.cursorMs, NOW + 5 * 60 * 1000 - WAZUH_WATCH_LAG_MS);
    assert.deepEqual(next.offlineReported, ['2']);
});

test('a critical group becomes a high incident with title, folder and example', () => {
    const plan = planWazuhWatch({
        now: NOW,
        state: state({ cursorMs: NOW - HOUR }),
        groups: [group({ level: 'critical', folder: '/etc', examplePaths: ['/etc/passwd'] })],
        agents: [agent()],
        resolveDevice,
    });

    assert.equal(plan.findings.length, 1);
    const finding = plan.findings[0];
    assert.equal(finding.type, 'wazuhFinding');
    assert.equal(finding.severity, 'high');
    assert.equal(finding.deviceKey, 'mac:001122334455');
    assert.equal(finding.deviceName, 'PC');
    assert.equal(finding.subject, 'File modified (/etc)');
    assert.equal(finding.count, 3);
    assert.deepEqual(finding.details, {
        agent: 'pc',
        agentId: '1',
        level: 'critical',
        ruleId: 'rule-1',
        folder: '/etc',
        example: '/etc/passwd',
    });

    const highOnly = planWazuhWatch({
        now: NOW,
        state: state({ cursorMs: NOW - HOUR }),
        groups: [group({ level: 'high', folder: null, examplePaths: [] })],
        agents: [agent()],
        resolveDevice,
    });
    assert.equal(highOnly.findings[0].severity, 'medium');
    assert.equal(highOnly.findings[0].subject, 'File modified');
    assert.equal('folder' in highOnly.findings[0].details, false);

    const mediumOnly = planWazuhWatch({
        now: NOW,
        state: state({ cursorMs: NOW - HOUR }),
        groups: [group({ level: 'medium' })],
        agents: [agent()],
        resolveDevice,
    });
    assert.deepEqual(mediumOnly.findings, []);
});

test('the next run does not repeat the finding of the last window', () => {
    const first = planWazuhWatch({
        now: NOW,
        state: state({ cursorMs: NOW - HOUR }),
        groups: [group({ lastSeen: NOW - 5 * 60 * 1000 })],
        agents: [agent()],
        resolveDevice,
    });
    assert.equal(first.findings.length, 1);

    const second = planWazuhWatch({
        now: NOW + 5 * 60 * 1000,
        state: state({ cursorMs: first.cursorMs, offlineReported: first.offlineReported }),
        // A group of the old window is never inside the new one.
        groups: [group({ lastSeen: NOW - 5 * 60 * 1000 })],
        agents: [agent()],
        resolveDevice,
    });
    assert.deepEqual(second.findings, []);
    assert.equal(second.cursorMs, NOW + 5 * 60 * 1000 - WAZUH_WATCH_LAG_MS);
});

test('a failing indexer keeps the cursor but silence is still detected', () => {
    const plan = planWazuhWatch({
        now: NOW,
        state: state({ cursorMs: NOW - HOUR, offlineReported: [] }),
        groups: null,
        agents: [
            agent({ id: '2', name: 'nas', status: 'disconnected', lastSeen: NOW - 2 * DAY }),
        ],
        resolveDevice,
    });

    assert.equal(plan.cursorMs, NOW - HOUR);
    assert.equal(plan.findings.length, 1);
    assert.equal(plan.findings[0].type, 'wazuhOffline');
    assert.equal(plan.findings[0].severity, 'medium');
    assert.equal(plan.findings[0].subject, 'nas');
    assert.deepEqual(plan.findings[0].details, {
        agent: 'nas',
        agentId: '2',
        lastSeen: NOW - 2 * DAY,
        hours: 48,
    });
    assert.deepEqual(plan.offlineReported, ['2']);
});

test('a failing agent list only costs the silence check', () => {
    const plan = planWazuhWatch({
        now: NOW,
        state: state({ cursorMs: NOW - HOUR }),
        groups: [group({ level: 'critical' })],
        agents: null,
        resolveDevice,
    });
    assert.equal(plan.findings.length, 1);
    assert.equal(plan.findings[0].type, 'wazuhFinding');
    // Without an agent row the agent id is the stable device key.
    assert.equal(plan.findings[0].deviceKey, 'wazuh:1');
    assert.equal(plan.findings[0].deviceName, 'pc');
});

test('silence is reported once and again after the agent reconnected', () => {
    const offline = agent({
        id: '2',
        name: 'nas',
        status: 'disconnected',
        lastSeen: NOW - 2 * DAY,
    });

    const reported = planWazuhWatch({
        now: NOW,
        state: state({ cursorMs: NOW - HOUR }),
        groups: [],
        agents: [offline],
        resolveDevice,
    });
    assert.equal(reported.findings.filter(finding => finding.type === 'wazuhOffline').length, 1);

    const again = planWazuhWatch({
        now: NOW + 5 * 60 * 1000,
        state: state({ cursorMs: reported.cursorMs, offlineReported: reported.offlineReported }),
        groups: [],
        agents: [offline],
        resolveDevice,
    });
    assert.equal(again.findings.length, 0);
    assert.deepEqual(again.offlineReported, ['2']);

    // Back online: the id is forgotten.
    const reconnected = planWazuhWatch({
        now: NOW + 10 * 60 * 1000,
        state: state({ cursorMs: again.cursorMs, offlineReported: again.offlineReported }),
        groups: [],
        agents: [agent({ id: '2', name: 'nas', status: 'active', lastSeen: NOW })],
        resolveDevice,
    });
    assert.deepEqual(reconnected.offlineReported, []);

    // Silent again: reported a second time.
    const silentAgain = planWazuhWatch({
        now: NOW + 15 * 60 * 1000,
        state: state({
            cursorMs: reconnected.cursorMs,
            offlineReported: reconnected.offlineReported,
        }),
        groups: [],
        agents: [offline],
        resolveDevice,
    });
    assert.equal(silentAgain.findings.filter(finding => finding.type === 'wazuhOffline').length, 1);
});

test('offline needs disconnected and more than a day', () => {
    assert.equal(isWazuhAgentOffline(agent(), NOW), false);
    assert.equal(
        isWazuhAgentOffline(agent({ status: 'disconnected', lastSeen: NOW - HOUR }), NOW),
        false
    );
    assert.equal(
        isWazuhAgentOffline(
            agent({ status: 'disconnected', lastSeen: NOW - WAZUH_OFFLINE_AFTER_MS - 1 }),
            NOW
        ),
        true
    );
    assert.equal(
        isWazuhAgentOffline(agent({ status: 'pending', lastSeen: NOW - 3 * DAY }), NOW),
        false
    );
});
