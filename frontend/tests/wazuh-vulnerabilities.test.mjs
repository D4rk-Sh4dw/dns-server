import test from 'node:test';
import assert from 'node:assert/strict';

import {
    buildVulnerabilityTasks,
    classifyCondition,
    classifyKernelRelease,
    compareVersions,
    createAcceptedRisk,
    diffVulnerabilityTasks,
    highestFixedVersion,
    isKernelPackage,
    packageManagerFor,
    packageManagerHint,
    parseAcceptedRiskInput,
    parseVulnerabilityHits,
    pruneCompleted,
    unusedKernelReleases,
} from '../lib/wazuh-vulnerabilities.ts';
import { vulnerabilityRealHit, vulnerabilityFixedHit } from './fixtures/wazuh-real-shapes.mjs';

const NOW = Date.parse('2026-01-10T12:00:00Z');
const AGENTS = [
    { id: '001', name: 'pc', platform: 'linux', osName: 'Ubuntu 24.04' },
    { id: '002', name: 'server', platform: 'linux', osName: 'Fedora 41' },
    { id: '003', name: 'win', platform: 'windows', osName: 'Windows 11' },
];

function rec(overrides = {}) {
    return {
        agentId: '001',
        agentName: 'pc',
        cveId: 'CVE-2026-0001',
        severity: 'high',
        scoreBase: 7.5,
        condition: 'Fixed in 2.0-1',
        detectedAt: NOW - 1000,
        publishedAt: NOW - 2000,
        packageName: 'openssl',
        packageVersion: '1.0',
        underEvaluation: false,
        hostKernel: '',
        ...overrides,
    };
}

test('parseVulnerabilityHits reads the real nested shape, under_evaluation stays unrated', () => {
    const records = parseVulnerabilityHits({ hits: { hits: [vulnerabilityRealHit] } });
    assert.equal(records.length, 1);
    assert.equal(records[0].cveId, 'CVE-2026-0001');
    assert.equal(records[0].severity, null); // "-" and under_evaluation
    assert.equal(records[0].scoreBase, null); // 0 with version "-"
    assert.equal(records[0].underEvaluation, true);
    assert.equal(records[0].condition, 'All versions affected; no fixed version yet');
    assert.equal(records[0].detectedAt, Date.parse('2026-01-02T00:14:35.029Z'));
    assert.equal(records[0].publishedAt, Date.parse('2026-01-01T13:18:00Z'));
    assert.equal(records[0].hostKernel, '7.0.0-1020-azure');
    assert.equal(records[0].packageName, 'linux-image-7.0.0-1017-azure');

    const fixed = parseVulnerabilityHits({ hits: { hits: [vulnerabilityFixedHit()] } });
    assert.equal(fixed[0].severity, 'high');
    assert.equal(fixed[0].scoreBase, 7.5);
    assert.equal(fixed[0].underEvaluation, false);
});

test('parseVulnerabilityHits keeps missing fields as null and skips bad rows', () => {
    const raw = {
        hits: {
            hits: [
                {
                    _source: {
                        wazuh: { agent: { id: '001', name: 'pc' } },
                        vulnerability: { id: 'cve-2026-0001', severity: '-' },
                        package: { name: 'openssl', version: '1.0' },
                    },
                },
                { _source: { wazuh: { agent: { id: 'x' } }, package: { name: 'y' } } },
                { _source: null },
                null,
            ],
        },
    };
    const records = parseVulnerabilityHits(raw);
    assert.equal(records.length, 1);
    assert.equal(records[0].cveId, 'CVE-2026-0001');
    assert.equal(records[0].severity, null);
    assert.equal(records[0].scoreBase, null);
    assert.equal(records[0].detectedAt, null);
    assert.deepEqual(parseVulnerabilityHits(null), []);
    assert.deepEqual(parseVulnerabilityHits({}), []);
});

