import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
    buildLoginsQuery,
    buildPackagesQuery,
    buildPortsQuery,
    buildServicesQuery,
    fetchDeviceInventory,
    fetchDevicePorts,
    fetchDeviceUsers,
    filterDevicePackages,
    filterDeviceServices,
    parseHardwareResponse,
    parseLoginsResponse,
    parsePackagesResponse,
    parsePortsResponse,
    parseRunningKernels,
    parseServicesResponse,
    parseSystemResponse,
    parseUsersResponse,
    portExposure,
} from '../lib/wazuh-inventory.ts';
import {
    emptyDeviceAgentState,
    emptyWazuhDeviceState,
    loadWazuhDeviceState,
    restoreWazuhDeviceState,
    updateWazuhDeviceState,
} from '../lib/wazuh-device-state.ts';
import { planDeviceChanges } from '../lib/wazuh-device-watch.ts';
import { buildWazuhTodos } from '../lib/wazuh-todos.ts';
import { INCIDENT_TYPES } from '../lib/security-types.ts';
import { translations } from '../lib/translations.ts';

const NOW = Date.parse('2026-01-10T12:00:00Z');
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

function hits(...sources) {
    return { _shards: { total: 1, failed: 0 }, timed_out: false, hits: { hits: sources.map(_source => ({ _source })) } };
}

function emptyInventory(overrides = {}) {
    return {
        agentId: '1',
        ports: { present: true, incomplete: false, ports: [] },
        users: { present: true, incomplete: false, users: [] },
        packages: { present: true, incomplete: false, packages: [] },
        services: { present: true, incomplete: false, services: [] },
        system: { present: true, incomplete: false, facts: null },
        logins: { present: true, incomplete: false, logins: [] },
        ...overrides,
    };
}

function port(overrides = {}) {
    return { transport: 'tcp', port: 22, process: 'sshd', exposure: 'network', dynamic: false, ...overrides };
}

// ---------- ports ----------

test('ports: v4/v6 merge, udp needs destination 0, tcp needs listening', () => {
    const parsed = parsePortsResponse(hits(
        { source: { ip: ['192.168.1.50'], port: 22 }, network: { transport: 'tcp' }, interface: { state: 'listening' }, destination: { port: 0 }, process: { name: 'sshd' } },
        { source: { ip: ['::1'], port: 22 }, network: { transport: 'tcp6' }, interface: { state: 'listening' }, process: { name: null } },
        { source: { ip: ['127.0.0.1'], port: 53 }, network: { transport: 'udp' }, destination: { port: 0 }, process: { name: 'dnsmasq' } },
        { source: { ip: ['192.168.1.50'], port: 53 }, network: { transport: 'udp' }, destination: { port: 5353 }, process: { name: 'dnsmasq' } },
        { source: { ip: ['192.168.1.50'], port: 80 }, network: { transport: 'tcp' }, interface: { state: 'TIME_WAIT' }, process: { name: 'nginx' } },
        { source: { ip: '192.168.1.50', port: 'not-a-port' }, network: { transport: 'tcp' }, interface: { state: 'listening' } },
        { source: { ip: ['192.168.1.50'], port: 443 }, network: { transport: 'sctp' }, interface: { state: 'listening' } },
    ));
    assert.equal(parsed.present, true);
    assert.deepEqual(parsed.ports, [
        { transport: 'tcp', port: 22, process: 'sshd', exposure: 'network', dynamic: false },
        { transport: 'udp', port: 53, process: 'dnsmasq', exposure: 'local', dynamic: false },
    ]);
});

test('ports: loopback only is local, a container bridge is network', () => {
    assert.equal(portExposure(['127.0.0.1', '::1']), 'local');
    assert.equal(portExposure(['127.0.0.1', '172.17.0.1']), 'network');
    assert.equal(portExposure(['192.168.1.50']), 'network');
    assert.equal(portExposure([]), 'network');
    const parsed = parsePortsResponse(hits(
        { source: { ip: ['127.0.0.1'], port: 9000 }, network: { transport: 'tcp' }, interface: { state: 'listening' }, process: { name: 'app' } },
        { source: { ip: ['172.17.0.1'], port: 5000 }, network: { transport: 'tcp' }, interface: { state: 'listening' }, process: { name: null } },
    ));
    assert.equal(parsed.ports[0].exposure, 'network');
    assert.equal(parsed.ports[1].exposure, 'local');
    assert.equal(parsed.ports[0].process, '');
});

test('ports: dynamic flag and query shape', async () => {
    assert.equal(buildPortsQuery('42').query.bool.filter[0].term['wazuh.agent.id'], '42');
    const parsed = parsePortsResponse(hits(
        { source: { ip: ['192.168.1.50'], port: 40000 }, network: { transport: 'tcp' }, interface: { state: 'listening' } },
    ));
    assert.equal(parsed.ports[0].dynamic, true);
    await assert.rejects(() => fetchDevicePorts(() => Promise.resolve({}), 'x'), /invalid_id/);
});

// ---------- users ----------

