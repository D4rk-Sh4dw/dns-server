// Pure planning of one Wazuh watch round.
//
// The caller queries the groups and the agent list, passes them in and gets
// back the findings plus the next cursor and the reported-offline list. That
// keeps this module loadable by `node --test` and free of any Wazuh access.
//
// Severities: a critical finding becomes "high", a high finding becomes
// "medium", a medium finding is not reported at all. Silence is "medium".

import type { Finding, Severity } from './security-types';
import type { WazuhAgent, WazuhFindingGroup, WazuhLevel } from './wazuh-types';
import type { WazuhInsightsState } from './wazuh-insights-state.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

/** The watcher ignores the newest two minutes, which may still be indexing. */
export const WAZUH_WATCH_LAG_MS = 2 * 60 * 1000;
/** How far a first run or a long pause looks back at most. */
export const WAZUH_WATCH_MAX_LOOKBACK_MS = DAY_MS;
/** Silence counts only after this long without a keep-alive. */
export const WAZUH_OFFLINE_AFTER_MS = DAY_MS;

export interface WazuhWatchDevice {
    key: string;
    name: string;
    ip: string;
}

export type WazuhDeviceResolver = (agent: WazuhAgent) => WazuhWatchDevice;

export interface WazuhWatchInput {
    now: number;
    state: WazuhInsightsState;
    /** null = the indexer query failed; the cursor must not move then. */
    groups: readonly WazuhFindingGroup[] | null;
    /** null = the agent list failed; findings still work. */
    agents: readonly WazuhAgent[] | null;
    resolveDevice: WazuhDeviceResolver;
}

export interface WazuhWatchPlan {
    findings: Finding[];
    cursorMs: number | null;
    offlineReported: string[];
}

export function isWazuhAgentOffline(agent: WazuhAgent, now: number): boolean {
    return (
        agent.status === 'disconnected' &&
        agent.lastSeen !== null &&
        now - agent.lastSeen > WAZUH_OFFLINE_AFTER_MS
    );
}

function watchSeverity(level: WazuhLevel): Severity | null {
    if (level === 'critical') return 'high';
    if (level === 'high') return 'medium';
    return null;
}

function fallbackDevice(agentId: string, name: string): WazuhWatchDevice {
    return { key: `wazuh:${agentId}`, name: name || agentId, ip: '' };
}

export function planWazuhWatch(input: WazuhWatchInput): WazuhWatchPlan {
    const { now, state } = input;
    const until = now - WAZUH_WATCH_LAG_MS;
    const agentById = new Map<string, WazuhAgent>();
    for (const agent of input.agents ?? []) agentById.set(agent.id, agent);

    const deviceOf = (agentId: string, name: string): WazuhWatchDevice => {
        const agent = agentById.get(agentId);
        if (!agent) return fallbackDevice(agentId, name);
        try {
            const device = input.resolveDevice(agent);
            return {
                key: device.key || `wazuh:${agentId}`,
                name: device.name || name || agent.name || agentId,
                ip: device.ip,
            };
        } catch {
            return fallbackDevice(agentId, name || agent.name);
        }
    };

    // First run ever: only remember who is already silent, no incidents.
    // Without the agent list there is nothing to remember; keep the cursor null
    // so the next round can still take the baseline (otherwise every already
    // silent agent would later be reported as a new silence).
    if (state.cursorMs === null) {
        if (input.agents === null) {
            return {
                findings: [],
                cursorMs: null,
                offlineReported: [...state.offlineReported],
            };
        }
        const offlineReported = new Set(state.offlineReported);
        for (const agent of input.agents) {
            if (isWazuhAgentOffline(agent, now)) offlineReported.add(agent.id);
        }
        return {
            findings: [],
            cursorMs: until,
            offlineReported: [...offlineReported],
        };
    }

    const since = Math.max(state.cursorMs, now - WAZUH_WATCH_MAX_LOOKBACK_MS);
    const findings: Finding[] = [];

    // ---- new important findings ----
    if (input.groups !== null && until > since) {
        for (const group of input.groups) {
            if (
                group.lastSeen > 0 &&
                (group.lastSeen <= since || group.lastSeen > until)
            ) {
                continue;
            }
            const severity = watchSeverity(group.level);
            if (!severity) continue;

            const device = deviceOf(group.agentId, group.agentName);
            const subject = group.folder
                ? `${group.title || group.ruleId} (${group.folder})`
                : group.title || group.ruleId;
            const details: Record<string, string | number | boolean> = {
                agent: group.agentName || device.name || group.agentId,
                agentId: group.agentId,
                level: group.level,
                ruleId: group.ruleId,
            };
            if (group.folder) details.folder = group.folder;
            if (group.examplePaths.length > 0) details.example = group.examplePaths[0];

            findings.push({
                type: 'wazuhFinding',
                severity,
                deviceKey: device.key,
                deviceName: device.name,
                ip: device.ip,
                subject,
                details,
                timeMs: group.lastSeen > 0 ? group.lastSeen : until,
                count: Math.max(1, group.count),
            });
        }
    }

    // ---- silence, reported once until the agent is active again ----
    const offlineReported = new Set(state.offlineReported);
    for (const agent of input.agents ?? []) {
        if (agent.status === 'active') {
            offlineReported.delete(agent.id);
            continue;
        }
        if (!isWazuhAgentOffline(agent, now)) continue;
        if (offlineReported.has(agent.id)) continue;

        offlineReported.add(agent.id);
        const lastSeen = agent.lastSeen ?? 0;
        const device = deviceOf(agent.id, agent.name);
        findings.push({
            type: 'wazuhOffline',
            severity: 'medium',
            deviceKey: device.key,
            deviceName: device.name || agent.name || agent.id,
            ip: device.ip,
            subject: agent.name || agent.id,
            details: {
                agent: agent.name || agent.id,
                agentId: agent.id,
                lastSeen,
                hours: Math.max(1, Math.floor((now - lastSeen) / HOUR_MS)),
            },
            timeMs: now,
            count: 1,
        });
    }

    return {
        findings,
        cursorMs: input.groups === null ? state.cursorMs : until,
        offlineReported: [...offlineReported],
    };
}
