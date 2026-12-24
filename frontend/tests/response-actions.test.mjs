import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
    applyObservations,
    createEmptyDeviceInventory,
    updateDevice,
} from '../lib/device-inventory.ts';
import { normalizeDomain } from '../lib/dns-diagnosis.ts';
import { registrableDomain } from '../lib/security-hosts.ts';
import {
    createResponseActions,
    isPrivateAddress,
    isProtectedAddress,
    opnsenseHostIps,
} from '../lib/response-actions.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');
const MINUTE = 60 * 1000;
const ALIAS = 'DASHBOARD_BLOCKED';
const DEVICE = 'mac:aabbccddeeff';
const TV = 'mac:001122334455';
const ADDRESS = '192.168.1.50';
const TV_ADDRESS = '192.168.1.60';
const REQUESTER = '192.168.1.10';

function emptyProtection() {
    return { ignoredIps: [], opnsenseHostIps: [], networkIps: [] };
}

function device(label, addresses, extra = {}) {
    return {
        label,
        seen: [...addresses],
        blockable: [...addresses],
        taken: [],
        ...extra,
    };
}

function createBackend(initial = {}, hooks = {}) {
    const state = {
        rules: [...(initial.rules ?? [])],
        access: {
            allowed_clients: [...(initial.allowedClients ?? [])],
            disallowed_clients: [...(initial.disallowedClients ?? ['foreign-client'])],
            blocked_hosts: [...(initial.blockedHosts ?? ['ads.example.net'])],
        },
        aliases: { [ALIAS]: [...(initial.alias ?? [])], ...(initial.aliases ?? {}) },
        writes: [],
        // Every mutating call, whether it succeeds or not.
        calls: [],
        fail: {
            ruleAdd: false,
            ruleRemove: false,
            access: false,
            aliasAdd: false,
            aliasRemove: false,
            ...(initial.fail ?? {}),
        },
    };

    const backend = {
        state,
        getCustomRules: async () => [...state.rules],
        addCustomRule: async rule => {
            state.calls.push(['addCustomRule', rule]);
            if (state.fail.ruleAdd) throw new Error('backend down: secret response body');
            if (!state.rules.includes(rule)) state.rules.push(rule);
        },
        removeCustomRule: async rule => {
            state.calls.push(['removeCustomRule', rule]);
            if (state.fail.ruleRemove) throw new Error('backend down');
            state.rules = state.rules.filter(candidate => candidate !== rule);
        },
        getAccessList: async () => ({
            allowed_clients: [...state.access.allowed_clients],
            disallowed_clients: [...state.access.disallowed_clients],
            blocked_hosts: [...state.access.blocked_hosts],
        }),
        setAccessList: async list => {
            state.calls.push(['setAccessList', list]);
            if (hooks.onSetAccessList) await hooks.onSetAccessList(list);
            if (state.fail.access) throw new Error('backend down');
            state.access = {
                allowed_clients: [...list.allowed_clients],
                disallowed_clients: [...list.disallowed_clients],
                blocked_hosts: [...list.blocked_hosts],
            };
            state.writes.push(list);
        },
        listAliasAddresses: async alias => [...(state.aliases[alias] ?? [])],
        addAliasAddress: async (alias, address) => {
            state.calls.push(['addAliasAddress', alias, address]);
            if (hooks.onAddAlias) await hooks.onAddAlias(alias, address);
            if (state.fail.aliasAdd) throw new Error('backend down');
            state.aliases[alias] = state.aliases[alias] ?? [];
            if (!state.aliases[alias].includes(address)) state.aliases[alias].push(address);
        },
        removeAliasAddress: async (alias, address) => {
            state.calls.push(['removeAliasAddress', alias, address]);
            if (hooks.onRemoveAlias) await hooks.onRemoveAlias(alias, address);
            if (state.fail.aliasRemove) throw new Error('backend down');
            state.aliases[alias] = (state.aliases[alias] ?? []).filter(
                candidate => candidate !== address
            );
        },
    };

    return backend;
}

async function tempBlockFile() {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'device-blocks-'));
    return path.join(dir, 'device-blocks.json');
}