test('users: canLogin, admin groups and hidden handling', () => {
    const parsed = parseUsersResponse(hits(
        { user: { name: 'alice', id: '1000', shell: '/bin/bash', groups: ['sudo'], is_hidden: false, last_login: '2026-01-09T10:00:00Z' } },
        { user: { name: 'daemon', id: '1', shell: '/usr/sbin/nologin', groups: [], is_hidden: true } },
        { user: { name: 'svc', id: 0, shell: '', groups: [] } },
        { user: { name: 'winuser', id: '500', groups: ['Administrators'] } },
        { user: { name: 123, id: '7', shell: '/bin/sh' } },
        { user: { name: 'empty-shell', id: '8', shell: '', groups: [] } },
        null,
        'garbage',
    ));
    assert.deepEqual(parsed.users.map(u => u.name), ['alice', 'svc', 'winuser', 'empty-shell', 'daemon']);
    const alice = parsed.users.find(u => u.name === 'alice');
    assert.equal(alice.isAdmin, true);
    assert.equal(alice.canLogin, true);
    assert.equal(alice.lastLogin, Date.parse('2026-01-09T10:00:00Z'));
    const win = parsed.users.find(u => u.name === 'winuser');
    assert.equal(win.canLogin, true, 'Windows account without a shell can log in');
    assert.equal(win.isAdmin, true);
    const daemon = parsed.users.find(u => u.name === 'daemon');
    assert.equal(daemon.canLogin, false);
    assert.equal(daemon.hidden, true);
    const emptyShell = parsed.users.find(u => u.name === 'empty-shell');
    assert.equal(emptyShell.canLogin, true, 'an empty shell means the default shell');
    assert.equal(parsed.users.find(u => u.name === 'svc').isAdmin, true, 'uid 0 is admin');
    assert.equal(parsed.users.some(u => u.name === '123'), false, 'numeric names are dropped');
});

test('users: uid 0 is admin even without groups', () => {
    const parsed = parseUsersResponse(hits({ user: { name: 'root', id: '0', shell: '/bin/bash' } }));
    assert.equal(parsed.users[0].isAdmin, true);
});

// ---------- packages / services / system ----------

test('packages: deduped by name, version kept', () => {
    const parsed = parsePackagesResponse(hits(
        { package: { name: 'openssl', version: '3.0', vendor: 'x', type: 'deb', installed: null } },
        { package: { name: 'openssl', version: '3.0' } },
        { package: { name: 'curl', version: 42 } },
        { package: { name: null, version: '1' } },
    ));
    assert.deepEqual(parsed.packages, [
        { name: 'curl', version: '' },
        { name: 'openssl', version: '3.0' },
    ]);
    assert.equal(buildPackagesQuery('1').size, 5000);
});

test('services: windows and linux states mapped', () => {
    const parsed = parseServicesResponse(hits(
        { service: { id: 'ssh', name: 'SSH', description: 'Remote', state: 'active', enabled: true } },
        { service: { id: 'w1', name: 'Web', state: 'RUNNING', enabled: true } },
        { service: { id: 'w2', name: 'Old', state: 'STOPPED', enabled: false } },
        { service: { id: 'bad', name: 'Bad', state: 'failed', enabled: null } },
        { service: { id: 'odd', name: 'Odd', state: 'weird' } },
    ));
    assert.deepEqual(parsed.services.map(s => s.state), ['failed', 'other', 'stopped', 'running', 'running']);
    assert.equal(parsed.services.find(s => s.id === 'w2').enabled, false);
    assert.equal(parsed.services.find(s => s.id === 'odd').enabled, null);
    assert.equal(buildServicesQuery('1').size, 2000);
});

test('system + hardware: nulls and bad numbers become null', () => {
    const system = parseSystemResponse(hits({
        host: { hostname: 'server', os: { full: 'Ubuntu 24.04', kernel: '6.8.0-31-generic' }, architecture: 'x86_64' },
    }));
    assert.equal(system.facts.kernel, '6.8.0-31-generic');
    const hardware = parseHardwareResponse(hits({
        host: { memory: { total: 17179869184, used: 'many' }, cpu: { name: 'Test CPU', cores: 4 } },
    }));
    assert.equal(hardware.memoryTotalBytes, 17179869184);
    assert.equal(hardware.memoryUsedBytes, null);
    assert.equal(hardware.cpuCores, 4);
    assert.equal(parseSystemResponse(null).facts, null);
    assert.equal(parseSystemResponse(null).present, true, 'missing _shards assumes the index exists');
});

// ---------- logins ----------

test('logins: aggregation parse, failures first, missing source is local', () => {
    const raw = {
        _shards: { total: 1, failed: 0 },
        aggregations: {
            by_user: {
                buckets: [{
                    key: 'alice', doc_count: 3,
                    by_source: { buckets: [
                        { key: '0.0.0.0', doc_count: 2, by_outcome: { buckets: [
                            { key: 'success', doc_count: 2, first: { value: NOW - 2 * HOUR }, last: { value: NOW - HOUR } },
                        ] } },
                        { key: '192.168.1.60', doc_count: 1, by_outcome: { buckets: [
                            { key: 'failure', doc_count: 1, first: { value: NOW }, last: { value: NOW } },
                        ] } },
                    ] },
                }],
            },
        },
    };
    const parsed = parseLoginsResponse(raw);
    assert.equal(parsed.logins.length, 2);
    assert.equal(parsed.logins[0].outcome, 'failure');
    assert.equal(parsed.logins[1].source, null);
    const query = buildLoginsQuery('1', NOW - 7 * DAY, NOW);
    assert.equal(query.aggs.by_user.terms.field, 'user.name');
    assert.ok(JSON.stringify(query).includes('wazuh-events-v5') === false, 'index is chosen by the fetcher');
});

