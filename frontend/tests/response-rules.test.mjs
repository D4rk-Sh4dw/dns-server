import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
    buildNextConfig,
    countRealActions,
    createEmptyResponseRulesConfig,
    isAllowedCombination,
    isMutedIncident,
    limitsReached,
    matchesRule,
    recoverStartedEntries,
    restoreResponseRuleLog,
    restoreResponseRulesConfig,
    trimResponseRuleLog,
} from '../lib/response-rules.ts';
import { runAutomationRound } from '../lib/response-automation-runner.ts';
import { extractRemoteIp } from '../lib/response-actions.ts';

const NOW = Date.parse('2026-01-10T12:00:00Z');
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

function rule(overrides = {}) {
    return {
        id: 'rule-1',
        name: 'IDS block',
        mode: 'dryRun',
        incidentTypes: ['ids'],
        minSeverity: 'high',
        deviceKey: null,
        subjectContains: '',
        action: 'remoteIp',
        minutes: 60,
        createdAt: NOW - HOUR,
        activatedAt: null,
        ...overrides,
    };
}

function incident(overrides = {}) {
    return {
        id: 'inc-1',
        type: 'ids',
        severity: 'high',
        deviceKey: 'mac:aabbccddeeff',
        deviceName: 'test-device',
        ip: '192.168.1.50',
        subject: 'signature 1001',
        details: { remote: '203.0.113.7' },
        count: 1,
        firstSeen: NOW - 5 * MINUTE,
        lastSeen: NOW - 5 * MINUTE,
        status: 'open',
        notifiedAt: null,
        ...overrides,
    };
}

test('defaults are off', () => {
    const config = createEmptyResponseRulesConfig();
    assert.equal(config.enabled, false);
    assert.equal(config.enabledAt, null);
    assert.deepEqual(config.rules, []);
});

test('allowed combinations are enforced', () => {
    assert.ok(isAllowedCombination('remoteIp', ['ids'], 'high'));
    assert.ok(isAllowedCombination('remoteIp', ['ids'], 'medium'));
    assert.ok(!isAllowedCombination('remoteIp', ['ids'], 'low'));
    assert.ok(isAllowedCombination('wazuhBlockIp', ['wazuhFinding'], 'low'));
    assert.ok(!isAllowedCombination('wazuhBlockIp', ['wazuhFinding', 'ids'], 'high'));
    assert.ok(isAllowedCombination('deviceInternet', ['malware', 'tunneling'], 'high'));
    assert.ok(!isAllowedCombination('deviceInternet', ['wazuhFinding'], 'high'));
    assert.ok(!isAllowedCombination('deviceDns', [], 'high'));
    assert.ok(!isAllowedCombination('remoteIp', ['ids', 'malware'], 'high'));
    assert.ok(!isAllowedCombination('remoteIp', ['malware'], 'high'));
});

test('damaged config and log throw', () => {
    assert.throws(() => restoreResponseRulesConfig({ version: 2, enabled: false, rules: [] }));
    assert.throws(() => restoreResponseRulesConfig({ version: 1, enabled: false, rules: 'no' }));
    assert.throws(() =>
        restoreResponseRulesConfig({
            version: 1,
            enabled: false,
            enabledAt: null,
            rules: [rule({ action: 'remoteIp', minSeverity: 'low' })],
        })
    );
    assert.throws(() => restoreResponseRuleLog({ version: 1, entries: 'no' }));
    assert.throws(() => restoreResponseRuleLog(null));
    assert.throws(() => restoreResponseRuleLog({ version: 1, entries: [{ id: 'x' }] }));
    assert.throws(() =>
        restoreResponseRuleLog({
            version: 1,
            entries: [
                { id: '1', incidentId: 'a', ruleId: 'r', ruleName: 'R', action: 'remoteIp', minutes: 60, status: 'applied', value: null, code: null, startedAt: NOW, finishedAt: NOW },
                { id: '1', incidentId: 'b', ruleId: 'r', ruleName: 'R', action: 'remoteIp', minutes: 60, status: 'applied', value: null, code: null, startedAt: NOW, finishedAt: NOW },
            ],
        })
    );
});

