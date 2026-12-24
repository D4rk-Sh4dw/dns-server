// Grouping of Wazuh findings: one bucket per agent, rule and folder.
//
// One aggregation answer is enough: the dashboard shows a short list of
// repeating rule groups instead of hundreds of single documents. File findings
// are split by folder, and documents beyond the 200 path buckets stay visible
// as one group without a folder.
//
// The search function is injected, so this module needs no client import and
// `node --test` can feed fixed answers.

import type {
    WazuhFindingGroup,
    WazuhLevel,
    WazuhMute,
    WazuhNoiseCount,
} from './wazuh-types';
import { WAZUH_NOISE_KINDS } from './wazuh-types.ts';
import { asLevel, asRecord, cleanText, isFiniteNumber, keyText, numberOrZero } from './wazuh-shared.ts';
import {
    noiseCountFilters,
    noiseExclusionQuery,
    type WazuhNoiseContext,
} from './wazuh-noise.ts';
import { muteExclusionQuery } from './wazuh-insights-state.ts';
import { folderCoversSubfolders } from './wazuh-folder.ts';

export const MAX_GROUPS = 200;
const MAX_AGENTS = 50;
const MAX_RULES = 50;
const MAX_PATHS = 200;
const MAX_EXAMPLE_PATHS = 3;
const MAX_TECHNIQUES = 5;
const MAX_INTEGRATION = 120;
const MAX_PATH = 1000;
const MAX_FOLDER_SEGMENTS = 4;

const GROUP_LEVELS: readonly WazuhLevel[] = ['critical', 'high', 'medium'];
const LEVEL_RANK: Record<WazuhLevel, number> = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
    info: 4,
    informational: 5,
};

export interface WazuhGroupsOptions {
    sinceMs: number;
    untilMs: number;
    noise: WazuhNoiseContext;
    mutes?: readonly WazuhMute[];
    /** Restrict to one agent (detail page). */
    agentId?: string | null;
}

export interface WazuhGroupsResult {
    groups: WazuhFindingGroup[];
    truncated: boolean;
    noise: WazuhNoiseCount[];
    mutedCount: number;
}

/** Executes one search; the client binds it to the findings index. */
export type WazuhGroupsSearch = (body: Record<string, unknown>) => Promise<unknown>;

function termInsensitive(field: string, value: string): Record<string, unknown> {
    return { term: { [field]: { value, case_insensitive: true } } };
}

function anyTermInsensitive(
    field: string,
    values: readonly string[]
): Record<string, unknown> {
    return {
        bool: {
            should: values.map(value => termInsensitive(field, value)),
            minimum_should_match: 1,
        },
    };
}

function scopeFilters(options: WazuhGroupsOptions): Record<string, unknown>[] {
    const filters: Record<string, unknown>[] = [
        { range: { '@timestamp': { gte: options.sinceMs, lte: options.untilMs } } },
        anyTermInsensitive('wazuh.rule.level', GROUP_LEVELS),
    ];
    if (options.agentId) filters.push({ term: { 'wazuh.agent.id': options.agentId } });
    return filters;
}

/** The group query: agents > rules > (level, title, integration, technique, paths). */
export function buildGroupsQuery(options: WazuhGroupsOptions): Record<string, unknown> {
    const filters = scopeFilters(options);
    const mustNot: Record<string, unknown>[] = [];
    const noise = noiseExclusionQuery(options.noise, options.agentId ?? null);
    if (noise) mustNot.push(noise);
    const mutes = muteExclusionQuery(options.mutes ?? []);
    if (mutes) mustNot.push(mutes);

    return {
        size: 0,
        track_total_hits: false,
        query: { bool: { filter: filters, must_not: mustNot } },
        aggs: {
            by_agent: {
                terms: { field: 'wazuh.agent.id', size: MAX_AGENTS },
                aggs: {
                    agent_name: { terms: { field: 'wazuh.agent.name', size: 1 } },
                    by_rule: {
                        terms: { field: 'wazuh.rule.id', size: MAX_RULES },
                        aggs: {
                            level: { terms: { field: 'wazuh.rule.level', size: 1 } },
                            title: { terms: { field: 'wazuh.rule.title', size: 1 } },
                            integration: {
                                terms: { field: 'wazuh.integration.name', size: 1 },
                            },
                            technique: {
                                terms: {
                                    field: 'wazuh.rule.mitre.technique.id',
                                    size: MAX_TECHNIQUES,
                                },
                            },
                            first_seen: { min: { field: '@timestamp' } },
                            last_seen: { max: { field: '@timestamp' } },
                            paths: {
                                terms: { field: 'file.path', size: MAX_PATHS },
                                aggs: {
                                    first_seen: { min: { field: '@timestamp' } },
                                    last_seen: { max: { field: '@timestamp' } },
                                },
                            },
                        },
                    },
                },
            },
        },
    };
}