test('logins query only uses the events index via the fetcher', async () => {
    const seen = [];
    const result = await fetchDeviceUsers(async () => hits(), '1').catch(() => null);
    assert.ok(result);
    void seen;
    const inventory = await fetchDeviceInventory(async index => {
        seen.push(index);
        if (index.startsWith('wazuh-events')) return { _shards: { total: 1, failed: 0 }, aggregations: { by_user: { buckets: [] } } };
        return hits();
    }, '1', NOW);
    assert.ok(seen.includes('wazuh-events-v5*'));
    assert.ok(!seen.includes('wazuh-findings-v5*'));
    assert.equal(inventory.agentId, '1');
});

// ---------- filters ----------

test('list filters are plain JS substrings, capped at 100', () => {
    const packages = Array.from({ length: 150 }, (_, i) => ({ name: `pkg-${i}`, version: '1' }));
    assert.equal(filterDevicePackages(packages, 'pkg-').length, 100);
    assert.equal(filterDevicePackages(packages, 'pkg-12').length, 11); // pkg-12 and pkg-120..129
    const services = [{ id: 'a', name: 'SSH', description: 'remote', state: 'running', enabled: true }];
    assert.equal(filterDeviceServices(services, 'REMOTE').length, 1);
    assert.equal(filterDeviceServices(services, 'x'.repeat(200)).length, 0);
});

// ---------- running kernels ----------

test('running kernels parse from top_hits', () => {
    const raw = {
        aggregations: { by_agent: { buckets: [
            { key: '1', kernel: { hits: { hits: [{ _source: { host: { os: { kernel: '6.8.0-31-generic' } } } }] } } },
            { key: 'x', kernel: { hits: { hits: [{ _source: { host: { os: { kernel: '1' } } } }] } } },
            { key: '2', kernel: { hits: { hits: [] } } },
        ] } },
    };
    assert.deepEqual(parseRunningKernels(raw), { '1': '6.8.0-31-generic' });
});

// ---------- planner ----------

test('first sight starts learning: everything recorded, no changes, no incidents', () => {
    const result = planDeviceChanges({
        now: NOW, agentId: '1', agentName: 'server', previous: null,
        inventory: emptyInventory({
            ports: { present: true, incomplete: false, ports: [port()] },
            users: { present: true, incomplete: false, users: [{ name: 'alice', id: '1000', shell: '/bin/bash', canLogin: true, isAdmin: false, hidden: false, lastLogin: null }] },
            packages: { present: true, incomplete: false, packages: [{ name: 'curl', version: '8' }] },
        }),
        device: { key: 'wazuh:1', name: 'server', ip: '192.168.1.50' },
    });
    assert.equal(result.learning, true);
    assert.deepEqual(result.changes, []);
    assert.deepEqual(result.findings, []);
    assert.equal(result.next.learningSince, NOW);
    assert.equal(result.next.ports['tcp:22'].firstSeen, NOW);
});

function learned() {
    const base = planDeviceChanges({
        now: NOW, agentId: '1', agentName: 'server', previous: null,
        inventory: emptyInventory({
            ports: { present: true, incomplete: false, ports: [port()] },
            users: { present: true, incomplete: false, users: [{ name: 'alice', id: '1000', shell: '/bin/bash', canLogin: true, isAdmin: false, hidden: false, lastLogin: null }] },
            packages: { present: true, incomplete: false, packages: [{ name: 'curl', version: '8' }] },
        }),
    });
    return base.next;
}

test('after learning: a new network port is a change and an incident', () => {
    const result = planDeviceChanges({
        now: NOW + 2 * DAY, agentId: '1', agentName: 'server', previous: learned(),
        inventory: emptyInventory({
            ports: { present: true, incomplete: false, ports: [port(), port({ port: 8080, process: 'proxy' })] },
            users: { present: true, incomplete: false, users: [{ name: 'alice', id: '1000', shell: '/bin/bash', canLogin: true, isAdmin: false, hidden: false, lastLogin: null }] },
            packages: { present: true, incomplete: false, packages: [{ name: 'curl', version: '8' }] },
        }),
    });
    assert.equal(result.learning, false);
    assert.ok(result.changes.some(c => c.kind === 'port_opened' && c.label === '8080/tcp'));
    assert.equal(result.findings.length, 1);
    assert.equal(result.findings[0].type, 'wazuhNewPort');
    assert.equal(result.findings[0].severity, 'medium');
    assert.equal(result.findings[0].subject, '8080/tcp proxy');
    assert.deepEqual(result.findings[0].details, { agent: 'server', agentId: '1', port: 8080, transport: 'tcp', process: 'proxy' });
});

test('missing or empty sections never produce removals', () => {
    const previous = learned();
    const result = planDeviceChanges({
        now: NOW + 2 * DAY, agentId: '1', agentName: 'server', previous,
        inventory: emptyInventory({
            ports: { present: true, incomplete: false, ports: [] },
            users: { present: false, incomplete: false, users: [] },
            packages: { present: true, incomplete: true, packages: [] },
        }),
    });
    assert.deepEqual(result.changes, []);
    assert.deepEqual(result.findings, []);
    assert.ok(result.next.ports['tcp:22'], 'known port is kept');
    assert.ok(result.next.users.alice, 'known user is kept');
    assert.ok(result.next.packages.curl, 'known package is kept');
});