test('new rules always start as dryRun and activation needs confirmation', () => {
    const empty = createEmptyResponseRulesConfig();
    const created = buildNextConfig(
        empty,
        {
            enabled: false,
            rules: [
                {
                    name: 'New',
                    mode: 'dryRun',
                    incidentTypes: ['ids'],
                    minSeverity: 'high',
                    deviceKey: null,
                    subjectContains: '',
                    action: 'remoteIp',
                    minutes: 60,
                },
            ],
        },
        NOW,
        () => 'generated-1'
    );
    assert.equal('config' in created, true);
    assert.equal(created.config.rules[0].mode, 'dryRun');
    assert.equal(created.config.rules[0].id, 'generated-1');
    assert.equal(created.config.rules[0].activatedAt, null);

    assert.deepEqual(
        buildNextConfig(
            empty,
            {
                enabled: false,
                rules: [
                    {
                        name: 'New',
                        mode: 'active',
                        incidentTypes: ['ids'],
                        minSeverity: 'high',
                        deviceKey: null,
                        subjectContains: '',
                        action: 'remoteIp',
                        minutes: 60,
                    },
                ],
            },
            NOW,
            () => 'generated-1'
        ),
        { error: 'new_rule_not_dry_run' }
    );

    const activating = buildNextConfig(
        created.config,
        {
            enabled: false,
            rules: [{ ...created.config.rules[0], mode: 'active' }],
        },
        NOW,
        () => 'x'
    );
    assert.deepEqual(activating, { error: 'activation_not_confirmed' });

    // An unknown client-supplied id is refused.
    assert.deepEqual(
        buildNextConfig(
            created.config,
            {
                enabled: false,
                rules: [{ ...created.config.rules[0], id: 'not-a-real-id' }],
            },
            NOW,
            () => 'x'
        ),
        { error: 'unknown_rule_id' }
    );

    // Changing an active rule other than its name falls back to dryRun
    // without confirmation; with confirmation it restarts activatedAt.
    const active = {
        ...created.config,
        rules: [{ ...created.config.rules[0], mode: 'active', activatedAt: NOW - HOUR }],
    };
    const changed = buildNextConfig(
        active,
        { enabled: false, rules: [{ ...active.rules[0], minutes: 480 }] },
        NOW,
        () => 'x'
    );
    assert.equal(changed.config.rules[0].mode, 'dryRun');
    assert.equal(changed.config.rules[0].activatedAt, null);
    const renamed = buildNextConfig(
        active,
        { enabled: false, rules: [{ ...active.rules[0], name: 'Renamed' }] },
        NOW,
        () => 'x'
    );
    assert.equal(renamed.config.rules[0].mode, 'active');
    assert.equal(renamed.config.rules[0].activatedAt, NOW - HOUR);

    const confirmed = buildNextConfig(
        created.config,
        {
            enabled: false,
            rules: [{ ...created.config.rules[0], mode: 'active' }],
            confirmActivation: true,
        },
        NOW,
        () => 'x'
    );
    assert.equal(confirmed.config.rules[0].mode, 'active');
    assert.equal(confirmed.config.rules[0].activatedAt, NOW);
});

test('master switch-on needs confirmation; unknown fields are rejected', () => {
    const empty = createEmptyResponseRulesConfig();
    assert.deepEqual(buildNextConfig(empty, { enabled: true, rules: [] }, NOW, () => 'x'), {
        error: 'invalid_enabled',
    });
    const on = buildNextConfig(empty, { enabled: true, rules: [], confirmEnable: true }, NOW, () => 'x');
    assert.equal(on.config.enabled, true);
    assert.equal(on.config.enabledAt, NOW);
    assert.deepEqual(buildNextConfig(empty, { enabled: false, rules: [], bogus: 1 }, NOW, () => 'x'), {
        error: 'unknown_field',
    });
    assert.deepEqual(
        buildNextConfig(
            empty,
            {
                enabled: false,
                rules: [
                    {
                        name: 'X',
                        mode: 'dryRun',
                        incidentTypes: ['ids'],
                        minSeverity: 'high',
                        deviceKey: null,
                        subjectContains: '',
                        action: 'remoteIp',
                        minutes: 60,
                        extra: true,
                    },
                ],
            },
            NOW,
            () => 'x'
        ),
        { error: 'unknown_rule_field' }
    );
});

