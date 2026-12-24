// The five-minute Wazuh watch job.
//
// Writes the new incidents to the security state BEFORE the insights cursor,
// so a crash repeats the round instead of losing a finding; the merge key of
// applyFindings prevents a doubled incident. A failing indexer query keeps the
// cursor, a failing agent list only costs the silence check.
//
// This module only reads from Wazuh. It never imports response-actions and
// never changes a device, a block, AdGuard, OPNsense or a DNS record.

import { randomUUID } from 'node:crypto';
import { isIP } from 'node:net';

import { isBuildPhase } from './build-phase.ts';
import { deviceFor } from './device-for.ts';
import { loadDeviceInventory } from './device-inventory.ts';
import type { DeviceInventoryFile } from './device-types.ts';
import { loadSecurityConfig } from './security-config.ts';
import { restoreDetectorState } from './security-rules.ts';
import { applyFindings, updateSecurityState } from './security-store.ts';
import { loadWazuhConfig } from './wazuh-config.ts';
import {
    fetchWazuhAgents,
    fetchWazuhFindingGroups,
    fetchWazuhNoiseContext,
    wazuhIndexerSearch,
} from './wazuh-client.ts';
import { fetchDeviceInventory } from './wazuh-inventory.ts';
import { loadWazuhInsightsState, updateWazuhInsightsState } from './wazuh-insights-state.ts';
import {
    loadWazuhDeviceState,
    pruneWazuhDeviceState,
    updateWazuhDeviceState,
} from './wazuh-device-state.ts';
import { planDeviceChanges } from './wazuh-device-watch.ts';
import { getWazuhExceptionStore } from './wazuh-exceptions.ts';
import {
    planWazuhWatch,
    WAZUH_WATCH_LAG_MS,
    WAZUH_WATCH_MAX_LOOKBACK_MS,
    type WazuhWatchDevice,
} from './wazuh-watch.ts';
import type { WazuhAgent, WazuhFindingGroup, WazuhConfig } from './wazuh-types.ts';
import type { Finding, SecurityConfig } from './security-types.ts';
import type { DeviceAgentState, WazuhDeviceState } from './wazuh-device-state.ts';

type RunGuard = { running: boolean };

function getGuard(): RunGuard {
    const scoped = globalThis as typeof globalThis & { __dnsWazuhWatchGuard?: RunGuard };
    if (!scoped.__dnsWazuhWatchGuard) scoped.__dnsWazuhWatchGuard = { running: false };
    return scoped.__dnsWazuhWatchGuard;
}

function emptyInventory(): DeviceInventoryFile {
    return { version: 1, createdAt: null, devices: {} };
}

function indexerReady(config: { indexerUrl: string; indexerUser: string; indexerPassword: string }): boolean {
    return !!(config.indexerUrl && config.indexerUser && config.indexerPassword);
}

/**
 * The device key of one agent: the owner of its address when the address is
 * usable, otherwise a stable `wazuh:<id>` key with the agent name.
 */
function wazuhDevice(
    inventory: DeviceInventoryFile,
    agent: WazuhAgent,
    now: number
): WazuhWatchDevice {
    const address = agent.ip.trim();
    if (!address || isIP(address) === 0) {
        return { key: `wazuh:${agent.id}`, name: agent.name || agent.id, ip: address };
    }
    const device = deviceFor(inventory, address, now);
    return {
        key: device.key,
        name: device.name || agent.name || agent.id,
        ip: device.ip,
    };
}

const DEVICE_WATCH_INTERVAL_MS = 15 * 60 * 1000;
const DEVICE_WATCH_MAX_AGENTS = 50;

/**
 * Geräteakte round: at most every 15 minutes per agent, active 5.x agents
 * only, at most 50 per round, sequential. Incidents first, then state.
 */
async function runDeviceWatch(
    config: WazuhConfig,
    agents: readonly WazuhAgent[] | null,
    inventory: DeviceInventoryFile,
    now: number,
    security: SecurityConfig
): Promise<void> {
    if (!agents || !indexerReady(config)) return;
    const candidates = agents
        .filter(agent => agent.status === 'active' && /^v?5\./.test(agent.version.trim()))
        .slice(0, DEVICE_WATCH_MAX_AGENTS);
    if (candidates.length === 0) return;

    const state = await loadWazuhDeviceState();
    const search = wazuhIndexerSearch(config);
    const updates = new Map<string, DeviceAgentState>();
    const findings: Finding[] = [];
    for (const agent of candidates) {
        const previous = state.agents[agent.id] ?? null;
        if (previous && now - previous.lastCheckedAt < DEVICE_WATCH_INTERVAL_MS) continue;
        let inventoryData;
        try {
            inventoryData = await fetchDeviceInventory(search, agent.id, now);
        } catch {
            continue; // One failing agent must not stop the others.
        }
        const plan = planDeviceChanges({
            now,
            agentId: agent.id,
            agentName: agent.name,
            previous,
            inventory: inventoryData,
            device: wazuhDevice(inventory, agent, now),
        });
        updates.set(agent.id, plan.next);
        findings.push(...plan.findings);
    }
    if (findings.length > 0) {
        await updateSecurityState(restoreDetectorState, current =>
            applyFindings({
                state: current,
                findings,
                newDomains: [],
                retentionDays: security.retentionDays,
                now,
                createId: () => randomUUID(),
            })
        );
    }
    if (updates.size > 0) {
        await updateWazuhDeviceState(current => {
            const merged: WazuhDeviceState = {
                version: 1,
                agents: { ...current.agents },
            };
            for (const [id, next] of updates) merged.agents[id] = next;
            return pruneWazuhDeviceState(merged, now, agents.map(agent => agent.id));
        });
    }
}

