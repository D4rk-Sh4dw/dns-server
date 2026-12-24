import test from 'node:test';
import assert from 'node:assert/strict';

import {
    buildContainerLoopQuery,
    buildContainerNamesQuery,
    buildDiskQuery,
    buildDockerProcessQuery,
    buildFimStateQuery,
    buildSilentCheckQuery,
    CONTAINER_LOOP_THRESHOLD,
    computeDiskDaysUntilFull,
    diskIncidentKey,
    diskStatusFor,
    evaluateSilentChecks,
    FIM_STATE_CHECK,
    OPS_FIM_STATE_INDEX,
    OPS_INVENTORY_PROCESS_INDEX,
    parseContainerLoopHours,
    parseContainerNames,
    parseDfLine,
    parseDiskSamples,
    parseSilentCheckCounts,
    planContainerLoops,
    planDiskIncidents,
    pruneDiskSamples,
    recordDiskSamples,
    SILENT_CHECKS,
    silentProblems,
} from '../lib/wazuh-ops-checks.ts';
import { restoreWazuhOpsState, emptyWazuhOpsState } from '../lib/wazuh-ops-state.ts';
import { translations } from '../lib/translations.ts';
import {
    fimFileStateHit,
    inventoryPackageStateHit,
    inventoryProcessStateHit,
    scaStateHit,
} from './fixtures/wazuh-real-shapes.mjs';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
// 2026-01-02 12:30 UTC: full hours end at 11:00, 10:00, ...
const NOW = Date.UTC(2026, 0, 2, 12, 30, 0);
const H11 = Date.UTC(2026, 0, 2, 11);
const H10 = Date.UTC(2026, 0, 2, 10);
const H9 = Date.UTC(2026, 0, 2, 9);

function agent(id = '001') {
    return {
        id,
        name: `Agent ${id}`,
        ip: '192.168.1.10',
        status: 'active',
        platform: 'linux',
        osName: 'Ubuntu',
        version: 'v5.0.0',
        lastSeen: NOW,
        groups: ['default'],
    };
}

function resolveDevice(a) {
    return { key: `wazuh:${a.id}`, name: a.name, ip: a.ip };
}

function hoursRaw(agentId, entries) {
    return {
        aggregations: {
            by_agent: {
                buckets: [
                    {
                        key: agentId,
                        by_hour: {
                            buckets: entries.map(([start, count]) => ({
                                key_as_string: new Date(start).toISOString(),
                                key: start,
                                distinct: { value: count },
                            })),
                        },
                    },
                ],
            },
        },
    };
}

function dfHit(agentId, atIso, original) {
    return { _source: { '@timestamp': atIso, wazuh: { agent: { id: agentId } }, event: { original } } };
}

const DF_LINE =
    "wazuh: output: 'df -P': /dev/sdb   185196472 150683640   25877236      86% /mnt/volumes";

// ---- query builders ----

test('container loop query filters verified ANOM_PROMISCUOUS dockerd veth events', () => {
    const query = JSON.stringify(buildContainerLoopQuery(NOW - 6 * HOUR, NOW));
    assert.match(query, /ANOM_PROMISCUOUS/);
    assert.match(query, /dockerd/);
    assert.match(query, /"veth"/);
    assert.match(query, /cardinality/);
    assert.match(query, /wazuh\.agent\.id/);
});

test('disk query asks only for command monitoring, per agent with size 200', () => {
    const query = JSON.stringify(buildDiskQuery(NOW - DAY, NOW));
    assert.match(query, /wazuh-command-monitoring/);
    const perAgent = buildDiskQuery(NOW - DAY, NOW, '001');
    assert.equal(perAgent.size, 200);
    assert.deepEqual(perAgent.query.bool.filter[2], { term: { 'wazuh.agent.id': '001' } });
});

test('silent check queries aggregate per agent with the right index term', () => {
    const docker = SILENT_CHECKS.find(c => c.feature === 'docker');
    const query = JSON.stringify(buildSilentCheckQuery(docker, NOW - DAY, NOW));
    assert.match(query, /"docker"/);
    assert.match(query, /wazuh\.agent\.id/);
    assert.match(query, /@timestamp/); // event indexes keep the 24 h range
    const inventory = SILENT_CHECKS.find(c => c.feature === 'inventory');
    assert.equal(JSON.stringify(buildSilentCheckQuery(inventory, NOW - DAY, NOW)).includes('wazuh.integration.name'), false);
});