test('dynamic and local ports never produce changes or incidents', () => {
    const result = planDeviceChanges({
        now: NOW + 2 * DAY, agentId: '1', agentName: 'server', previous: learned(),
        inventory: emptyInventory({
            ports: { present: true, incomplete: false, ports: [
                port(),
                port({ port: 40000, exposure: 'network', dynamic: true }),
                port({ port: 9000, exposure: 'local' }),
            ] },
        }),
    });
    assert.deepEqual(result.changes, []);
    assert.deepEqual(result.findings, []);
    assert.ok(result.next.ports['tcp:40000'], 'dynamic port is still recorded');
});

test('a closed port is a change; reopening within 30 days is a change only', () => {
    const previous = learned();
    const closed = planDeviceChanges({
        now: NOW + 2 * DAY, agentId: '1', agentName: 'server', previous,
        inventory: emptyInventory({ ports: { present: true, incomplete: false, ports: [port({ port: 443, process: 'https' })] } }),
    });
    assert.deepEqual(closed.changes.map(c => c.kind), ['port_opened', 'port_closed']);
    assert.equal(closed.findings.length, 1, '443 is new, 22 only closes');
    assert.equal(closed.findings[0].subject, '443/tcp https');
    const reopened = planDeviceChanges({
        now: NOW + 3 * DAY, agentId: '1', agentName: 'server', previous: closed.next,
        inventory: emptyInventory({ ports: { present: true, incomplete: false, ports: [port(), port({ port: 443, process: 'https' })] } }),
    });
    assert.deepEqual(reopened.changes.map(c => c.kind), ['port_opened']);
    assert.deepEqual(reopened.findings, [], 'reopen within 30 days is not an incident');
});

test('more than 20 new ports collapse into one incident with the count', () => {
    const newPorts = Array.from({ length: 21 }, (_, i) => port({ port: 1000 + i, process: `app-${i}` }));
    const result = planDeviceChanges({
        now: NOW + 2 * DAY, agentId: '1', agentName: 'server', previous: learned(),
        inventory: emptyInventory({ ports: { present: true, incomplete: false, ports: [port(), ...newPorts] } }),
    });
    assert.equal(result.changes.filter(c => c.kind === 'port_opened').length, 21);
    assert.equal(result.findings.length, 1);
    assert.equal(result.findings[0].type, 'wazuhNewPort');
    assert.equal(result.findings[0].count, 21);
    assert.equal(result.findings[0].details.count, 21);
});

test('new admin user is high, normal user is medium, became-admin is high', () => {
    const previous = learned();
    const admin = planDeviceChanges({
        now: NOW + 2 * DAY, agentId: '1', agentName: 'server', previous,
        inventory: emptyInventory({
            users: { present: true, incomplete: false, users: [
                { name: 'alice', id: '1000', shell: '/bin/bash', canLogin: true, isAdmin: false, hidden: false, lastLogin: null },
                { name: 'bob', id: '1001', shell: '/bin/bash', canLogin: true, isAdmin: true, hidden: false, lastLogin: null },
                { name: 'daemon', id: '1', shell: '/usr/sbin/nologin', canLogin: false, isAdmin: false, hidden: true, lastLogin: null },
            ] },
        }),
    });
    assert.equal(admin.findings.length, 1);
    assert.equal(admin.findings[0].type, 'wazuhNewUser');
    assert.equal(admin.findings[0].severity, 'high');
    assert.equal(admin.findings[0].details.admin, true);
    assert.equal(admin.findings[0].details.user, 'bob');

    const promoted = planDeviceChanges({
        now: NOW + 2 * DAY, agentId: '1', agentName: 'server', previous,
        inventory: emptyInventory({
            users: { present: true, incomplete: false, users: [
                { name: 'alice', id: '1000', shell: '/bin/bash', canLogin: true, isAdmin: true, hidden: false, lastLogin: null },
            ] },
        }),
    });
    assert.ok(promoted.changes.some(c => c.kind === 'user_became_admin'));
    assert.equal(promoted.findings.length, 1);
    assert.equal(promoted.findings[0].severity, 'high');
});

test('software and services produce changes only, never incidents', () => {
    // The services section had no baseline yet, so its first usable answer
    // (after learning) only records; then a second service is added.
    const baseline = planDeviceChanges({
        now: NOW + 2 * DAY, agentId: '1', agentName: 'server', previous: learned(),
        inventory: emptyInventory({
            services: { present: true, incomplete: false, services: [
                { id: 'ssh', name: 'SSH', description: '', state: 'running', enabled: true },
            ] },
        }),
    });
    assert.deepEqual(baseline.changes, []);
    assert.deepEqual(baseline.findings, []);
    const result = planDeviceChanges({
        now: NOW + 2 * DAY + HOUR, agentId: '1', agentName: 'server', previous: baseline.next,
        inventory: emptyInventory({
            packages: { present: true, incomplete: false, packages: [
                { name: 'curl', version: '9' },
                { name: 'nginx', version: '1' },
            ] },
            services: { present: true, incomplete: false, services: [
                { id: 'ssh', name: 'SSH', description: '', state: 'running', enabled: true },
                { id: 'web', name: 'Web', description: '', state: 'running', enabled: true },
            ] },
        }),
    });
    assert.deepEqual(result.findings, []);
    assert.ok(result.changes.some(c => c.kind === 'software_updated' && c.label === 'curl'));
    assert.ok(result.changes.some(c => c.kind === 'software_added' && c.label === 'nginx'));
    assert.ok(result.changes.some(c => c.kind === 'service_added' && c.label === 'Web'));

    const failed = planDeviceChanges({
        now: NOW + 3 * DAY, agentId: '1', agentName: 'server', previous: result.next,
        inventory: emptyInventory({
            services: { present: true, incomplete: false, services: [
                { id: 'ssh', name: 'SSH', description: '', state: 'failed', enabled: true },
            ] },
        }),
    });
    assert.ok(failed.changes.some(c => c.kind === 'service_failed'));
    assert.deepEqual(failed.findings, []);
});