test('under_evaluation records never raise a task severity or fix', () => {
    const { tasks } = buildVulnerabilityTasks(
        [
            rec({ severity: 'critical', scoreBase: 9.9, condition: 'Fixed in 2.0-1' }),
            rec({ cveId: 'CVE-2026-0002', underEvaluation: true, severity: 'critical', scoreBase: 9.9, condition: 'Fixed in 9.9' }),
        ],
        { agents: AGENTS, now: NOW }
    );
    // Both records are in one task; the under-evaluation one must not lift it.
    assert.equal(tasks[0].underEvaluation, false);
    const only = buildVulnerabilityTasks(
        [rec({ underEvaluation: true, severity: 'critical', scoreBase: 9.9, condition: 'Fixed in 9.9' })],
        { agents: AGENTS, now: NOW }
    );
    assert.equal(only.tasks[0].severity, null);
    assert.equal(only.tasks[0].scoreBase, null);
    assert.equal(only.tasks[0].fix.status, 'unknown');
    assert.equal(only.tasks[0].underEvaluation, true);
    assert.equal(only.tasks[0].command, null);
});

test('classifyCondition: fix, no fix, unknown and +esm', () => {
    assert.deepEqual(classifyCondition('Fixed in 1.2.3+esm1'), {
        status: 'fix_available',
        fixedVersion: '1.2.3+esm1',
        needsPro: true,
    });
    assert.deepEqual(classifyCondition('All versions affected; no fixed version yet'), {
        status: 'no_fix',
        fixedVersion: null,
        needsPro: false,
    });
    assert.deepEqual(classifyCondition('something else'), {
        status: 'unknown',
        fixedVersion: null,
        needsPro: false,
    });
    assert.deepEqual(classifyCondition(null), {
        status: 'unknown',
        fixedVersion: null,
        needsPro: false,
    });
    assert.equal(classifyCondition('Fixed in 2.0').needsPro, false);
});

test('version comparison is numeric aware', () => {
    assert.ok(compareVersions('1.10', '1.9') > 0);
    assert.ok(compareVersions('2.0', '1.99') > 0);
    assert.equal(highestFixedVersion(['1.9', '1.10', null]), '1.10');
    assert.equal(highestFixedVersion([null, null]), null);
});

test('kernel packages are recognised and unused releases computed', () => {
    assert.ok(isKernelPackage('linux-image-6.1.0-1'));
    assert.ok(isKernelPackage('linux-headers-6.1.0'));
    assert.ok(isKernelPackage('linux-modules-6.1.0'));
    assert.ok(isKernelPackage('linux-generic'));
    assert.ok(!isKernelPackage('linux-imagex'));
    assert.ok(!isKernelPackage('openssl'));
    assert.deepEqual(
        unusedKernelReleases(
            ['linux-image-6.1.0-1', 'linux-image-6.1.0-2', 'linux-image-generic'],
            '6.1.0-2'
        ),
        ['6.1.0-1']
    );
    assert.deepEqual(unusedKernelReleases(['linux-image-6.1.0-1'], ''), []);
});

test('kernel release classification: newer waits, other flavour is separate', () => {
    assert.equal(classifyKernelRelease('7.0.0-1020-azure', '7.0.0-1020-azure'), 'running');
    assert.equal(classifyKernelRelease('7.0.0-1017-azure', '7.0.0-1020-azure'), 'old');
    assert.equal(classifyKernelRelease('7.0.0-1030-azure', '7.0.0-1020-azure'), 'newer');
    assert.equal(classifyKernelRelease('6.8.0-155-generic', '7.0.0-1020-azure'), 'other_flavour');
    assert.equal(classifyKernelRelease('6.8.0-155-generic', ''), 'unknown');
    // A newer kernel is never "unused" (removable).
    assert.deepEqual(
        unusedKernelReleases(['linux-image-7.0.0-1030-azure', 'linux-image-7.0.0-1017-azure'], '7.0.0-1020-azure'),
        ['7.0.0-1017-azure']
    );
});