async function setup(options = {}) {
    const backend = options.backend ?? createBackend(options.initial, options.hooks);
    const filePath = options.filePath ?? (await tempBlockFile());
    const failing = new Set(options.lookupFailureKeys ?? []);

    const devices = {
        [DEVICE]: device('Laptop', [ADDRESS]),
        [TV]: device('TV', [TV_ADDRESS, '8.8.8.8', 'fd00::5']),
        ...(options.devices ?? {}),
    };

    let now = options.now ?? T0;
    let counter = 0;

    const store = createResponseActions({
        filePath,
        backend,
        now: () => now,
        createId: () => `block-${++counter}`,
        normalizeDomain,
        registrableDomain,
        lookupDevice: key => {
            if (failing.has(key)) throw new Error('inventory unavailable');
            return devices[key] ?? null;
        },
        getProtection: () => {
            if (options.protectionError) throw new Error('security config unavailable');
            return options.protection ?? emptyProtection();
        },
        getAlias: () => (options.alias === undefined ? ALIAS : options.alias),
        getAdminAddresses: () => {
            if (options.adminAddressesError) throw new Error('audit log unavailable');
            return options.adminAddresses ?? [];
        },
        log: () => undefined,
    });

    return {
        store,
        backend,
        devices,
        filePath,
        options,
        failing,
        advance: ms => {
            now += ms;
        },
    };
}

async function readBlocks(filePath) {
    return JSON.parse(await fs.readFile(filePath, 'utf-8'));
}

function createDeviceBlock(target = DEVICE, overrides = {}) {
    return {
        kind: 'deviceDns',
        target,
        durationMinutes: null,
        createdBy: 'admin',
        requesterIp: REQUESTER,
        ...overrides,
    };
}

// ==================== base behaviour ====================

test('a domain block adds one rule and stores what it added', async () => {
    const { store, backend, filePath } = await setup();

    const result = await store.create({
        kind: 'domain',
        target: 'Ads.Example.com',
        durationMinutes: null,
        createdBy: 'admin',
        requesterIp: REQUESTER,
    });

    assert.ok(!('error' in result));
    assert.equal(result.block.target, 'ads.example.com');
    assert.equal(result.block.alias, '');
    assert.equal(result.block.lastError, null);
    assert.deepEqual(result.block.applied, ['||ads.example.com^$important']);
    assert.ok(backend.state.rules.includes('||ads.example.com^$important'));

    const stored = await readBlocks(filePath);
    assert.equal(stored.blocks.length, 1);
    assert.equal((await fs.stat(filePath)).mode & 0o777, 0o600);

    assert.deepEqual((await store.list()).map(block => block.kind), ['domain']);
});

test('a rule that already exists belongs to the user: nothing is stored', async () => {
    const { store, backend, filePath } = await setup({
        initial: { rules: ['||ads.example.com^$important'] },
    });

    const result = await store.create({
        kind: 'domain',
        target: 'ads.example.com',
        durationMinutes: null,
        createdBy: 'admin',
        requesterIp: REQUESTER,
    });

    assert.deepEqual(result, { error: 'already_blocked_elsewhere' });
    assert.deepEqual(await store.list(), []);
    await assert.rejects(() => fs.stat(filePath), { code: 'ENOENT' });
    assert.deepEqual(backend.state.rules, ['||ads.example.com^$important']);
});

test('single labels, public suffixes and duplicates are rejected', async () => {
    const { store } = await setup();

    for (const target of ['localhost', 'com', 'co.uk']) {
        const result = await store.create({
            kind: 'domain',
            target,
            durationMinutes: null,
            createdBy: 'admin',
            requesterIp: REQUESTER,
        });
        assert.deepEqual(result, { error: 'invalid_target' }, `accepted ${target}`);
    }

    const first = await store.create({
        kind: 'domain',
        target: 'ads.example.com',
        durationMinutes: null,
        createdBy: 'admin',
        requesterIp: REQUESTER,
    });
    assert.ok(!('error' in first));

    const again = await store.create({
        kind: 'domain',
        target: 'ads.example.com',
        durationMinutes: null,
        createdBy: 'admin',
        requesterIp: REQUESTER,
    });
    assert.deepEqual(again, { error: 'already_blocked' });
});

test('1: a device DNS block writes only its own address and keeps blocked_hosts', async () => {
    const { store, backend } = await setup({ initial: { blockedHosts: ['ads.example.net'] } });

    const result = await store.create(createDeviceBlock());

    assert.ok(!('error' in result));
    assert.deepEqual(result.block.applied, [ADDRESS]);
    assert.equal(result.block.label, 'Laptop');

    assert.deepEqual(backend.state.access.disallowed_clients.sort(), [
        ADDRESS,
        'foreign-client',
    ]);
    assert.deepEqual(backend.state.access.blocked_hosts, ['ads.example.net']);
    assert.deepEqual(backend.state.access.allowed_clients, []);

    for (const write of backend.state.writes) {
        assert.deepEqual(Object.keys(write).sort(), [
            'allowed_clients',
            'blocked_hosts',
            'disallowed_clients',
        ]);
        assert.deepEqual(write.blocked_hosts, ['ads.example.net']);
        assert.deepEqual(write.allowed_clients, []);
    }

    const removed = await store.remove(result.block.id);
    assert.deepEqual(removed, { removed: true });
    assert.deepEqual(backend.state.access.disallowed_clients, ['foreign-client']);
    assert.deepEqual(backend.state.access.blocked_hosts, ['ads.example.net']);
    assert.deepEqual(await store.list(), []);
});

