// Short to-do list for the Wazuh page, built from the overview data.
//
// Pure: every number and name is passed in. The list is deliberately short and
// sorts the most urgent work first; it never claims that an attack happened.

import type {
    WazuhAgent,
    WazuhFailedCheck,
    WazuhFindingGroup,
    WazuhLevel,
    WazuhTodo,
    WazuhVulnerablePackage,
} from './wazuh-types';
import { classifyKernelRelease, kernelReleaseFromPackage } from './wazuh-vulnerabilities.ts';

export const MAX_TODOS = 8;
const MAX_NAMES = 5;
const MAX_CHECK_FINDINGS_PER_AGENT = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

const KERNEL_PACKAGE =
    /^linux-(image|headers|modules|azure|aws|gcp|generic|oracle|kvm|virtual|lowlatency)\b/;

const LEVEL_RANK: Record<WazuhLevel, number> = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
    info: 4,
    informational: 5,
};

export interface WazuhTodosInput {
    now: number;
    agents: readonly WazuhAgent[];
    groups: readonly WazuhFindingGroup[];
    vulnerablePackages: readonly WazuhVulnerablePackage[];
    failedChecks: readonly WazuhFailedCheck[];
    /** Manager API version, e.g. "5.0.0"; null when unknown. */
    managerVersion: string | null;
    /** Running kernel per agent id (host.os.kernel); missing = unknown. */
    runningKernels?: Readonly<Record<string, string>>;
    /** Switched-on features delivering nothing, per agent id. Hint only. */
    silentFeatures?: Readonly<Record<string, readonly string[]>>;
}

function worstLevel(levels: readonly WazuhLevel[]): WazuhLevel {
    let worst: WazuhLevel = 'informational';
    for (const level of levels) {
        if (LEVEL_RANK[level] < LEVEL_RANK[worst]) worst = level;
    }
    return worst;
}

function namesByWorst(
    packages: readonly WazuhVulnerablePackage[],
    max: number = MAX_NAMES
): string[] {
    const sorted = packages
        .slice()
        .sort(
            (a, b) =>
                LEVEL_RANK[a.worst] - LEVEL_RANK[b.worst] ||
                a.packageName.localeCompare(b.packageName)
        );
    const names: string[] = [];
    for (const entry of sorted) {
        if (!entry.packageName || names.includes(entry.packageName)) continue;
        names.push(entry.packageName);
        if (names.length >= max) break;
    }
    return names;
}

function sumCounts(packages: readonly WazuhVulnerablePackage[]): number {
    let total = 0;
    for (const entry of packages) total += Math.max(0, Math.trunc(entry.count));
    return total;
}

function isAgentOffline(agent: WazuhAgent, now: number): boolean {
    return (
        agent.status === 'disconnected' &&
        agent.lastSeen !== null &&
        now - agent.lastSeen > DAY_MS
    );
}

