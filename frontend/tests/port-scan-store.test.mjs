import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { createPortScanMemory } from '../lib/port-scan.ts';
import {
    PortScanStateError,
    loadPortScanState,
    restorePortScanState,
    runPortScanStep,
    updatePortScanState,
} from '../lib/port-scan-store.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');
const MINUTE = 60 * 1000;

async function tempDir() {
    return fs.mkdtemp(path.join(os.tmpdir(), 'port-scan-store-'));
}

function row(port) {
    return {
        action: 'block',
        dir: 'in',
        protoname: 'tcp',
        tcpflags: 'S',
        src: '45.33.22.11',
        dst: '192.168.1.1',
        dstport: String(port),
    };
}

function scanRows(count = 10) {
    return Array.from({ length: count }, (_, i) => row(1000 + i));
}

test('a missing state file is the defaults', async () => {
    const dir = await tempDir();
    const state = await loadPortScanState(path.join(dir, 'missing.json'));
    assert.equal(state.version, 1);
    assert.deepEqual(state.config, { enabled: true, minPorts: 10, windowMinutes: 10, exceptions: [] });
    assert.deepEqual(state.entries, []);
});

test('a corrupt state file is an error and stays byte-identical', async () => {
    const dir = await tempDir();
    const file = path.join(dir, 'port-scans.json');
    const raw = '{"version":1,"broken":';
    await fs.writeFile(file, raw, 'utf-8');
    await assert.rejects(() => loadPortScanState(file), PortScanStateError);
    await assert.rejects(
        () => updatePortScanState(state => state, file),
        PortScanStateError
    );
    assert.equal(await fs.readFile(file, 'utf-8'), raw);

    const wrongVersion = JSON.stringify({ version: 2, config: {}, entries: [] });
    await fs.writeFile(file, wrongVersion, 'utf-8');
    await assert.rejects(() => loadPortScanState(file), PortScanStateError);
    assert.equal(await fs.readFile(file, 'utf-8'), wrongVersion);
    assert.equal(restorePortScanState(null), null);
});

test('a saved state round-trips with mode 0600', async () => {
    const dir = await tempDir();
    const file = path.join(dir, 'port-scans.json');
    await updatePortScanState(state => ({ ...state, config: { ...state.config, minPorts: 7 } }), file);
    assert.equal((await fs.stat(file)).mode & 0o777, 0o600);
    const loaded = await loadPortScanState(file);
    assert.equal(loaded.config.minPorts, 7);
    assert.deepEqual(loaded.entries, []);
});

test('disabled does nothing and clears the memory', async () => {
    const dir = await tempDir();
    const file = path.join(dir, 'port-scans.json');
    await updatePortScanState(state => ({ ...state, config: { ...state.config, enabled: false } }), file);
    const before = await fs.readFile(file, 'utf-8');
    const memory = createPortScanMemory();
    await runPortScanStep({
        rows: scanRows(),
        now: T0,
        ignoredIps: [],
        getAdminAddresses: async () => [],
        filePath: file,
        memory,
    });
    assert.equal(memory.sources.size, 0);
    assert.equal(memory.lastBatchAt, null);
    assert.equal(await fs.readFile(file, 'utf-8'), before);
});

test('no detections means no write', async () => {
    const dir = await tempDir();
    const file = path.join(dir, 'port-scans.json');
    const memory = createPortScanMemory();
    await runPortScanStep({
        rows: [],
        now: T0,
        ignoredIps: [],
        getAdminAddresses: async () => [],
        filePath: file,
        memory,
    });
    await runPortScanStep({
        rows: scanRows(3),
        now: T0 + 1000,
        ignoredIps: [],
        getAdminAddresses: async () => [],
        filePath: file,
        memory,
    });
    await assert.rejects(() => fs.stat(file), /ENOENT/);
});

test('a scan becomes a wouldBlock entry', async () => {
    const dir = await tempDir();
    const file = path.join(dir, 'port-scans.json');
    const memory = createPortScanMemory();
    await runPortScanStep({
        rows: [],
        now: T0,
        ignoredIps: [],
        getAdminAddresses: async () => [],
        filePath: file,
        memory,
    });
    await runPortScanStep({
        rows: scanRows(),
        now: T0 + 1000,
        ignoredIps: [],
        getAdminAddresses: async () => [],
        filePath: file,
        memory,
    });
    const state = await loadPortScanState(file);
    assert.equal(state.entries.length, 1);
    assert.equal(state.entries[0].ip, '45.33.22.11');
    assert.equal(state.entries[0].status, 'wouldBlock');
    assert.equal(state.entries[0].portCount, 10);
    assert.equal(state.entries[0].until, T0 + 1000 + 24 * 60 * MINUTE);
});

test('an admin lookup failure fails closed as protected', async () => {
    const dir = await tempDir();
    const file = path.join(dir, 'port-scans.json');
    const memory = createPortScanMemory();
    await runPortScanStep({
        rows: [],
        now: T0,
        ignoredIps: [],
        getAdminAddresses: async () => [],
        filePath: file,
        memory,
    });
    await runPortScanStep({
        rows: scanRows(),
        now: T0 + 1000,
        ignoredIps: [],
        getAdminAddresses: async () => {
            throw new Error('audit log unavailable');
        },
        filePath: file,
        memory,
    });
    const state = await loadPortScanState(file);
    assert.equal(state.entries[0].status, 'protected');
    assert.equal(state.entries[0].reason, 'admins_unavailable');
});

test('ignored sources are protected', async () => {
    const dir = await tempDir();
    const file = path.join(dir, 'port-scans.json');
    const memory = createPortScanMemory();
    await runPortScanStep({
        rows: [],
        now: T0,
        ignoredIps: ['45.33.22.11'],
        getAdminAddresses: async () => [],
        filePath: file,
        memory,
    });
    await runPortScanStep({
        rows: scanRows(),
        now: T0 + 1000,
        ignoredIps: ['45.33.22.11'],
        getAdminAddresses: async () => [],
        filePath: file,
        memory,
    });
    const state = await loadPortScanState(file);
    assert.equal(state.entries[0].reason, 'ignored');
});