// ---------- device state ----------

test('device state restore is strict and caps labels', () => {
    const restored = restoreWazuhDeviceState({
        version: 1,
        agents: {
            '1': {
                learningSince: NOW, lastSeen: NOW, lastCheckedAt: NOW,
                ports: { 'tcp:22': { firstSeen: NOW, lastSeen: NOW, process: 'sshd', exposure: 'network', absentSince: null }, 'bad': { firstSeen: NOW, lastSeen: NOW } },
                users: { alice: { id: '1000', isAdmin: false, canLogin: true, firstSeen: NOW, lastSeen: NOW } },
                packages: { curl: '8' },
                services: {},
                changes: [{ at: NOW, kind: 'port_opened', label: 'x'.repeat(500), detail: 'y'.repeat(500) }, { at: NOW, kind: 'nope', label: 'x' }, { at: 'bad', kind: 'port_opened', label: 'x' }],
            },
            bad: { learningSince: NOW, lastSeen: NOW },
        },
    });
    assert.equal(Object.keys(restored.agents).length, 1);
    assert.equal(Object.keys(restored.agents['1'].ports).length, 1);
    assert.equal(restored.agents['1'].changes.length, 1);
    assert.equal(restored.agents['1'].changes[0].label.length, 200);
    assert.deepEqual(restoreWazuhDeviceState({ version: 2 }), emptyWazuhDeviceState());
    assert.deepEqual(restoreWazuhDeviceState(null), emptyWazuhDeviceState());
});

test('device state file: corrupt is archived, round-trip works', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wazuh-devices-'));
    const file = path.join(dir, 'wazuh-devices.json');
    await fs.writeFile(file, '{broken', 'utf-8');
    assert.deepEqual(await loadWazuhDeviceState(file), emptyWazuhDeviceState());
    await assert.rejects(fs.stat(file), /ENOENT/);
    assert.ok((await fs.stat(`${file}.corrupt`)).isFile());

    const saved = await updateWazuhDeviceState(() => ({
        version: 1,
        agents: { '1': emptyDeviceAgentState(NOW, NOW) },
    }), file);
    assert.ok(saved.agents['1']);
    const stat = await fs.stat(file);
    assert.equal(stat.mode & 0o777, 0o600);
    assert.deepEqual(Object.keys((await loadWazuhDeviceState(file)).agents), ['1']);
});

// ---------- kernel to-do ----------

function todoInput(overrides = {}) {
    return {
        now: NOW,
        agents: [{ id: '1', name: 'server', ip: '192.168.1.50', status: 'active', platform: 'linux', osName: 'Ubuntu', version: '5.0.0', lastSeen: NOW }],
        groups: [], vulnerablePackages: [], failedChecks: [], managerVersion: '5.0.0',
        ...overrides,
    };
}
function vulnerable(name, worst = 'high') {
    return { agentId: '1', packageName: name, packageVersion: '1', worst, cveIds: [], count: 1 };
}

test('kernel to-do names running and unused kernels', () => {
    const todos = buildWazuhTodos(todoInput({
        vulnerablePackages: [
            vulnerable('linux-image-6.8.0-31-generic'),
            vulnerable('linux-image-6.8.0-30-generic'),
            vulnerable('linux-image-6.8.0-29-generic'),
            vulnerable('linux-headers-6.8.0-31-generic'),
        ],
        runningKernels: { '1': '6.8.0-31-generic' },
    }));
    const kernel = todos.find(todo => todo.kind === 'update_kernel');
    assert.equal(kernel.runningKernel, '6.8.0-31-generic');
    assert.deepEqual(kernel.unusedKernels, ['6.8.0-29-generic', '6.8.0-30-generic']);
});

test('kernel to-do without a known kernel keeps the plain shape', () => {
    const todos = buildWazuhTodos(todoInput({
        vulnerablePackages: [vulnerable('linux-image-6.8.0-31-generic')],
    }));
    const kernel = todos.find(todo => todo.kind === 'update_kernel');
    assert.equal('runningKernel' in kernel, false);
    assert.deepEqual(kernel.names, ['linux-image-6.8.0-31-generic']);
});

// ---------- incident types & translations ----------

test('new incident types exist everywhere and have en/de texts', () => {
    for (const type of ['wazuhNewPort', 'wazuhNewUser']) {
        assert.ok(INCIDENT_TYPES.includes(type), type);
        for (const lang of ['de', 'en']) {
            const text = translations[lang][`security.incident_type.${type}`];
            assert.equal(typeof text, 'string', `${lang} ${type}`);
            assert.ok(text.length > 0);
            const hint = translations[lang][`security.incident_type.${type}_hint`];
            assert.ok(hint.length > 20, `${lang} ${type}_hint`);
            assert.ok(!/beweis|proven|nachgewiesen/i.test(hint), hint);
        }
    }
    const changeKinds = ['port_opened', 'port_closed', 'user_added', 'user_removed', 'user_became_admin', 'software_added', 'software_removed', 'software_updated', 'service_added', 'service_failed'];
    for (const kind of changeKinds) {
        for (const lang of ['de', 'en']) {
            assert.ok(translations[lang][`wazuh.device.change.${kind}`], `${lang} ${kind}`);
        }
    }
    for (const lang of ['de', 'en']) {
        for (const tab of ['tab_overview', 'tab_ports', 'tab_logins', 'tab_users', 'tab_software', 'tab_security']) {
            assert.ok(translations[lang][`wazuh.device.${tab}`], `${lang} ${tab}`);
        }
    }
    assert.equal(
        translations.de['wazuh.todo.update_kernel_detail'],
        'Läuft gerade: {0}.'
    );
    for (const lang of ['de', 'en']) {
        for (const key of ['wazuh.todo.update_kernel_old', 'wazuh.todo.update_kernel_newer', 'wazuh.todo.update_kernel_other']) {
            assert.ok(translations[lang][key], `${lang} ${key}`);
        }
    }
});