/** One watch round. Safe to call even when Wazuh or the monitor is off. */
export async function runWazuhWatch(now: number = Date.now()): Promise<void> {
    if (isBuildPhase()) return;
    const guard = getGuard();
    if (guard.running) return;
    guard.running = true;

    try {
        const config = await loadWazuhConfig().catch(() => null);
        if (!config) return;

        const security = await loadSecurityConfig().catch(() => null);
        if (!security || !security.enabled) return;

        const state = await loadWazuhInsightsState();
        const inventory = await loadDeviceInventory().catch(() => emptyInventory());

        // A failing agent list must not stop the findings.
        const agents = await fetchWazuhAgents(config).catch(() => null);

        let groups: WazuhFindingGroup[] | null = null;

        if (indexerReady(config)) {
            const until = now - WAZUH_WATCH_LAG_MS;
            const since =
                state.cursorMs === null
                    ? now - WAZUH_WATCH_MAX_LOOKBACK_MS
                    : Math.max(state.cursorMs, now - WAZUH_WATCH_MAX_LOOKBACK_MS);
            // The first run only records a baseline; no findings are created.
            if (state.cursorMs === null) {
                groups = [];
            } else if (until > since) {
                try {
                    const noise = await fetchWazuhNoiseContext(config, since, until);
                    const data = await fetchWazuhFindingGroups(config, {
                        sinceMs: since,
                        untilMs: until,
                        noise,
                        mutes: state.mutes,
                    });
                    groups = data.groups;
                } catch {
                    // The cursor must not move when the indexer answer is missing.
                    groups = null;
                    console.warn('[Wazuh] Group query failed, cursor stays');
                }
            } else {
                groups = [];
            }
        }

        const plan = planWazuhWatch({
            now,
            state,
            groups,
            agents,
            resolveDevice: agent => wazuhDevice(inventory, agent, now),
        });

        // Incidents first: a crash repeats the round instead of losing them.
        if (plan.findings.length > 0) {
            await updateSecurityState(restoreDetectorState, current =>
                applyFindings({
                    state: current,
                    findings: plan.findings,
                    newDomains: [],
                    retentionDays: security.retentionDays,
                    now,
                    createId: () => randomUUID(),
                })
            );
        }

        // Safety watch for dashboard exceptions: a failing query changes
        // nothing and never stops the rest of the round.
        if (indexerReady(config)) {
            // Settle pending entries first: found -> active, not found and
            // older than 15 minutes -> dropped.
            try {
                await (await getWazuhExceptionStore()).settlePending(now);
            } catch {
                console.warn('[Wazuh] Exception settle failed');
            }
            try {
                const exceptions = await getWazuhExceptionStore();
                const safety = await exceptions.runSafetyWatch(
                    now,
                    (agents ?? []).some(agent => agent.status === 'active')
                );
                if (safety.removedIds.length > 0 || safety.failingIds.length > 0) {
                    await updateSecurityState(restoreDetectorState, current =>
                        applyFindings({
                            state: current,
                            findings: [
                                {
                                    type: 'wazuhExceptionRemoved',
                                    severity: safety.failingIds.length > 0 ? 'high' : 'medium',
                                    deviceKey: 'wazuh:exceptions',
                                    deviceName: '',
                                    ip: '',
                                    subject: 'wazuh exceptions',
                                    details: {
                                        count: safety.removedIds.length,
                                        failing: safety.failingIds.length,
                                        reason: 'auto_removed',
                                    },
                                    timeMs: now,
                                    count: safety.removedIds.length,
                                },
                            ],
                            newDomains: [],
                            retentionDays: security.retentionDays,
                            now,
                            createId: () => randomUUID(),
                        })
                    );
                }
            } catch {
                console.warn('[Wazuh] Exception safety watch failed');
            }
        }

        // Geräteakte: own try/catch, never stops the findings part above.
        // Incidents are stored BEFORE the device state file.
        try {
            await runDeviceWatch(config, agents, inventory, now, security);
        } catch {
            console.warn('[Wazuh] Device watch failed');
        }

        // Settle unclear active responses ('pending'/'unknown' older than
        // 15 minutes). A failure here never stops the rest of the round.
        try {
            const { settleWazuhResponses } = await import('./wazuh-response.ts');
            await settleWazuhResponses(now);
        } catch {
            console.warn('[Wazuh] Response settle failed');
        }

        // Then the cursor. Mutes of a concurrent request stay untouched.
        await updateWazuhInsightsState(current => {
            const next = {
                ...current,
                cursorMs: plan.cursorMs,
                offlineReported: plan.offlineReported,
            };
            if (
                next.cursorMs === current.cursorMs &&
                next.offlineReported.length === current.offlineReported.length &&
                next.offlineReported.every((id, index) => id === current.offlineReported[index])
            ) {
                return null;
            }
            return next;
        });
    } catch {
        // Never log backend texts, URLs or credentials.
        console.warn('[Wazuh] Watch round failed');
    } finally {
        guard.running = false;
    }
}