test('2: an active allowlist refuses a device DNS block', async () => {
    const { store, backend } = await setup({
        initial: { allowedClients: ['allowed.lan'] },
    });

    const result = await store.create(createDeviceBlock());

    assert.deepEqual(result, { error: 'allowlist_mode' });
    assert.deepEqual(await store.list(), []);
    assert.deepEqual(backend.state.calls, []);
});

test('pre-existing access list and alias entries survive and are not ours', async () => {
    const { store, backend } = await setup({
        initial: {
            disallowedClients: ['foreign-client', ADDRESS],
            alias: [TV_ADDRESS],
            blockedHosts: ['keep.example'],
        },
    });

    const dns = await store.create(createDeviceBlock());
    assert.deepEqual(dns, { error: 'already_blocked_elsewhere' });

    const internet = await store.create({
        kind: 'deviceInternet',
        target: TV,
        durationMinutes: null,
        createdBy: 'admin',
        requesterIp: REQUESTER,
    });
    assert.ok(!('error' in internet));
    // 8.8.8.8 is public and never blocked; 192.168.1.60 already existed.
    assert.deepEqual(internet.block.applied, ['fd00::5']);
    assert.deepEqual(backend.state.access.disallowed_clients.sort(), [
        ADDRESS,
        'foreign-client',
    ]);
    assert.deepEqual(backend.state.access.blocked_hosts, ['keep.example']);
});

test('only entries that were absent before are applied', async () => {
    const { store, backend } = await setup({
        devices: {
            [TV]: device('TV', [TV_ADDRESS, '192.168.1.61']),
        },
        initial: { alias: [TV_ADDRESS] },
    });

    const result = await store.create({
        kind: 'deviceInternet',
        target: TV,
        durationMinutes: null,
        createdBy: 'admin',
        requesterIp: REQUESTER,
    });

    assert.ok(!('error' in result));
    assert.deepEqual(result.block.applied, ['192.168.1.61']);
    assert.deepEqual(backend.state.aliases[ALIAS].sort(), [TV_ADDRESS, '192.168.1.61']);
});

test('every protection rule refuses a device block', async () => {
    const base = emptyProtection();
    const cases = [
        { label: 'loopback', address: '127.0.0.1', protection: base, requester: REQUESTER },
        { label: 'docker subnet', address: '172.25.0.2', protection: base, requester: REQUESTER },
        {
            label: 'ignored address',
            address: ADDRESS,
            protection: { ...base, ignoredIps: [ADDRESS] },
            requester: REQUESTER,
        },
        {
            label: 'opnsense host',
            address: ADDRESS,
            protection: { ...base, opnsenseHostIps: [ADDRESS] },
            requester: REQUESTER,
        },
        {
            label: 'network device',
            address: ADDRESS,
            protection: { ...base, networkIps: [ADDRESS] },
            requester: REQUESTER,
        },
        { label: 'requester', address: ADDRESS, protection: base, requester: ADDRESS },
    ];

    for (const testCase of cases) {
        const { store, backend } = await setup({
            protection: testCase.protection,
            devices: { [DEVICE]: device('Laptop', [testCase.address]) },
        });

        const result = await store.create(createDeviceBlock(DEVICE, {
            requesterIp: testCase.requester,
        }));

        assert.deepEqual(result, { error: 'protected_device' }, testCase.label);
        assert.deepEqual(backend.state.access.disallowed_clients, ['foreign-client']);
        assert.deepEqual(await store.list(), []);
    }
});

test('11: the requester is protected through any address of the device', async () => {
    const { store, backend } = await setup({
        devices: {
            [DEVICE]: {
                label: 'Laptop',
                seen: [ADDRESS, '192.168.1.99'],
                blockable: [ADDRESS],
                taken: [],
            },
        },
    });

    const result = await store.create(
        createDeviceBlock(DEVICE, { requesterIp: '192.168.1.99' })
    );

    assert.deepEqual(result, { error: 'protected_device' });
    assert.deepEqual(backend.state.calls, []);
});

