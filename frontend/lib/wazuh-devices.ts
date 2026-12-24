// Pure validation and parsing for device and group management.
//
// No I/O: the routes validate every value that reaches a Wazuh URL with
// these helpers, and the client functions refuse bad ids before any request.

import { asRecord, cleanText } from './wazuh-shared.ts';

export const WAZUH_AGENT_ID = /^\d{3,10}$/;
export const WAZUH_GROUP_ID = /^[A-Za-z0-9._-]{1,128}$/;

export function isValidAgentId(value: unknown): value is string {
    return typeof value === 'string' && WAZUH_AGENT_ID.test(value);
}

export function isValidGroupId(value: unknown): value is string {
    return typeof value === 'string' && WAZUH_GROUP_ID.test(value);
}

/** Agent 000 is the manager itself; it is never an action target. */
export function isManagerAgent(id: string): boolean {
    return id === '000';
}

function affectedItems(raw: unknown): unknown[] {
    const data = asRecord(asRecord(raw)?.data);
    return Array.isArray(data?.affected_items) ? data.affected_items : [];
}

function rowId(row: unknown): string {
    const record = asRecord(row);
    if (!record) return '';
    const id = cleanText(record.id ?? record.agent ?? record.group_id, 128);
    return id;
}

/** Ids from GET /agents/outdated. Malformed entries are skipped. */
export function parseOutdatedAgents(raw: unknown): string[] {
    const ids: string[] = [];
    for (const item of affectedItems(raw)) {
        const id = rowId(item);
        if (isValidAgentId(id) && !ids.includes(id)) ids.push(id);
    }
    return ids;
}

/** Group names from GET /groups (field `name`). `default` first, then sorted. */
export function parseGroupList(raw: unknown): string[] {
    const names: string[] = [];
    for (const item of affectedItems(raw)) {
        const record = asRecord(item);
        const name = cleanText(record?.name ?? record?.id, 128);
        if (isValidGroupId(name) && !names.includes(name)) names.push(name);
    }
    names.sort((a, b) =>
        a === 'default' ? -1 : b === 'default' ? 1 : a.localeCompare(b)
    );
    return names;
}

/** Agent ids from GET /groups/{group}/agents. */
export function parseGroupAgentIds(raw: unknown): string[] {
    const ids: string[] = [];
    for (const item of affectedItems(raw)) {
        const id = rowId(item);
        if (isValidAgentId(id) && !ids.includes(id)) ids.push(id);
    }
    return ids;
}

/** The task id of PUT /agents/upgrade, or null when the answer has none. */
export function parseUpgradeTaskId(raw: unknown): string | null {
    const data = asRecord(asRecord(raw)?.data);
    if (!data) return null;
    const direct = cleanText(data.task_id ?? data.id, 128);
    if (direct) return direct;
    const items = Array.isArray(data.affected_items) ? data.affected_items : [];
    for (const item of items) {
        const record = asRecord(item);
        const id = cleanText(record?.task_id ?? record?.id, 128);
        if (id) return id;
    }
    return null;
}

export type DeviceActionError =
    | 'invalid_agent_id'
    | 'invalid_group'
    | 'manager_agent'
    | 'agent_not_found'
    | 'group_not_found'
    | 'group_protected'
    | 'group_not_empty'
    | 'not_outdated'
    | 'name_mismatch'
    | 'already_member'
    | 'not_member';

export type DeviceActionInput =
    | { action: 'restart'; agentId: string }
    | { action: 'upgrade'; agentId: string }
    | { action: 'delete'; agentId: string; confirmName: string }
    | { action: 'create_group'; group: string }
    | { action: 'delete_group'; group: string; confirmName: string }
    | { action: 'add_group'; agentId: string; group: string }
    | { action: 'remove_group'; agentId: string; group: string };

/**
 * Validates a POST /api/wazuh/devices body. Unknown actions, missing fields
 * and values that would not be safe in a URL are refused here.
 */
export function parseDeviceAction(value: unknown): DeviceActionInput | null {
    const data = asRecord(value);
    if (!data) return null;
    const action = typeof data.action === 'string' ? data.action : '';
    if (action === 'restart' || action === 'upgrade') {
        if (!isValidAgentId(data.agentId) || isManagerAgent(data.agentId)) return null;
        return { action, agentId: data.agentId };
    }
    if (action === 'delete') {
        if (!isValidAgentId(data.agentId) || isManagerAgent(data.agentId)) return null;
        if (typeof data.confirmName !== 'string' || !data.confirmName.trim()) return null;
        return { action, agentId: data.agentId, confirmName: data.confirmName.trim() };
    }
    if (action === 'create_group') {
        if (!isValidGroupId(data.group)) return null;
        return { action, group: data.group };
    }
    if (action === 'delete_group') {
        if (!isValidGroupId(data.group)) return null;
        if (typeof data.confirmName !== 'string' || !data.confirmName.trim()) return null;
        return { action, group: data.group, confirmName: data.confirmName.trim() };
    }
    if (action === 'add_group' || action === 'remove_group') {
        if (!isValidAgentId(data.agentId) || isManagerAgent(data.agentId)) return null;
        if (!isValidGroupId(data.group)) return null;
        return { action, agentId: data.agentId, group: data.group };
    }
    return null;
}

/** True when a delete-group request is refused before any backend call. */
export function deleteGroupRefusal(
    group: string,
    memberCount: number
): DeviceActionError | null {
    if (group === 'default') return 'group_protected';
    if (memberCount > 0) return 'group_not_empty';
    return null;
}

/** Remote upgrades are only offered for linux, windows and darwin (macos). */
export function isUpgradeSupportedPlatform(platform: string): boolean {
    return ['linux', 'windows', 'darwin', 'macos'].includes(platform.trim().toLowerCase());
}

/** Sorted, de-duplicated union of group lists (for the combined-settings note). */
export function sortGroupsDefaultFirst(groups: readonly string[]): string[] {
    return [...new Set(groups)].sort((a, b) =>
        a === 'default' ? -1 : b === 'default' ? 1 : a.localeCompare(b)
    );
}
