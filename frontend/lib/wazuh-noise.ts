// Filters for the 95 % of Wazuh findings that are known Docker noise.
//
// The module only builds query fragments and parses the two preparatory
// answers; it never talks to Wazuh itself. A critical finding is never noise:
// every fragment ends with `must_not level = critical`.
//
// Security note: real bootkits live in /boot/efi. EFI hits therefore count as
// noise only after every fetched event.original matched the known
// "Files hidden inside directory" false positive of the rootcheck module.

import type { WazuhNoiseKind } from './wazuh-types';
import { WAZUH_NOISE_KINDS } from './wazuh-types.ts';
import { asRecord, keyText, numberOrZero, readPath } from './wazuh-shared.ts';

export { WAZUH_NOISE_KINDS };
export type { WazuhNoiseKind };

const MAX_AGENTS = 50;
const MAX_PIDS = 50;
const MAX_EFI_HITS = 200;
const MAX_EFI_CANDIDATES = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

const DOCKERD = '/usr/bin/dockerd';
const FIREWALL_ACTIONS = [
    'firewall-rule-added',
    'firewall-rule-modified',
    'firewall-rule-deleted',
] as const;

const CONTAINER_FILE = '.*/containers/[0-9a-f]{64}/.*';

/** Known noise never hides a file below a system directory. */
const SYSTEM_DIRECTORIES = [
    '/etc/',
    '/usr/',
    '/bin/',
    '/sbin/',
    '/lib',
    '/boot/',
    '/root/',
    '/opt/',
] as const;

function systemDirectoryFilter(): Record<string, unknown>[] {
    return SYSTEM_DIRECTORIES.map(prefix => ({ prefix: { 'file.path': prefix } }));
}

/** The known rootcheck false positive, anchored over the whole line. */
export const EFI_HIDDEN_FILES_PATTERN =
    /^Files hidden inside directory '\/boot\/efi(\/[^']*)?'\. Link count does not match number of files \(\d+,1\)\.$/;

/** Input of every noise filter: dockerd pids per agent and verified EFI agents. */
export interface WazuhNoiseContext {
    dockerPids: Map<string, number[]>;
    efiNoiseAgents: Set<string>;
}

export function emptyWazuhNoiseContext(): WazuhNoiseContext {
    return { dockerPids: new Map(), efiNoiseAgents: new Set() };
}

function term(field: string, value: string): Record<string, unknown> {
    return { term: { [field]: value } };
}

function agentScope(agentId: string | null): Record<string, unknown>[] {
    return agentId ? [term('wazuh.agent.id', agentId)] : [];
}

/** A critical finding is never noise and never muted. */
export function criticalLevelTerm(): Record<string, unknown> {
    return {
        term: {
            'wazuh.rule.level': { value: 'critical', case_insensitive: true },
        },
    };
}

/** `bool { filter:[clause], must_not:[critical, ...alsoNot] }`. */
export function guardNotCritical(
    clause: Record<string, unknown>,
    alsoNot: readonly Record<string, unknown>[] = []
): Record<string, unknown> {
    return {
        bool: {
            filter: [clause],
            must_not: [criticalLevelTerm(), ...alsoNot],
        },
    };
}

function should(
    clauses: readonly Record<string, unknown>[]
): Record<string, unknown> | null {
    if (clauses.length === 0) return null;
    if (clauses.length === 1) return clauses[0];
    return { bool: { should: [...clauses], minimum_should_match: 1 } };
}

/**
 * The positive match of one noise kind. Null means the kind does not apply
 * (no known dockerd pid for the agent, no verified EFI agent, ...).
 */