test('matching honours type, severity, device and subject', () => {
    const current = rule();
    assert.ok(matchesRule(current, incident()));
    assert.ok(!matchesRule(current, incident({ severity: 'medium' })));
    assert.ok(!matchesRule(rule({ deviceKey: 'mac:001122334455' }), incident()));
    assert.ok(!matchesRule(rule({ subjectContains: 'other' }), incident()));
    assert.ok(matchesRule(rule({ subjectContains: 'SIGNATURE' }), incident()));
});

test('muted incidents are detected', () => {
    assert.ok(
        isMutedIncident(incident(), [
            { type: 'ids', deviceKey: null, subject: 'signature 1001' },
        ])
    );
    assert.ok(
        !isMutedIncident(incident(), [{ type: 'ids', deviceKey: 'mac:other', subject: null }])
    );
});

test('limits count real actions only', () => {
    const log = {
        version: 1,
        entries: [
            { id: '1', incidentId: 'a', ruleId: 'r', ruleName: 'R', action: 'remoteIp', minutes: 60, status: 'applied', value: '203.0.113.1', code: null, startedAt: NOW - 10 * MINUTE, finishedAt: NOW - 10 * MINUTE },
            { id: '2', incidentId: 'b', ruleId: 'r', ruleName: 'R', action: 'remoteIp', minutes: 60, status: 'applied', value: '203.0.113.2', code: null, startedAt: NOW - 2 * HOUR, finishedAt: NOW - 2 * HOUR },
            { id: '3', incidentId: 'c', ruleId: 'r', ruleName: 'R', action: 'remoteIp', minutes: 60, status: 'dryRun', value: '203.0.113.3', code: null, startedAt: NOW - MINUTE, finishedAt: NOW - MINUTE },
        ],
    };
    assert.deepEqual(countRealActions(log, NOW), { hour: 1, day: 2 });
    const withUnclear = {
        version: 1,
        entries: [
            { id: 's', incidentId: 'a', ruleId: 'r', ruleName: 'R', action: 'remoteIp', minutes: 60, status: 'started', value: null, code: null, startedAt: NOW - MINUTE, finishedAt: null },
            { id: 'e', incidentId: 'b', ruleId: 'r', ruleName: 'R', action: 'remoteIp', minutes: 60, status: 'error', value: null, code: 'x', startedAt: NOW - MINUTE, finishedAt: NOW - MINUTE },
        ],
    };
    assert.deepEqual(countRealActions(withUnclear, NOW), { hour: 2, day: 2 });
    assert.equal(limitsReached({ hour: 3, day: 3 }), true);
    assert.equal(limitsReached({ hour: 2, day: 10 }), true);
    assert.equal(limitsReached({ hour: 2, day: 9 }), false);
});

test('trimming never drops real actions younger than 48 h', () => {
    const entries = [];
    for (let i = 0; i < 201; i++) {
        entries.push({
            id: `d${i}`,
            incidentId: `inc-${i}`,
            ruleId: 'r',
            ruleName: 'R',
            action: 'remoteIp',
            minutes: 60,
            status: 'dryRun',
            value: '203.0.113.7',
            code: null,
            startedAt: NOW - 10 * MINUTE,
            finishedAt: NOW - 10 * MINUTE,
        });
    }
    entries.push({
        id: 'real',
        incidentId: 'real',
        ruleId: 'r',
        ruleName: 'R',
        action: 'remoteIp',
        minutes: 60,
        status: 'applied',
        value: '203.0.113.7',
        code: null,
        startedAt: NOW - HOUR,
        finishedAt: NOW - HOUR,
    });
    const trimmed = trimResponseRuleLog({ version: 1, entries }, NOW);
    assert.ok(trimmed.entries.length <= 200);
    assert.ok(trimmed.entries.some(entry => entry.id === 'real'));
});

