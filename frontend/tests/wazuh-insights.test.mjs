import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
    addWazuhMute,
    emptyWazuhInsightsState,
    findWazuhMute,
    loadWazuhInsightsState,
    MAX_WAZUH_MUTES,
    muteExclusionQuery,
    parseWazuhMuteInput,
    removeWazuhMute,
    restoreWazuhInsightsState,
    updateWazuhInsightsState,
} from '../lib/wazuh-insights-state.ts';
import { matchesQuery } from './wazuh-utils.mjs';

const CRITICAL_TERM = {
    term: { 'wazuh.rule.level': { value: 'critical', case_insensitive: true } },
};

function mute(overrides = {}) {
    return {
        id: 'm-1',
        agentId: '1',
        ruleId: 'rule-1',
        folder: '/etc',
        title: 'File modified',
        createdAt: 1000,
        ...overrides,
    };
}

function input(overrides = {}) {
    return { agentId: '1', ruleId: 'rule-1', folder: '/etc', ...overrides };
}

async function tempFile(name = 'wazuh-insights.json') {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wazuh-insights-'));
    return path.join(dir, name);
}

test('the mute input accepts only an agent id, a rule id and an absolute folder', () => {
    assert.deepEqual(parseWazuhMuteInput(input()), input());
    assert.deepEqual(parseWazuhMuteInput(input({ folder: null })), input({ folder: null }));
    assert.deepEqual(parseWazuhMuteInput({ agentId: '1', ruleId: 'rule-1' }), input({ folder: null }));
    // Trailing slashes are trimmed, "/" stays.
    assert.equal(parseWazuhMuteInput(input({ folder: '/etc/' })).folder, '/etc');
    assert.equal(parseWazuhMuteInput(input({ folder: '/' })).folder, '/');

    for (const invalid of [
        null,
        'x',
        [],
        { agentId: 'abc', ruleId: 'rule-1' },
        { agentId: '000000000', ruleId: 'rule-1' },
        { agentId: '1', ruleId: '' },
        { agentId: '1', ruleId: 'rule 1' },
        { agentId: '1', ruleId: 'rule-1', folder: 'etc' },
        { agentId: '1', ruleId: 'rule-1', folder: '/' + 'a'.repeat(320) },
        { agentId: '1', ruleId: 'rule-1', folder: '/etc\u0000x' },
        { agentId: '1', ruleId: 'rule-1', folder: 42 },
    ]) {
        assert.equal(parseWazuhMuteInput(invalid), null, JSON.stringify(invalid));
    }
});

test('adding the same mute twice changes nothing, the list is capped at 200', () => {
    const empty = emptyWazuhInsightsState();
    const once = addWazuhMute(empty, input(), 'title', 5000, () => 'id-1');
    assert.equal(once.mutes.length, 1);
    assert.equal(once.mutes[0].title, 'title');

    let counter = 0;
    const twice = addWazuhMute(once, input(), 'other', 6000, () => `id-${++counter}`);
    assert.equal(twice, once);
    assert.equal(counter, 0);

    // A different folder is a different mute.
    const other = addWazuhMute(once, input({ folder: '/var' }), 't', 6000, () => 'id-2');
    assert.equal(other.mutes.length, 2);

    let state = emptyWazuhInsightsState();
    for (let index = 0; index < MAX_WAZUH_MUTES + 10; index++) {
        state = addWazuhMute(
            state,
            input({ ruleId: `rule-${index}` }),
            'x',
            index,
            () => `id-${index}`
        );
    }
    assert.equal(state.mutes.length, MAX_WAZUH_MUTES);
    assert.equal(state.mutes[MAX_WAZUH_MUTES - 1].ruleId, `rule-${MAX_WAZUH_MUTES + 9}`);

    assert.deepEqual(removeWazuhMute(other, 'id-1').mutes.map(entry => entry.id), ['id-2']);
    assert.equal(removeWazuhMute(other, 'missing'), null);
    assert.equal(findWazuhMute(other.mutes, input()).id, 'id-1');
});

test('the mute filter matches agent, rule and folder and never a critical level', () => {
    const query = muteExclusionQuery([mute()]);
    assert.deepEqual(query.bool.must_not, [CRITICAL_TERM]);

    const parts = query.bool.filter[0].bool.filter;
    assert.deepEqual(parts[0], { term: { 'wazuh.agent.id': '1' } });
    assert.deepEqual(parts[1], { term: { 'wazuh.rule.id': 'rule-1' } });
    // A plain folder only covers its direct children.
    assert.deepEqual(parts[2], {
        regexp: { 'file.path': '/etc/[^/]+' },
    });

    const wholeRule = muteExclusionQuery([mute({ folder: null })]);
    assert.equal(JSON.stringify(wholeRule).includes('file.path'), false);
    assert.deepEqual(wholeRule.bool.must_not, [CRITICAL_TERM]);

    assert.equal(muteExclusionQuery([]), null);
});