/**
 * The second size:0 query: noise documents per agent and kind (a document
 * counts once, first matching kind wins) and the total muted count.
 */
export function buildGroupsSupportQuery(
    options: WazuhGroupsOptions
): Record<string, unknown> {
    const filters = scopeFilters(options);

    const kinds = noiseCountFilters(options.noise, options.agentId ?? null);
    const kindFilters: Record<string, Record<string, unknown>> = {};
    for (const entry of kinds) kindFilters[entry.kind] = entry.filter;

    const noiseAgg: Record<string, unknown> =
        kinds.length > 0
            ? {
                  terms: { field: 'wazuh.agent.id', size: MAX_AGENTS },
                  aggs: { kinds: { filters: { filters: kindFilters } } },
              }
            : {
                  terms: { field: 'wazuh.agent.id', size: MAX_AGENTS },
                  aggs: { kinds: { filters: { filters: { none: { match_none: {} } } } } },
              };

    return {
        size: 0,
        track_total_hits: false,
        query: { bool: { filter: filters } },
        aggs: {
            noise_by_agent: noiseAgg,
            muted: { filter: muteExclusionQuery(options.mutes ?? []) ?? { match_none: {} } },
        },
    };
}

// ==================== parsing ====================

function sumOther(value: Record<string, unknown> | null): number {
    return numberOrZero(value?.sum_other_doc_count);
}

function firstBucketKey(value: unknown): string {
    const buckets = asRecord(value)?.buckets;
    if (!Array.isArray(buckets) || buckets.length === 0) return '';
    return cleanText(asRecord(buckets[0])?.key, MAX_PATH);
}

function firstNumericBucketKey(value: unknown): string {
    const buckets = asRecord(value)?.buckets;
    if (!Array.isArray(buckets) || buckets.length === 0) return '';
    return keyText(asRecord(buckets[0])?.key, 20);
}

function bucketsOf(value: unknown): Record<string, unknown>[] {
    const buckets = asRecord(value)?.buckets;
    return Array.isArray(buckets)
        ? buckets.map(asRecord).filter((bucket): bucket is Record<string, unknown> => !!bucket)
        : [];
}

function timeValue(value: unknown): number {
    const data = asRecord(value);
    if (!data) return 0;
    if (isFiniteNumber(data.value)) return Math.trunc(data.value);
    const text = typeof data.value_as_string === 'string' ? data.value_as_string : '';
    const time = Date.parse(text);
    return Number.isFinite(time) && time > 0 ? time : 0;
}

/**
 * The folder of one file path: the segment sequence `volumes/<name>/_data`
 * wins wherever it appears, otherwise it is the dirname cut to four segments.
 * "/" stays "/".
 */
export function groupFolder(filePath: string): string {
    const cleaned = typeof filePath === 'string' ? filePath.trim() : '';
    if (!cleaned.startsWith('/')) return '/';

    const segments = cleaned.split('/');
    // Right to left: an inner "volumes" directory may precede the real one.
    for (let index = segments.length - 3; index >= 1; index--) {
        if (segments[index] !== 'volumes') continue;
        if (!segments[index + 1] || segments[index + 2] !== '_data') continue;
        return segments.slice(0, index + 3).join('/');
    }

    const slash = cleaned.lastIndexOf('/');
    const dirname = slash <= 0 ? '/' : cleaned.slice(0, slash);
    if (dirname === '/') return '/';

    const dirSegments = dirname.split('/').filter(Boolean);
    if (dirSegments.length <= MAX_FOLDER_SEGMENTS) return `/${dirSegments.join('/')}`;
    return `/${dirSegments.slice(0, MAX_FOLDER_SEGMENTS).join('/')}`;
}