test('an unknown requester address refuses a device block', async () => {
    const { store, backend } = await setup();

    const result = await store.create(createDeviceBlock(DEVICE, { requesterIp: 'unknown' }));

    assert.deepEqual(result, { error: 'requester_unknown' });
    assert.deepEqual(backend.state.calls, []);
});

test('automation blocks need no requester but protect admin addresses', async () => {
    const { store, backend } = await setup();
    const ok = await store.create(
        createDeviceBlock(DEVICE, { requesterIp: '', automation: true, createdBy: 'automation:Rule' })
    );
    assert.ok(!('error' in ok));
    assert.deepEqual(backend.state.calls.length > 0, true);

    const admin = await setup({ adminAddresses: [ADDRESS] });
    assert.deepEqual(
        await admin.store.create(
            createDeviceBlock(DEVICE, { requesterIp: '', automation: true, createdBy: 'automation:Rule' })
        ),
        { error: 'protected_device' }
    );

    const broken = await setup({ adminAddressesError: true });
    assert.deepEqual(
        await broken.store.create(
            createDeviceBlock(DEVICE, { requesterIp: '', automation: true, createdBy: 'automation:Rule' })
        ),
        { error: 'protection_unavailable' }
    );

    // Without automation, an empty requester still refuses.
    const manual = await setup();
    assert.deepEqual(
        await manual.store.create(createDeviceBlock(DEVICE, { requesterIp: '' })),
        { error: 'requester_unknown' }
    );
});

test('a device block fails closed when the protection rules cannot be read', async () => {
    const { store, backend } = await setup({ protectionError: true });

    const result = await store.create(createDeviceBlock());

    assert.deepEqual(result, { error: 'backend_failed' });
    assert.deepEqual(backend.state.calls, []);
    assert.deepEqual(await store.list(), []);
});

test('device blocks validate kind, target, duration and configuration', async () => {
    const { store } = await setup({ alias: null });

    assert.deepEqual(
        await store.create({ kind: 'nonsense', target: DEVICE, durationMinutes: null, createdBy: 'admin', requesterIp: REQUESTER }),
        { error: 'invalid_kind' }
    );
    assert.deepEqual(
        await store.create(createDeviceBlock('mac:ffffffffffff')),
        { error: 'unknown_device' }
    );
    assert.deepEqual(
        await store.create(createDeviceBlock(DEVICE, { durationMinutes: 5 })),
        { error: 'invalid_duration' }
    );
    assert.deepEqual(
        await store.create(createDeviceBlock(DEVICE, { kind: 'deviceInternet' })),
        { error: 'not_configured' }
    );
    assert.deepEqual(
        await store.create(createDeviceBlock('')),
        { error: 'invalid_target' }
    );
});

test('a device without blockable addresses cannot be blocked', async () => {
    const { store } = await setup({
        devices: { [DEVICE]: device('Laptop', [], { seen: [ADDRESS] }) },
    });

    const result = await store.create(createDeviceBlock());
    assert.deepEqual(result, { error: 'no_addresses' });
});

test('device internet blocks only private and ULA addresses', async () => {
    const { store, backend } = await setup();

    const result = await store.create({
        kind: 'deviceInternet',
        target: TV,
        durationMinutes: null,
        createdBy: 'admin',
        requesterIp: REQUESTER,
    });

    assert.ok(!('error' in result));
    assert.equal(result.block.alias, ALIAS);
    assert.deepEqual(result.block.applied.sort(), [TV_ADDRESS, 'fd00::5']);
    assert.deepEqual(backend.state.aliases[ALIAS].sort(), [TV_ADDRESS, 'fd00::5']);

    assert.equal(isPrivateAddress('10.1.2.3'), true);
    assert.equal(isPrivateAddress('172.20.0.1'), true);
    assert.equal(isPrivateAddress('192.168.1.1'), true);
    assert.equal(isPrivateAddress('fd00::1'), true);
    assert.equal(isPrivateAddress('fe80::1'), true);
    assert.equal(isPrivateAddress('8.8.8.8'), false);
    assert.equal(isPrivateAddress('2001:db8::1'), false);

    assert.equal(
        isProtectedAddress({
            address: '192.168.0.1',
            ignoredIps: [],
            requesterIp: 'unknown',
            opnsenseHostIps: [],
            networkIps: ['192.168.0.1'],
        }),
        true
    );
});