test('trimming with only protected entries does not return everything', () => {
    const entries = [];
    for (let i = 0; i < 250; i++) {
        entries.push({
            id: `real-${i}`,
            incidentId: `inc-${i}`,
            ruleId: 'r',
            ruleName: 'R',
            action: 'remoteIp',
            minutes: 60,
            status: 'applied',
            value: '203.0.113.7',
            code: null,
            startedAt: NOW - i * 1000,
            finishedAt: NOW - i * 1000,
        });
    }
    for (let i = 0; i < 10; i++) {
        entries.push({
            id: `dry-${i}`,
            incidentId: `inc-dry-${i}`,
            ruleId: 'r',
            ruleName: 'R',
            action: 'remoteIp',
            minutes: 60,
            status: 'dryRun',
            value: '203.0.113.7',
            code: null,
            startedAt: NOW - 5000 - i * 1000,
            finishedAt: NOW - 5000 - i * 1000,
        });
    }
    const trimmed = trimResponseRuleLog({ version: 1, entries }, NOW);
    // No room left for dry runs; slice(-0) would have kept them all.
    assert.equal(trimmed.entries.length, 250);
    assert.ok(trimmed.entries.every(entry => entry.status === 'applied'));
    // Sorted by startedAt ascending.
    for (let i = 1; i < trimmed.entries.length; i++) {
        assert.ok(trimmed.entries[i].startedAt >= trimmed.entries[i - 1].startedAt);
    }
});

test('trimming keeps newest dry runs sorted by startedAt', () => {
    const entries = [];
    for (let i = 0; i < 205; i++) {
        entries.push({
            id: `d${i}`,
            incidentId: `inc-${i}`,
            ruleId: 'r',
            ruleName: 'R',
            action: 'remoteIp',
            minutes: 60,
            status: 'dryRun',
            value: '203.0.113.7',
            code: null,
            startedAt: NOW - (205 - i) * 1000,
            finishedAt: NOW - (205 - i) * 1000,
        });
    }
    const trimmed = trimResponseRuleLog({ version: 1, entries }, NOW);
    assert.equal(trimmed.entries.length, 200);
    assert.equal(trimmed.entries[0].id, 'd5');
    assert.equal(trimmed.entries.at(-1).id, 'd204');
});

test('crash recovery marks started entries unknown', () => {
    const log = {
        version: 1,
        entries: [
            { id: '1', incidentId: 'a', ruleId: 'r', ruleName: 'R', action: 'remoteIp', minutes: 60, status: 'started', value: '203.0.113.1', code: null, startedAt: NOW - MINUTE, finishedAt: null },
        ],
    };
    const recovered = recoverStartedEntries(log, NOW);
    assert.equal(recovered.entries[0].status, 'unknown');
    assert.equal(recovered.entries[0].finishedAt, NOW);
    assert.equal(log.entries[0].status, 'started');
});

// ---------- runner ----------

function runnerDeps(overrides = {}) {
    const calls = { blocks: [], wazuh: [], notified: [], audited: [], savedLogs: [] };
    let sequence = 0;
    const deps = {
        now: () => NOW,
        createId: () => `entry-${sequence++}`,
        loadConfig: async () => ({
            version: 1,
            enabled: true,
            enabledAt: NOW - HOUR,
            rules: [rule({ mode: 'active', activatedAt: NOW - HOUR })],
        }),
        loadLog: async () => ({ version: 1, entries: [] }),
        saveLog: async log => {
            calls.savedLogs.push(JSON.parse(JSON.stringify(log)));
        },
        loadSecurityState: async () => ({ incidents: [incident()], mutes: [] }),
        createBlock: async input => {
            calls.blocks.push(input);
            return { block: { id: 'block-1' } };
        },
        createWazuhResponse: async input => {
            calls.wazuh.push(input);
            return { response: { id: 'resp-1' } };
        },
        findAgentFinding: async () => null,
        notify: async params => {
            calls.notified.push(params);
        },
        audit: async params => {
            calls.audited.push(params);
        },
    };
    Object.assign(deps, overrides);
    return { deps, calls };
}

