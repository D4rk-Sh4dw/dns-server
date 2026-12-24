import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { normalizeDomain } from '../lib/dns-diagnosis.ts';
import { registrableDomain } from '../lib/security-hosts.ts';
import {
    createResponseActions,
    extractRemoteIp,
    isOwnPublicAddress,
    isPublicRemoteAddress,
    upstreamAddressesFromDnsInfo,
    upstreamAddressesFromTechnitiumSettings,
} from '../lib/response-actions.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');
const MINUTE = 60 * 1000;
const ATTACKER_ALIAS = 'DASHBOARD_ATTACKER';
const PUBLIC = '8.8.8.8';
const REQUESTER = '192.168.1.10';

function createBackend(initial = {}) {
    const state = {
        aliases: { [ATTACKER_ALIAS]: [...(initial.alias ?? [])] },
        calls: [],
        failAliasAdd: false,
        failAliasRemove: false,
    };
    return {
        state,
        getCustomRules: async () => [],
        addCustomRule: async () => {},
        removeCustomRule: async () => {},
        getAccessList: async () => ({
            allowed_clients: [],
            disallowed_clients: [],
            blocked_hosts: [],
        }),
        setAccessList: async () => {},
        listAliasAddresses: async alias => [...(state.aliases[alias] ?? [])],
        addAliasAddress: async (alias, address) => {
            state.calls.push(['addAliasAddress', alias, address]);
            if (state.failAliasAdd) throw new Error('backend down');
            state.aliases[alias] = state.aliases[alias] ?? [];
            if (!state.aliases[alias].includes(address)) state.aliases[alias].push(address);
        },
        removeAliasAddress: async (alias, address) => {
            state.calls.push(['removeAliasAddress', alias, address]);
            if (state.failAliasRemove) throw new Error('backend down');
            state.aliases[alias] = (state.aliases[alias] ?? []).filter(
                candidate => candidate !== address
            );
        },
    };
}

async function setup(options = {}) {
    const backend = options.backend ?? createBackend(options.initial);
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'remote-blocks-'));
    const filePath = path.join(dir, 'device-blocks.json');
    let now = options.now ?? T0;
    let counter = 0;
    const store = createResponseActions({
        filePath,
        backend,
        now: () => now,
        createId: () => `block-${++counter}`,
        normalizeDomain,
        registrableDomain,
        lookupDevice: () => null,
        getProtection: () => options.protection ?? { ignoredIps: [], opnsenseHostIps: [], networkIps: [] },
        getAlias: () => 'DASHBOARD_BLOCKED',
        getAttackerAlias: () => (options.attackerAlias === undefined ? ATTACKER_ALIAS : options.attackerAlias),
        getUpstreamAddresses: () => {
            if (options.upstreamError) throw new Error('adguard down');
            return options.upstream ?? [];
        },
        ...(options.ownAddresses !== undefined || options.ownError
            ? {
                  getOwnPublicAddresses: () => {
                      if (options.ownError) throw new Error('lookup down');
                      return options.ownAddresses;
                  },
              }
            : {}),
        log: () => undefined,
    });
    return { store, backend, filePath, advance: ms => (now += ms) };
}

function remoteBlock(target = PUBLIC, overrides = {}) {
    return {
        kind: 'remoteIp',
        target,
        durationMinutes: 60,
        createdBy: 'admin',
        requesterIp: REQUESTER,
        ...overrides,
    };
}

test('isPublicRemoteAddress accepts global unicast only', () => {
    assert.equal(isPublicRemoteAddress('8.8.8.8'), true);
    assert.equal(isPublicRemoteAddress('2606:4700:4700::1111'), true);
    for (const refused of [
        '10.0.0.1',
        '192.168.1.5',
        '172.16.0.1',
        '100.64.0.1',
        '127.0.0.1',
        '169.254.0.1',
        '0.0.0.0',
        '224.0.0.1',
        '240.0.0.1',
        '203.0.113.5',
        '192.0.2.1',
        '198.51.100.1',
        '198.18.0.1',
        '::1',
        '::',
        'fe80::1',
        'fd00::1',
        'ff02::1',
        '2001:db8::1',
        '::ffff:192.168.1.5',
        '::ffff:8.8.8.8',
        '::ffff:c0a8:0105',
        'not-an-ip',
        '',
        null,
    ]) {
        assert.equal(isPublicRemoteAddress(refused), false, refused);
    }
});