export function noiseKindClause(
    kind: WazuhNoiseKind,
    context: WazuhNoiseContext,
    agentId: string | null = null
): Record<string, unknown> | null {
    switch (kind) {
        case 'docker_firewall': {
            const agents = agentId
                ? context.dockerPids.has(agentId)
                    ? [agentId]
                    : []
                : [...context.dockerPids.keys()];
            const perAgent: Record<string, unknown>[] = [];
            for (const id of agents.slice(0, MAX_AGENTS)) {
                const pids = (context.dockerPids.get(id) ?? []).slice(0, MAX_PIDS);
                if (pids.length === 0 || !/^\d{1,8}$/.test(id)) continue;
                perAgent.push({
                    bool: {
                        filter: [
                            term('wazuh.agent.id', id),
                            term('wazuh.integration.name', 'auditd'),
                            {
                                terms: {
                                    'event.action': [...FIREWALL_ACTIONS],
                                },
                            },
                            {
                                terms: {
                                    // process.parent.pid is a numeric field.
                                    'process.parent.pid': pids,
                                },
                            },
                        ],
                    },
                });
            }
            // Never match by the process name "iptables": only a known dockerd
            // parent pid is evidence that Docker wrote the rule.
            return should(perAgent);
        }

        case 'docker_network':
            return {
                bool: {
                    filter: [
                        term('process.executable', DOCKERD),
                        term('event.action', 'network-interface-modified'),
                        { prefix: { 'interface.name': 'veth' } },
                        ...agentScope(agentId),
                    ],
                },
            };

        case 'docker_files':
            return {
                bool: {
                    must_not: systemDirectoryFilter(),
                    filter: [
                        term('wazuh.integration.name', 'wazuh-fim'),
                        {
                            bool: {
                                should: [
                                    { wildcard: { 'file.path': '*/overlay2/*' } },
                                    { regexp: { 'file.path': CONTAINER_FILE } },
                                    {
                                        wildcard: {
                                            'file.path': '*/network/files/local-kv.db',
                                        },
                                    },
                                ],
                                minimum_should_match: 1,
                            },
                        },
                        ...agentScope(agentId),
                    ],
                },
            };

        case 'database_files':
            return {
                bool: {
                    must_not: systemDirectoryFilter(),
                    filter: [
                        term('wazuh.integration.name', 'wazuh-fim'),
                        {
                            bool: {
                                should: [
                                    { wildcard: { 'file.path': '*/pg_wal/*' } },
                                    { wildcard: { 'file.path': '*-wal' } },
                                    { wildcard: { 'file.path': '*-shm' } },
                                    { wildcard: { 'file.path': '*-journal' } },
                                ],
                                minimum_should_match: 1,
                            },
                        },
                        ...agentScope(agentId),
                    ],
                },
            };

        case 'efi_rootcheck': {
            const agents = agentId
                ? context.efiNoiseAgents.has(agentId)
                    ? [agentId]
                    : []
                : [...context.efiNoiseAgents.keys()];
            const perAgent: Record<string, unknown>[] = [];
            for (const id of agents.slice(0, MAX_AGENTS)) {
                if (!/^\d{1,8}$/.test(id)) continue;
                perAgent.push({
                    bool: {
                        filter: [
                            term('wazuh.agent.id', id),
                            term('wazuh.integration.name', 'wazuh-rootcheck'),
                            term('wazuh.rule.title', 'Rootkit or malware detected'),
                            {
                                bool: {
                                    should: [
                                        term('file.path', '/boot/efi'),
                                        { prefix: { 'file.path': '/boot/efi/' } },
                                    ],
                                    minimum_should_match: 1,
                                },
                            },
                        ],
                    },
                });
            }
            return should(perAgent);
        }

        default:
            return null;
    }
}

/**
 * One self-guarded fragment for all applicable kinds (OR between them, AND
 * with the critical guard). Null when nothing is known to be noise.
 */
export function noiseExclusionQuery(
    context: WazuhNoiseContext,
    agentId: string | null = null
): Record<string, unknown> | null {
    const clauses: Record<string, unknown>[] = [];
    for (const kind of WAZUH_NOISE_KINDS) {
        const clause = noiseKindClause(kind, context, agentId);
        if (clause) clauses.push(clause);
    }
    const combined = should(clauses);
    return combined ? guardNotCritical(combined) : null;
}

/**
 * Ordered filters for the noise count aggregation. Each kind excludes all
 * earlier kinds, so a document that matches two kinds counts once.
 */
export function noiseCountFilters(
    context: WazuhNoiseContext,
    agentId: string | null = null
): Array<{ kind: WazuhNoiseKind; filter: Record<string, unknown> }> {
    const result: Array<{ kind: WazuhNoiseKind; filter: Record<string, unknown> }> = [];
    const earlier: Record<string, unknown>[] = [];
    for (const kind of WAZUH_NOISE_KINDS) {
        const clause = noiseKindClause(kind, context, agentId);
        if (!clause) continue;
        result.push({ kind, filter: guardNotCritical(clause, earlier) });
        earlier.push(clause);
    }
    return result;
}

// ==================== preparatory query: dockerd pids ====================

/** Last seven days of dockerd processes, one pid list per agent. */
export function buildDockerdPidsQuery(untilMs: number): Record<string, unknown> {
    return {
        size: 0,
        query: {
            bool: {
                filter: [
                    {
                        range: {
                            '@timestamp': {
                                gte: untilMs - 7 * DAY_MS,
                                lte: untilMs,
                            },
                        },
                    },
                    term('process.executable', DOCKERD),
                ],
            },
        },
        aggs: {
            by_agent: {
                terms: { field: 'wazuh.agent.id', size: MAX_AGENTS },
                aggs: {
                    pids: { terms: { field: 'process.pid', size: MAX_PIDS } },
                },
            },
        },
    };
}