test('an expired block is removed from the backend and the file', async () => {
    const { store, backend, advance } = await setup();

    const result = await store.create(createDeviceBlock(DEVICE, { durationMinutes: 60 }));
    assert.ok(!('error' in result));
    assert.equal(result.block.expiresAt, T0 + 60 * MINUTE);

    advance(60 * MINUTE);
    await store.reconcile();

    assert.deepEqual(backend.state.access.disallowed_clients, ['foreign-client']);
    assert.deepEqual(await store.list(), []);
});

test('domain blocks expire the same way', async () => {
    const { store, backend, advance } = await setup();

    await store.create({
        kind: 'domain',
        target: 'ads.example.com',
        durationMinutes: 60,
        createdBy: 'admin',
        requesterIp: REQUESTER,
    });
    assert.equal(backend.state.rules.length, 1);

    advance(59 * MINUTE);
    await store.reconcile();
    assert.equal(backend.state.rules.length, 1);

    advance(2 * MINUTE);
    await store.reconcile();
    assert.deepEqual(backend.state.rules, []);
    assert.deepEqual(await store.list(), []);
});

test('3: an internet block always uses the alias it was created with', async () => {
    const { store, backend, options, advance } = await setup();

    const first = await store.create({
        kind: 'deviceInternet',
        target: TV,
        durationMinutes: 60,
        createdBy: 'admin',
        requesterIp: REQUESTER,
    });
    assert.ok(!('error' in first));
    assert.equal(first.block.alias, ALIAS);

    // The admin changes (and later clears) the configured alias.
    options.alias = 'OTHER_ALIAS';
    await store.remove(first.block.id);
    assert.deepEqual(backend.state.aliases[ALIAS], [ TV_ADDRESS, 'fd00::5' ].filter(a => a === 'never'));
    assert.equal(backend.state.aliases[ALIAS].length, 0);
    assert.equal(backend.state.aliases.OTHER_ALIAS, undefined);

    const second = await store.create({
        kind: 'deviceInternet',
        target: TV,
        durationMinutes: 60,
        createdBy: 'admin',
        requesterIp: REQUESTER,
    });
    assert.ok(!('error' in second));
    assert.equal(second.block.alias, 'OTHER_ALIAS');

    options.alias = null;
    advance(61 * MINUTE);
    await store.reconcile();

    // Expiry used the stored alias, not the cleared configuration.
    assert.deepEqual(backend.state.aliases.OTHER_ALIAS, []);
    assert.deepEqual(await store.list(), []);
});

test('4: a failed create drops a block that never reached the backend', async () => {
    const { store, backend, filePath } = await setup();

    backend.state.fail.aliasAdd = true;
    const result = await store.create({
        kind: 'deviceInternet',
        target: TV,
        durationMinutes: null,
        createdBy: 'admin',
        requesterIp: REQUESTER,
    });

    assert.deepEqual(result, { error: 'backend_failed' });
    assert.deepEqual(await store.list(), []);
    assert.deepEqual((await readBlocks(filePath)).blocks, []);
    assert.deepEqual(backend.state.aliases[ALIAS], []);
});

test('4: a failed create keeps a block that did reach the backend for cleanup', async () => {
    const hooks = {
        onAddAlias: async (alias, address) => {
            // The request timed out for us but OPNsense applied it.
            backend.state.aliases[alias] = backend.state.aliases[alias] ?? [];
            if (!backend.state.aliases[alias].includes(address)) {
                backend.state.aliases[alias].push(address);
            }
        },
    };
    const backend = createBackend({}, hooks);
    const { store } = await setup({ backend });

    backend.state.fail.aliasAdd = true;
    const result = await store.create({
        kind: 'deviceInternet',
        target: TV,
        durationMinutes: null,
        createdBy: 'admin',
        requesterIp: REQUESTER,
    });

    assert.deepEqual(result, { error: 'backend_failed' });
    const [kept] = await store.list();
    assert.ok(kept);
    assert.equal(kept.lastError, 'remove_failed');
    assert.ok(backend.state.aliases[ALIAS].length > 0);

    backend.state.fail.aliasAdd = false;
    await store.reconcile();

    assert.deepEqual(await store.list(), []);
    assert.deepEqual(backend.state.aliases[ALIAS], []);
});