test('state index queries contain no time range (documents have no @timestamp)', () => {
    for (const feature of ['inventory', 'configCheck']) {
        const definition = SILENT_CHECKS.find(c => c.feature === feature);
        const query = JSON.stringify(buildSilentCheckQuery(definition, NOW - DAY, NOW));
        assert.equal(query.includes('@timestamp'), false, feature);
        assert.equal(query.includes('"range"'), false, feature);
        assert.match(query, /wazuh\.agent\.id/, feature);
    }
    // A state query also works without any time arguments.
    const inventory = SILENT_CHECKS.find(c => c.feature === 'inventory');
    assert.equal(JSON.stringify(buildSilentCheckQuery(inventory)).includes('@timestamp'), false);
    // FIM state: same, on the fim-files index.
    assert.equal(FIM_STATE_CHECK.index, OPS_FIM_STATE_INDEX);
    const fimState = JSON.stringify(buildFimStateQuery());
    assert.equal(fimState.includes('@timestamp'), false);
    assert.equal(fimState.includes('"range"'), false);
    assert.match(fimState, /wazuh\.agent\.id/);
    // Event checks still use a range.
    const fimEvents = SILENT_CHECKS.find(c => c.feature === 'fileIntegrity');
    assert.match(JSON.stringify(buildSilentCheckQuery(fimEvents, NOW - DAY, NOW)), /"range"/);
});

test('docker process query asks for dockerd in the process inventory, without a range', () => {
    const query = JSON.stringify(buildDockerProcessQuery());
    assert.match(query, /"dockerd"/);
    assert.match(query, /process\.name/);
    assert.match(query, /wazuh\.agent\.id/);
    assert.equal(query.includes('@timestamp'), false);
    assert.equal(OPS_INVENTORY_PROCESS_INDEX, 'wazuh-states-inventory-processes*');
});

test('real state fixtures carry no @timestamp and the expected agent/process', () => {
    for (const hit of [fimFileStateHit(), inventoryPackageStateHit(), scaStateHit(), inventoryProcessStateHit()]) {
        assert.equal('@timestamp' in hit._source, false, hit._index);
        assert.equal(hit._source.wazuh.agent.id, '001');
    }
    assert.equal(inventoryProcessStateHit({ name: 'dockerd' })._source.process.name, 'dockerd');
    assert.equal(inventoryProcessStateHit({ name: 'mysql' })._source.process.name, 'mysql');
    assert.equal(fimFileStateHit()._source.file.path, '/etc/ssh/sshd_config');
});

// ---- container loop parsing / planning ----

test('parseContainerLoopHours drops the current partial hour and bad ids', () => {
    const parsed = parseContainerLoopHours(
        hoursRaw('001', [
            [H11, 25],
            [H10, 22],
            [Date.UTC(2026, 0, 2, 12), 99], // partial: dropped
            [H9, 0],
        ]),
        NOW
    );
    assert.deepEqual(parsed['001'], [
        { hourStart: H9, count: 0 },
        { hourStart: H10, count: 22 },
        { hourStart: H11, count: 25 },
    ]);
    assert.deepEqual(parseContainerLoopHours(null, NOW), {});
    assert.deepEqual(parseContainerLoopHours(hoursRaw('bad', [[H11, 30]]), NOW), {});
    assert.deepEqual(parseContainerLoopHours(hoursRaw('001', [[H11, 'x']]), NOW), {});
});

test('three consecutive hot hours create one medium incident', () => {
    const hours = parseContainerLoopHours(hoursRaw('001', [[H11, 25], [H10, 22], [H9, 30]]), NOW);
    const plan = planContainerLoops({ previous: {}, hoursByAgent: hours, agents: [agent()], resolveDevice, now: NOW });
    assert.equal(plan.findings.length, 1);
    assert.equal(plan.findings[0].type, 'containerLoop');
    assert.equal(plan.findings[0].severity, 'medium');
    assert.equal(plan.findings[0].subject, '001');
    assert.equal(plan.findings[0].details.perHour, 30);
    assert.equal(plan.next['001'].active, true);
});

test('two hot hours do not trigger; a hot hour breaks the streak', () => {
    const two = planContainerLoops({
        previous: {},
        hoursByAgent: { '001': [{ hourStart: H11, count: 25 }, { hourStart: H10, count: 22 }] },
        agents: [agent()],
        resolveDevice,
        now: NOW,
    });
    assert.equal(two.findings.length, 0);
    const broken = planContainerLoops({
        previous: {},
        hoursByAgent: { '001': [{ hourStart: H11, count: 25 }, { hourStart: H10, count: 5 }, { hourStart: H9, count: 30 }] },
        agents: [agent()],
        resolveDevice,
        now: NOW,
    });
    assert.equal(broken.findings.length, 0);
});

test('active incident refreshes without repeating and resolves after two quiet hours', () => {
    const active = { active: true, peakPerHour: 30, since: H9, lastCheckedAt: H11 };
    const stillHot = planContainerLoops({
        previous: { '001': active },
        hoursByAgent: { '001': [{ hourStart: H11, count: 21 }, { hourStart: H10, count: 22 }] },
        agents: [agent()],
        resolveDevice,
        now: NOW,
    });
    assert.equal(stillHot.findings.length, 0);
    assert.equal(stillHot.next['001'].active, true);
    const oneQuiet = planContainerLoops({
        previous: { '001': active },
        hoursByAgent: { '001': [{ hourStart: H11, count: 0 }, { hourStart: H10, count: 22 }] },
        agents: [agent()],
        resolveDevice,
        now: NOW,
    });
    assert.equal(oneQuiet.resolved.length, 0);
    const twoQuiet = planContainerLoops({
        previous: { '001': active },
        hoursByAgent: { '001': [{ hourStart: H11, count: 0 }, { hourStart: H10, count: 0 }] },
        agents: [agent()],
        resolveDevice,
        now: NOW,
    });
    assert.equal(twoQuiet.resolved.length, 1);
    assert.equal(twoQuiet.resolved[0].type, 'containerLoop');
    assert.equal(twoQuiet.next['001'].active, false);
});