test('grouping by agent and package, critical with fix first, apt command', () => {
    const { tasks } = buildVulnerabilityTasks(
        [
            rec({ cveId: 'CVE-2026-0001', condition: 'Fixed in 2.0-1' }),
            rec({ cveId: 'CVE-2026-0002', condition: 'Fixed in 2.1-1', severity: 'critical', scoreBase: 9.8 }),
            rec({ agentId: '002', packageName: 'zlib', severity: 'low', condition: 'All versions affected; no fixed version yet' }),
        ],
        { agents: AGENTS, now: NOW }
    );
    assert.equal(tasks.length, 2);
    assert.equal(tasks[0].packageName, 'openssl');
    assert.equal(tasks[0].severity, 'critical');
    assert.deepEqual(tasks[0].cveIds, ['CVE-2026-0001', 'CVE-2026-0002']);
    assert.equal(tasks[0].fix.fixedVersion, '2.1-1');
    assert.equal(tasks[0].command, 'sudo apt update && sudo apt install --only-upgrade openssl');
    assert.ok(!tasks[0].command.includes('-y'));
    assert.equal(tasks[1].command, null);
});

test('dnf for Fedora, no command for Windows', () => {
    const { tasks } = buildVulnerabilityTasks(
        [
            rec({ agentId: '002', packageName: 'zlib' }),
            rec({ agentId: '003', packageName: 'somepkg' }),
        ],
        { agents: AGENTS, now: NOW }
    );
    assert.equal(tasks.find(t => t.agentId === '002').command, 'sudo dnf upgrade zlib');
    assert.ok(!tasks.find(t => t.agentId === '002').command.includes('-y'));
    assert.equal(tasks.find(t => t.agentId === '003').command, null);
});

test('suse uses zypper hint and unknown systems get no command', () => {
    const agents = [
        { id: '001', name: 'pc', platform: 'linux', osName: 'Ubuntu 24.04' },
        { id: '004', name: 'suse', platform: 'linux', osName: 'openSUSE Leap 15' },
        { id: '005', name: 'arch', platform: 'linux', osName: 'Arch Linux' },
    ];
    assert.equal(packageManagerFor('linux', 'openSUSE Leap 15'), null);
    assert.equal(packageManagerFor('linux', 'Arch Linux'), null);
    assert.equal(packageManagerHint('linux', 'SUSE Linux Enterprise'), 'zypper');
    const { tasks } = buildVulnerabilityTasks(
        [
            rec({ agentId: '004', packageName: 'openssl' }),
            rec({ agentId: '005', packageName: 'openssl', cveId: 'CVE-2026-0003' }),
        ],
        { agents, now: NOW }
    );
    const suse = tasks.find(t => t.agentId === '004');
    assert.equal(suse.command, null);
    assert.equal(suse.hint, 'zypper');
    assert.equal(tasks.find(t => t.agentId === '005').command, null);
});

test('unrated severity and unsafe package names produce no command', () => {
    const { tasks } = buildVulnerabilityTasks(
        [
            rec({ severity: null, packageName: 'openssl; rm -rf /' }),
            rec({ severity: null, packageName: 'bad name', cveId: 'CVE-2026-0009' }),
        ],
        { agents: AGENTS, now: NOW }
    );
    assert.ok(tasks.every(t => t.severity === null));
    assert.ok(tasks.every(t => t.command === null));
});

test('kernel packages collapse into one remove task using the running kernel', () => {
    const { tasks } = buildVulnerabilityTasks(
        [
            rec({ packageName: 'linux-image-6.1.0-1', severity: 'high' }),
            rec({ packageName: 'linux-image-6.1.0-2', severity: 'high', cveId: 'CVE-2026-0002' }),
            rec({ packageName: 'linux-headers-6.1.0-1', severity: 'medium', cveId: 'CVE-2026-0003' }),
            rec({ packageName: 'openssl', severity: 'low', cveId: 'CVE-2026-0004' }),
        ],
        { agents: AGENTS, runningKernels: { '001': '6.1.0-2' }, now: NOW }
    );
    const kernel = tasks.find(t => t.kind === 'kernel_remove');
    assert.ok(kernel);
    assert.deepEqual(kernel.unusedKernels, ['6.1.0-1']);
    assert.equal(kernel.command, 'sudo apt purge linux-image-6.1.0-1');
    assert.equal(tasks.filter(t => t.kind === 'package' && t.packageName.startsWith('linux-')).length, 0);
});