test('extractRemoteIp takes the address only from ids incident details', () => {
    assert.equal(
        extractRemoteIp({ type: 'ids', details: { remote: '8.8.8.8' } }),
        '8.8.8.8'
    );
    assert.equal(extractRemoteIp({ type: 'dns', details: { remote: '8.8.8.8' } }), null);
    assert.equal(extractRemoteIp({ type: 'ids', details: {} }), null);
    assert.equal(extractRemoteIp({ type: 'ids', details: { remote: 42 } }), null);
});

test('upstreamAddressesFromDnsInfo keeps plain IPs only', () => {
    assert.deepEqual(
        upstreamAddressesFromDnsInfo({
            upstream_dns: ['[/example.com/]8.8.8.8', '1.1.1.1:53', 'https://dns.example/dns-query'],
            bootstrap_dns: ['[2606:4700:4700::1111]', 'dns.example'],
        }),
        ['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111']
    );
    assert.deepEqual(upstreamAddressesFromDnsInfo(null), []);
});

test('upstreamAddressesFromDnsInfo takes literal IPs from URLs and fallback_dns', () => {
    assert.deepEqual(
        upstreamAddressesFromDnsInfo({
            upstream_dns: [
                'https://192.0.2.1/dns-query',
                'tls://[2001:db8::1]:853',
                'h3://192.0.2.2:443',
                'quic://192.0.2.3:853',
                'tcp://192.0.2.4:53',
                'udp://[2001:db8::2]:53',
                'sdns://AgA...',
                'https://dns.example/dns-query',
                '[/example.com/]https://192.0.2.5/dns-query',
            ],
            fallback_dns: ['198.51.100.9:53', '[/fallback.example/]203.0.113.7'],
        }),
        [
            '192.0.2.1',
            '2001:db8::1',
            '192.0.2.2',
            '192.0.2.3',
            '192.0.2.4',
            '2001:db8::2',
            '192.0.2.5',
            '198.51.100.9',
            '203.0.113.7',
        ]
    );
});

test('upstreamAddressesFromTechnitiumSettings reads forwarders and conditional ones', () => {
    assert.deepEqual(
        upstreamAddressesFromTechnitiumSettings({
            forwarders: ['1.1.1.1:53', 'https://192.0.2.1/dns-query', 'dns.example'],
            conditionalForwarders: [
                { domain: 'example.com', ipAddresses: ['8.8.8.8:53'] },
                { domain: 'other.example', addresses: ['[2001:db8::9]'] },
                '203.0.113.3',
            ],
        }),
        ['1.1.1.1', '192.0.2.1', '8.8.8.8', '2001:db8::9', '203.0.113.3']
    );
    assert.deepEqual(upstreamAddressesFromTechnitiumSettings(null), []);
});

test('isOwnPublicAddress matches exact IPv4 and the whole own IPv6 /56', () => {
    assert.equal(isOwnPublicAddress('8.8.8.8', ['8.8.8.8']), true);
    assert.equal(isOwnPublicAddress('8.8.4.4', ['8.8.8.8']), false);
    // Same /56 (first 56 bits) as 2001:db8:85a3::, different host bits.
    assert.equal(isOwnPublicAddress('2001:db8:85a3:00ff::5', ['2001:db8:85a3::1']), true);
    // Outside the /56 (fourth group top byte differs).
    assert.equal(isOwnPublicAddress('2001:db8:85a3:1ff::5', ['2001:db8:85a3::1']), false);
    assert.equal(isOwnPublicAddress('2001:db8:85a4::1', ['2001:db8:85a3::1']), false);
    assert.equal(isOwnPublicAddress('not-an-ip', ['8.8.8.8']), false);
});

test('a remoteIp block writes the address to the attacker alias only', async () => {
    const { store, backend, filePath } = await setup();

    const result = await store.create(remoteBlock());

    assert.ok(!('error' in result));
    assert.equal(result.block.kind, 'remoteIp');
    assert.equal(result.block.alias, ATTACKER_ALIAS);
    assert.deepEqual(result.block.applied, [PUBLIC]);
    assert.deepEqual(backend.state.aliases[ATTACKER_ALIAS], [PUBLIC]);
    assert.deepEqual(backend.state.calls, [['addAliasAddress', ATTACKER_ALIAS, PUBLIC]]);
    assert.equal((await fs.stat(filePath)).mode & 0o777, 0o600);
});