/**
 * File findings carry the path of any file in the rule title. The suffix is
 * removed once per rule, so every folder group and the leftover share the text.
 */
export function ruleTitleWithoutPath(title: string): string {
    if (!/ - \/.*$/.test(title)) return title;
    const stripped = title.replace(/ - \/.*$/, '');
    return stripped.trim() ? stripped : title;
}

export function groupKey(agentId: string, ruleId: string, folder: string | null): string {
    return `${agentId}:${ruleId}:${folder ?? ''}`;
}

interface FolderGroup {
    count: number;
    firstSeen: number;
    lastSeen: number;
    paths: string[];
    title: string;
}

export interface ParsedGroups {
    groups: WazuhFindingGroup[];
    truncated: boolean;
}

/**
 * Never throws: wrong types, missing buckets and malformed timestamps are
 * skipped. Any capped aggregation marks the list as truncated.
 */
export function parseGroupsResponse(raw: unknown): ParsedGroups {
    const root = asRecord(raw);
    const byAgent = asRecord(asRecord(root?.aggregations)?.by_agent);
    const agentBuckets = Array.isArray(byAgent?.buckets) ? byAgent.buckets : [];

    let truncated = root?.timed_out === true;
    const shards = asRecord(root?._shards);
    if (typeof shards?.failed === 'number' && shards.failed > 0) truncated = true;
    if (sumOther(byAgent) > 0) truncated = true;

    const groups: WazuhFindingGroup[] = [];

    for (const item of agentBuckets) {
        const agentBucket = asRecord(item);
        if (!agentBucket) continue;
        const agentId = keyText(agentBucket.key, 8);
        if (!agentId || !/^\d{1,8}$/.test(agentId)) continue;
        const agentName = cleanText(firstBucketKey(agentBucket.agent_name), 300);

        const byRule = asRecord(agentBucket.by_rule);
        if (sumOther(byRule) > 0) truncated = true;

        for (const ruleItem of bucketsOf(byRule)) {
            const ruleId = keyText(ruleItem.key, 80);
            if (!ruleId) continue;

            const docCount = numberOrZero(ruleItem.doc_count);
            const level = asLevel(firstNumericBucketKey(ruleItem.level)) ?? 'medium';
            const title = cleanText(firstBucketKey(ruleItem.title), 300);
            const integration = cleanText(firstBucketKey(ruleItem.integration), MAX_INTEGRATION);
            const techniques = bucketsOf(ruleItem.technique)
                .map(bucket => cleanText(bucket.key, 20))
                .filter(technique => /^T\d{4}(?:\.\d{3})?$/.test(technique))
                .slice(0, MAX_TECHNIQUES);

            const ruleFirstSeen = timeValue(ruleItem.first_seen);
            const ruleLastSeen = timeValue(ruleItem.last_seen);

            const pathBuckets = bucketsOf(ruleItem.paths);
            const otherPaths = sumOther(asRecord(ruleItem.paths));
            if (otherPaths > 0) truncated = true;
            const baseTitle = pathBuckets.length > 0 ? ruleTitleWithoutPath(title) : title;

            if (pathBuckets.length === 0) {
                if (docCount === 0) continue;
                groups.push({
                    key: groupKey(agentId, ruleId, null),
                    agentId,
                    agentName,
                    ruleId,
                    title,
                    level,
                    techniques,
                    integration,
                    folder: null,
                    examplePaths: [],
                    count: docCount,
                    firstSeen: ruleFirstSeen,
                    lastSeen: ruleLastSeen,
                    mutable: level !== 'critical',
                    coversSubfolders: false,
                });
                continue;
            }

            const folders = new Map<string, FolderGroup>();
            let pathTotal = 0;

            for (const pathBucket of pathBuckets) {
                const filePath = cleanText(pathBucket.key, MAX_PATH);
                if (!filePath) continue;
                const count = numberOrZero(pathBucket.doc_count);
                pathTotal += count;

                const folder = groupFolder(filePath);
                const existing = folders.get(folder);
                if (!existing) {
                    folders.set(folder, {
                        count,
                        firstSeen: timeValue(pathBucket.first_seen) || ruleFirstSeen,
                        lastSeen: timeValue(pathBucket.last_seen) || ruleLastSeen,
                        paths: [filePath],
                        title: baseTitle,
                    });
                    continue;
                }
                existing.count += count;
                const first = timeValue(pathBucket.first_seen);
                const last = timeValue(pathBucket.last_seen);
                if (first > 0 && (existing.firstSeen === 0 || first < existing.firstSeen)) {
                    existing.firstSeen = first;
                }
                if (last > existing.lastSeen) existing.lastSeen = last;
                if (existing.paths.length < MAX_EXAMPLE_PATHS && !existing.paths.includes(filePath)) {
                    existing.paths.push(filePath);
                }
            }

            for (const [folder, entry] of folders) {
                groups.push({
                    key: groupKey(agentId, ruleId, folder),
                    agentId,
                    agentName,
                    ruleId,
                    title: entry.title,
                    level,
                    techniques,
                    integration,
                    folder,
                    examplePaths: entry.paths.slice(0, MAX_EXAMPLE_PATHS),
                    count: entry.count,
                    firstSeen: entry.firstSeen,
                    lastSeen: entry.lastSeen,
                    mutable: level !== 'critical',
                    coversSubfolders: folderCoversSubfolders(folder),
                });
            }

            // Documents beyond the 200 path buckets and documents without any
            // path must not get lost: both end up in one folderless group.
            const remainder = docCount - pathTotal - otherPaths;
            const folderless = otherPaths + (remainder > 0 ? remainder : 0);
            if (folderless > 0) {
                groups.push({
                    key: groupKey(agentId, ruleId, null),
                    agentId,
                    agentName,
                    ruleId,
                    title: baseTitle,
                    level,
                    techniques,
                    integration,
                    folder: null,
                    examplePaths: [],
                    count: folderless,
                    firstSeen: ruleFirstSeen,
                    lastSeen: ruleLastSeen,
                    // A leftover stands for documents of a rule with file paths:
                    // muting it would hide the whole rule.
                    mutable: false,
                    coversSubfolders: false,
                });
            }
        }
    }

    const sorted = groups.sort(
        (a, b) =>
            LEVEL_RANK[a.level] - LEVEL_RANK[b.level] ||
            b.lastSeen - a.lastSeen ||
            a.key.localeCompare(b.key)
    );

    return {
        groups: sorted.slice(0, MAX_GROUPS),
        truncated: truncated || sorted.length > MAX_GROUPS,
    };
}