// ---------- route source ----------

test('device route validates, uses only events inventory and fails per section', async () => {
    const source = await fs.readFile(
        path.resolve(import.meta.dirname, '..', 'app', 'api', 'wazuh', 'device', 'route.ts'),
        'utf-8'
    );
    assert.ok(source.includes("status: 400"));
    assert.ok(source.includes("'invalid_id'"));
    assert.ok(source.includes("'unknown_agent'"));
    assert.ok(source.includes("status: 404"));
    assert.ok(source.includes('list') && source.includes("'software'") && source.includes("'services'"));
    assert.ok(source.includes('Promise.allSettled'));
    assert.ok(!source.includes('wazuh-findings-v5'));
    assert.ok(source.includes('slice(0, 80)'));
});

// ---------- review fixes ----------

function userDoc(name, overrides = {}) {
    return { user: { name, id: '1000', shell: '/bin/bash', groups: [], is_hidden: false, last_login: null, ...overrides } };
}

function portDoc(port, ip, transport = 'tcp') {
    return {
        source: { ip: [ip], port },
        network: { transport },
        interface: { state: 'listening' },
        destination: { port: 0 },
        process: { name: 'app' },
    };
}

function loginUser(name, overrides = {}) {
    return { name, id: '1000', shell: '/bin/bash', canLogin: true, isAdmin: false, hidden: false, lastLogin: null, ...overrides };
}

test('1. port exposure merge: one network document wins, in either order', () => {
    const localFirst = parsePortsResponse(hits(portDoc(22, '127.0.0.1'), portDoc(22, '0.0.0.0')));
    const networkFirst = parsePortsResponse(hits(portDoc(22, '0.0.0.0'), portDoc(22, '127.0.0.1')));
    assert.equal(localFirst.ports[0].exposure, 'network');
    assert.deepEqual(localFirst.ports, networkFirst.ports);
});

test('2. service.enabled accepts live strings', () => {
    const parsed = parseServicesResponse(hits(
        { service: { id: 'a', name: 'A', state: 'active', enabled: 'enabled' } },
        { service: { id: 'b', name: 'B', state: 'active', enabled: 'enabled-runtime' } },
        { service: { id: 'c', name: 'C', state: 'active', enabled: 'disabled' } },
        { service: { id: 'd', name: 'D', state: 'active', enabled: 'masked' } },
        { service: { id: 'e', name: 'E', state: 'active', enabled: 'static' } },
        { service: { id: 'f', name: 'F', state: 'active', enabled: 'manual' } },
    ));
    assert.deepEqual(parsed.services.map(s => [s.id, s.enabled]), [
        ['a', true], ['b', true], ['c', false], ['d', false], ['e', null], ['f', null],
    ]);
});

test('3. null, missing or empty shell can log in; only a no-login shell blocks', () => {
    const parsed = parseUsersResponse(hits(
        userDoc('null-shell', { shell: null }),
        userDoc('empty-shell', { shell: '' }),
        userDoc('no-shell-field', { shell: undefined }),
        userDoc('blocked', { shell: '/usr/sbin/nologin' }),
    ));
    const byName = new Map(parsed.users.map(u => [u.name, u.canLogin]));
    assert.equal(byName.get('null-shell'), true);
    assert.equal(byName.get('empty-shell'), true);
    assert.equal(byName.get('blocked'), false);
    // The missing-field row keeps its name regardless of the sort.
    assert.ok(parsed.users.some(u => u.name === 'no-shell-field' && u.canLogin === true));
});

test('4. packages keep all distinct versions, sorted, capped at 5', () => {
    const parsed = parsePackagesResponse(hits(
        { package: { name: 'python', version: '3.12' } },
        { package: { name: 'python', version: '3.11' } },
        { package: { name: 'python', version: '3.12' } },
        { package: { name: 'python', version: '3.10' } },
        { package: { name: 'many', version: '7' } },
        { package: { name: 'many', version: '1' } },
        { package: { name: 'many', version: '2' } },
        { package: { name: 'many', version: '3' } },
        { package: { name: 'many', version: '4' } },
        { package: { name: 'many', version: '5' } },
        { package: { name: 'many', version: '6' } },
    ));
    assert.deepEqual(parsed.packages.find(p => p.name === 'python'), { name: 'python', version: '3.10, 3.11, 3.12' });
    assert.deepEqual(parsed.packages.find(p => p.name === 'many'), { name: 'many', version: '1, 2, 3, 4, 5, …' });
});