function containersAgg(agentId, entries) {
    return {
        aggregations: {
            by_agent: {
                buckets: [
                    {
                        key: agentId,
                        by_container: {
                            buckets: entries.map(([name, count, stopped, started]) => ({
                                key: name,
                                doc_count: count,
                                stopped: { doc_count: stopped },
                                started: { doc_count: started },
                            })),
                        },
                    },
                ],
            },
        },
    };
}

test('container names query uses started/stopped aggregation, size 10 per agent', () => {
    const query = buildContainerNamesQuery(NOW - 6 * HOUR, NOW);
    assert.equal(query.size, 0);
    const json = JSON.stringify(query);
    assert.match(json, /started/);
    assert.match(json, /stopped/);
    assert.match(json, /by_container/);
    assert.match(json, /container\.name/);
    assert.ok(!json.includes('event.original'));
});

test('parseContainerNames keeps only containers with >=5 stops per hour, most frequent first', () => {
    const parsed = parseContainerNames(
        containersAgg('001', [
            ['app', 226, 113, 113],
            ['app-db-1', 116, 58, 58],
            ['quiet', 9, 4, 5], // below 30 stops in 6 h
        ])
    );
    assert.deepEqual(parsed, {
        '001': [
            { name: 'app', count: 226, stopped: 113, started: 113 },
            { name: 'app-db-1', count: 116, stopped: 58, started: 58 },
        ],
    });
    assert.deepEqual(parseContainerNames(null), {});
    assert.deepEqual(parseContainerNames(containersAgg('bad', [['x', 100, 50, 50]])), {});
});

test('plan names all containers in details and delivers names to an active incident later', () => {
    const hours = parseContainerLoopHours(hoursRaw('001', [[H11, 25], [H10, 22], [H9, 30]]), NOW);
    const named = planContainerLoops({
        previous: {},
        hoursByAgent: hours,
        containersByAgent: parseContainerNames(
            containersAgg('001', [['app', 226, 113, 113], ['app-db-1', 116, 58, 58]])
        ),
        agents: [agent()],
        resolveDevice,
        now: NOW,
    });
    assert.equal(named.findings[0].details.containers, 'app (226), app-db-1 (116)');
    assert.equal(named.findings[0].details.topContainer, 'app');
    assert.equal(named.next['001'].containers.length, 2);

    // Began without names, names arrive on the next hot round.
    const bare = planContainerLoops({ previous: {}, hoursByAgent: hours, agents: [agent()], resolveDevice, now: NOW });
    assert.equal(bare.findings[0].details.containersKnown, false);
    const later = planContainerLoops({
        previous: bare.next,
        hoursByAgent: hours,
        containersByAgent: parseContainerNames(containersAgg('001', [['app', 226, 113, 113]])),
        agents: [agent()],
        resolveDevice,
        now: NOW,
    });
    assert.equal(later.findings.length, 1);
    assert.equal(later.findings[0].details.containers, 'app (226)');
});

// ---- disk ----

test('parseDfLine reads the 1K-block line and keeps the percent', () => {
    const parsed = parseDfLine(DF_LINE, '001', NOW);
    assert.equal(parsed.agentId, '001');
    assert.equal(parsed.device, '/dev/sdb');
    assert.equal(parsed.mount, '/mnt/volumes');
    assert.equal(parsed.kind, 'local');
    assert.equal(parsed.usedPercent, 86);
    assert.equal(parsed.totalBytes, 185196472 * 1024);
    assert.equal(parsed.usedBytes, 150683640 * 1024);
});

test('parseDfLine ignores pseudo mounts and marks host:/path as network', () => {
    assert.equal(parseDfLine("df -P: tmpfs  100 10 90 10% /run/user", '001', NOW), null);
    assert.equal(parseDfLine("df -P: /dev/loop0  100 10 90 10% /snap/core", '001', NOW), null);
    assert.equal(parseDfLine("df -P: overlay  100 10 90 10% /", '001', NOW), null);
    assert.equal(parseDfLine("df -P: /dev/sda1  100 10 90 10% /boot/efi", '001', NOW), null);
    const network = parseDfLine("df -P: nas:/share  1000 900 100 90% /mnt/nas", '001', NOW);
    assert.equal(network.kind, 'network');
    assert.equal(network.mount, '/mnt/nas');
    assert.equal(parseDfLine('garbage', '001', NOW), null);
    assert.equal(parseDfLine(DF_LINE, 'bad', NOW), null);
    assert.equal(parseDfLine(null, '001', NOW), null);
    assert.equal(parseDfLine(DF_LINE, '001', 0), null);
});

