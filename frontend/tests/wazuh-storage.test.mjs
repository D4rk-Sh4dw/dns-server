import test from 'node:test';
import assert from 'node:assert/strict';

import {
    buildDeleteByQueryBody,
    classifyIndex,
    formatOldIndexDate,
    isFindingsStream,
    isOldIndex,
    isOldIndexDateConfirm,
    isPreviewFresh,
    isRetentionDue,
    isValidDeleteByQueryTaskId,
    isValidRetentionDays,
    listOldIndices,
    oldIndexDate,
    parseCatIndices,
    parseDataStreams,
    parseDeleteByQueryTaskId,
    parseDeleteByQueryTaskStatus,
    parseRetentionInput,
    retentionCutoffMs,
    retentionSkippedForDisk,
    summarizeFamilies,
} from '../lib/wazuh-storage.ts';
import {
    allocationResponse,
    catIndicesResponse,
    dataStreamResponse,
} from './fixtures/wazuh-real-shapes.mjs';

test('only the exact restored 4.x pattern counts as old data', () => {
    assert.equal(isOldIndex('restored-wazuh-alerts-4.x-2026.01.02'), true);
    assert.equal(isOldIndex('restored-wazuh-alerts-4.x-2024.1.5'), false);
    assert.equal(isOldIndex('restored-wazuh-alerts-4.x-*'), false);
    assert.equal(isOldIndex('.ds-wazuh-findings-v5-system-activity-000001'), false);
    assert.equal(oldIndexDate('restored-wazuh-alerts-4.x-2026.01.02'), '2026.01.02');
    assert.equal(oldIndexDate('nope'), null);
});

test('_cat/indices string values are parsed and .ds- families classified', () => {
    const rows = parseCatIndices(catIndicesResponse);
    assert.equal(rows.length, 5);
    assert.deepEqual(rows[0], {
        name: '.ds-wazuh-findings-v5-system-activity-000001',
        storeBytes: 305000000,
        docs: 250000,
    });
    assert.equal(classifyIndex('.ds-wazuh-findings-v5-system-activity-000001'), 'findings');
    assert.equal(classifyIndex('.ds-wazuh-events-v5-system-activity-000001'), 'events');
    assert.equal(classifyIndex('wazuh-states-fim-files-a'), 'inventories');
    assert.equal(classifyIndex('wazuh-threatintel-enrichments-a'), 'rules');
    assert.equal(classifyIndex('restored-wazuh-alerts-4.x-2026.01.02'), 'old');
    assert.equal(classifyIndex('something-else'), 'other');
    const summary = summarizeFamilies(rows);
    assert.equal(summary.find(s => s.family === 'findings').storeBytes, 305000000);
    assert.equal(summary.find(s => s.family === 'rules').indices, 1);
    assert.deepEqual(parseCatIndices(null), []);
    assert.deepEqual(
        parseCatIndices([{ index: 'x', 'store.size': 'not-a-number', 'docs.count': null }]),
        [{ name: 'x', storeBytes: 0, docs: null }]
    );
});

test('old indices are listed one by one, oldest first, with total', () => {
    const { indices, totalBytes } = listOldIndices(parseCatIndices(catIndicesResponse));
    assert.deepEqual(indices.map(row => row.name), ['restored-wazuh-alerts-4.x-2026.01.02']);
    assert.equal(indices[0].date, '2026.01.02');
    assert.equal(totalBytes, 45000000);
});

test('findings streams come from /_data_stream, never the bare prefix', () => {
    assert.deepEqual(parseDataStreams(dataStreamResponse), [
        'wazuh-findings-v5-access-management',
        'wazuh-findings-v5-applications',
        'wazuh-findings-v5-cloud-services',
        'wazuh-findings-v5-network-activity',
        'wazuh-findings-v5-other',
        'wazuh-findings-v5-security',
        'wazuh-findings-v5-system-activity',
        'wazuh-findings-v5-unclassified',
    ]);
    assert.equal(isFindingsStream('wazuh-findings-v5'), false);
    assert.equal(isFindingsStream('wazuh-findings-v5-security'), true);
    assert.equal(isFindingsStream('wazuh-events-v5-system-activity'), false);
    assert.deepEqual(parseDataStreams(null), []);
});

test('retention only accepts 30, 90, 180 or 365 days', () => {
    assert.equal(isValidRetentionDays(90), true);
    assert.equal(isValidRetentionDays(45), false);
    assert.equal(isValidRetentionDays('90'), false);
    assert.deepEqual(parseRetentionInput({ enabled: false, days: 180 }), { enabled: false, days: 180 });
    assert.deepEqual(parseRetentionInput({ enabled: true, days: 90, confirmCount: 42 }), {
        enabled: true,
        days: 90,
        confirmCount: 42,
    });
    assert.equal(parseRetentionInput({ enabled: true, days: 90 }), null);
    assert.equal(parseRetentionInput({ enabled: true, days: 90, confirmCount: -1 }), null);
    assert.equal(parseRetentionInput({ enabled: 'yes', days: 90 }), null);
});

test('a preview is only trusted for 15 minutes', () => {
    const now = 1_700_000_000_000;
    assert.equal(isPreviewFresh(now - 60_000, now), true);
    assert.equal(isPreviewFresh(now - 16 * 60_000, now), false);
    assert.equal(isPreviewFresh(null, now), false);
});

