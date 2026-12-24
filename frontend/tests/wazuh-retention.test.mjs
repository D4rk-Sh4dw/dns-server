import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
    cancelDeleteByQueryTaskAndWait,
    runWazuhRetention,
} from '../lib/wazuh-retention.ts';
import { loadWazuhOpsState, updateWazuhOpsState } from '../lib/wazuh-ops-state.ts';

const NOW = 1_800_000_000_000;
const DAY_MS = 24 * 60 * 60 * 1000;
const REAL_TASK_ID = 'oTUltX4IQMOUUVeiohTt8A:12345';
const NEXT_TASK_ID = 'oTUltX4IQMOUUVeiohTt8A:12346';
const CONFIG = { apiUrl: 'https://localhost:1', indexerUrl: 'https://localhost:1' };

async function seed(retention = {}) {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wazuh-retention-'));
    const filePath = path.join(dir, 'wazuh-ops.json');
    await updateWazuhOpsState(
        current => ({
            ...current,
            retention: {
                ...current.retention,
                enabled: true,
                days: 90,
                lastRunAt: null,
                queue: [],
                currentTaskId: null,
                currentStream: null,
                lastError: null,
                runErrors: [],
                queueCutoffMs: null,
                ...retention,
            },
        }),
        filePath
    );
    return filePath;
}

function depsFor(filePath, overrides = {}) {
    return {
        loadConfig: async () => CONFIG,
        loadState: () => loadWazuhOpsState(filePath),
        updateState: fn => updateWazuhOpsState(fn, filePath),
        fetchStreams: async () => ['wazuh-findings-v5-security', 'wazuh-findings-v5-other'],
        fetchStorage: async () => ({ disk: { usedPercent: 10 } }),
        startDelete: async () => REAL_TASK_ID,
        fetchTask: async () => 'completed',
        cancelTask: async () => {},
        ...overrides,
    };
}

test('an unreadable stream list does not start and does not set lastRunAt', async () => {
    const filePath = await seed();
    await runWazuhRetention(NOW, depsFor(filePath, {
        fetchStreams: async () => { throw new Error('indexer down'); },
    }));
    const state = await loadWazuhOpsState(filePath);
    assert.equal(state.retention.lastRunAt, null);
    assert.deepEqual(state.retention.queue, []);
});

test('null disk usage and a failed storage read fail closed', async () => {
    const filePath = await seed({ queue: ['wazuh-findings-v5-security'] });
    let started = 0;
    await runWazuhRetention(NOW, depsFor(filePath, {
        fetchStorage: async () => ({ disk: { usedPercent: null } }),
        startDelete: async () => { started += 1; return REAL_TASK_ID; },
    }));
    assert.equal(started, 0);
    const filePath2 = await seed({ queue: ['wazuh-findings-v5-security'] });
    await runWazuhRetention(NOW, depsFor(filePath2, {
        fetchStorage: async () => { throw new Error('down'); },
        startDelete: async () => { started += 1; return REAL_TASK_ID; },
    }));
    assert.equal(started, 0);
});

test('a stored queue cutoff is reused for the next stream, not recomputed', async () => {
    const fixedCutoff = NOW - 1000;
    const filePath = await seed({ queue: ['wazuh-findings-v5-security'], queueCutoffMs: fixedCutoff });
    let usedCutoff = null;
    await runWazuhRetention(NOW, depsFor(filePath, {
        startDelete: async (_config, _stream, cutoffMs) => { usedCutoff = cutoffMs; return REAL_TASK_ID; },
    }));
    assert.equal(usedCutoff, fixedCutoff);
});

test('a new daily run computes one cutoff, stores it with the queue and uses it', async () => {
    const filePath = await seed();
    let usedCutoff = null;
    await runWazuhRetention(NOW, depsFor(filePath, {
        startDelete: async (_config, _stream, cutoffMs) => { usedCutoff = cutoffMs; return REAL_TASK_ID; },
    }));
    assert.equal(usedCutoff, NOW - 90 * DAY_MS);
    const state = await loadWazuhOpsState(filePath);
    assert.equal(state.retention.queueCutoffMs, NOW - 90 * DAY_MS);
    assert.equal(state.retention.currentTaskId, REAL_TASK_ID);
    assert.deepEqual(state.retention.queue, ['wazuh-findings-v5-other']);
});

test('a partial completed task is recorded and does not clear a previous error', async () => {
    const fixedCutoff = NOW - 1000;
    const filePath = await seed({
        currentTaskId: REAL_TASK_ID,
        currentStream: 'wazuh-findings-v5-security',
        queue: ['wazuh-findings-v5-other'],
        queueCutoffMs: fixedCutoff,
        runErrors: [{ stream: 'wazuh-findings-v5-other', error: 'failed' }],
    });
    // The seeded runErrors entry belongs to an earlier stream of this run;
    // the partial result for the current stream must be added, not replaced.
    const started = [];
    await runWazuhRetention(NOW, depsFor(filePath, {
        fetchTask: async () => 'partial',
        startDelete: async (_config, stream, cutoffMs) => { started.push([stream, cutoffMs]); return NEXT_TASK_ID; },
    }));
    assert.deepEqual(started, [['wazuh-findings-v5-other', fixedCutoff]]);
    const state = await loadWazuhOpsState(filePath);
    assert.equal(state.retention.currentTaskId, NEXT_TASK_ID);
    assert.deepEqual(state.retention.runErrors, [
        { stream: 'wazuh-findings-v5-other', error: 'failed' },
        { stream: 'wazuh-findings-v5-security', error: 'partial' },
    ]);
    assert.equal(state.retention.lastError, 'failed');
});