test('parseDiskSamples keeps the newest line per agent and mount', () => {
    const older = dfHit('001', '2026-01-02T10:00:00.000Z', DF_LINE);
    const newer = dfHit('001', '2026-01-02T11:00:00.000Z', "wazuh: output: 'df -P': /dev/sdb   185196472 160000000   25196472      91% /mnt/volumes");
    const wrongLocation = {
        _source: { ...newer._source, protocol: { location: 'ls -l' } },
    };
    const parsed = parseDiskSamples({ hits: { hits: [older, wrongLocation, newer] } }, NOW);
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].usedPercent, 91);
    assert.deepEqual(parseDiskSamples(null, NOW), []);
});

test('disk thresholds: warn 85, incident 90 medium, 95 high, resolved below 88', () => {
    const base = {
        agentId: '001',
        device: '/dev/sdb',
        mount: '/',
        kind: 'local',
        totalBytes: 100,
        usedBytes: 50,
        freeBytes: 50,
        at: NOW,
        daysUntilFull: null,
    };
    const at = percent => planDiskIncidents({
        previous: {},
        mounts: [{ ...base, usedPercent: percent }],
        samples: [],
        agents: [agent()],
        resolveDevice,
        now: NOW,
    });
    assert.equal(diskStatusFor(84), 'ok');
    assert.equal(diskStatusFor(85), 'warn');
    assert.equal(diskStatusFor(90), 'incident');
    assert.equal(at(85).findings.length, 0);
    assert.equal(at(90).findings[0].severity, 'medium');
    assert.equal(at(95).findings[0].severity, 'high');
    assert.equal(at(90).findings[0].subject, '/');

    const active = { [diskIncidentKey('001', '/')]: { active: true, severity: 'medium', lastPercent: 90, updatedAt: NOW } };
    const hysteresis = planDiskIncidents({
        previous: active,
        mounts: [{ ...base, usedPercent: 89 }],
        samples: [],
        agents: [agent()],
        resolveDevice,
        now: NOW,
    });
    assert.equal(hysteresis.findings.length, 0);
    assert.equal(hysteresis.resolved.length, 0);
    assert.equal(hysteresis.next[diskIncidentKey('001', '/')].active, true);
    const resolved = planDiskIncidents({
        previous: active,
        mounts: [{ ...base, usedPercent: 87 }],
        samples: [],
        agents: [agent()],
        resolveDevice,
        now: NOW,
    });
    assert.equal(resolved.resolved.length, 1);
    assert.equal(resolved.next[diskIncidentKey('001', '/')].active, false);
});

test('disk escalation 90 to 95 emits one refreshed finding', () => {
    const base = {
        agentId: '001', device: '/dev/sdb', mount: '/', kind: 'local',
        totalBytes: 100, usedBytes: 50, freeBytes: 50, at: NOW, daysUntilFull: null,
    };
    const previous = { [diskIncidentKey('001', '/')]: { active: true, severity: 'medium', lastPercent: 90, updatedAt: NOW } };
    const plan = planDiskIncidents({
        previous, mounts: [{ ...base, usedPercent: 96 }], samples: [], agents: [agent()], resolveDevice, now: NOW,
    });
    assert.equal(plan.findings.length, 1);
    assert.equal(plan.findings[0].severity, 'high');
});

test('forecast needs a 24h span and growing use; recordDiskSamples caps at 40 mounts', () => {
    const first = { at: NOW - 2 * DAY, agentId: '001', mount: '/', device: '/dev/sda1', usedBytes: 50, totalBytes: 100, usedPercent: 50 };
    const last = { at: NOW, agentId: '001', mount: '/', device: '/dev/sda1', usedBytes: 60, totalBytes: 100, usedPercent: 60 };
    assert.equal(computeDiskDaysUntilFull([first, last], 100, NOW), 8); // +5/day, 40 left
    assert.equal(computeDiskDaysUntilFull([first], 100, NOW), null);
    assert.equal(computeDiskDaysUntilFull([{ ...first, at: NOW - HOUR }, last], 100, NOW), null);
    assert.equal(computeDiskDaysUntilFull([{ ...first, usedBytes: 60 }, last], 100, NOW), null);

    const mounts = Array.from({ length: 45 }, (_, i) => ({
        agentId: '001',
        device: `/dev/sd${i}`,
        mount: `/mnt/${i}`,
        kind: 'local',
        totalBytes: 100,
        usedBytes: 10,
        freeBytes: 90,
        usedPercent: 10,
        at: NOW - i * 1000,
        daysUntilFull: null,
    }));
    const recorded = recordDiskSamples([], mounts, NOW);
    assert.equal(new Set(recorded.map(s => s.mount)).size, 40);
    assert.equal(pruneDiskSamples([{ ...first, at: NOW - 8 * DAY }, last]).length, 1);
    void CONTAINER_LOOP_THRESHOLD;
});

