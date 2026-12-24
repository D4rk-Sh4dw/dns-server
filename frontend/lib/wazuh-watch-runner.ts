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
    fetchWazuhHealth,
    fetchWazuhIntegrations,
    fetchWazuhNoiseContext,
    getWazuhAgentConf,
    wazuhIndexerSearch,
} from './wazuh-client.ts';
import {
    acknowledgeOpsIncidents,
    buildContainerLoopQuery,
    buildContainerNamesQuery,
    buildDiskQuery,
    buildDockerProcessQuery,
    buildFimStateQuery,
    buildSilentCheckQuery,
    CONTAINER_LOOP_LOOKBACK_MS,
    DISK_LOOKBACK_MS,
    DISK_MAX_AGENTS,
    parseContainerLoopHours,
    parseContainerNames,
    parseDiskSamples,
    parseSilentCheckCounts,
    planContainerLoops,
    planDiskIncidents,
    recordDiskSamples,
    SILENT_CHECKS,
    SILENT_LOOKBACK_MS,
    evaluateSilentChecks,
    OPS_EVENTS_INDEX,
    OPS_FIM_STATE_INDEX,
    OPS_INVENTORY_PROCESS_INDEX,
    type OpsResolved,
} from './wazuh-ops-checks.ts';
import { parseAgentConf } from './wazuh-features.ts';
import {
    acknowledgeHealthIncidents,
    planHealthIncidents,
    recordHealthSample,
} from './wazuh-health.ts';
import { loadWazuhOpsState, updateWazuhOpsState } from './wazuh-ops-state.ts';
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

/**
 * Health check for this round: an incident per cause after two failed
 * rounds in a row, recovery acknowledges the incident, and the hourly
 * disk sample feeds the growth estimate.
 */
async function runWazuhHealthCheck(
    config: WazuhConfig,
    agents: readonly WazuhAgent[] | null,
    now: number,
    security: SecurityConfig
): Promise<void> {
    const ops = await loadWazuhOpsState();
    const report = await fetchWazuhHealth(config, now, agents ?? [], ops.samples);
    const plan = planHealthIncidents(ops.health, report, now);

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
    if (plan.resolved.length > 0) {
        await updateSecurityState(restoreDetectorState, current => {
            const incidents = acknowledgeHealthIncidents(current.incidents, plan.resolved);
            return incidents === current.incidents
                ? null
                : { ...current, incidents };
        });
    }

    if (report.disk.usedBytes !== null && report.disk.totalBytes !== null) {
        const samples = recordHealthSample(ops.samples, {
            at: now,
            usedBytes: report.disk.usedBytes,
            totalBytes: report.disk.totalBytes,
        }, now);
        await updateWazuhOpsState(current => ({
            ...current,
            health: plan.next,
            samples: samples.length === current.samples.length && samples.every((s, i) => s.at === current.samples[i]?.at) ? current.samples : samples,
        }));
    } else {
        await updateWazuhOpsState(current => ({ ...current, health: plan.next }));
    }
}