export function parseDockerdPids(raw: unknown): Map<string, number[]> {
    const root = asRecord(raw);
    const byAgent = asRecord(asRecord(root?.aggregations)?.by_agent);
    const buckets = Array.isArray(byAgent?.buckets) ? byAgent.buckets : [];
    const result = new Map<string, number[]>();

    for (const item of buckets) {
        const bucket = asRecord(item);
        const agentId = keyText(bucket?.key, 8);
        if (!agentId || !/^\d{1,8}$/.test(agentId)) continue;

        const pidAgg = asRecord(bucket?.pids);
        const pidBuckets = Array.isArray(pidAgg?.buckets) ? pidAgg.buckets : [];
        const pids: number[] = [];
        for (const entry of pidBuckets) {
            // process.pid is numeric, so the bucket key arrives as a number.
            const pid = Number(keyText(asRecord(entry)?.key, 20));
            if (!Number.isInteger(pid) || pid <= 0 || pids.includes(pid)) continue;
            pids.push(pid);
            if (pids.length >= MAX_PIDS) break;
        }
        if (pids.length > 0) result.set(agentId, pids);
    }
    return result;
}

// ==================== preparatory query: EFI rootcheck ====================

function efiFilter(agentId: string | null): Record<string, unknown>[] {
    return [
        ...agentScope(agentId),
        term('wazuh.integration.name', 'wazuh-rootcheck'),
        term('wazuh.rule.title', 'Rootkit or malware detected'),
        {
            bool: {
                should: [
                    term('file.path', '/boot/efi'),
                    { prefix: { 'file.path': '/boot/efi/' } },
                ],
                minimum_should_match: 1,
            },
        },
    ];
}

/** Which agents have EFI rootcheck hits inside the window at all. */
export function buildEfiCandidatesQuery(
    sinceMs: number,
    untilMs: number
): Record<string, unknown> {
    return {
        size: 0,
        query: {
            bool: {
                filter: [{ range: { '@timestamp': { gte: sinceMs, lte: untilMs } } }, ...efiFilter(null)],
            },
        },
        aggs: {
            by_agent: {
                terms: { field: 'wazuh.agent.id', size: MAX_AGENTS },
            },
        },
    };
}

export function parseEfiCandidateAgents(raw: unknown): string[] {
    const root = asRecord(raw);
    const byAgent = asRecord(asRecord(root?.aggregations)?.by_agent);
    const buckets = Array.isArray(byAgent?.buckets) ? byAgent.buckets : [];
    const result: string[] = [];
    for (const item of buckets) {
        const agentId = keyText(asRecord(item)?.key, 8);
        if (!agentId || !/^\d{1,8}$/.test(agentId) || result.includes(agentId)) continue;
        result.push(agentId);
        if (result.length >= MAX_EFI_CANDIDATES) break;
    }
    return result;
}

/** Up to 200 hits with the source line needed for the verification. */
export function buildEfiVerifyQuery(
    agentId: string,
    sinceMs: number,
    untilMs: number
): Record<string, unknown> {
    return {
        size: MAX_EFI_HITS,
        _source: ['event.original'],
        query: {
            bool: {
                filter: [{ range: { '@timestamp': { gte: sinceMs, lte: untilMs } } }, ...efiFilter(agentId)],
            },
        },
    };
}

function hitTotal(hits: Record<string, unknown> | null): number {
    const total = hits?.total;
    if (typeof total === 'number') return numberOrZero(total);
    return numberOrZero(asRecord(total)?.value);
}

function originalOf(source: Record<string, unknown>): string {
    const flat = source['event.original'];
    const value = typeof flat === 'string' ? flat : readPath(source, 'event.original');
    return typeof value === 'string' && value.length <= 2000 ? value : '';
}

export function parseEfiVerification(raw: unknown): {
    total: number;
    originals: string[];
    partial: boolean;
} {
    const root = asRecord(raw);
    const hits = asRecord(root?.hits);
    const shards = asRecord(root?._shards);
    const documents = Array.isArray(hits?.hits) ? hits.hits : [];
    const originals: string[] = [];
    for (const document of documents) {
        const source = asRecord(asRecord(document)?._source);
        if (!source) continue;
        originals.push(originalOf(source));
    }
    const failedShards = typeof shards?.failed === 'number' ? shards.failed : 0;
    return {
        total: hitTotal(hits),
        originals,
        partial: root?.timed_out === true || failedShards > 0,
    };
}

/**
 * True only when the complete answer is small enough and every fetched line is
 * the known false positive. One real line or a partial answer refuses the agent.
 */
export function efiHitsAreKnownNoise(
    total: number,
    originals: readonly string[],
    partial: boolean = false
): boolean {
    if (partial) return false;
    if (!Number.isInteger(total) || total <= 0 || total > MAX_EFI_HITS) return false;
    if (originals.length === 0 || originals.length < total) return false;
    return originals.every(original => EFI_HIDDEN_FILES_PATTERN.test(original));
}