test('4: a pending block found after a crash is completed', async () => {
    const backend = createBackend();
    const filePath = await tempBlockFile();
    await fs.writeFile(
        filePath,
        JSON.stringify({
            version: 1,
            blocks: [
                {
                    id: 'crashed',
                    kind: 'deviceInternet',
                    target: TV,
                    label: 'TV',
                    applied: [TV_ADDRESS],
                    alias: ALIAS,
                    createdAt: T0,
                    expiresAt: null,
                    createdBy: 'admin',
                    lastError: 'pending',
                },
            ],
        })
    );

    const { store } = await setup({ backend, filePath });
    await store.reconcile();

    const [block] = await store.list();
    assert.ok(block);
    assert.equal(block.lastError, null);
    assert.deepEqual(backend.state.aliases[ALIAS].sort(), [TV_ADDRESS, 'fd00::5']);
});

test('6: a device that is really gone has its entries removed and the block dropped', async () => {
    const { store, backend, devices } = await setup();

    const created = await store.create(createDeviceBlock());
    assert.ok(!('error' in created));

    delete devices[DEVICE];
    await store.reconcile();

    assert.deepEqual(await store.list(), []);
    assert.deepEqual(backend.state.access.disallowed_clients, ['foreign-client']);
});

test('5: a domain rule removed by hand drops the block', async () => {
    const { store, backend } = await setup();

    await store.create({
        kind: 'domain',
        target: 'ads.example.com',
        durationMinutes: null,
        createdBy: 'admin',
        requesterIp: REQUESTER,
    });

    backend.state.rules = [];
    await store.reconcile();

    assert.deepEqual(await store.list(), []);
    assert.deepEqual(backend.state.rules, []);
});

test('6: a failed lookup leaves the block untouched and saves the other blocks', async () => {
    const { store, backend, advance, failing } = await setup();

    const deviceBlock = await store.create(createDeviceBlock());
    assert.ok(!('error' in deviceBlock));
    failing.add(DEVICE);

    await store.create({
        kind: 'domain',
        target: 'short.example.com',
        durationMinutes: 60,
        createdBy: 'admin',
        requesterIp: REQUESTER,
    });

    advance(61 * MINUTE);
    await store.reconcile();

    // The expiring domain block was processed and saved, the failing block was
    // neither lifted nor aborted.
    const blocks = await store.list();
    assert.deepEqual(blocks.map(block => block.kind), ['deviceDns']);
    assert.deepEqual(backend.state.access.disallowed_clients.sort(), [
        ADDRESS,
        'foreign-client',
    ]);
    assert.deepEqual(backend.state.rules, []);
});

test('7: reconcile persists a new address before it reaches the backend', async () => {
    const snapshots = [];
    const hooks = {
        onAddAlias: async (alias, address) => {
            const file = await readBlocks(filePath);
            snapshots.push({
                address,
                applied: file.blocks[0]?.applied ?? [],
                lastError: file.blocks[0]?.lastError ?? null,
            });
        },
    };
    const filePath = await tempBlockFile();
    const backend = createBackend({}, hooks);
    const { store, devices } = await setup({ backend, filePath });

    const created = await store.create({
        kind: 'deviceInternet',
        target: TV,
        durationMinutes: null,
        createdBy: 'admin',
        requesterIp: REQUESTER,
    });
    assert.ok(!('error' in created));

    devices[TV] = device('TV', [TV_ADDRESS, 'fd00::5', '192.168.1.61']);
    snapshots.length = 0;
    await store.reconcile();

    assert.equal(snapshots.length, 1);
    assert.equal(snapshots[0].address, '192.168.1.61');
    assert.ok(snapshots[0].applied.includes('192.168.1.61'));
    assert.equal(snapshots[0].lastError, 'pending');

    const [block] = await store.list();
    assert.equal(block.lastError, null);
    assert.ok(block.applied.includes('192.168.1.61'));
});

test('7: a failed address change stays pending and is retried', async () => {
    const backend = createBackend();
    const { store, devices } = await setup({ backend });

    const created = await store.create({
        kind: 'deviceInternet',
        target: TV,
        durationMinutes: null,
        createdBy: 'admin',
        requesterIp: REQUESTER,
    });
    assert.ok(!('error' in created));

    devices[TV] = device('TV', [TV_ADDRESS, 'fd00::5', '192.168.1.61']);
    backend.state.fail.aliasAdd = true;
    await store.reconcile();

    const [failed] = await store.list();
    assert.equal(failed.lastError, 'apply_failed');
    assert.ok(failed.applied.includes('192.168.1.61'));
    assert.ok(!backend.state.aliases[ALIAS].includes('192.168.1.61'));

    backend.state.fail.aliasAdd = false;
    await store.reconcile();

    const [block] = await store.list();
    assert.equal(block.lastError, null);
    assert.ok(backend.state.aliases[ALIAS].includes('192.168.1.61'));
});

