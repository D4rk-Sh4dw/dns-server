import test from 'node:test';
import assert from 'node:assert/strict';

import {
    deleteGroupRefusal,
    isUpgradeSupportedPlatform,
    isValidAgentId,
    isValidGroupId,
    parseDeviceAction,
    parseGroupList,
    parseOutdatedAgents,
    parseUpgradeTaskId,
    sortGroupsDefaultFirst,
} from '../lib/wazuh-devices.ts';
import {
    agentsOutdatedResponse,
    groupsResponse,
} from './fixtures/wazuh-real-shapes.mjs';

test('agent ids need 3-10 digits, groups a safe name', () => {
    assert.equal(isValidAgentId('001'), true);
    assert.equal(isValidAgentId('1234567890'), true);
    assert.equal(isValidAgentId('01'), false);
    assert.equal(isValidAgentId('12345678901'), false);
    assert.equal(isValidAgentId('12a'), false);
    assert.equal(isValidAgentId(null), false);
    assert.equal(isValidAgentId(12), false);
    assert.equal(isValidGroupId('servers'), true);
    assert.equal(isValidGroupId('a.b_c-d'), true);
    assert.equal(isValidGroupId('bad/name'), false);
    assert.equal(isValidGroupId(''), false);
    assert.equal(isValidGroupId('x'.repeat(129)), false);
});

test('outdated, groups and group members are parsed defensively', () => {
    assert.deepEqual(
        parseOutdatedAgents({ data: { affected_items: [{ id: '001' }, { id: 'bad' }, null, { id: '002' }, { id: '002' }] } }),
        ['001', '002']
    );
    assert.deepEqual(parseOutdatedAgents(null), []);
    assert.deepEqual(parseOutdatedAgents({}), []);
    assert.deepEqual(parseGroupList(groupsResponse), ['default']);
    assert.deepEqual(
        parseGroupList({
            data: {
                affected_items: [
                    { name: 'servers', count: 1 },
                    { name: 'default', count: 2 },
                    { name: 'bad/name' },
                ],
            },
        }),
        ['default', 'servers']
    );
    assert.deepEqual(parseOutdatedAgents(agentsOutdatedResponse), ['001']);
    assert.deepEqual(parseUpgradeTaskId({ data: { affected_items: [{ task_id: 'task-1' }] } }), 'task-1');
    assert.equal(parseUpgradeTaskId({ data: {} }), null);
    assert.equal(parseUpgradeTaskId(null), null);
});

test('device actions refuse agent 000 and unsafe values', () => {
    assert.deepEqual(parseDeviceAction({ action: 'restart', agentId: '001' }), {
        action: 'restart',
        agentId: '001',
    });
    assert.equal(parseDeviceAction({ action: 'restart', agentId: '000' }), null);
    assert.equal(parseDeviceAction({ action: 'restart', agentId: '1' }), null);
    assert.equal(parseDeviceAction({ action: 'delete', agentId: '001', confirmName: '' }), null);
    assert.equal(parseDeviceAction({ action: 'delete_group', group: 'bad/name', confirmName: 'x' }), null);
    assert.equal(parseDeviceAction({ action: 'unknown', agentId: '001' }), null);
    assert.equal(parseDeviceAction(null), null);
    assert.deepEqual(parseDeviceAction({ action: 'add_group', agentId: '001', group: 'servers' }), {
        action: 'add_group',
        agentId: '001',
        group: 'servers',
    });
});

test('remote upgrades are only offered for linux, windows and darwin', () => {
    assert.equal(isUpgradeSupportedPlatform('linux'), true);
    assert.equal(isUpgradeSupportedPlatform('windows'), true);
    assert.equal(isUpgradeSupportedPlatform('darwin'), true);
    assert.equal(isUpgradeSupportedPlatform('macos'), true);
    assert.equal(isUpgradeSupportedPlatform('freebsd'), false);
    assert.equal(isUpgradeSupportedPlatform('other'), false);
});

test('default and non-empty groups cannot be deleted; groups sort default first', () => {
    assert.equal(deleteGroupRefusal('default', 0), 'group_protected');
    assert.equal(deleteGroupRefusal('servers', 2), 'group_not_empty');
    assert.equal(deleteGroupRefusal('servers', 0), null);
    assert.deepEqual(sortGroupsDefaultFirst(['b', 'default', 'a', 'a']), ['default', 'a', 'b']);
});