test('dry run never calls an action but writes a log entry', async () => {
    const { deps, calls } = runnerDeps({
        loadConfig: async () => ({
            version: 1,
            enabled: true,
            enabledAt: NOW - HOUR,
            rules: [rule()],
        }),
    });
    await runAutomationRound(deps);
    assert.equal(calls.blocks.length, 0);
    assert.equal(calls.wazuh.length, 0);
    const last = calls.savedLogs.at(-1);
    assert.equal(last.entries.length, 1);
    assert.equal(last.entries[0].status, 'dryRun');
    assert.equal(last.entries[0].value, '203.0.113.7');
});

test('active rule calls createBlock with automation createdBy and notifies', async () => {
    const { deps, calls } = runnerDeps();
    await runAutomationRound(deps);
    assert.equal(calls.blocks.length, 1);
    assert.equal(calls.blocks[0].kind, 'remoteIp');
    assert.equal(calls.blocks[0].target, '203.0.113.7');
    assert.equal(calls.blocks[0].createdBy, 'automation:IDS block');
    assert.equal(calls.blocks[0].requesterIp, '');
    assert.equal(calls.notified.length, 1);
    assert.equal(calls.audited.length, 1);
    assert.equal(calls.savedLogs.at(-1).entries[0].status, 'applied');
});

test('refusal is logged with its code and does not notify', async () => {
    const { deps, calls } = runnerDeps({
        createBlock: async () => ({ error: 'protected_device' }),
    });
    await runAutomationRound(deps);
    const entry = calls.savedLogs.at(-1).entries[0];
    assert.equal(entry.status, 'refused');
    assert.equal(entry.code, 'protected_device');
    assert.equal(calls.notified.length, 0);
});

test('one execution per incident and rule, ever', async () => {
    const existing = {
        id: 'old',
        incidentId: 'inc-1',
        ruleId: 'rule-1',
        ruleName: 'IDS block',
        action: 'remoteIp',
        minutes: 60,
        status: 'applied',
        value: '203.0.113.7',
        code: null,
        startedAt: NOW - 10 * MINUTE,
        finishedAt: NOW - 10 * MINUTE,
    };
    const { deps, calls } = runnerDeps({
        loadLog: async () => ({ version: 1, entries: [existing] }),
    });
    await runAutomationRound(deps);
    assert.equal(calls.blocks.length, 0);
    assert.equal(calls.savedLogs.length, 0);
});

test('old incidents ignored after switching on', async () => {
    const { deps, calls } = runnerDeps({
        loadConfig: async () => ({
            version: 1,
            enabled: true,
            enabledAt: NOW - 5 * MINUTE,
            rules: [rule({ mode: 'active', activatedAt: NOW - HOUR })],
        }),
        loadSecurityState: async () => ({
            incidents: [incident({ firstSeen: NOW - 10 * MINUTE })],
            mutes: [],
        }),
    });
    await runAutomationRound(deps);
    assert.equal(calls.blocks.length, 0);
    assert.equal(calls.savedLogs.length, 0);
});

test('muted and acknowledged incidents never run', async () => {
    const muted = runnerDeps({
        loadSecurityState: async () => ({
            incidents: [incident()],
            mutes: [{ type: 'ids', deviceKey: null, subject: 'signature 1001', id: 'm1', deviceName: '', createdAt: NOW }],
        }),
    });
    await runAutomationRound(muted.deps);
    assert.equal(muted.calls.blocks.length, 0);

    const acked = runnerDeps({
        loadSecurityState: async () => ({
            incidents: [incident({ status: 'acknowledged' })],
            mutes: [],
        }),
    });
    await runAutomationRound(acked.deps);
    assert.equal(acked.calls.blocks.length, 0);
});

test('hour limit logs limit and stops without calling an action', async () => {
    const entries = ['a', 'b', 'c'].map((id, index) => ({
        id,
        incidentId: `inc-${id}`,
        ruleId: 'other',
        ruleName: 'Other',
        action: 'remoteIp',
        minutes: 60,
        status: 'applied',
        value: `203.0.113.${10 + index}`,
        code: null,
        startedAt: NOW - 10 * MINUTE,
        finishedAt: NOW - 10 * MINUTE,
    }));
    const { deps, calls } = runnerDeps({
        loadLog: async () => ({ version: 1, entries }),
    });
    await runAutomationRound(deps);
    assert.equal(calls.blocks.length, 0);
    const last = calls.savedLogs.at(-1);
    assert.equal(last.entries.at(-1).status, 'limit');
    assert.equal(calls.notified.length, 1);
    assert.equal(calls.audited.length, 1);
});