async function applyOpsFindings(findings: Finding[], now: number, security: SecurityConfig): Promise<void> {
    if (findings.length === 0) return;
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

async function acknowledgeOpsResolved(resolved: readonly OpsResolved[]): Promise<void> {
    if (resolved.length === 0) return;
    await updateSecurityState(restoreDetectorState, current => {
        const incidents = acknowledgeOpsIncidents(current.incidents, resolved);
        return incidents === current.incidents ? null : { ...current, incidents };
    });
}

/**
 * Operating-problem checks: container restart loops, device disk space and
 * silent monitoring features. Each part is isolated: a failed query keeps the
 * previous state of that part and never looks like "all fine". Incidents are
 * written before the ops state, as with the other rounds.
 */
async function runWazuhOpsChecks(
    config: WazuhConfig,
    agents: readonly WazuhAgent[] | null,
    inventory: DeviceInventoryFile,
    now: number,
    security: SecurityConfig
): Promise<void> {
    if (!agents || !indexerReady(config)) return;
    const search = wazuhIndexerSearch(config);
    const resolveDevice = (agent: WazuhAgent) => wazuhDevice(inventory, agent, now);

    // 1. Container restart loops (distinct veth cards per hour, last 6 h).
    try {
        const raw = await search(OPS_EVENTS_INDEX, buildContainerLoopQuery(now - CONTAINER_LOOP_LOOKBACK_MS, now));
        const hoursByAgent = parseContainerLoopHours(raw, now);
        const ops = await loadWazuhOpsState();
        let containersByAgent: Record<string, ReturnType<typeof parseContainerNames>[string]> = {};
        // Fetch names when a loop is hot, and for active incidents too, so an
        // incident that began without names gets them on a later round.
        const needNames =
            Object.values(hoursByAgent).some(hours => hours.some(hour => hour.count >= 20)) ||
            Object.values(ops.containerLoops).some(state => state.active);
        if (needNames) {
            try {
                containersByAgent = parseContainerNames(
                    await search(OPS_EVENTS_INDEX, buildContainerNamesQuery(now - CONTAINER_LOOP_LOOKBACK_MS, now))
                );
            } catch {
                // Names are a hint only; the loop itself still counts.
                containersByAgent = {};
            }
        }
        const plan = planContainerLoops({ previous: ops.containerLoops, hoursByAgent, containersByAgent, agents, resolveDevice, now });
        await applyOpsFindings(plan.findings, now, security);
        await acknowledgeOpsResolved(plan.resolved);
        await updateWazuhOpsState(current => ({ ...current, containerLoops: plan.next }));
    } catch {
        console.warn('[Wazuh] Container loop check failed');
    }

    // 2. Device disk space (newest df -P line per agent and mount, last 24 h).
    // One query per active agent (bounded): a single global page of 500 would
    // not reach every device once overlay lines are included.
    try {
        const activeAgents = (agents ?? [])
            .filter(agent => agent.status === 'active')
            .slice(0, DISK_MAX_AGENTS);
        const byKey = new Map<string, ReturnType<typeof parseDiskSamples>[number]>();
        let succeeded = 0;
        for (const agent of activeAgents) {
            try {
                const mounts = parseDiskSamples(
                    await search(OPS_EVENTS_INDEX, buildDiskQuery(now - DISK_LOOKBACK_MS, now, agent.id)),
                    now
                );
                succeeded += 1;
                for (const mount of mounts) {
                    const key = `${mount.agentId}\u0000${mount.mount}`;
                    const existing = byKey.get(key);
                    if (!existing || mount.at > existing.at) byKey.set(key, mount);
                }
            } catch {
                // One failing agent must not lose the others.
            }
        }
        if (activeAgents.length > 0 && succeeded === 0) throw new Error('disk check failed');
        const mounts = [...byKey.values()].sort(
            (a, b) => a.agentId.localeCompare(b.agentId) || a.mount.localeCompare(b.mount)
        );
        const ops = await loadWazuhOpsState();
        const samples = recordDiskSamples(ops.diskSamples, mounts, now);
        const plan = planDiskIncidents({ previous: ops.diskIncidents, mounts, samples, agents, resolveDevice, now });
        await applyOpsFindings(plan.findings, now, security);
        await acknowledgeOpsResolved(plan.resolved);
        await updateWazuhOpsState(current => {
            const diskLatest = { ...current.diskLatest };
            for (const mount of plan.mounts) {
                const list = diskLatest[mount.agentId] ?? [];
                const index = list.findIndex(entry => entry.mount === mount.mount);
                if (index >= 0) list[index] = mount;
                else list.push(mount);
                diskLatest[mount.agentId] = list.slice(0, 40);
            }
            return { ...current, diskIncidents: plan.next, diskSamples: samples, diskLatest };
        });
    } catch {
        console.warn('[Wazuh] Disk check failed');
    }

    // 3. Silent monitoring: switched-on features delivering nothing (hint only).
    try {
        // Settings come from group `default` only; evaluateSilentChecks marks
        // agents of other groups `unknown` instead of judging them by them.
        const settings = parseAgentConf(await getWazuhAgentConf(config, 'default'));
        const countsByFeature: Record<string, Record<string, number> | null> = {};
        for (const definition of SILENT_CHECKS) {
            try {
                // State definitions ignore the 24 h window (no `@timestamp`).
                countsByFeature[definition.feature] = parseSilentCheckCounts(
                    await search(definition.index, buildSilentCheckQuery(definition, now - SILENT_LOOKBACK_MS, now))
                );
            } catch {
                countsByFeature[definition.feature] = null;
            }
        }
        // FIM state: a quiet device has no FIM events, so the current state
        // documents are the second source of truth (no time filter).
        let fimStateCounts: Record<string, number> | null = null;
        try {
            fimStateCounts = parseSilentCheckCounts(await search(OPS_FIM_STATE_INDEX, buildFimStateQuery()));
        } catch {
            fimStateCounts = null;
        }
        // Dockerd presence from the process inventory (no time filter):
        // without dockerd, Docker cannot deliver on this device at all.
        let dockerProcessCounts: Record<string, number> | null = null;
        try {
            dockerProcessCounts = parseSilentCheckCounts(await search(OPS_INVENTORY_PROCESS_INDEX, buildDockerProcessQuery()));
        } catch {
            dockerProcessCounts = null;
        }
        let dockerIntegration: { id: string; enabled: boolean } | null = null;
        try {
            const found = (await fetchWazuhIntegrations(config, 'docker')).find(
                integration => integration.title.trim().toLowerCase() === 'docker'
            );
            if (found) dockerIntegration = { id: found.id, enabled: found.enabled };
        } catch {
            dockerIntegration = null;
        }
        const silentChecks = evaluateSilentChecks({
            settings,
            countsByFeature,
            dockerIntegration,
            agents,
            now,
            fimStateCounts,
            dockerProcessCounts,
        });
        await updateWazuhOpsState(current => ({
            ...current,
            silentChecks,
            dockerIntegration,
            opsCheckedAt: now,
        }));
    } catch {
        console.warn('[Wazuh] Silent monitoring check failed');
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

        // Health and daily retention: own try/catch, never stop the round.
        try {
            await runWazuhHealthCheck(config, agents, now, security);
        } catch {
            console.warn('[Wazuh] Health check failed');
        }
        try {
            await runWazuhOpsChecks(config, agents, inventory, now, security);
        } catch {
            console.warn('[Wazuh] Ops checks failed');
        }
        try {
            const { runWazuhRetention } = await import('./wazuh-retention.ts');
            await runWazuhRetention(now);
        } catch {
            console.warn('[Wazuh] Retention failed');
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