test('8: a corrupt or unknown block file is an error, a missing one is empty', async () => {
    const corrupt = await tempBlockFile();
    await fs.writeFile(corrupt, '{not json');
    const corruptStore = await setup({ filePath: corrupt });
    await assert.rejects(
        () => corruptStore.store.list(),
        error => error.name === 'BlockFileError'
    );

    const unknown = await tempBlockFile();
    await fs.writeFile(unknown, JSON.stringify({ version: 2, blocks: [] }));
    const unknownStore = await setup({ filePath: unknown });
    await assert.rejects(
        () => unknownStore.store.list(),
        error => error.name === 'BlockFileError'
    );

    const missing = await setup();
    assert.deepEqual(await missing.store.list(), []);
});

test('9: OPNsense host resolution fails closed', async () => {
    assert.deepEqual(await opnsenseHostIps(null), []);
    assert.deepEqual(await opnsenseHostIps({ url: 'https://192.168.1.1' }), ['192.168.1.1']);
    assert.deepEqual(
        await opnsenseHostIps({ url: 'https://[fd00::1]:8443' }),
        ['fd00::1']
    );

    const resolved = await opnsenseHostIps({ url: 'https://fw.example.com' }, async () => [
        '10.0.0.1',
    ]);
    assert.deepEqual(resolved, ['10.0.0.1']);

    await assert.rejects(() =>
        opnsenseHostIps({ url: 'https://fw.example.com' }, async () => {
            throw new Error('dns down');
        })
    );
    await assert.rejects(() => opnsenseHostIps({ url: 'not a url' }));
});

test('10: an applied address claimed by another record is removed, the block stays', async () => {
    const { store, backend, devices } = await setup();

    const created = await store.create(createDeviceBlock());
    assert.ok(!('error' in created));

    devices[DEVICE] = device('Laptop', [], { taken: [ADDRESS] });
    await store.reconcile();

    assert.deepEqual(backend.state.access.disallowed_clients, ['foreign-client']);
    const [block] = await store.list();
    assert.ok(block);
    assert.deepEqual(block.applied, []);
    assert.equal(block.lastError, null);

    // An empty applied list is a valid state and is not "externally removed".
    await store.reconcile();
    assert.equal((await store.list()).length, 1);
    assert.deepEqual(backend.state.access.disallowed_clients, ['foreign-client']);
});

test('10: an address that is merely unseen stays blocked', async () => {
    const { store, backend, devices } = await setup();

    const created = await store.create(createDeviceBlock());
    assert.ok(!('error' in created));

    devices[DEVICE] = device('Laptop', [], { seen: [], blockable: [], taken: [] });
    await store.reconcile();

    assert.ok(backend.state.access.disallowed_clients.includes(ADDRESS));
    const [block] = await store.list();
    assert.deepEqual(block.applied, [ADDRESS]);
    assert.equal(block.lastError, null);
});

test('a new address that is now protected is not added', async () => {
    const protection = { ignoredIps: [], opnsenseHostIps: [], networkIps: ['172.25.0.9'] };
    const { store, backend, devices } = await setup({ protection });

    await store.create(createDeviceBlock());

    devices[DEVICE] = device('Laptop', ['192.168.1.61', '172.25.0.9']);
    await store.reconcile();

    // The protected address is not added, the still-owned old one stays.
    assert.deepEqual(backend.state.access.disallowed_clients.sort(), [
        ADDRESS,
        '192.168.1.61',
        'foreign-client',
    ]);
});

test('an entry removed by hand counts as removed and is never re-added', async () => {
    const { store, backend } = await setup();

    const result = await store.create(createDeviceBlock());
    assert.ok(!('error' in result));

    backend.state.access.disallowed_clients = ['foreign-client'];
    await store.reconcile();

    assert.deepEqual(await store.list(), []);
    assert.deepEqual(backend.state.access.disallowed_clients, ['foreign-client']);

    await store.reconcile();
    assert.ok(!backend.state.access.disallowed_clients.includes(ADDRESS));
});