export function parseGroupsSupport(raw: unknown): {
    noise: WazuhNoiseCount[];
    mutedCount: number;
} {
    const root = asRecord(raw);
    const aggregations = asRecord(root?.aggregations);

    const noise: WazuhNoiseCount[] = [];
    const byAgent = asRecord(aggregations?.noise_by_agent);
    const buckets = Array.isArray(byAgent?.buckets) ? byAgent.buckets : [];
    for (const item of buckets) {
        const bucket = asRecord(item);
        const agentId = cleanText(bucket?.key, 8);
        if (!agentId || !/^\d{1,8}$/.test(agentId)) continue;

        const kinds = asRecord(asRecord(bucket?.kinds)?.buckets);
        for (const kind of WAZUH_NOISE_KINDS) {
            const count = numberOrZero(asRecord(kinds?.[kind])?.doc_count);
            if (count > 0) noise.push({ agentId, kind, count });
        }
    }

    return {
        noise,
        mutedCount: numberOrZero(asRecord(aggregations?.muted)?.doc_count),
    };
}

/** Runs both aggregation queries and merges them. A failing support query only
 * loses the noise/mute counters, never the groups. */
export async function fetchWazuhGroups(
    search: WazuhGroupsSearch,
    options: WazuhGroupsOptions
): Promise<WazuhGroupsResult> {
    const [main, support] = await Promise.allSettled([
        search(buildGroupsQuery(options)),
        search(buildGroupsSupportQuery(options)),
    ]);

    if (main.status === 'rejected') throw main.reason;

    const parsed = parseGroupsResponse(main.value);
    const counters =
        support.status === 'fulfilled'
            ? parseGroupsSupport(support.value)
            : { noise: [], mutedCount: 0 };

    return { ...parsed, ...counters };
}
