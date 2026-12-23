import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';

import {
    createHoneypotManager,
    normalizeHoneypotAddress,
    parseDefaultGateway,
} from '../lib/sensors-honeypot.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');

function baseDeps(overrides = {}) {
    return {
        now: () => T0,
        readDefaultGateway: async () => null,
        ownAddresses: () => [],
        isPortCheckRunning: () => false,
        portCheckFinishedAt: () => null,
        ports: { ftp: 0 },
        maxOpenSockets: 50,
        ...overrides,
    };
}

function connect(port, payload = null) {
    return new Promise(resolve => {
        const socket = net.connect({ host: '127.0.0.1', port });
        const chunks = [];
        socket.on('data', chunk => chunks.push(chunk));
        socket.on('connect', () => {
            if (payload) socket.write(payload);
            resolve({ socket, chunks });
        });
        socket.on('error', error => resolve({ socket, chunks, error }));
    });
}

function closed(socket) {
    return new Promise(resolve => {
        if (socket.destroyed) return resolve();
        socket.on('close', resolve);
        socket.on('error', resolve);
        setTimeout(resolve, 2500);
    });
}

async function flushEntries(manager, now = T0) {
    return manager.flush(now, true);
}

test('normalizes mapped IPv6 and parses the default gateway', () => {
    assert.equal(normalizeHoneypotAddress('::ffff:192.168.1.20'), '192.168.1.20');
    assert.equal(normalizeHoneypotAddress('[::ffff:10.0.0.5]'), '10.0.0.5');
    assert.equal(normalizeHoneypotAddress('fe80::1%eth0'), 'fe80::1');

    const route = [
        'Iface\tDestination\tGateway \tFlags\tRefCnt\tUse\tMetric\tMask\tMTU\tWindow\tIRTT',
        'eth0\t00000000\t0101A8C0\t0003\t0\t0\t0\t00000000\t0\t0\t0',
        'eth0\t0001A8C0\t00000000\t0001\t0\t0\t0\t00FFFFFF\t0\t0\t0',
    ].join('\n');
    assert.equal(parseDefaultGateway(route), '192.168.1.1');
    assert.equal(parseDefaultGateway('eth0\t00000000\t00000000\t0003\t0\t0\t0\t00000000\t0\t0\t0'), null);
});

test('a honeypot listener sends no bytes and stores no received data', async () => {
    const manager = createHoneypotManager(baseDeps());
    await manager.apply({ enabled: true, services: ['ftp'], ignoredSources: [] });

    const port = manager.portOf('ftp');
    assert.ok(port > 0);
    assert.equal(manager.getStatuses().ftp.listening, true);

    const { socket, chunks } = await connect(port, 'USER root\r\nPASS secret\r\n');
    // The dashboard never answers and destroys the socket after at most 2 s.
    await closed(socket);
    assert.equal(chunks.length, 0);

    const entries = await flushEntries(manager);
    assert.equal(entries.length, 1);
    assert.equal(entries[0].service, 'ftp');
    assert.equal(entries[0].source, '127.0.0.1');
    assert.equal(entries[0].count, 1);
    assert.deepEqual(
        entries[0].masked,
        false
    );
    const serialized = JSON.stringify(entries);
    assert.ok(!serialized.includes('USER'));
    assert.ok(!serialized.includes('PASS'));
    assert.ok(!serialized.includes('secret'));
    assert.deepEqual(Object.keys(entries[0]).sort(), [
        'count',
        'firstSeen',
        'lastSeen',
        'masked',
        'service',
        'source',
    ]);

    await manager.stop();
    assert.equal(manager.getStatuses().ftp.listening, false);
});

test('own addresses and configured ignored sources are never counted', async () => {
    const own = createHoneypotManager(baseDeps({ ownAddresses: () => ['127.0.0.1'] }));
    await own.apply({ enabled: true, services: ['ftp'], ignoredSources: [] });
    const first = await connect(own.portOf('ftp'));
    await closed(first.socket);
    assert.deepEqual(await flushEntries(own), []);
    await own.stop();

    const ignored = createHoneypotManager(baseDeps());
    await ignored.apply({ enabled: true, services: ['ftp'], ignoredSources: ['127.0.0.1'] });
    const second = await connect(ignored.portOf('ftp'));
    await closed(second.socket);
    assert.deepEqual(await flushEntries(ignored), []);
    await ignored.stop();
});