/** All to-dos, sorted by level and count, capped at eight. */
export function buildWazuhTodos(input: WazuhTodosInput): WazuhTodo[] {
    const todos: WazuhTodo[] = [];
    const agentById = new Map(input.agents.map(agent => [agent.id, agent]));
    const nameOf = (agentId: string): string =>
        agentById.get(agentId)?.name || agentId;

    // ---- vulnerable packages ----
    const packagesByAgent = new Map<string, WazuhVulnerablePackage[]>();
    for (const entry of input.vulnerablePackages) {
        if (!entry.agentId) continue;
        const list = packagesByAgent.get(entry.agentId);
        if (list) list.push(entry);
        else packagesByAgent.set(entry.agentId, [entry]);
    }

    for (const [agentId, packages] of packagesByAgent) {
        const kernel = packages.filter(entry => KERNEL_PACKAGE.test(entry.packageName));
        const other = packages.filter(entry => !KERNEL_PACKAGE.test(entry.packageName));

        if (kernel.length > 0) {
            const running = input.runningKernels?.[agentId]?.trim() || '';
            // Same classification as the vulnerability tab: only older
            // same-flavour releases can go; newer ones wait for a restart
            // and other flavours need a hand check.
            const unused: string[] = [];
            const newer: string[] = [];
            const otherFlavour: string[] = [];
            if (running) {
                for (const entry of kernel) {
                    const release = kernelReleaseFromPackage(entry.packageName);
                    if (!release) continue;
                    const bucket =
                        classifyKernelRelease(release, running) === 'old'
                            ? unused
                            : classifyKernelRelease(release, running) === 'newer'
                              ? newer
                              : classifyKernelRelease(release, running) === 'other_flavour'
                                ? otherFlavour
                                : null;
                    if (bucket && !bucket.includes(release)) bucket.push(release);
                }
                unused.sort();
                newer.sort();
                otherFlavour.sort();
            }
            todos.push({
                id: `update_kernel:${agentId}`,
                kind: 'update_kernel',
                agentId,
                agentName: nameOf(agentId),
                level: worstLevel(kernel.map(entry => entry.worst)),
                count: sumCounts(kernel),
                names: namesByWorst(kernel),
                ...(running
                    ? {
                          runningKernel: running,
                          unusedKernels: unused,
                          newerKernels: newer,
                          otherFlavourKernels: otherFlavour,
                      }
                    : {}),
            });
        }
        if (other.length > 0) {
            todos.push({
                id: `update_packages:${agentId}`,
                kind: 'update_packages',
                agentId,
                agentName: nameOf(agentId),
                level: worstLevel(other.map(entry => entry.worst)),
                count: other.length,
                names: namesByWorst(other),
            });
        }
    }

    // ---- important finding groups, at most three per agent ----
    const perAgent = new Map<string, number>();
    const important = input.groups
        .filter(group => group.level === 'critical' || group.level === 'high')
        .slice()
        .sort(
            (a, b) =>
                LEVEL_RANK[a.level] - LEVEL_RANK[b.level] ||
                b.count - a.count ||
                a.key.localeCompare(b.key)
        );

    for (const group of important) {
        const used = perAgent.get(group.agentId) ?? 0;
        if (used >= MAX_CHECK_FINDINGS_PER_AGENT) continue;
        perAgent.set(group.agentId, used + 1);
        todos.push({
            id: `check_finding:${group.key}`,
            kind: 'check_finding',
            agentId: group.agentId,
            agentName: group.agentName || nameOf(group.agentId),
            level: group.level,
            count: group.count,
            names: group.title ? [group.title] : [group.ruleId],
            groupKey: group.key,
        });
    }

    // ---- silent agents ----
    for (const agent of input.agents) {
        if (!isAgentOffline(agent, input.now)) continue;
        const days = Math.floor((input.now - (agent.lastSeen ?? input.now)) / DAY_MS);
        todos.push({
            id: `agent_offline:${agent.id}`,
            kind: 'agent_offline',
            agentId: agent.id,
            agentName: agent.name || agent.id,
            level: 'medium',
            count: Math.max(1, days),
            names: [],
        });
    }

    // ---- failed configuration checks ----
    const checksByAgent = new Map<string, string[]>();
    for (const check of input.failedChecks) {
        if (!check.agentId) continue;
        const titles = checksByAgent.get(check.agentId);
        if (titles) titles.push(check.title);
        else checksByAgent.set(check.agentId, [check.title]);
    }
    for (const [agentId, titles] of checksByAgent) {
        const names: string[] = [];
        for (const title of titles) {
            if (!title || names.includes(title)) continue;
            names.push(title);
            if (names.length >= MAX_NAMES) break;
        }
        todos.push({
            id: `config_checks:${agentId}`,
            kind: 'config_checks',
            agentId,
            agentName: nameOf(agentId),
            level: 'low',
            count: titles.length,
            names,
        });
    }

    // ---- silent monitoring (hint only, never an incident) ----
    if (input.silentFeatures) {
        for (const [agentId, features] of Object.entries(input.silentFeatures)) {
            const unique = [...new Set(features.filter(feature => typeof feature === 'string' && feature))].slice(0, MAX_NAMES);
            if (unique.length === 0) continue;
            todos.push({
                id: `silent_monitoring:${agentId}`,
                kind: 'silent_monitoring',
                agentId,
                agentName: nameOf(agentId),
                level: 'low',
                count: unique.length,
                names: unique,
            });
        }
    }

    // ---- outdated agent on a 5.x manager ----
    const managerIs5 = /^v?5\./.test((input.managerVersion ?? '').trim());
    if (managerIs5) {
        for (const agent of input.agents) {
            const version = agent.version.trim();
            if (!/^v?4\./.test(version)) continue;
            todos.push({
                id: `update_agent:${agent.id}`,
                kind: 'update_agent',
                agentId: agent.id,
                agentName: agent.name || agent.id,
                level: 'info',
                count: 1,
                names: [version],
            });
        }
    }

    return todos
        .sort(
            (a, b) =>
                LEVEL_RANK[a.level] - LEVEL_RANK[b.level] ||
                b.count - a.count ||
                a.id.localeCompare(b.id)
        )
        .slice(0, MAX_TODOS);
}