test('a block follows a device whose IP record merged into its MAC record', async () => {
    const { store, backend, devices } = await setup();
    devices[`ip:${ADDRESS}`] = device('unknown', [ADDRESS]);

    const result = await store.create(createDeviceBlock(`ip:${ADDRESS}`));
    assert.ok(!('error' in result));
    assert.equal(result.block.target, `ip:${ADDRESS}`);

    delete devices[`ip:${ADDRESS}`];
    devices[DEVICE] = { ...device('Laptop', [ADDRESS]), key: DEVICE };
    devices[`ip:${ADDRESS}`] = devices[DEVICE];

    await store.reconcile();

    const [block] = await store.list();
    assert.equal(block.target, DEVICE);
    assert.deepEqual(block.applied, [ADDRESS]);
    assert.deepEqual(backend.state.access.disallowed_clients.sort(), [
        ADDRESS,
        'foreign-client',
    ]);
});

test('a failing removal keeps the block and is retried', async () => {
    const backend = createBackend();
    const { store } = await setup({ backend });

    const result = await store.create({
        kind: 'deviceInternet',
        target: TV,
        durationMinutes: null,
        createdBy: 'admin',
        requesterIp: REQUESTER,
    });
    assert.ok(!('error' in result));

    backend.state.fail.aliasRemove = true;
    assert.deepEqual(await store.remove(result.block.id), { error: 'backend_failed' });
    const [kept] = await store.list();
    assert.equal(kept.lastError, 'remove_failed');
    assert.ok(backend.state.aliases[ALIAS].includes(TV_ADDRESS));

    backend.state.fail.aliasRemove = false;
    await store.reconcile();

    assert.deepEqual(await store.list(), []);
    assert.deepEqual(backend.state.aliases[ALIAS], []);
});

test('an unknown block id is reported, a known one is removed', async () => {
    const { store } = await setup();

    assert.deepEqual(await store.remove('nope'), { error: 'unknown_block' });
    assert.deepEqual(await store.remove(''), { error: 'unknown_block' });
});

test('concurrent operations do not lose a block', async () => {
    const { store, backend } = await setup();

    const [first, second] = await Promise.all([
        store.create({
            kind: 'domain',
            target: 'first.example.com',
            durationMinutes: null,
            createdBy: 'admin',
            requesterIp: REQUESTER,
        }),
        store.create({
            kind: 'domain',
            target: 'second.example.com',
            durationMinutes: null,
            createdBy: 'admin',
            requesterIp: REQUESTER,
        }),
    ]);

    assert.ok(!('error' in first));
    assert.ok(!('error' in second));
    assert.equal((await store.list()).length, 2);
    assert.deepEqual(backend.state.rules.sort(), [
        '||first.example.com^$important',
        '||second.example.com^$important',
    ]);
});

test('capabilities follow the configured alias', async () => {
    const off = await setup({ alias: null });
    assert.equal(await off.store.isInternetEnabled(), false);

    const on = await setup();
    assert.equal(await on.store.isInternetEnabled(), true);
});

// ==================== 16: nothing happens automatically ====================

test('16: inventory changes and an empty block file never call a mutating backend', async () => {
    const backend = createBackend();
    const { store } = await setup({ backend, filePath: await tempBlockFile() });

    let inventory = createEmptyDeviceInventory();
    inventory = applyObservations({
        inventory,
        observations: [
            {
                key: DEVICE,
                ip: ADDRESS,
                name: 'laptop',
                vendor: 'Acme',
                source: 'arp',
                seenAt: T0,
            },
        ],
        now: T0,
    });
    const rejected = updateDevice(inventory, DEVICE, { approval: 'rejected' });
    assert.ok(!('error' in rejected));

    await store.reconcile();

    assert.deepEqual(backend.state.calls, []);
    assert.deepEqual(await store.list(), []);
});

test('16: createBlock is only imported by the blocks route', async () => {
    const roots = ['app', 'lib'].map(root => path.resolve(process.cwd(), root));
    const importPattern = /import\s+[\s\S]*?from\s+['"][^'"]+['"]/g;

    async function listFiles(directory) {
        const entries = await fs.readdir(directory, {
            recursive: true,
            withFileTypes: true,
        });
        return entries
            .filter(entry => entry.isFile() && /\.(ts|tsx|mts)$/.test(entry.name))
            .map(entry => path.join(entry.parentPath ?? entry.path, entry.name));
    }

    const importers = [];
    for (const root of roots) {
        for (const file of await listFiles(root)) {
            const text = await fs.readFile(file, 'utf-8');
            const statements = text.match(importPattern) ?? [];
            if (statements.some(statement => /\bcreateBlock\b/.test(statement))) {
                importers.push(path.relative(process.cwd(), file).split(path.sep).join('/'));
            }
        }
    }

    assert.deepEqual(importers.sort(), ['app/api/blocks/route.ts']);
});