test('muting a folder covers direct children only, never a subfolder', () => {
    const direct = muteExclusionQuery([mute({ folder: '/etc' })]);
    const doc = path => ({
        'wazuh.agent.id': '1',
        'wazuh.rule.id': 'rule-1',
        'file.path': path,
    });
    const hides = path => matchesQuery(direct, doc(path));
    assert.equal(hides('/etc/passwd'), true);
    assert.equal(hides('/etc/shadow'), true);
    assert.equal(hides('/etc/ssh/sshd_config'), false);
    assert.equal(hides('/etcetera/x'), false);
    assert.equal(hides('/etc'), false);

    const deep = muteExclusionQuery([mute({ folder: '/a/b/c/d' })]);
    assert.equal(matchesQuery(deep, doc('/a/b/c/d/e')), true);
    assert.equal(matchesQuery(deep, doc('/a/b/c/d/e/f')), true);

    const volume = muteExclusionQuery([
        mute({ folder: '/var/lib/docker/volumes/db/_data' }),
    ]);
    assert.equal(
        matchesQuery(volume, doc('/var/lib/docker/volumes/db/_data/pg/x')),
        true
    );

    const root = muteExclusionQuery([mute({ folder: '/' })]);
    assert.equal(matchesQuery(root, doc('/passwd')), true);
    assert.equal(matchesQuery(root, doc('/etc/passwd')), false);
});

test('restore keeps only valid mutes, dedupes them and cleans the title', () => {
    const restored = restoreWazuhInsightsState({
        version: 1,
        mutes: [
            mute({ title: `${'x'.repeat(400)}\u0000y` }),
            mute({ id: 'm-duplicate' }),
            mute({ id: 'bad-agent', agentId: 'abc' }),
            mute({ id: 'bad-rule', ruleId: 'has space' }),
            mute({ id: 'bad-folder', folder: 'relative' }),
            mute({ id: 'bad-time', createdAt: 'yesterday' }),
            'garbage',
        ],
        cursorMs: 1234,
        offlineReported: ['2', '2', 'abc', '3', 7],
    });

    assert.equal(restored.mutes.length, 1);
    assert.equal(restored.mutes[0].id, 'm-1');
    assert.equal(restored.mutes[0].title.length, 300);
    assert.ok(!restored.mutes[0].title.includes('\u0000'));
    assert.equal(restored.cursorMs, 1234);
    assert.deepEqual(restored.offlineReported, ['2', '3']);
});

test('garbage, wrong versions and bad cursors restore to an empty state', () => {
    for (const raw of [null, undefined, 'x', 42, [], {}, { version: 2 }]) {
        assert.deepEqual(restoreWazuhInsightsState(raw), emptyWazuhInsightsState());
    }
    assert.equal(
        restoreWazuhInsightsState({ version: 1, cursorMs: -5, offlineReported: 'x' }).cursorMs,
        null
    );
});

async function write(filePath, value) {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, value, 'utf-8');
}

test('a corrupt file is archived and replaced by an empty state', async () => {
    const filePath = await tempFile();
    await write(filePath, '{"version":1,');

    const state = await loadWazuhInsightsState(filePath);
    assert.deepEqual(state, emptyWazuhInsightsState());
    assert.ok(await fs.stat(`${filePath}.corrupt`).then(() => true, () => false));
    assert.equal(await fs.stat(filePath).then(() => true, () => false), false);
});

test('a missing file is empty and a write uses 0600 with temp+rename', async () => {
    const filePath = await tempFile();
    assert.deepEqual(await loadWazuhInsightsState(filePath), emptyWazuhInsightsState());

    const saved = await updateWazuhInsightsState(
        state => ({ ...state, cursorMs: 777 }),
        filePath
    );
    assert.equal(saved.cursorMs, 777);

    const mode = (await fs.stat(filePath)).mode & 0o777;
    assert.equal(mode, 0o600);

    const entries = await fs.readdir(path.dirname(filePath));
    assert.deepEqual(entries, ['wazuh-insights.json']);

    assert.equal((await loadWazuhInsightsState(filePath)).cursorMs, 777);
});

test('concurrent updates are serialized, not lost', async () => {
    const filePath = await tempFile();
    await Promise.all([
        updateWazuhInsightsState(state => ({ ...state, offlineReported: ['1'] }), filePath),
        updateWazuhInsightsState(
            state => ({ ...state, offlineReported: [...state.offlineReported, '2'] }),
            filePath
        ),
    ]);

    const state = await loadWazuhInsightsState(filePath);
    assert.deepEqual(state.offlineReported, ['1', '2']);
});

test('a null result skips the write', async () => {
    const filePath = await tempFile();
    assert.equal(await updateWazuhInsightsState(() => null, filePath), null);
    assert.equal(await fs.stat(filePath).then(() => true, () => false), false);
});
