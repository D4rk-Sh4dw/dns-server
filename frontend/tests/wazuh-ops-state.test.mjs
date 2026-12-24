import test from 'node:test';
import assert from 'node:assert/strict';

import { emptyWazuhOpsState, restoreWazuhOpsState } from '../lib/wazuh-ops-state.ts';

const REAL_TASK_ID = 'oTUltX4IQMOUUVeiohTt8A:12345';

function rawRetention(overrides = {}) {
    return {
        version: 1,
        health: { failures: {}, active: [] },
        samples: [],
        retention: {
            enabled: true,
            days: 90,
            lastRunAt: null,
            lastPreviewCount: 42,
            lastPreviewAt: 1_700_000_000_000,
            lastPreviewDays: 90,
            lastPreviewCutoffMs: 1_699_000_000_000,
            queue: ['wazuh-findings-v5-security'],
            queueCutoffMs: 1_699_000_000_000,
            currentTaskId: REAL_TASK_ID,
            currentStream: 'wazuh-findings-v5-security',
            lastError: null,
            runErrors: [{ stream: 'wazuh-findings-v5-other', error: 'partial' }],
            ...overrides,
        },
    };
}

test('restore keeps a real task id, cutoffs and per-stream run errors', () => {
    const state = restoreWazuhOpsState(rawRetention());
    assert.equal(state.retention.currentTaskId, REAL_TASK_ID);
    assert.equal(state.retention.lastPreviewCutoffMs, 1_699_000_000_000);
    assert.equal(state.retention.queueCutoffMs, 1_699_000_000_000);
    assert.deepEqual(state.retention.runErrors, [{ stream: 'wazuh-findings-v5-other', error: 'partial' }]);
});

test('restore drops task ids that are not node:number and invalid cutoffs', () => {
    const state = restoreWazuhOpsState(
        rawRetention({ currentTaskId: 'dbq-task-1', lastPreviewCutoffMs: -1, queueCutoffMs: 'soon' })
    );
    assert.equal(state.retention.currentTaskId, null);
    assert.equal(state.retention.lastPreviewCutoffMs, null);
    assert.equal(state.retention.queueCutoffMs, null);
    const dropped = restoreWazuhOpsState(
        rawRetention({
            runErrors: [
                { stream: 'not-a-stream', error: 'partial' },
                { stream: 'wazuh-findings-v5-security', error: '' },
                { stream: 'wazuh-findings-v5-security', error: 'failed' },
            ],
        })
    );
    assert.deepEqual(dropped.retention.runErrors, [{ stream: 'wazuh-findings-v5-security', error: 'failed' }]);
});

test('empty ops state has no preview or run cutoff', () => {
    const state = emptyWazuhOpsState();
    assert.equal(state.retention.lastPreviewCutoffMs, null);
    assert.equal(state.retention.queueCutoffMs, null);
    assert.deepEqual(state.retention.runErrors, []);
});