test('started entry is recovered to unknown and never repeated', async () => {
    const started = {
        id: 'crash',
        incidentId: 'inc-1',
        ruleId: 'rule-1',
        ruleName: 'IDS block',
        action: 'remoteIp',
        minutes: 60,
        status: 'started',
        value: '203.0.113.7',
        code: null,
        startedAt: NOW - 2 * MINUTE,
        finishedAt: null,
    };
    const { deps, calls } = runnerDeps({
        loadLog: async () => ({ version: 1, entries: [started] }),
    });
    await runAutomationRound(deps);
    assert.equal(calls.blocks.length, 0);
    assert.equal(calls.savedLogs[0].entries[0].status, 'unknown');
});

test('damaged config or log does nothing', async () => {
    const badConfig = runnerDeps({
        loadConfig: async () => {
            throw new Error('damaged');
        },
    });
    await runAutomationRound(badConfig.deps);
    assert.equal(badConfig.calls.blocks.length, 0);

    const badLog = runnerDeps({
        loadLog: async () => {
            throw new Error('damaged');
        },
    });
    await runAutomationRound(badLog.deps);
    assert.equal(badLog.calls.blocks.length, 0);
});

test('wazuhBlockIp finds the newest finding and never confirms private', async () => {
    const { deps, calls } = runnerDeps({
        loadConfig: async () => ({
            version: 1,
            enabled: true,
            enabledAt: NOW - HOUR,
            rules: [
                rule({
                    action: 'wazuhBlockIp',
                    incidentTypes: ['wazuhFinding'],
                    minSeverity: 'medium',
                    name: 'Wazuh',
                    mode: 'active',
                    activatedAt: NOW - HOUR,
                }),
            ],
        }),
        loadSecurityState: async () => ({
            incidents: [
                incident({
                    type: 'wazuhFinding',
                    severity: 'medium',
                    deviceKey: 'wazuh:42',
                    subject: 'SSH brute force',
                    details: { agentId: '42', ruleId: '5710' },
                }),
            ],
            mutes: [],
        }),
        findAgentFinding: async params => {
            assert.equal(params.agentId, '42');
            assert.equal(params.ruleId, '5710');
            assert.equal(params.sinceMs, NOW - 15 * MINUTE);
            return { index: 'wazuh-events-v5-2026.01.10-000001', id: 'doc-1', sourceIp: '203.0.113.9' };
        },
    });
    await runAutomationRound(deps);
    assert.equal(calls.wazuh.length, 1);
    assert.equal(calls.wazuh[0].confirmPrivate, false);
    assert.equal(calls.wazuh[0].findingId, 'doc-1');
    assert.equal(calls.wazuh[0].createdBy, 'automation:Wazuh');
});

test('wazuhBlockIp without ruleId refuses with no_finding and never searches', async () => {
    const { deps, calls } = runnerDeps({
        loadConfig: async () => ({
            version: 1,
            enabled: true,
            enabledAt: NOW - HOUR,
            rules: [
                rule({
                    action: 'wazuhBlockIp',
                    incidentTypes: ['wazuhFinding'],
                    minSeverity: 'medium',
                    name: 'Wazuh',
                    mode: 'active',
                    activatedAt: NOW - HOUR,
                }),
            ],
        }),
        loadSecurityState: async () => ({
            incidents: [
                incident({
                    type: 'wazuhFinding',
                    severity: 'medium',
                    deviceKey: 'wazuh:42',
                    subject: 'SSH brute force',
                    details: { agentId: '42' },
                }),
            ],
            mutes: [],
        }),
        findAgentFinding: async () => {
            throw new Error('must not search without ruleId');
        },
    });
    await runAutomationRound(deps);
    assert.equal(calls.wazuh.length, 0);
    const entry = calls.savedLogs.at(-1).entries[0];
    assert.equal(entry.status, 'refused');
    assert.equal(entry.code, 'no_finding');
});