// ---- silent monitoring ----

const ALL_ON = { docker: true, fileIntegrity: true, inventory: true, rootkit: true, configCheck: true };

test('parseSilentCheckCounts maps buckets and skips bad ids', () => {
    const raw = {
        aggregations: { by_agent: { buckets: [{ key: '001', doc_count: 3 }, { key: 'bad', doc_count: 9 }, { key: '002' }] } },
    };
    assert.deepEqual(parseSilentCheckCounts(raw), { '001': 3 });
    assert.deepEqual(parseSilentCheckCounts(null), {});
});

test('evaluateSilentChecks: delivering, off, unknown and silent with reasons', () => {
    const delivering = evaluateSilentChecks({
        settings: ALL_ON,
        countsByFeature: { docker: { '001': 5 }, fileIntegrity: { '001': 1 }, inventory: { '001': 2 }, rootkit: { '001': 1 }, configCheck: { '001': 1 } },
        dockerIntegration: { id: 'uuid-1', enabled: true },
        agents: [agent()],
        now: NOW,
        fimStateCounts: { '001': 1 },
        dockerProcessCounts: { '001': 1 },
    });
    assert.ok(delivering['001'].every(check => check.status === 'delivering'));

    const off = evaluateSilentChecks({
        settings: { ...ALL_ON, docker: false },
        countsByFeature: { docker: {}, fileIntegrity: { '001': 1 }, inventory: { '001': 1 }, rootkit: { '001': 1 }, configCheck: { '001': 1 } },
        dockerIntegration: null,
        agents: [agent()],
        now: NOW,
        fimStateCounts: { '001': 1 },
        dockerProcessCounts: { '001': 1 },
    });
    assert.equal(off['001'].find(c => c.feature === 'docker').status, 'off');

    const sourceOff = evaluateSilentChecks({
        settings: ALL_ON,
        countsByFeature: { docker: {}, fileIntegrity: { '001': 1 }, inventory: { '001': 1 }, rootkit: { '001': 1 }, configCheck: { '001': 1 } },
        dockerIntegration: { id: 'uuid-1', enabled: false },
        agents: [agent()],
        now: NOW,
        fimStateCounts: { '001': 1 },
        dockerProcessCounts: { '001': 1 },
    });
    const dockerCheck = sourceOff['001'].find(c => c.feature === 'docker');
    assert.equal(dockerCheck.status, 'silent');
    assert.equal(dockerCheck.reason, 'source_off');
    assert.equal(dockerCheck.dockerIntegrationId, 'uuid-1');

    const moduleMissing = evaluateSilentChecks({
        settings: ALL_ON,
        countsByFeature: { docker: {}, fileIntegrity: { '001': 1 }, inventory: { '001': 1 }, rootkit: { '001': 1 }, configCheck: { '001': 1 } },
        dockerIntegration: { id: 'uuid-1', enabled: true },
        agents: [agent()],
        now: NOW,
        fimStateCounts: { '001': 1 },
        dockerProcessCounts: { '001': 1 },
    });
    assert.equal(moduleMissing['001'].find(c => c.feature === 'docker').reason, 'python_module_missing');

    const sourceUnknown = evaluateSilentChecks({
        settings: ALL_ON,
        countsByFeature: { docker: {}, fileIntegrity: { '001': 1 }, inventory: { '001': 1 }, rootkit: { '001': 1 }, configCheck: { '001': 1 } },
        dockerIntegration: null,
        agents: [agent()],
        now: NOW,
        fimStateCounts: { '001': 1 },
        dockerProcessCounts: { '001': 1 },
    });
    assert.equal(sourceUnknown['001'].find(c => c.feature === 'docker').reason, 'source_unknown');

    const unavailable = evaluateSilentChecks({
        settings: ALL_ON,
        countsByFeature: { docker: null, fileIntegrity: { '001': 1 }, inventory: { '001': 1 }, rootkit: { '001': 1 }, configCheck: { '001': 1 } },
        dockerIntegration: null,
        agents: [agent()],
        now: NOW,
        fimStateCounts: { '001': 1 },
        dockerProcessCounts: { '001': 1 },
    });
    assert.equal(unavailable['001'].find(c => c.feature === 'docker').status, 'unknown');
    assert.equal(unavailable['001'].find(c => c.feature === 'docker').reason, 'check_unavailable');

    const noData = evaluateSilentChecks({
        settings: ALL_ON,
        countsByFeature: { docker: { '001': 1 }, fileIntegrity: {}, inventory: { '001': 1 }, rootkit: { '001': 1 }, configCheck: { '001': 1 } },
        dockerIntegration: null,
        agents: [agent()],
        now: NOW,
        fimStateCounts: {},
        dockerProcessCounts: { '001': 1 },
    });
    // No FIM events and an empty FIM state: silent with the state reason.
    assert.equal(noData['001'].find(c => c.feature === 'fileIntegrity').status, 'silent');
    assert.equal(noData['001'].find(c => c.feature === 'fileIntegrity').reason, 'no_state');

    const disconnected = evaluateSilentChecks({
        settings: ALL_ON,
        countsByFeature: { docker: {}, fileIntegrity: {}, inventory: {}, rootkit: {}, configCheck: {} },
        dockerIntegration: null,
        agents: [{ ...agent(), status: 'disconnected' }],
        now: NOW,
        fimStateCounts: {},
        dockerProcessCounts: {},
    });
    assert.deepEqual(disconnected, {});
});

