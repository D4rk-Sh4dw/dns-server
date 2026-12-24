import test from 'node:test';
import assert from 'node:assert/strict';

import { buildWazuhTodos, MAX_TODOS } from '../lib/wazuh-todos.ts';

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
        osName: 'Ubuntu 24.04',
        version: '5.0.0',
        lastSeen: NOW,
        ...overrides,
    };
}

function pkg(packageName, worst, count = 1, agentId = '1') {
    return { agentId, packageName, packageVersion: '1.0', worst, cveIds: [], count };
}

function group(overrides = {}) {
    return {
        key: '1:rule:',
        agentId: '1',
        agentName: 'pc',
        ruleId: 'rule',
        title: 'Test rule',
        level: 'high',
        techniques: [],
        integration: 'auditd',
        folder: null,
        examplePaths: [],
        count: 1,
        firstSeen: NOW - 1000,
        lastSeen: NOW,
        ...overrides,
    };
}

function input(overrides = {}) {
    return {
        now: NOW,
        agents: [agent()],
        groups: [],
        vulnerablePackages: [],
        failedChecks: [],
        managerVersion: '5.0.0',
        ...overrides,
    };
}

test('kernel packages collapse into one entry per agent', () => {
    const todos = buildWazuhTodos(
        input({
            vulnerablePackages: [
                pkg('linux-image-6.1.0', 'high', 2),
                pkg('linux-headers-6.1.0', 'medium', 1),
                pkg('linux-image-generic', 'critical', 1),
                pkg('openssl', 'high', 3),
                pkg('zlib', 'medium', 1),
            ],
        })
    );

    const kernel = todos.find(todo => todo.kind === 'update_kernel');
    assert.ok(kernel);
    assert.equal(kernel.count, 4);
    assert.equal(kernel.level, 'critical');
    assert.deepEqual(kernel.names.sort(), [
        'linux-headers-6.1.0',
        'linux-image-6.1.0',
        'linux-image-generic',
    ]);

    const packages = todos.find(todo => todo.kind === 'update_packages');
    assert.ok(packages);
    // Number of programs, not the number of CVEs.
    assert.equal(packages.count, 2);
    assert.equal(packages.level, 'high');
    assert.deepEqual(packages.names, ['openssl', 'zlib']);
});

test('a package that only looks like a kernel package is not collapsed', () => {
    const todos = buildWazuhTodos(
        input({ vulnerablePackages: [pkg('linux-imagex', 'high', 5)] })
    );
    assert.equal(todos.some(todo => todo.kind === 'update_kernel'), false);
    assert.equal(todos[0].kind, 'update_packages');
});

test('important groups become check findings, at most three per agent', () => {
    const groups = [
        group({ key: 'a', ruleId: 'a', count: 9, level: 'critical' }),
        group({ key: 'b', ruleId: 'b', count: 8 }),
        group({ key: 'c', ruleId: 'c', count: 7 }),
        group({ key: 'd', ruleId: 'd', count: 6 }),
        group({ key: 'e', ruleId: 'e', count: 5, agentId: '2', agentName: 'nas' }),
        group({ key: 'f', ruleId: 'f', count: 4, level: 'medium' }),
    ];
    const todos = buildWazuhTodos(
        input({ groups, agents: [agent(), agent({ id: '2', name: 'nas' })] })
    );
    const checks = todos.filter(todo => todo.kind === 'check_finding');
    assert.equal(checks.filter(todo => todo.agentId === '1').length, 3);
    assert.equal(checks.filter(todo => todo.agentId === '2').length, 1);
    assert.equal(checks.some(todo => todo.ruleId === 'f'), false);
    assert.ok(checks.some(todo => todo.groupKey === 'a'));
});

