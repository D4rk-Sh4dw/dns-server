import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
    SensorsStateError,
    loadSensorsState,
    restoreSensorsState,
    updateSensorsState,
} from '../lib/sensors-state.ts';
import { createEmptySensorsState } from '../lib/sensors-types.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');

async function tempDir() {
    return fs.mkdtemp(path.join(os.tmpdir(), 'sensors-state-'));
}

test('a missing state file is an empty state', async () => {
    const dir = await tempDir();
    const state = await loadSensorsState(path.join(dir, 'missing.json'));
    assert.deepEqual(state, createEmptySensorsState());
});

test('a corrupt state file is an error and is never overwritten', async () => {
    const dir = await tempDir();
    const file = path.join(dir, 'sensors-state.json');
    const raw = '{"version":1,"broken":';
    await fs.writeFile(file, raw, 'utf-8');

    await assert.rejects(() => loadSensorsState(file), SensorsStateError);
    await assert.rejects(() => updateSensorsState(() => createEmptySensorsState(), file), SensorsStateError);
    assert.equal(await fs.readFile(file, 'utf-8'), raw);
});

test('a wrong version is corrupt, not an empty state', () => {
    assert.equal(restoreSensorsState({ version: 2 }), null);
    assert.equal(restoreSensorsState(null), null);
});

test('counters survive a save and load round trip with mode 0600', async () => {
    const dir = await tempDir();
    const file = path.join(dir, 'sensors-state.json');

    await updateSensorsState(state => {
        state.honeypot.services.ssh.hits = 3;
        state.honeypot.services.ssh.lastHitAt = T0;
        state.honeypot.sources['ssh|192.168.1.20'] = {
            service: 'ssh',
            source: '192.168.1.20',
            count: 3,
            firstSeen: T0,
            lastSeen: T0,
        };
        state.syslog.senders['192.168.1.10'] = {
            lastSeen: T0,
            messages: 12,
            failedLogins: 4,
        };
        state.syslog.dropped.oversize = 2;
        state.uploads.days.push({ deviceKey: 'mac:001122334455', day: '2025-12-31', bytes: 1024 });
        state.uploads.lastProcessedDay = '2025-12-31';
        state.report.lastSentWeek = '2026-W01';
        return state;
    }, file);

    const mode = (await fs.stat(file)).mode & 0o777;
    assert.equal(mode, 0o600);

    const loaded = await loadSensorsState(file);
    assert.equal(loaded.honeypot.services.ssh.hits, 3);
    assert.equal(loaded.honeypot.sources['ssh|192.168.1.20'].count, 3);
    assert.equal(loaded.syslog.senders['192.168.1.10'].failedLogins, 4);
    assert.equal(loaded.syslog.dropped.oversize, 2);
    assert.deepEqual(loaded.uploads.days, [
        { deviceKey: 'mac:001122334455', day: '2025-12-31', bytes: 1024 },
    ]);
    assert.equal(loaded.report.lastSentWeek, '2026-W01');
});

test('unknown fields are dropped and unknown services are ignored', () => {
    const empty = createEmptySensorsState();
    const restored = restoreSensorsState({
        version: 1,
        honeypot: {
            services: { ftp: { port: 12021, listening: true, hits: 2 } },
            sources: {
                'ftp|10.0.0.5': {
                    service: 'ftp',
                    source: '10.0.0.5',
                    count: 2,
                    firstSeen: T0,
                    lastSeen: T0,
                    payload: 'SECRET',
                },
            },
        },
        syslog: { senders: { '10.0.0.9': { lastSeen: T0, messages: 1, failedLogins: 0 } } },
        extra: 'ignored',
    });
    assert.ok(restored);
    assert.equal(restored.honeypot.services.ftp.hits, 2);
    assert.equal(restored.honeypot.sources['ftp|10.0.0.5'].count, 2);
    assert.equal('payload' in restored.honeypot.sources['ftp|10.0.0.5'], false);
    assert.equal(restored.syslog.senders['10.0.0.9'].messages, 1);
    assert.deepEqual(restored.parts, empty.parts);
});