// ---- silent monitoring: real Wazuh 5.0 state shapes ----

function allDeliveringCounts() {
    return { docker: { '001': 1 }, fileIntegrity: { '001': 1 }, inventory: { '001': 1 }, rootkit: { '001': 1 }, configCheck: { '001': 1 } };
}

test('state features: any state document delivers, none is silent no_state', () => {
    const delivering = evaluateSilentChecks({
        settings: ALL_ON,
        countsByFeature: allDeliveringCounts(),
        dockerIntegration: { id: 'uuid-1', enabled: true },
        agents: [agent()],
        now: NOW,
        fimStateCounts: { '001': 1 },
        dockerProcessCounts: { '001': 1 },
    });
    assert.equal(delivering['001'].find(c => c.feature === 'inventory').status, 'delivering');
    assert.equal(delivering['001'].find(c => c.feature === 'configCheck').status, 'delivering');

    const empty = evaluateSilentChecks({
        settings: ALL_ON,
        countsByFeature: { docker: { '001': 1 }, fileIntegrity: { '001': 1 }, inventory: {}, rootkit: { '001': 1 }, configCheck: {} },
        dockerIntegration: null,
        agents: [agent()],
        now: NOW,
        fimStateCounts: { '001': 2 },
        dockerProcessCounts: { '001': 1 },
    });
    assert.equal(empty['001'].find(c => c.feature === 'inventory').status, 'silent');
    assert.equal(empty['001'].find(c => c.feature === 'inventory').reason, 'no_state');
    assert.equal(empty['001'].find(c => c.feature === 'configCheck').reason, 'no_state');
    assert.notEqual(empty['001'].find(c => c.feature === 'inventory').reason, 'no_data');

    const failed = evaluateSilentChecks({
        settings: ALL_ON,
        countsByFeature: { docker: { '001': 1 }, fileIntegrity: { '001': 1 }, inventory: null, rootkit: { '001': 1 }, configCheck: null },
        dockerIntegration: null,
        agents: [agent()],
        now: NOW,
        fimStateCounts: { '001': 1 },
        dockerProcessCounts: { '001': 1 },
    });
    assert.equal(failed['001'].find(c => c.feature === 'inventory').status, 'unknown');
    assert.equal(failed['001'].find(c => c.feature === 'inventory').reason, 'check_unavailable');
    assert.equal(failed['001'].find(c => c.feature === 'configCheck').status, 'unknown');
});

test('quiet device with FIM state documents is delivering (no FIM events needed)', () => {
    const result = evaluateSilentChecks({
        settings: ALL_ON,
        countsByFeature: { docker: { '001': 1 }, fileIntegrity: {}, inventory: { '001': 1 }, rootkit: { '001': 1 }, configCheck: { '001': 1 } },
        dockerIntegration: null,
        agents: [agent()],
        now: NOW,
        fimStateCounts: { '001': 42 },
        dockerProcessCounts: { '001': 1 },
    });
    const fim = result['001'].find(c => c.feature === 'fileIntegrity');
    assert.equal(fim.status, 'delivering');
    assert.equal(fim.reason, 'none');

    // FIM events alone also deliver.
    const eventsOnly = evaluateSilentChecks({
        settings: ALL_ON,
        countsByFeature: { docker: { '001': 1 }, fileIntegrity: { '001': 1 }, inventory: { '001': 1 }, rootkit: { '001': 1 }, configCheck: { '001': 1 } },
        dockerIntegration: null,
        agents: [agent()],
        now: NOW,
        fimStateCounts: {},
        dockerProcessCounts: { '001': 1 },
    });
    assert.equal(eventsOnly['001'].find(c => c.feature === 'fileIntegrity').status, 'delivering');
});