test('an unknown task (lost) ends the stream with task_lost and the job goes on', async () => {
    const fixedCutoff = NOW - 1000;
    const filePath = await seed({
        currentTaskId: REAL_TASK_ID,
        currentStream: 'wazuh-findings-v5-security',
        queue: ['wazuh-findings-v5-other'],
        queueCutoffMs: fixedCutoff,
    });
    await runWazuhRetention(NOW, depsFor(filePath, {
        fetchTask: async () => 'lost',
        startDelete: async () => NEXT_TASK_ID,
    }));
    const state = await loadWazuhOpsState(filePath);
    assert.equal(state.retention.currentTaskId, NEXT_TASK_ID);
    assert.deepEqual(state.retention.runErrors, [{ stream: 'wazuh-findings-v5-security', error: 'task_lost' }]);
    assert.equal(state.retention.lastError, 'task_lost');
});

test('a start answer without a task id is start_failed, not done', async () => {
    const filePath = await seed({ queue: ['wazuh-findings-v5-security'] });
    await runWazuhRetention(NOW, depsFor(filePath, { startDelete: async () => null }));
    const state = await loadWazuhOpsState(filePath);
    assert.deepEqual(state.retention.queue, ['wazuh-findings-v5-security']);
    assert.equal(state.retention.currentTaskId, null);
    assert.equal(state.retention.lastRunAt, null);
    assert.equal(state.retention.lastError, 'start_failed');
    assert.deepEqual(state.retention.runErrors, [{ stream: 'wazuh-findings-v5-security', error: 'start_failed' }]);
});

test('disabling with a failing cancel keeps the task id and reports cancel_failed', async () => {
    const filePath = await seed({
        enabled: false,
        currentTaskId: REAL_TASK_ID,
        currentStream: 'wazuh-findings-v5-security',
        queue: ['wazuh-findings-v5-other'],
    });
    await runWazuhRetention(NOW, depsFor(filePath, {
        fetchTask: async () => 'running',
        cancelTask: async () => { throw new Error('cancel refused'); },
    }));
    const state = await loadWazuhOpsState(filePath);
    assert.equal(state.retention.currentTaskId, REAL_TASK_ID);
    assert.equal(state.retention.lastError, 'cancel_failed');
});

test('a disabled task that finishes is cleared; a successful cancel keeps the id', async () => {
    const filePath = await seed({
        enabled: false,
        currentTaskId: REAL_TASK_ID,
        currentStream: 'wazuh-findings-v5-security',
    });
    let cancelled = 0;
    await runWazuhRetention(NOW, depsFor(filePath, {
        fetchTask: async () => 'running',
        cancelTask: async () => { cancelled += 1; },
    }));
    assert.equal(cancelled, 1);
    let state = await loadWazuhOpsState(filePath);
    assert.equal(state.retention.currentTaskId, REAL_TASK_ID);
    await runWazuhRetention(NOW, depsFor(filePath, { fetchTask: async () => 'cancelled' }));
    state = await loadWazuhOpsState(filePath);
    assert.equal(state.retention.currentTaskId, null);
    assert.equal(state.retention.lastRunAt, null);
});

test('concurrent runs start only one deletion', async () => {
    const filePath = await seed();
    let starts = 0;
    let resolveStart;
    const gate = new Promise(resolve => { resolveStart = resolve; });
    const deps = depsFor(filePath, {
        startDelete: async () => {
            starts += 1;
            await gate;
            return REAL_TASK_ID;
        },
        fetchTask: async () => 'running',
    });
    const first = runWazuhRetention(NOW, deps);
    await new Promise(resolve => setTimeout(resolve, 10));
    const second = runWazuhRetention(NOW, deps);
    await new Promise(resolve => setTimeout(resolve, 10));
    resolveStart();
    await Promise.all([first, second]);
    assert.equal(starts, 1);
    const state = await loadWazuhOpsState(filePath);
    assert.equal(state.retention.currentTaskId, REAL_TASK_ID);
});

test('the task id is saved even when retention was switched off during the start', async () => {
    const filePath = await seed({ queue: ['wazuh-findings-v5-security'] });
    let cancelCalls = 0;
    await runWazuhRetention(NOW, depsFor(filePath, {
        startDelete: async () => {
            await updateWazuhOpsState(current => ({ ...current, retention: { ...current.retention, enabled: false } }), filePath);
            return REAL_TASK_ID;
        },
        cancelTask: async () => { cancelCalls += 1; },
    }));
    const state = await loadWazuhOpsState(filePath);
    assert.equal(state.retention.currentTaskId, REAL_TASK_ID);
    assert.equal(cancelCalls, 1);
});

test('cancel and wait reports finished, cancel_failed and running', async () => {
    const seen = ['running', 'completed'];
    const finished = await cancelDeleteByQueryTaskAndWait(CONFIG, REAL_TASK_ID, {
        fetchTask: async () => seen.shift(),
        cancelTask: async () => {},
        sleep: async () => {},
        pollMs: 100,
        timeoutMs: 1000,
    });
    assert.equal(finished.outcome, 'finished');
    const failed = await cancelDeleteByQueryTaskAndWait(CONFIG, REAL_TASK_ID, {
        fetchTask: async () => 'running',
        cancelTask: async () => { throw new Error('no'); },
        sleep: async () => {},
        pollMs: 100,
        timeoutMs: 1000,
    });
    assert.equal(failed.outcome, 'cancel_failed');
    let clock = 0;
    const running = await cancelDeleteByQueryTaskAndWait(CONFIG, REAL_TASK_ID, {
        fetchTask: async () => 'running',
        cancelTask: async () => {},
        sleep: async ms => { clock += ms; },
        now: () => clock,
        pollMs: 100,
        timeoutMs: 200,
    });
    assert.equal(running.outcome, 'running');
});