test('the delete-by-query body uses one absolute epoch_millis cutoff', () => {
    const cutoff = 1_700_000_000_000;
    assert.deepEqual(buildDeleteByQueryBody(cutoff), {
        query: { range: { '@timestamp': { lt: cutoff, format: 'epoch_millis' } } },
    });
    assert.equal(retentionCutoffMs(90, 1_700_000_000_000 + 90 * 24 * 60 * 60 * 1000), 1_700_000_000_000);
    assert.equal(retentionCutoffMs(30, 1_700_000_000_000), 1_700_000_000_000 - 30 * 24 * 60 * 60 * 1000);
});

test('only real indexer task ids (node:number) are valid', () => {
    assert.equal(isValidDeleteByQueryTaskId('oTUltX4IQMOUUVeiohTt8A:12345'), true);
    assert.equal(isValidDeleteByQueryTaskId('node_1-2:1'), true);
    assert.equal(isValidDeleteByQueryTaskId('task-1'), false);
    assert.equal(isValidDeleteByQueryTaskId('oTUltX4IQMOUUVeiohTt8A'), false);
    assert.equal(isValidDeleteByQueryTaskId('oTUltX4IQMOUUVeiohTt8A:'), false);
    assert.equal(isValidDeleteByQueryTaskId(':123'), false);
    assert.equal(isValidDeleteByQueryTaskId('oTUltX4IQMOUUVeiohTt8A:12a'), false);
    assert.equal(isValidDeleteByQueryTaskId('a/b:1'), false);
    assert.equal(isValidDeleteByQueryTaskId(123), false);
    assert.equal(isValidDeleteByQueryTaskId(null), false);
});

test('delete_by_query task id and status are parsed from real answers', () => {
    assert.equal(
        parseDeleteByQueryTaskId({ task: 'oTUltX4IQMOUUVeiohTt8A:12345', status: 201 }),
        'oTUltX4IQMOUUVeiohTt8A:12345'
    );
    assert.equal(parseDeleteByQueryTaskId('{"task":"oTUltX4IQMOUUVeiohTt8A:12345"}'), 'oTUltX4IQMOUUVeiohTt8A:12345');
    assert.equal(parseDeleteByQueryTaskId({ task: 'task-1' }), null);
    assert.equal(parseDeleteByQueryTaskId({}), null);
    assert.equal(parseDeleteByQueryTaskStatus({ task: { status: 'COMPLETED' } }), 'completed');
    assert.equal(parseDeleteByQueryTaskStatus({ status: 'RUNNING' }), 'running');
    assert.equal(parseDeleteByQueryTaskStatus({ task: { status: 'FAILED' } }), 'failed');
    assert.equal(parseDeleteByQueryTaskStatus({ task: { status: 'CANCELLED' } }), 'cancelled');
    assert.equal(parseDeleteByQueryTaskStatus({}), 'unknown');
});

test('a completed task with failures or version_conflicts is partial', () => {
    assert.equal(
        parseDeleteByQueryTaskStatus({
            task: { status: 'COMPLETED', response: { deleted: 3, failures: [{ index: 'x' }], version_conflicts: 0 } },
        }),
        'partial'
    );
    assert.equal(
        parseDeleteByQueryTaskStatus({ task: { status: 'COMPLETED', response: { deleted: 3, failures: [], version_conflicts: 2 } } }),
        'partial'
    );
    assert.equal(
        parseDeleteByQueryTaskStatus({ task: { status: 'COMPLETED', response: { deleted: 3, failures: [], version_conflicts: 0 } } }),
        'completed'
    );
    assert.equal(parseDeleteByQueryTaskStatus({ status: 'COMPLETED', response: { failures: 1 } }), 'partial');
});

test('retention runs at most daily and skips above 90 % disk', () => {
    const now = 1_700_000_000_000;
    assert.equal(isRetentionDue(null, now), true);
    assert.equal(isRetentionDue(now - 1000, now), false);
    assert.equal(isRetentionDue(now - 25 * 60 * 60 * 1000, now), true);
    assert.equal(retentionSkippedForDisk(91), true);
    assert.equal(retentionSkippedForDisk(90), false);
    assert.equal(retentionSkippedForDisk(null), false);
});

test('the old-index date is shown as 15.01.2024 and must be typed as shown', () => {
    const index = 'restored-wazuh-alerts-4.x-2026.01.02';
    assert.equal(formatOldIndexDate('2026.01.02'), '02.01.2026');
    assert.equal(isOldIndexDateConfirm('02.01.2026', index), true);
    assert.equal(isOldIndexDateConfirm(' 02.01.2026 ', index), true);
    assert.equal(isOldIndexDateConfirm('2026.01.02', index), false);
    assert.equal(isOldIndexDateConfirm('löschen', index), false);
    assert.equal(isOldIndexDateConfirm('delete', index), false);
    assert.equal(isOldIndexDateConfirm('03.01.2026', index), false);
    assert.equal(isOldIndexDateConfirm('02.01.2026', 'wazuh-findings-v5-security'), false);
    assert.equal(isOldIndexDateConfirm(null, index), false);
});