test('fileIntegrity is silent no_state only when both sources answered with 0', () => {
    const base = {
        settings: ALL_ON,
        countsByFeature: { docker: { '001': 1 }, fileIntegrity: {}, inventory: { '001': 1 }, rootkit: { '001': 1 }, configCheck: { '001': 1 } },
        dockerIntegration: null,
        agents: [agent()],
        now: NOW,
        fimStateCounts: {},
        dockerProcessCounts: { '001': 1 },
    };
    const bothEmpty = evaluateSilentChecks({ ...base, fimStateCounts: {} });
    assert.equal(bothEmpty['001'].find(c => c.feature === 'fileIntegrity').status, 'silent');
    assert.equal(bothEmpty['001'].find(c => c.feature === 'fileIntegrity').reason, 'no_state');

    const stateFailed = evaluateSilentChecks({ ...base, fimStateCounts: null });
    assert.equal(stateFailed['001'].find(c => c.feature === 'fileIntegrity').status, 'unknown');

    const eventsFailed = evaluateSilentChecks({
        ...base,
        countsByFeature: { ...base.countsByFeature, fileIntegrity: null },
        fimStateCounts: {},
    });
    assert.equal(eventsFailed['001'].find(c => c.feature === 'fileIntegrity').status, 'unknown');

    const eventsFailedStatePresent = evaluateSilentChecks({
        ...base,
        countsByFeature: { ...base.countsByFeature, fileIntegrity: null },
        fimStateCounts: { '001': 3 },
    });
    assert.equal(eventsFailedStatePresent['001'].find(c => c.feature === 'fileIntegrity').status, 'delivering');
});

test('rootkit stays event-based: 0 in 24 h is silent no_data', () => {
    const result = evaluateSilentChecks({
        settings: ALL_ON,
        countsByFeature: { docker: { '001': 1 }, fileIntegrity: { '001': 1 }, inventory: { '001': 1 }, rootkit: {}, configCheck: { '001': 1 } },
        dockerIntegration: null,
        agents: [agent()],
        now: NOW,
        fimStateCounts: { '001': 1 },
        dockerProcessCounts: { '001': 1 },
    });
    const rootkit = result['001'].find(c => c.feature === 'rootkit');
    assert.equal(rootkit.status, 'silent');
    assert.equal(rootkit.reason, 'no_data');
});

test('docker without dockerd is not_applicable, never a hint; dockerd keeps source reasons', () => {
    const base = {
        settings: ALL_ON,
        countsByFeature: { docker: {}, fileIntegrity: { '001': 1 }, inventory: { '001': 1 }, rootkit: { '001': 1 }, configCheck: { '001': 1 } },
        agents: [agent()],
        now: NOW,
        fimStateCounts: { '001': 1 },
        dockerProcessCounts: {},
    };
    const noDocker = evaluateSilentChecks({ ...base, dockerIntegration: { id: 'uuid-1', enabled: false }, dockerProcessCounts: {} });
    const dockerCheck = noDocker['001'].find(c => c.feature === 'docker');
    assert.equal(dockerCheck.status, 'not_applicable');
    assert.equal(dockerCheck.reason, 'none');
    assert.deepEqual(silentProblems(noDocker['001']), []);

    const withDockerdOff = evaluateSilentChecks({ ...base, dockerIntegration: { id: 'uuid-1', enabled: false }, dockerProcessCounts: { '001': 1 } });
    assert.equal(withDockerdOff['001'].find(c => c.feature === 'docker').status, 'silent');
    assert.equal(withDockerdOff['001'].find(c => c.feature === 'docker').reason, 'source_off');
    assert.equal(silentProblems(withDockerdOff['001']).length, 1);

    const withDockerdOn = evaluateSilentChecks({ ...base, dockerIntegration: { id: 'uuid-1', enabled: true }, dockerProcessCounts: { '001': 2 } });
    assert.equal(withDockerdOn['001'].find(c => c.feature === 'docker').reason, 'python_module_missing');

    const processQueryFailed = evaluateSilentChecks({ ...base, dockerIntegration: { id: 'uuid-1', enabled: false }, dockerProcessCounts: null });
    assert.equal(processQueryFailed['001'].find(c => c.feature === 'docker').status, 'unknown');
    assert.equal(processQueryFailed['001'].find(c => c.feature === 'docker').reason, 'check_unavailable');

    const eventsDespiteNoDockerd = evaluateSilentChecks({
        ...base,
        countsByFeature: { ...base.countsByFeature, docker: { '001': 4 } },
        dockerIntegration: null,
        dockerProcessCounts: {},
    });
    assert.equal(eventsDespiteNoDockerd['001'].find(c => c.feature === 'docker').status, 'delivering');

    // A zero dockerd count works the same way.
    const zeroCount = evaluateSilentChecks({ ...base, dockerIntegration: null, dockerProcessCounts: { '001': 0 } });
    assert.equal(zeroCount['001'].find(c => c.feature === 'docker').status, 'not_applicable');
});

test('agents outside group default are unknown, not judged by default settings', () => {
    const result = evaluateSilentChecks({
        settings: ALL_ON,
        countsByFeature: allDeliveringCounts(),
        dockerIntegration: { id: 'uuid-1', enabled: true },
        agents: [{ ...agent(), groups: ['servers'] }],
        now: NOW,
        fimStateCounts: { '001': 1 },
        dockerProcessCounts: { '001': 1 },
    });
    assert.equal(result['001'].length, 5);
    assert.ok(result['001'].every(check => check.status === 'unknown' && check.reason === 'check_unavailable'));
    assert.deepEqual(silentProblems(result['001']), []);

    const memberToo = evaluateSilentChecks({
        settings: ALL_ON,
        countsByFeature: allDeliveringCounts(),
        dockerIntegration: { id: 'uuid-1', enabled: true },
        agents: [{ ...agent(), groups: ['servers', 'default'] }],
        now: NOW,
        fimStateCounts: { '001': 1 },
        dockerProcessCounts: { '001': 1 },
    });
    assert.ok(memberToo['001'].every(check => check.status === 'delivering'));
});