test('5. parser results do not depend on document order', () => {
    const portDocs = [portDoc(22, '127.0.0.1'), portDoc(22, '192.168.1.50'), portDoc(80, '192.168.1.50')];
    assert.deepEqual(
        parsePortsResponse(hits(...portDocs)).ports,
        parsePortsResponse(hits(...portDocs.slice().reverse())).ports
    );
    const userDocs = [userDoc('alice'), userDoc('bob', { shell: '/usr/sbin/nologin' }), userDoc('carol', { shell: null })];
    assert.deepEqual(
        parseUsersResponse(hits(...userDocs)).users,
        parseUsersResponse(hits(...userDocs.slice().reverse())).users
    );
    const serviceDocs = [
        { service: { id: 'ssh', name: 'SSH', state: 'active', enabled: 'enabled' } },
        { service: { id: 'web', name: 'Web', state: 'failed', enabled: 'disabled' } },
    ];
    assert.deepEqual(
        parseServicesResponse(hits(...serviceDocs)).services,
        parseServicesResponse(hits(...serviceDocs.slice().reverse())).services
    );
    const packageDocs = [
        { package: { name: 'b', version: '2' } },
        { package: { name: 'a', version: '1' } },
        { package: { name: 'b', version: '1' } },
    ];
    assert.deepEqual(
        parsePackagesResponse(hits(...packageDocs)).packages,
        parsePackagesResponse(hits(...packageDocs.slice().reverse())).packages
    );
});

test('6. a removed user is reported exactly once and leaves the state', () => {
    const previous = learned();
    const removed = planDeviceChanges({
        now: NOW + 2 * DAY, agentId: '1', agentName: 'server', previous,
        inventory: emptyInventory({
            users: { present: true, incomplete: false, users: [loginUser('bob', { id: '1001' })] },
        }),
    });
    assert.ok(removed.changes.some(c => c.kind === 'user_removed' && c.label === 'alice'));
    assert.equal(Object.hasOwn(removed.next.users, 'alice'), false);
    const again = planDeviceChanges({
        now: NOW + 2 * DAY + HOUR, agentId: '1', agentName: 'server', previous: removed.next,
        inventory: emptyInventory({
            users: { present: true, incomplete: false, users: [loginUser('bob', { id: '1001' })] },
        }),
    });
    assert.deepEqual(again.changes, [], 'no repeated user_removed');
    const back = planDeviceChanges({
        now: NOW + 2 * DAY + 2 * HOUR, agentId: '1', agentName: 'server', previous: again.next,
        inventory: emptyInventory({
            users: { present: true, incomplete: false, users: [loginUser('alice'), loginUser('bob', { id: '1001' })] },
        }),
    });
    assert.ok(back.changes.some(c => c.kind === 'user_added' && c.label === 'alice'));
    assert.ok(back.findings.some(f => f.type === 'wazuhNewUser' && f.subject === 'alice'));
});

test('7. nologin -> bash is a new login user (high when admin)', () => {
    const previous = emptyDeviceAgentState(NOW - 2 * DAY, NOW - 2 * DAY);
    previous.users.svc = { id: '1002', isAdmin: true, canLogin: false, firstSeen: NOW - 2 * DAY, lastSeen: NOW - 2 * DAY };
    const result = planDeviceChanges({
        now: NOW, agentId: '1', agentName: 'server', previous,
        inventory: emptyInventory({
            users: { present: true, incomplete: false, users: [loginUser('svc', { id: '1002', isAdmin: true })] },
        }),
    });
    assert.ok(result.changes.some(c => c.kind === 'user_added' && c.label === 'svc'));
    assert.equal(result.findings.length, 1);
    assert.equal(result.findings[0].type, 'wazuhNewUser');
    assert.equal(result.findings[0].severity, 'high');
    assert.equal(result.findings[0].details.admin, true);
});

test('8. local -> network port is port_opened with an incident, not a reopen', () => {
    const localLearned = planDeviceChanges({
        now: NOW, agentId: '1', agentName: 'server', previous: null,
        inventory: emptyInventory({ ports: { present: true, incomplete: false, ports: [port({ port: 9000, exposure: 'local', process: 'app' })] } }),
    });
    const opened = planDeviceChanges({
        now: NOW + 2 * DAY, agentId: '1', agentName: 'server', previous: localLearned.next,
        inventory: emptyInventory({ ports: { present: true, incomplete: false, ports: [port({ port: 9000, exposure: 'network', process: 'app' })] } }),
    });
    assert.ok(opened.changes.some(c => c.kind === 'port_opened' && c.label === '9000/tcp'));
    assert.equal(opened.findings.length, 1);
    assert.equal(opened.findings[0].type, 'wazuhNewPort');

    // A port seen only locally, then absent, then network: still an incident.
    const absent = planDeviceChanges({
        now: NOW + 2 * DAY, agentId: '1', agentName: 'server', previous: localLearned.next,
        inventory: emptyInventory({ ports: { present: true, incomplete: false, ports: [port({ port: 443, process: 'https' })] } }),
    });
    const againNetwork = planDeviceChanges({
        now: NOW + 3 * DAY, agentId: '1', agentName: 'server', previous: absent.next,
        inventory: emptyInventory({ ports: { present: true, incomplete: false, ports: [port({ port: 443, process: 'https' }), port({ port: 9000, exposure: 'network', process: 'app' })] } }),
    });
    assert.ok(againNetwork.findings.some(f => f.type === 'wazuhNewPort' && f.subject.startsWith('9000/')), 'local-only history is not a reopen');
});

