import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
    emptyWazuhOpsState,
    loadWazuhOpsState,
    restoreWazuhOpsState,
} from '../lib/wazuh-ops-state.ts';
import {
    hashForGroup,
    loadWazuhState,
    restoreWazuhState,
    withGroupHash,
} from '../lib/wazuh-state.ts';

const HASH = 'a'.repeat(64);

test('the legacy single hash migrates to the default group', () => {
    const restored = restoreWazuhState({ version: 1, lastWrittenHash: HASH });
    assert.equal(restored.hashesByGroup['default'], HASH);
    assert.equal(restored.lastWrittenHash, HASH);
    assert.equal(hashForGroup(restored, 'servers'), null);
});

test('per-group hashes stay separate and invalid entries are dropped', () => {
    const restored = restoreWazuhState({
        version: 1,
        hashesByGroup: { default: HASH, servers: 'b'.repeat(64), 'bad/name': HASH, empty: 'nope' },
    });
    assert.equal(restored.hashesByGroup['default'], HASH);
    assert.equal(restored.hashesByGroup['servers'], 'b'.repeat(64));
    assert.equal('bad/name' in restored.hashesByGroup, false);
    assert.equal('empty' in restored.hashesByGroup, false);
    const updated = withGroupHash(restored, 'servers', 'c'.repeat(64));
    assert.equal(updated.hashesByGroup['servers'], 'c'.repeat(64));
    assert.equal(updated.hashesByGroup['default'], HASH);
    assert.deepEqual(restoreWazuhState(null), { version: 1, lastWrittenHash: null, hashesByGroup: {} });
    assert.deepEqual(restoreWazuhState({ version: 2 }), { version: 1, lastWrittenHash: null, hashesByGroup: {} });
});

test('a damaged state file raises and is not replaced', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wazuh-state-'));
    const file = path.join(dir, 'state.json');
    await fs.writeFile(file, '{broken');
    await assert.rejects(loadWazuhState(file));
    await assert.rejects(loadWazuhOpsState(file));
    assert.equal(await fs.readFile(file, 'utf-8'), '{broken');
});

test('missing state files load empty', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wazuh-state-'));
    assert.deepEqual(await loadWazuhState(path.join(dir, 'nope.json')), {
        version: 1,
        lastWrittenHash: null,
        hashesByGroup: {},
    });
    assert.deepEqual(await loadWazuhOpsState(path.join(dir, 'nope.json')), emptyWazuhOpsState());
    assert.deepEqual(restoreWazuhOpsState({ version: 1, retention: { enabled: true, days: 45 } }).retention.days, 90);
});