test('translations for no_state and not_applicable exist in de and en', () => {
    assert.equal(translations.de['wazuh.ops.reason.no_state'], 'Von diesem Gerät liegt noch kein Bestand vor. Prüfe, ob der Agent aktuell ist und starte ihn neu.');
    assert.equal(translations.de['wazuh.ops.status.not_applicable'], 'Kein Docker auf diesem Gerät');
    assert.equal(typeof translations.en['wazuh.ops.reason.no_state'], 'string');
    assert.ok(!translations.en['wazuh.ops.reason.no_state'].includes('24 hours'));
    assert.ok(!translations.de['wazuh.ops.reason.no_state'].includes('24 Stunden'));
    assert.equal(translations.en['wazuh.ops.status.not_applicable'], 'No Docker on this device');
    assert.equal(typeof translations.de['wazuh.ops.next.no_state'], 'string');
    assert.equal(typeof translations.en['wazuh.ops.next.no_state'], 'string');
});

test('restore keeps new values and coerces unknown persisted status/reason values', () => {
    const restored = restoreWazuhOpsState({
        version: 1,
        silentChecks: {
            '001': [
                { feature: 'docker', status: 'not_applicable', reason: 'none', dockerIntegrationId: null, checkedAt: NOW },
                { feature: 'inventory', status: 'silent', reason: 'no_state', dockerIntegrationId: null, checkedAt: NOW },
                { feature: 'rootkit', status: 'some_future_status', reason: 'some_future_reason', dockerIntegrationId: null, checkedAt: NOW },
                { feature: 'configCheck', status: 42, reason: null, dockerIntegrationId: null, checkedAt: NOW },
                { feature: 'unknownFeature', status: 'silent', reason: 'no_state', dockerIntegrationId: null, checkedAt: NOW },
            ],
        },
        opsCheckedAt: NOW,
    });
    assert.equal(restored.silentChecks['001'].length, 4);
    assert.equal(restored.silentChecks['001'][0].status, 'not_applicable');
    assert.equal(restored.silentChecks['001'][1].reason, 'no_state');
    assert.equal(restored.silentChecks['001'][2].status, 'unknown');
    assert.equal(restored.silentChecks['001'][2].reason, 'check_unavailable');
    assert.equal(restored.silentChecks['001'][3].status, 'unknown');
    assert.equal(restored.opsCheckedAt, NOW);
});

// ---- ops state restore ----

test('restoreWazuhOpsState keeps valid ops fields and drops bad ones', () => {
    const restored = restoreWazuhOpsState({
        version: 1,
        containerLoops: {
            '001': { active: true, peakPerHour: 30, since: NOW, lastCheckedAt: NOW },
            bad: { active: true, peakPerHour: 1, since: null, lastCheckedAt: 0 },
            '002': { active: 'yes', peakPerHour: 1 },
        },
        diskIncidents: {
            [diskIncidentKey('001', '/')]: { active: true, severity: 'high', lastPercent: 96, updatedAt: NOW },
            [diskIncidentKey('001', 'relative')]: { active: true, severity: 'high', lastPercent: 96, updatedAt: NOW },
        },
        diskLatest: {
            '001': [{ agentId: '001', device: '/dev/sdb', mount: '/', kind: 'local', totalBytes: 100, usedBytes: 90, freeBytes: 10, usedPercent: 90, at: NOW, daysUntilFull: 5 }],
        },
        silentChecks: {
            '001': [{ feature: 'docker', status: 'silent', reason: 'source_off', dockerIntegrationId: 'uuid-1', checkedAt: NOW }],
        },
        dockerIntegration: { id: 'uuid-1', enabled: false },
        opsCheckedAt: NOW,
    });
    assert.deepEqual(Object.keys(restored.containerLoops), ['001']);
    assert.equal(restored.containerLoops['001'].peakPerHour, 30);
    assert.equal(restored.diskIncidents[diskIncidentKey('001', '/')].severity, 'high');
    assert.equal(restored.diskLatest['001'][0].usedPercent, 90);
    assert.equal(restored.silentChecks['001'][0].reason, 'source_off');
    assert.equal(restored.dockerIntegration.enabled, false);
    assert.equal(restored.opsCheckedAt, NOW);

    const empty = emptyWazuhOpsState();
    assert.deepEqual(restored.containerLoops && restoreWazuhOpsState({ version: 2 }).containerLoops, empty.containerLoops);
    assert.equal(restoreWazuhOpsState(null).opsCheckedAt, null);
});