test('a newer installed kernel is kernel_reboot with no command; other flavours are hints', () => {
    const { tasks } = buildVulnerabilityTasks(
        [
            rec({ packageName: 'linux-image-7.0.0-1030-azure', severity: 'high' }),
            rec({ packageName: 'linux-image-6.8.0-155-generic', severity: 'high', cveId: 'CVE-2026-0002' }),
        ],
        { agents: AGENTS, runningKernels: { '001': '7.0.0-1020-azure' }, now: NOW }
    );
    assert.equal(tasks.length, 1);
    assert.equal(tasks[0].kind, 'kernel_reboot');
    assert.equal(tasks[0].command, null);
    assert.deepEqual(tasks[0].newerKernels, ['7.0.0-1030-azure']);
    assert.deepEqual(tasks[0].otherFlavourKernels, ['6.8.0-155-generic']);
    assert.deepEqual(tasks[0].unusedKernels, []);
    assert.ok(tasks[0].steps.some(step => step.code === 'reboot_newer' && step.releases.includes('7.0.0-1030-azure')));
    assert.ok(tasks[0].steps.some(step => step.code === 'other_flavour' && step.releases.includes('6.8.0-155-generic')));
});

test('one device can need several kernel steps: remove old and reboot to newer', () => {
    const { tasks } = buildVulnerabilityTasks(
        [
            rec({ packageName: 'linux-image-7.0.0-1017-azure' }),
            rec({ packageName: 'linux-image-7.0.0-1030-azure', cveId: 'CVE-2026-0002' }),
        ],
        { agents: AGENTS, runningKernels: { '001': '7.0.0-1020-azure' }, now: NOW }
    );
    assert.equal(tasks.length, 1);
    assert.equal(tasks[0].kind, 'kernel_remove');
    assert.equal(tasks[0].command, 'sudo apt purge linux-image-7.0.0-1017-azure');
    assert.deepEqual(tasks[0].unusedKernels, ['7.0.0-1017-azure']);
    assert.deepEqual(tasks[0].newerKernels, ['7.0.0-1030-azure']);
    assert.ok(tasks[0].steps.length >= 2);
});

test('unknown running kernel never yields a removal command', () => {
    const { tasks } = buildVulnerabilityTasks(
        [rec({ packageName: 'linux-image-6.1.0-1' })],
        { agents: AGENTS, now: NOW }
    );
    assert.equal(tasks[0].kind, 'kernel_update');
    assert.deepEqual(tasks[0].unusedKernels, []);
    assert.ok(!tasks[0].command.includes('purge'));
    assert.ok(!tasks[0].command.includes('reboot'));
    assert.ok(tasks[0].steps.some(step => step.code === 'unknown_running'));
});

test('kernel update shows the restart as a step, never as a command', () => {
    const { tasks } = buildVulnerabilityTasks(
        [rec({ packageName: 'linux-image-7.0.0-1020-azure' })],
        { agents: AGENTS, runningKernels: { '001': '7.0.0-1020-azure' }, now: NOW }
    );
    assert.equal(tasks[0].kind, 'kernel_update');
    assert.equal(tasks[0].command, 'sudo apt update && sudo apt install --only-upgrade linux-image-7.0.0-1020-azure');
    assert.ok(tasks[0].steps.some(step => step.code === 'restart_after_update'));
});