test('remoteIp refuses private, mapped, documentation and reserved addresses', async () => {
    const { store } = await setup();
    for (const target of ['192.168.1.5', '10.0.0.9', '::ffff:192.168.1.5', '203.0.113.5', 'fd00::1']) {
        assert.deepEqual(await store.create(remoteBlock(target)), { error: 'invalid_target' }, target);
    }
});

test('remoteIp refuses protected addresses and upstream DNS servers', async () => {
    const protectedSetup = await setup({
        protection: { ignoredIps: ['8.8.8.8'], opnsenseHostIps: [], networkIps: [] },
    });
    assert.deepEqual(await protectedSetup.store.create(remoteBlock()), {
        error: 'protected_device',
    });

    const upstreamSetup = await setup({ upstream: ['8.8.8.8', '1.1.1.1'] });
    assert.deepEqual(await upstreamSetup.store.create(remoteBlock()), {
        error: 'protected_device',
    });

    const failing = await setup({ upstreamError: true });
    assert.deepEqual(await failing.store.create(remoteBlock()), {
        error: 'protection_unavailable',
    });
});

test('remoteIp refuses no expiry and a missing attacker alias', async () => {
    const { store } = await setup();
    assert.deepEqual(await store.create(remoteBlock(PUBLIC, { durationMinutes: null })), {
        error: 'invalid_duration',
    });

    const noAlias = await setup({ attackerAlias: null });
    assert.deepEqual(await noAlias.store.create(remoteBlock()), { error: 'not_configured' });
});

test('the own public address is protected, including the IPv6 /56', async () => {
    const ownV4 = await setup({ ownAddresses: ['8.8.8.8', '2606:4700:4700::1111'] });
    assert.deepEqual(await ownV4.store.create(remoteBlock('8.8.8.8')), {
        error: 'protected_device',
    });

    const ownV6 = await setup({ ownAddresses: ['2606:4700:4700::1111'] });
    assert.deepEqual(await ownV6.store.create(remoteBlock('2606:4700:4700:00ff::5')), {
        error: 'protected_device',
    });
    assert.ok(!('error' in (await ownV6.store.create(remoteBlock('2606:4700:4701::1')))));
});

test('undetermined own addresses fail closed', async () => {
    const empty = await setup({ ownAddresses: [] });
    assert.deepEqual(await empty.store.create(remoteBlock()), {
        error: 'protection_unavailable',
    });
    const failing = await setup({ ownError: true });
    assert.deepEqual(await failing.store.create(remoteBlock()), {
        error: 'protection_unavailable',
    });
});

test('an already present address belongs to the user and is not stored', async () => {
    const { store } = await setup({ initial: { alias: [PUBLIC] } });
    assert.deepEqual(await store.create(remoteBlock()), {
        error: 'already_blocked_elsewhere',
    });
});

test('expiry removes only the applied address and keeps the other entries', async () => {
    const { store, backend, advance } = await setup({
        initial: { alias: ['1.1.1.1'] },
    });
    const result = await store.create(remoteBlock());
    assert.ok(!('error' in result));

    advance(61 * MINUTE);
    await store.reconcile();

    assert.deepEqual(await store.list(), []);
    assert.deepEqual(backend.state.aliases[ATTACKER_ALIAS], ['1.1.1.1']);
    assert.deepEqual(backend.state.calls.filter(call => call[0] === 'removeAliasAddress'), [
        ['removeAliasAddress', ATTACKER_ALIAS, PUBLIC],
    ]);
});

test('a manually removed remote address is never re-added', async () => {
    const { store, backend } = await setup();
    await store.create(remoteBlock());
    backend.state.aliases[ATTACKER_ALIAS] = [];
    const callsBefore = backend.state.calls.length;

    await store.reconcile();

    assert.deepEqual(await store.list(), []);
    assert.equal(backend.state.calls.length, callsBefore);
});