function wazuhRunnerDeps(response) {
    return runnerDeps({
        loadConfig: async () => ({
            version: 1,
            enabled: true,
            enabledAt: NOW - HOUR,
            rules: [
                rule({
                    action: 'wazuhBlockIp',
                    incidentTypes: ['wazuhFinding'],
                    minSeverity: 'medium',
                    name: 'Wazuh',
                    mode: 'active',
                    activatedAt: NOW - HOUR,
                }),
            ],
        }),
        loadSecurityState: async () => ({
            incidents: [
                incident({
                    type: 'wazuhFinding',
                    severity: 'medium',
                    deviceKey: 'wazuh:42',
                    subject: 'SSH brute force',
                    details: { agentId: '42', ruleId: '5710' },
                }),
            ],
            mutes: [],
        }),
        findAgentFinding: async () => ({
            index: 'wazuh-findings-v5-2026.01.10-000001',
            id: 'doc-1',
            sourceIp: '203.0.113.9',
        }),
        createWazuhResponse: async () => response,
    });
}

test('wazuh error response is logged as error and does not notify', async () => {
    const { deps, calls } = wazuhRunnerDeps({ response: { state: 'error', error: 'write_failed_400' } });
    await runAutomationRound(deps);
    const entry = calls.savedLogs.at(-1).entries[0];
    assert.equal(entry.status, 'error');
    assert.equal(entry.code, 'write_failed_400');
    assert.equal(calls.notified.length, 0);
});

test('wazuh unknown/pending response is logged as unknown and notifies unknown', async () => {
    for (const state of ['unknown', 'pending']) {
        const { deps, calls } = wazuhRunnerDeps({ response: { state, error: null } });
        await runAutomationRound(deps);
        const entry = calls.savedLogs.at(-1).entries[0];
        assert.equal(entry.status, 'unknown', state);
        assert.equal(calls.notified.length, 1, state);
        assert.equal(calls.notified[0].status, 'unknown', state);
    }
});

test('only a sent wazuh response is applied and notifies applied', async () => {
    const { deps, calls } = wazuhRunnerDeps({ response: { state: 'sent', error: null } });
    await runAutomationRound(deps);
    assert.equal(calls.savedLogs.at(-1).entries[0].status, 'applied');
    assert.equal(calls.notified.length, 1);
    assert.equal(calls.notified[0].status, 'applied');
});

test('private address never blocks automatically through wazuhBlockIp', async () => {
    const { deps, calls } = runnerDeps({
        loadConfig: async () => ({
            version: 1,
            enabled: true,
            enabledAt: NOW - HOUR,
            rules: [
                rule({
                    action: 'wazuhBlockIp',
                    incidentTypes: ['wazuhFinding'],
                    minSeverity: 'medium',
                    name: 'Wazuh',
                    mode: 'dryRun',
                }),
            ],
        }),
        loadSecurityState: async () => ({
            incidents: [
                incident({
                    type: 'wazuhFinding',
                    severity: 'medium',
                    deviceKey: 'wazuh:42',
                    subject: 'SSH brute force',
                    details: { agentId: '42', ruleId: '5710' },
                }),
            ],
            mutes: [],
        }),
        findAgentFinding: async () => ({
            index: 'wazuh-events-v5-2026.01.10-000001',
            id: 'doc-1',
            sourceIp: '192.168.1.77',
        }),
    });
    await runAutomationRound(deps);
    assert.equal(calls.wazuh.length, 0);
    assert.equal(calls.blocks.length, 0);
});

test('device rule uses the incident device key', async () => {
    const { deps, calls } = runnerDeps({
        loadConfig: async () => ({
            version: 1,
            enabled: true,
            enabledAt: NOW - HOUR,
            rules: [
                rule({
                    action: 'deviceInternet',
                    incidentTypes: ['malware'],
                    name: 'Malware',
                    mode: 'active',
                    activatedAt: NOW - HOUR,
                }),
            ],
        }),
        loadSecurityState: async () => ({
            incidents: [
                incident({ type: 'malware', subject: 'bad.example.net', details: {} }),
            ],
            mutes: [],
        }),
    });
    await runAutomationRound(deps);
    assert.equal(calls.blocks[0].kind, 'deviceInternet');
    assert.equal(calls.blocks[0].target, 'mac:aabbccddeeff');
});