test('9. first usable answer for a section without any entry only records, even after 24 h', () => {
    const previous = emptyDeviceAgentState(NOW - 2 * DAY, NOW - 2 * DAY);
    const result = planDeviceChanges({
        now: NOW, agentId: '1', agentName: 'server', previous,
        inventory: emptyInventory({
            ports: { present: true, incomplete: false, ports: [port()] },
            users: { present: true, incomplete: false, users: [loginUser('alice')] },
            packages: { present: true, incomplete: false, packages: [{ name: 'curl', version: '8' }] },
            services: { present: true, incomplete: false, services: [{ id: 'ssh', name: 'SSH', description: '', state: 'running', enabled: true }] },
        }),
    });
    assert.equal(result.learning, false);
    assert.deepEqual(result.changes, []);
    assert.deepEqual(result.findings, []);
    assert.ok(Object.hasOwn(result.next.ports, 'tcp:22'));
    assert.ok(Object.hasOwn(result.next.users, 'alice'));
    assert.ok(Object.hasOwn(result.next.packages, 'curl'));
    assert.ok(Object.hasOwn(result.next.services, 'ssh'));
});

test('10. absences during learning set absentSince silently', () => {
    const first = planDeviceChanges({
        now: NOW, agentId: '1', agentName: 'server', previous: null,
        inventory: emptyInventory({ ports: { present: true, incomplete: false, ports: [port(), port({ port: 443, process: 'https' })] } }),
    });
    const second = planDeviceChanges({
        now: NOW + HOUR, agentId: '1', agentName: 'server', previous: first.next,
        inventory: emptyInventory({ ports: { present: true, incomplete: false, ports: [port()] } }),
    });
    assert.equal(second.learning, true);
    assert.deepEqual(second.changes, []);
    assert.equal(second.next.ports['tcp:443'].absentSince, NOW + HOUR);
    const afterLearning = planDeviceChanges({
        now: NOW + 2 * DAY, agentId: '1', agentName: 'server', previous: second.next,
        inventory: emptyInventory({ ports: { present: true, incomplete: false, ports: [port()] } }),
    });
    assert.deepEqual(afterLearning.changes, [], 'no closure for a port already absent during learning');
});

test('11. prototype names are safe in planner and restore', () => {
    const previous = emptyDeviceAgentState(NOW - 2 * DAY, NOW - 2 * DAY);
    previous.ports['tcp:22'] = { firstSeen: NOW - 2 * DAY, lastSeen: NOW - 2 * DAY, process: 'sshd', exposure: 'network', absentSince: null };
    // Baselines for users/packages, so the diff below actually runs.
    previous.users.existing = { id: '900', isAdmin: false, canLogin: true, firstSeen: NOW - 2 * DAY, lastSeen: NOW - 2 * DAY };
    previous.packages.base = '1';
    const result = planDeviceChanges({
        now: NOW, agentId: '1', agentName: 'server', previous,
        inventory: emptyInventory({
            ports: { present: true, incomplete: false, ports: [port()] },
            users: { present: true, incomplete: false, users: [loginUser('existing', { id: '900' }), loginUser('constructor'), loginUser('toString'), loginUser('__proto__')] },
            packages: { present: true, incomplete: false, packages: [{ name: 'base', version: '1' }, { name: 'constructor', version: '1' }] },
        }),
    });
    assert.ok(result.changes.some(c => c.kind === 'user_added' && c.label === 'constructor'));
    assert.ok(result.changes.some(c => c.kind === 'user_added' && c.label === 'toString'));
    assert.ok(result.changes.some(c => c.kind === 'software_added' && c.label === 'constructor'));
    assert.equal(Object.hasOwn(result.next.users, '__proto__'), false);
    assert.equal(Object.getPrototypeOf(result.next.users), Object.prototype);
    assert.equal(Object.getPrototypeOf(result.next.packages), Object.prototype);

    const restored = restoreWazuhDeviceState({
        version: 1,
        agents: {
            '1': {
                learningSince: NOW, lastSeen: NOW, lastCheckedAt: NOW,
                ports: {}, services: {},
                users: {
                    constructor: { id: '1', isAdmin: false, canLogin: true, firstSeen: NOW, lastSeen: NOW },
                    __proto__: { id: '2', isAdmin: true, canLogin: true, firstSeen: NOW, lastSeen: NOW },
                },
                packages: { __proto__: 'evil', constructor: '1' },
                changes: [],
            },
        },
    });
    assert.ok(Object.hasOwn(restored.agents['1'].users, 'constructor'));
    assert.equal(Object.hasOwn(restored.agents['1'].users, '__proto__'), false);
    assert.equal(Object.hasOwn(restored.agents['1'].packages, '__proto__'), false);
    assert.equal(Object.getPrototypeOf(restored.agents['1'].users), Object.prototype);
    assert.equal(Object.getPrototypeOf(restored.agents['1'].packages), Object.prototype);
});

test('12. unused kernels: meta packages excluded, unsigned accepted', () => {
    const todos = buildWazuhTodos(todoInput({
        vulnerablePackages: [
            vulnerable('linux-image-6.8.0-31-generic'),
            vulnerable('linux-image-generic'),
            vulnerable('linux-image-unsigned-6.8.0-30-generic'),
            vulnerable('linux-image-6.8.0-29-generic'),
        ],
        runningKernels: { '1': '6.8.0-31-generic' },
    }));
    const kernel = todos.find(todo => todo.kind === 'update_kernel');
    assert.deepEqual(kernel.unusedKernels, ['6.8.0-29-generic', '6.8.0-30-generic']);
});