test('hits from the gateway are ignored during and shortly after a port check', async () => {
    let running = true;
    let finishedAt = null;
    const manager = createHoneypotManager(
        baseDeps({
            readDefaultGateway: async () => '127.0.0.1',
            isPortCheckRunning: () => running,
            portCheckFinishedAt: () => finishedAt,
        })
    );
    await manager.apply({ enabled: true, services: ['ftp'], ignoredSources: [] });

    const during = await connect(manager.portOf('ftp'));
    await closed(during.socket);
    assert.deepEqual(await flushEntries(manager), []);

    running = false;
    finishedAt = T0 - 5_000;
    const after = await connect(manager.portOf('ftp'));
    await closed(after.socket);
    assert.deepEqual(await flushEntries(manager), []);

    finishedAt = null;
    const later = await connect(manager.portOf('ftp'));
    await closed(later.socket);
    const entries = await flushEntries(manager);
    assert.equal(entries.length, 1);
    assert.equal(entries[0].masked, true);

    await manager.stop();
});

test('the first hit of a source is written at once, repeats once per minute', async () => {
    let now = T0;
    const manager = createHoneypotManager(baseDeps({ now: () => now }));
    await manager.apply({ enabled: true, services: ['ftp'], ignoredSources: [] });

    const first = await connect(manager.portOf('ftp'));
    await closed(first.socket);
    const flushed = manager.flush(now);
    assert.equal(flushed[0].count, 1);

    now = T0 + 1_000;
    const second = await connect(manager.portOf('ftp'));
    await closed(second.socket);
    assert.deepEqual(manager.flush(now), []);

    now = T0 + 61_000;
    const third = await connect(manager.portOf('ftp'));
    await closed(third.socket);
    const later = manager.flush(now);
    assert.equal(later[0].count, 2);

    await manager.stop();
});

test('more than 50 open sockets are destroyed but still counted', async () => {
    const manager = createHoneypotManager(baseDeps({ maxOpenSockets: 0 }));
    await manager.apply({ enabled: true, services: ['ftp'], ignoredSources: [] });

    const one = await connect(manager.portOf('ftp'));
    const two = await connect(manager.portOf('ftp'));
    await new Promise(resolve => setTimeout(resolve, 100));
    await closed(one.socket);
    await closed(two.socket);

    const entries = await flushEntries(manager);
    assert.equal(entries.length, 1);
    assert.equal(entries[0].count, 2);
    assert.equal(manager.openSocketCount(), 0);

    await manager.stop();
});

test('a flushed honeypot batch can be put back after a failed write', async () => {
    const manager = createHoneypotManager(baseDeps());
    await manager.apply({ enabled: true, services: ['ftp'], ignoredSources: [] });

    const { socket } = await connect(manager.portOf('ftp'));
    await closed(socket);
    const flushed = await flushEntries(manager);
    assert.equal(flushed[0].count, 1);

    assert.deepEqual(await flushEntries(manager), []);
    manager.restoreEntries(flushed);
    const retried = await flushEntries(manager);
    assert.equal(retried.length, 1);
    assert.equal(retried[0].count, 1);
    assert.equal(retried[0].service, 'ftp');

    await manager.stop();
});

test('an occupied port is reported per service and never crashes', async () => {
    const first = createHoneypotManager(baseDeps());
    await first.apply({ enabled: true, services: ['ftp'], ignoredSources: [] });
    const port = first.portOf('ftp');

    const second = createHoneypotManager(baseDeps({ ports: { ftp: port } }));
    await second.apply({ enabled: true, services: ['ftp'], ignoredSources: [] });
    assert.equal(second.getStatuses().ftp.listening, false);
    assert.equal(second.getStatuses().ftp.lastError, 'address_in_use');

    await first.stop();
    await second.stop();
});

test('disabling the config stops the listener, re-enabling starts one set again', async () => {
    const manager = createHoneypotManager(baseDeps());
    await manager.apply({ enabled: true, services: ['ftp'], ignoredSources: [] });
    const firstPort = manager.portOf('ftp');
    assert.ok(firstPort > 0);

    await manager.apply({ enabled: false, services: ['ftp'], ignoredSources: [] });
    assert.equal(manager.getStatuses().ftp.listening, false);

    await manager.apply({ enabled: true, services: ['ftp'], ignoredSources: [] });
    assert.equal(manager.getStatuses().ftp.listening, true);
    assert.ok(manager.portOf('ftp') > 0);

    // Applying the same config twice must not create a second listener.
    await manager.apply({ enabled: true, services: ['ftp'], ignoredSources: [] });
    assert.equal(manager.getStatuses().ftp.listening, true);

    await manager.stop();
});