test('extractRemoteIp only trusts stored ids incidents', () => {
    assert.equal(extractRemoteIp(incident()), '203.0.113.7');
    assert.equal(extractRemoteIp(incident({ type: 'malware' })), null);
});

test('emergency disable works on damaged files and preserves them', async () => {
    const { emergencyDisableRules, updateResponseRules } = await import(
        '../lib/response-automation-runner.ts'
    );
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'emergency-'));
    const configPath = path.join(dir, 'response-rules.json');
    await fs.writeFile(configPath, '{broken', 'utf-8');
    const disabled = await emergencyDisableRules(configPath);
    assert.equal(disabled.enabled, false);
    assert.deepEqual(disabled.rules, []);
    const names = await fs.readdir(dir);
    assert.ok(names.some(name => name.startsWith('response-rules.json.damaged-')));
    assert.deepEqual(await JSON.parse(await fs.readFile(configPath, 'utf-8')), disabled);

    const enabled = await updateResponseRules(
        current => ({ ...current, enabled: true, enabledAt: NOW }),
        configPath
    );
    assert.equal(enabled.enabled, true);
    const unchanged = await updateResponseRules(() => null, configPath);
    assert.equal(unchanged, null);
    assert.equal((await JSON.parse(await fs.readFile(configPath, 'utf-8'))).enabled, true);
});

test('stop flag blocks rounds until the automation is switched on again', async () => {
    const { setAutomationStopFlag, clearAutomationStopFlag, updateResponseRules } = await import(
        '../lib/response-automation-runner.ts'
    );
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'stop-flag-'));
    const configPath = path.join(dir, 'response-rules.json');
    setAutomationStopFlag();
    const { deps, calls } = runnerDeps();
    await runAutomationRound(deps);
    assert.equal(calls.blocks.length, 0);
    clearAutomationStopFlag();
    const { deps: deps2, calls: calls2 } = runnerDeps();
    await runAutomationRound(deps2);
    assert.equal(calls2.blocks.length, 1);
    // Switching on via updateResponseRules lifts the flag again.
    setAutomationStopFlag();
    await updateResponseRules(current => ({ ...current, enabled: true, enabledAt: NOW }), configPath);
    const { deps: deps3, calls: calls3 } = runnerDeps();
    await runAutomationRound(deps3);
    assert.equal(calls3.blocks.length, 1);
});

test('invalid PUT input leaves the file untouched and reports its error', async () => {
    const { updateResponseRules } = await import('../lib/response-automation-runner.ts');
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'put-invalid-'));
    const configPath = path.join(dir, 'response-rules.json');
    const result = await updateResponseRules(current => {
        const next = buildNextConfig(current, { enabled: true, rules: [] }, NOW, () => 'x');
        return 'error' in next ? null : next.config;
    }, configPath);
    assert.equal(result, null);
    await assert.rejects(() => fs.readFile(configPath, 'utf-8'));
});

test('rule files round-trip through disk', async () => {
    const { loadResponseRules, saveResponseRules, loadResponseRuleLog, saveResponseRuleLog } =
        await import('../lib/response-automation-runner.ts');
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'response-rules-'));
    const configPath = path.join(dir, 'response-rules.json');
    const logPath = path.join(dir, 'response-rule-log.json');
    const config = createEmptyResponseRulesConfig();
    await saveResponseRules(config, configPath);
    assert.deepEqual(await loadResponseRules(configPath), config);
    await saveResponseRuleLog({ version: 1, entries: [] }, logPath);
    assert.deepEqual(await loadResponseRuleLog(logPath), { version: 1, entries: [] });
    await fs.writeFile(configPath, '{broken', 'utf-8');
    await assert.rejects(() => loadResponseRules(configPath));
});