test('silence counts whole days, configuration checks count failed checks', () => {
    const todos = buildWazuhTodos(
        input({
            agents: [
                agent(),
                agent({
                    id: '3',
                    name: 'nas',
                    status: 'disconnected',
                    lastSeen: NOW - 3.5 * DAY,
                }),
            ],
            failedChecks: Array.from({ length: 12 }, (_, index) => ({
                agentId: '1',
                checkId: `CIS-${index}`,
                title: `Check ${index}`,
                remediation: '',
            })),
        })
    );

    const offline = todos.find(todo => todo.kind === 'agent_offline');
    assert.equal(offline.agentId, '3');
    assert.equal(offline.level, 'medium');
    assert.equal(offline.count, 3);

    const checks = todos.find(todo => todo.kind === 'config_checks');
    assert.equal(checks.level, 'low');
    assert.equal(checks.count, 12);
    assert.equal(checks.names.length, 5);
});

test('an old agent version is a to-do only on a 5.x manager', () => {
    const agents = [agent({ version: 'v4.9.2' })];
    const withManager5 = buildWazuhTodos(input({ agents }));
    assert.deepEqual(
        withManager5.filter(todo => todo.kind === 'update_agent').map(todo => todo.names),
        [['v4.9.2']]
    );

    const withManager4 = buildWazuhTodos(input({ agents, managerVersion: '4.9.2' }));
    assert.equal(withManager4.some(todo => todo.kind === 'update_agent'), false);

    const currentAgent = buildWazuhTodos(input({ agents: [agent()] }));
    assert.equal(currentAgent.some(todo => todo.kind === 'update_agent'), false);
});

test('the list sorts by level and count and is capped at eight', () => {
    const groups = [
        group({ key: 'crit', ruleId: 'crit', level: 'critical', count: 1 }),
        group({ key: 'high-big', ruleId: 'high-big', level: 'high', count: 50 }),
        group({ key: 'high-small', ruleId: 'high-small', level: 'high', count: 2 }),
    ];
    const todos = buildWazuhTodos(
        input({
            groups,
            vulnerablePackages: [
                pkg('openssl', 'high', 1),
                pkg('linux-image-1', 'high', 1),
            ],
            agents: [
                agent(),
                agent({ id: '2', name: 'a', status: 'disconnected', lastSeen: NOW - 2 * DAY }),
                agent({ id: '3', name: 'b', status: 'disconnected', lastSeen: NOW - 3 * DAY }),
                agent({ id: '4', name: 'c', status: 'disconnected', lastSeen: NOW - 4 * DAY }),
            ],
            failedChecks: [{ agentId: '1', checkId: 'x', title: 'x', remediation: '' }],
        })
    );

    assert.ok(todos.length <= MAX_TODOS);
    assert.equal(todos.length, 8);
    assert.equal(todos[0].level, 'critical');
    assert.deepEqual(
        todos.map(todo => todo.level),
        ['critical', 'high', 'high', 'high', 'high', 'medium', 'medium', 'medium']
    );
    const highs = todos.filter(todo => todo.level === 'high').map(todo => todo.count);
    assert.deepEqual(highs, [50, 2, 1, 1]);
});

test('ids stay unique and empty input gives an empty list', () => {
    assert.deepEqual(buildWazuhTodos(input({ agents: [] })), []);

    const todos = buildWazuhTodos(
        input({
            groups: [
                group({ key: '1:r1:/etc', ruleId: 'r1', folder: '/etc' }),
                group({ key: '1:r1:', ruleId: 'r1', folder: null, count: 2 }),
            ],
        })
    );
    const ids = todos.map(todo => todo.id);
    assert.equal(new Set(ids).size, ids.length);
});

test('kernel todo classifies old, newer and other-flavour releases', () => {
    const todos = buildWazuhTodos(
        input({
            runningKernels: { '1': '7.0.0-1020-azure' },
            vulnerablePackages: [
                pkg('linux-image-7.0.0-1017-azure', 'high', 1),
                pkg('linux-image-7.0.0-1030-azure', 'high', 1),
                pkg('linux-image-6.8.0-155-generic', 'high', 1),
            ],
        })
    );
    const kernel = todos.find(todo => todo.kind === 'update_kernel');
    assert.ok(kernel);
    assert.deepEqual(kernel.unusedKernels, ['7.0.0-1017-azure']);
    assert.deepEqual(kernel.newerKernels, ['7.0.0-1030-azure']);
    assert.deepEqual(kernel.otherFlavourKernels, ['6.8.0-155-generic']);
    assert.equal(kernel.runningKernel, '7.0.0-1020-azure');
});