test('running kernel: inventory wins, document host kernel only as fallback', () => {
    const docs = [rec({ packageName: 'linux-image-7.0.0-1017-azure', hostKernel: '7.0.0-1020-azure' })];
    const withInventory = buildVulnerabilityTasks(docs, {
        agents: AGENTS, runningKernels: { '001': '7.0.0-1017-azure' }, now: NOW,
    });
    // Inventory says the older one runs, so the newer document kernel is not removable.
    assert.equal(withInventory.tasks[0].runningKernel, '7.0.0-1017-azure');
    assert.deepEqual(withInventory.tasks[0].unusedKernels, []);
    const fallback = buildVulnerabilityTasks(docs, { agents: AGENTS, now: NOW });
    assert.equal(fallback.tasks[0].runningKernel, '7.0.0-1020-azure');
    assert.deepEqual(fallback.tasks[0].unusedKernels, ['7.0.0-1017-azure']);
});

test('accepted risk covers only known CVEs; a new CVE makes the task reappear', () => {
    const input = parseAcceptedRiskInput({
        agentId: '001',
        packageName: 'openssl',
        reason: 'test',
        days: 90,
    });
    assert.ok(input);
    const risk = createAcceptedRisk(input, ['CVE-2026-0001'], NOW, () => 'risk-1');
    assert.equal(risk.expiresAt, NOW + 90 * 24 * 60 * 60 * 1000);
    const same = buildVulnerabilityTasks([rec()], { agents: AGENTS, acceptedRisks: [risk], now: NOW });
    assert.equal(same.tasks.length, 0);
    assert.equal(same.acceptedTasks.length, 1);
    const newer = buildVulnerabilityTasks(
        [rec(), rec({ cveId: 'CVE-2026-0002' })],
        { agents: AGENTS, acceptedRisks: [risk], now: NOW }
    );
    assert.equal(newer.tasks.length, 1);
    // Expired risks do not hide.
    const expired = buildVulnerabilityTasks([rec()], {
        agents: AGENTS,
        acceptedRisks: [risk],
        now: NOW + 91 * 24 * 60 * 60 * 1000,
    });
    assert.equal(expired.tasks.length, 1);
});

test('critical accepted tasks stay in the separate critical list', () => {
    const input = parseAcceptedRiskInput({ agentId: '001', packageName: 'openssl', reason: 'x', days: 30 });
    const risk = createAcceptedRisk(input, ['CVE-2026-0001'], NOW, () => 'r1');
    const result = buildVulnerabilityTasks([rec({ severity: 'critical' })], {
        agents: AGENTS,
        acceptedRisks: [risk],
        now: NOW,
    });
    assert.equal(result.tasks.length, 0);
    assert.equal(result.criticalAcceptedTasks.length, 1);
});

test('parseAcceptedRiskInput refuses unlimited days and bad ids', () => {
    assert.equal(
        parseAcceptedRiskInput({ agentId: '001', packageName: 'openssl', reason: 'x', days: 0 }),
        null
    );
    assert.equal(
        parseAcceptedRiskInput({ agentId: '001', packageName: 'openssl', reason: 'x', days: 999 }),
        null
    );
    assert.equal(
        parseAcceptedRiskInput({ agentId: 'x', packageName: 'openssl', reason: 'x', days: 30 }),
        null
    );
    assert.equal(
        parseAcceptedRiskInput({ agentId: '001', packageName: 'Bad Name', reason: 'x', days: 30 }),
        null
    );
    assert.equal(parseAcceptedRiskInput(null), null);
});

test('diff marks disappeared tasks completed and prunes after 30 days', () => {
    const { tasks } = buildVulnerabilityTasks([rec()], { agents: AGENTS, now: NOW });
    const first = diffVulnerabilityTasks([], tasks, NOW);
    assert.equal(first.seen.length, 1);
    assert.equal(first.completed.length, 0);
    const second = diffVulnerabilityTasks(first.seen, [], NOW + 1000);
    assert.equal(second.completed.length, 1);
    assert.equal(second.completed[0].resolvedAt, NOW + 1000);
    assert.deepEqual(pruneCompleted(second.completed, NOW + 31 * 24 * 60 * 60 * 1000), []);
    assert.equal(pruneCompleted(second.completed, NOW + 29 * 24 * 60 * 60 * 1000).length, 1);
});
