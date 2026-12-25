// Finding context for one Wazuh finding group.
//
// Pure logic with an injected search function, like wazuh-search.ts: the API
// route binds the real indexer search, `node --test` feeds fixed answers.
// Every query uses the same noise/mute exclusion as the group itself, so the
// numbers here match the group. One failing part becomes `available: false`
// and never breaks the others; a verdict never changes a level or a light.

import type { WazuhMute } from './wazuh-types';
import { isValidAgentId } from './wazuh-devices.ts';
import { asRecord, cleanText, isFiniteNumber, keyText, numberOrZero } from './wazuh-shared.ts';
import { mutePathClause } from './wazuh-folder.ts';
import { muteExclusionQuery } from './wazuh-mutes.ts';
import {
    buildSequenceLookupQuery,
    isDockerNetworkInterface,
    isSequenceDockerNoise,
    noiseExclusionQuery,
    parseSequenceLookup,
    parseSequenceNoiseCandidates,
    SEQUENCE_EVENTS_INDEX,
    SEQUENCE_LOOKUP_BUDGET,
    type WazuhNoiseContext,
} from './wazuh-noise.ts';
import {
    histogramInterval,
    isValidSearchId,
    parseHistogramResponse,
    parseSearchResponse,
    type DeviceSearchLike,
    type SearchHistogramBucket,
    type WazuhSearchHit,
} from './wazuh-search.ts';
import { buildLoginEventsQuery, parseLoginEventsResponse } from './wazuh-inventory.ts';

export const FINDING_CONTEXT_PAGE_SIZE = 10;
export const FINDING_CONTEXT_MAX_RANGE_MS = 90 * 24 * 60 * 60 * 1000;
export const FINDING_CONTEXT_SURROUNDING_WINDOW_MS = 2 * 60 * 1000;
export const FINDING_CONTEXT_MAX_SURROUNDING = 8;
export const FINDING_CONTEXT_MAX_OTHER_DEVICES = 8;
export const FINDING_CONTEXT_MAX_LOGINS = 5;
export const FINDING_CONTEXT_CANDIDATE_CAP = 50;

const FINDINGS_INDEX = 'wazuh-findings-v5*';
const RULE_ID = /^[A-Za-z0-9._-]{1,128}$/;
const CONTROL = /[\u0000-\u001F\u007F-\u009F]/;

export interface FindingContextInput {
    agentId: string;
    ruleId: string;
    folder: string | null;
    sinceMs: number;
    untilMs: number;
}

export interface FindingContextRequest extends FindingContextInput {
    searchAfter: [number, string] | null;
}

export type ParseFindingContextBodyResult =
    | { ok: true; request: FindingContextRequest }
    | { ok: false; error: 'invalid_input' };

function readFolder(value: unknown): { ok: true; folder: string | null } | { ok: false } {
    if (value === null || value === undefined) return { ok: true, folder: null };
    if (typeof value !== 'string') return { ok: false };
    const trimmed = value.trim();
    if (!trimmed.startsWith('/') || trimmed.length > 1000 || CONTROL.test(trimmed)) return { ok: false };
    const folder = trimmed.length > 1 ? trimmed.replace(/\/+$/, '') : trimmed;
    return { ok: true, folder };
}

function readMs(value: unknown): number | null {
    return isFiniteNumber(value) ? Math.trunc(value) : null;
}

/**
 * Validates POST /api/wazuh/findings/context. The agent id and the rule id
 * reach a query verbatim, so both are checked against fixed patterns; the
 * range must end no later than `nowMs` and span at most 90 days.
 */
export function parseFindingContextBody(body: unknown, nowMs: number): ParseFindingContextBodyResult {
    const invalid: ParseFindingContextBodyResult = { ok: false, error: 'invalid_input' };
    if (!body || typeof body !== 'object' || Array.isArray(body)) return invalid;
    const input = body as Record<string, unknown>;
    if (!isValidAgentId(input.agentId)) return invalid;
    if (typeof input.ruleId !== 'string' || !RULE_ID.test(input.ruleId)) return invalid;
    const folder = readFolder(input.folder);
    if (!folder.ok) return invalid;
    const sinceMs = readMs(input.sinceMs);
    const untilMs = readMs(input.untilMs);
    if (sinceMs === null || untilMs === null || sinceMs <= 0 || untilMs <= sinceMs) return invalid;
    if (untilMs > nowMs || untilMs - sinceMs > FINDING_CONTEXT_MAX_RANGE_MS) return invalid;

    let searchAfter: [number, string] | null = null;
    if (input.searchAfter !== undefined && input.searchAfter !== null) {
        if (!Array.isArray(input.searchAfter) || input.searchAfter.length !== 2) return invalid;
        const ts = readMs(input.searchAfter[0]);
        const id = input.searchAfter[1];
        if (ts === null || ts <= 0 || typeof id !== 'string' || !isValidSearchId(id)) return invalid;
        searchAfter = [ts, id];
    }
    return {
        ok: true,
        request: { agentId: input.agentId, ruleId: input.ruleId, folder: folder.folder, sinceMs, untilMs, searchAfter },
    };
}

// ==================== queries ====================

function scopeFilters(input: FindingContextInput, includeAgent = true): Record<string, unknown>[] {
    const filters: Record<string, unknown>[] = [
        { range: { '@timestamp': { gte: input.sinceMs, lte: input.untilMs } } },
    ];
    if (includeAgent) filters.push({ term: { 'wazuh.agent.id': input.agentId } });
    filters.push({ term: { 'wazuh.rule.id': input.ruleId } });
    if (input.folder !== null) filters.push(mutePathClause(input.folder));
    return filters;
}

function withExclusion(
    filters: Record<string, unknown>[],
    exclusion: Record<string, unknown> | null,
    excludedIds: readonly string[] = []
): Record<string, unknown> {
    const mustNot: Record<string, unknown>[] = [];
    if (exclusion) mustNot.push(exclusion);
    // Confirmed sequence-noise findings are excluded by id, so the count
    // and the item list match the group (which hides them as noise too).
    if (excludedIds.length > 0) mustNot.push({ ids: { values: [...excludedIds] } });
    return { bool: { filter: filters, ...(mustNot.length > 0 ? { must_not: mustNot } : {}) } };
}

/** The noise-or-mute exclusion used by every context query (as `must_not`). */
export function findingContextExclusion(
    noise: WazuhNoiseContext,
    mutes: readonly WazuhMute[],
    agentId: string
): Record<string, unknown> | null {
    const parts = [noiseExclusionQuery(noise, agentId), muteExclusionQuery(mutes)].filter(
        (part): part is Record<string, unknown> => part !== null
    );
    if (parts.length === 0) return null;
    if (parts.length === 1) return parts[0];
    return { bool: { should: parts, minimum_should_match: 1 } };
}

export function buildContextStatsQuery(
    input: FindingContextInput,
    exclusion: Record<string, unknown> | null,
    excludedIds: readonly string[] = []
): Record<string, unknown> {
    return {
        size: 0,
        track_total_hits: true,
        query: withExclusion(scopeFilters(input), exclusion, excludedIds),
        aggs: {
            first_seen: { min: { field: '@timestamp' } },
            last_seen: { max: { field: '@timestamp' } },
            over_time: {
                date_histogram: {
                    field: '@timestamp',
                    fixed_interval: histogramInterval(input.untilMs - input.sinceMs),
                    min_doc_count: 0,
                    extended_bounds: { min: input.sinceMs, max: input.untilMs },
                },
            },
        },
    };
}

function aggTime(value: unknown): number {
    const data = asRecord(value);
    if (!data) return 0;
    if (isFiniteNumber(data.value)) return Math.trunc(data.value);
    const text = typeof data.value_as_string === 'string' ? data.value_as_string : '';
    const time = Date.parse(text);
    return Number.isFinite(time) && time > 0 ? Math.trunc(time) : 0;
}

function hitTotal(raw: unknown): number {
    const hits = asRecord(asRecord(raw)?.hits);
    if (typeof hits?.total === 'number') return numberOrZero(hits.total);
    return numberOrZero(asRecord(hits?.total)?.value);
}

export interface FindingContextStats {
    count: number;
    firstSeen: number;
    lastSeen: number;
    buckets: SearchHistogramBucket[];
}

export function parseContextStats(raw: unknown): FindingContextStats {
    const root = asRecord(raw);
    const aggs = asRecord(root?.aggregations);
    return {
        count: hitTotal(raw),
        firstSeen: aggTime(aggs?.first_seen),
        lastSeen: aggTime(aggs?.last_seen),
        buckets: parseHistogramResponse(raw),
    };
}

export function buildContextItemsQuery(
    input: FindingContextInput,
    exclusion: Record<string, unknown> | null,
    searchAfter: [number, string] | null = null,
    pageSize: number = FINDING_CONTEXT_PAGE_SIZE,
    excludedIds: readonly string[] = []
): Record<string, unknown> {
    return {
        size: pageSize,
        track_total_hits: true,
        sort: [
            { '@timestamp': { order: 'desc', numeric_type: 'date' } },
            { _id: 'asc' },
        ],
        ...(searchAfter ? { search_after: [searchAfter[0], searchAfter[1]] } : {}),
        query: withExclusion(scopeFilters(input), exclusion, excludedIds),
    };
}

export function buildOtherDevicesQuery(
    input: FindingContextInput,
    exclusion: Record<string, unknown> | null
): Record<string, unknown> {
    return {
        size: 0,
        track_total_hits: false,
        query: withExclusion(scopeFilters(input, false), exclusion),
        aggs: {
            by_agent: {
                terms: { field: 'wazuh.agent.id', size: 20 },
                aggs: { name: { terms: { field: 'wazuh.agent.name', size: 1 } } },
            },
        },
    };
}

export interface OtherDevice {
    agentId: string;
    agentName: string;
    count: number;
}

export function parseOtherDevices(raw: unknown, ownAgentId: string): OtherDevice[] {
    const buckets = asRecord(asRecord(asRecord(raw)?.aggregations)?.by_agent)?.buckets;
    if (!Array.isArray(buckets)) return [];
    const devices: OtherDevice[] = [];
    for (const item of buckets) {
        const bucket = asRecord(item);
        const agentId = keyText(bucket?.key, 10);
        if (!/^\d{1,10}$/.test(agentId) || agentId === ownAgentId) continue;
        const nameBuckets = asRecord(bucket?.name)?.buckets;
        const agentName = Array.isArray(nameBuckets) ? cleanText(asRecord(nameBuckets[0])?.key, 300) : '';
        devices.push({ agentId, agentName, count: numberOrZero(bucket?.doc_count) });
    }
    return devices
        .sort((a, b) => b.count - a.count || a.agentId.localeCompare(b.agentId))
        .slice(0, FINDING_CONTEXT_MAX_OTHER_DEVICES);
}

export function buildHiddenNoiseQuery(
    input: FindingContextInput,
    noise: WazuhNoiseContext,
    mutes: readonly WazuhMute[]
): Record<string, unknown> | null {
    const noiseClause = noiseExclusionQuery(noise, input.agentId);
    if (!noiseClause) return null;
    const muteClause = muteExclusionQuery(mutes);
    return {
        size: 0,
        track_total_hits: true,
        query: {
            bool: {
                filter: [...scopeFilters(input), noiseClause],
                ...(muteClause ? { must_not: [muteClause] } : {}),
            },
        },
    };
}

export function buildSequenceNoiseCandidatesQuery(
    input: FindingContextInput,
    exclusion: Record<string, unknown> | null
): Record<string, unknown> {
    return {
        size: FINDING_CONTEXT_CANDIDATE_CAP,
        _source: [
            '@timestamp',
            'interface.name',
            'event.action',
            'event.reason',
            'event.sequence',
            'process.name',
            'process.executable',
        ],
        sort: [{ '@timestamp': { order: 'desc', unmapped_type: 'date' } }],
        query: {
            bool: {
                filter: [
                    ...scopeFilters(input),
                    { prefix: { 'interface.name': 'veth' } },
                    { term: { 'event.action': 'network-interface-modified' } },
                ],
                must_not: [
                    ...(exclusion ? [exclusion] : []),
                    { exists: { field: 'process.name' } },
                    { exists: { field: 'process.executable' } },
                ],
            },
        },
    };
}

export function buildSurroundingQuery(
    input: FindingContextInput,
    anchorMs: number,
    exclusion: Record<string, unknown> | null
): Record<string, unknown> {
    const sinceMs = anchorMs - FINDING_CONTEXT_SURROUNDING_WINDOW_MS;
    const untilMs = anchorMs + FINDING_CONTEXT_SURROUNDING_WINDOW_MS;
    const mustNot: Record<string, unknown>[] = [...(exclusion ? [exclusion] : [])];
    if (input.folder !== null) {
        // Do not repeat the file changes of the group's own folder.
        mustNot.push({
            bool: {
                filter: [
                    { term: { 'wazuh.integration.name': 'wazuh-fim' } },
                    mutePathClause(input.folder),
                ],
            },
        });
    }
    return {
        size: 0,
        track_total_hits: true,
        query: {
            bool: {
                filter: [
                    { range: { '@timestamp': { gte: sinceMs, lte: untilMs } } },
                    { term: { 'wazuh.agent.id': input.agentId } },
                ],
                ...(mustNot.length > 0 ? { must_not: mustNot } : {}),
            },
        },
        aggs: {
            by_title: { terms: { field: 'wazuh.rule.title', size: FINDING_CONTEXT_MAX_SURROUNDING } },
        },
    };
}

export interface SurroundingItem {
    title: string;
    count: number;
}

export function parseSurrounding(raw: unknown): SurroundingItem[] {
    const buckets = asRecord(asRecord(asRecord(raw)?.aggregations)?.by_title)?.buckets;
    if (!Array.isArray(buckets)) return [];
    const items: SurroundingItem[] = [];
    for (const item of buckets) {
        const bucket = asRecord(item);
        const title = cleanText(bucket?.key, 300);
        if (!title) continue;
        items.push({ title, count: numberOrZero(bucket?.doc_count) });
    }
    return items
        .sort((a, b) => b.count - a.count || a.title.localeCompare(b.title))
        .slice(0, FINDING_CONTEXT_MAX_SURROUNDING);
}

// ==================== newest occurrence ====================

export interface ContextProgram {
    name: string;
    executable: string;
    pid: number | null;
    parentPid: number | null;
    parentName: string;
    commandLine: string;
    /** True when the program came from the matching SYSCALL record. */
    fromSystem: boolean;
}

export interface ContextOccurrence {
    time: number;
    title: string;
    level: WazuhSearchHit['level'];
    program: ContextProgram | null;
    user: string | null;
    interfaceName: string | null;
    filePath: string | null;
    sourceIp: string | null;
    destinationIp: string | null;
    outcome: string | null;
    action: string | null;
    reason: string | null;
    sequence: string | null;
    hasProcess: boolean;
}

function fieldValue(hit: WazuhSearchHit, key: string): string | null {
    const entry = hit.fields.find(field => field.key === key);
    return entry && entry.value ? entry.value : null;
}

function intOrNull(value: string | null): number | null {
    if (value === null || !/^-?\d+$/.test(value.trim())) return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
}

/**
 * The newest occurrence in plain parts, from fields that exist only. A
 * missing `process` stays missing here; the sequence lookup may fill it.
 */
export function parseOccurrence(hit: WazuhSearchHit): ContextOccurrence {
    const programKeys = ['process.name', 'process.executable', 'process.pid', 'process.parent.pid', 'process.parent.name', 'process.command_line'];
    const hasProcess = programKeys.some(key => fieldValue(hit, key) !== null);
    const program: ContextProgram | null = hasProcess
        ? {
              name: fieldValue(hit, 'process.name') ?? '',
              executable: fieldValue(hit, 'process.executable') ?? '',
              pid: intOrNull(fieldValue(hit, 'process.pid')),
              parentPid: intOrNull(fieldValue(hit, 'process.parent.pid')),
              parentName: fieldValue(hit, 'process.parent.name') ?? '',
              commandLine: fieldValue(hit, 'process.command_line') ?? '',
              fromSystem: false,
          }
        : null;
    return {
        time: hit.time,
        title: hit.title,
        level: hit.level,
        program,
        user: fieldValue(hit, 'user.effective.name') ?? fieldValue(hit, 'user.name') ?? hit.userName,
        interfaceName: fieldValue(hit, 'interface.name'),
        filePath: fieldValue(hit, 'file.path') ?? hit.filePath,
        sourceIp: fieldValue(hit, 'source.ip') ?? hit.sourceIp,
        destinationIp: fieldValue(hit, 'destination.ip') ?? hit.destinationIp,
        outcome: fieldValue(hit, 'event.outcome'),
        action: fieldValue(hit, 'event.action'),
        reason: fieldValue(hit, 'event.reason') ?? hit.reason,
        sequence: fieldValue(hit, 'event.sequence'),
        hasProcess,
    };
}

/** Fills a missing program from the SYSCALL record of the same sequence. */
export async function enrichOccurrenceWithSequence(
    search: DeviceSearchLike,
    occurrence: ContextOccurrence,
    agentId: string
): Promise<ContextOccurrence> {
    if (occurrence.hasProcess || !occurrence.sequence || occurrence.time <= 0) return occurrence;
    const query = buildSequenceLookupQuery(agentId, occurrence.sequence, occurrence.time);
    if (!query) return occurrence;
    try {
        const lookup = parseSequenceLookup(await search(SEQUENCE_EVENTS_INDEX, query));
        if (!lookup.process) return occurrence;
        return {
            ...occurrence,
            hasProcess: true,
            program: {
                name: lookup.process.name,
                executable: lookup.process.executable,
                pid: lookup.process.pid,
                parentPid: lookup.process.parentPid,
                parentName: lookup.process.parentName,
                commandLine: '',
                fromSystem: true,
            },
        };
    } catch {
        // A failing lookup keeps the occurrence as it is; never guess.
        return occurrence;
    }
}

// ==================== assessment ====================

export type FindingAssessmentVerdict = 'harmless' | 'review' | 'unclear';

export interface FindingAssessment {
    verdict: FindingAssessmentVerdict;
    /** Full translation key of the reason. */
    reasonKey: string;
}

const SNIFFER_PROGRAMS = new Set(['tcpdump', 'tshark', 'wireshark', 'dumpcap', 'ettercap']);

export function isPromiscuousOccurrence(occurrence: ContextOccurrence): boolean {
    if (occurrence.action === 'network-interface-modified') return true;
    if (/promiscuous/i.test(occurrence.reason ?? '')) return true;
    return /promiscuous/i.test(occurrence.title);
}

function programBaseName(program: ContextProgram): string {
    return (program.executable.split('/').pop() || program.name).toLowerCase();
}

/**
 * Pure verdict from the newest occurrence. A vulnerability-detected
 * occurrence is a package inventory match, not an attack, and needs
 * checking; promiscuous mode by dockerd on a Docker interface is likely
 * harmless; a packet sniffer or a physical interface needs checking;
 * everything else stays unclear. The verdict never changes level, light
 * or notifications.
 */
export function assessOccurrence(occurrence: ContextOccurrence): FindingAssessment {
    if (occurrence.action === 'vulnerability-detected') {
        return { verdict: 'review', reasonKey: 'wazuh.context.assessment_vulnerability_reason' };
    }
    if (!isPromiscuousOccurrence(occurrence)) {
        return { verdict: 'unclear', reasonKey: 'wazuh.context.assessment_unknown_reason' };
    }
    const program = occurrence.program;
    const base = program ? programBaseName(program) : '';
    if (program && SNIFFER_PROGRAMS.has(base)) {
        return { verdict: 'review', reasonKey: 'wazuh.context.assessment_sniffer_reason' };
    }
    if (program && base === 'dockerd' && occurrence.interfaceName && isDockerNetworkInterface(occurrence.interfaceName)) {
        return { verdict: 'harmless', reasonKey: 'wazuh.context.assessment_docker_reason' };
    }
    if (occurrence.interfaceName && !isDockerNetworkInterface(occurrence.interfaceName)) {
        return { verdict: 'review', reasonKey: 'wazuh.context.assessment_physical_reason' };
    }
    return { verdict: 'unclear', reasonKey: 'wazuh.context.assessment_unknown_reason' };
}

/** The field that tells one single message apart from the others. */
export function distinguishingField(hit: WazuhSearchHit): { key: string; value: string } | null {
    for (const key of ['interface.name', 'file.path', 'process.name', 'user.name', 'source.ip', 'destination.ip', 'event.action', 'event.reason']) {
        const value = fieldValue(hit, key);
        if (value) return { key, value };
    }
    if (hit.filePath) return { key: 'file.path', value: hit.filePath };
    if (hit.processName) return { key: 'process.name', value: hit.processName };
    if (hit.userName) return { key: 'user.name', value: hit.userName };
    if (hit.sourceIp) return { key: 'source.ip', value: hit.sourceIp };
    return null;
}

/** Search-page link with the same agent, range and rule filters. */
export function findingContextSearchHref(
    input: FindingContextInput,
    extra: { level?: string; integration?: string; title?: string } = {}
): string {
    const params = new URLSearchParams({
        agent: input.agentId,
        range: 'custom',
        from: String(input.sinceMs),
        to: String(input.untilMs),
    });
    if (extra.level) params.set('level', extra.level);
    if (extra.integration) params.set('integration', extra.integration);
    if (extra.title) params.set('ruleTitle', extra.title);
    return `/wazuh/search?${params.toString()}`;
}

// ==================== fetch ====================

export interface FindingContextOptions {
    noise: WazuhNoiseContext;
    mutes?: readonly WazuhMute[];
    /** Sequence look-ups for hidden noise; defaults to the budget of 20. */
    lookupBudget?: number;
}

export interface ContextLogin {
    time: number;
    user: string;
    source: string | null;
    outcome: 'success' | 'failure';
}

export interface FindingContextResult {
    input: FindingContextInput;
    stats: { available: boolean; count: number; firstSeen: number; lastSeen: number; buckets: SearchHistogramBucket[] };
    latest: { available: boolean; occurrence: ContextOccurrence | null };
    assessment: { available: boolean; verdict: FindingAssessmentVerdict | null; reasonKey: string | null };
    items: { available: boolean; hits: WazuhSearchHit[]; nextSearchAfter: [number, string] | null };
    otherDevices: { available: boolean; devices: OtherDevice[] };
    hiddenNoise: { available: boolean; count: number; capped: boolean };
    surrounding: {
        available: boolean;
        anchorMs: number | null;
        items: SurroundingItem[];
        logins: ContextLogin[];
        loginsAvailable: boolean;
    };
}

async function hiddenNoiseFor(
    search: DeviceSearchLike,
    input: FindingContextInput,
    exclusion: Record<string, unknown> | null,
    options: FindingContextOptions
): Promise<{ hiddenNoise: FindingContextResult['hiddenNoise']; sequenceNoiseIds: string[] }> {
    const hiddenQuery = buildHiddenNoiseQuery(input, options.noise, options.mutes ?? []);
    const [staticResult, candidatesResult] = await Promise.allSettled([
        hiddenQuery ? search(FINDINGS_INDEX, hiddenQuery) : Promise.resolve(null),
        search(FINDINGS_INDEX, buildSequenceNoiseCandidatesQuery(input, exclusion)),
    ]);
    const capped = candidatesResult.status === 'rejected';
    if (staticResult.status === 'rejected' || staticResult.value === null) {
        return { hiddenNoise: { available: false, count: 0, capped: true }, sequenceNoiseIds: [] };
    }
    let count = hitTotal(staticResult.value);
    const sequenceNoiseIds: string[] = [];
    if (candidatesResult.status === 'fulfilled') {
        const candidates = parseSequenceNoiseCandidates(candidatesResult.value, FINDING_CONTEXT_CANDIDATE_CAP);
        const budget = Math.max(0, Math.min(options.lookupBudget ?? SEQUENCE_LOOKUP_BUDGET, SEQUENCE_LOOKUP_BUDGET));
        for (const candidate of candidates.slice(0, budget)) {
            if (candidate.time <= 0) continue;
            const query = buildSequenceLookupQuery(input.agentId, candidate.sequence, candidate.time);
            if (!query) continue;
            try {
                const lookup = parseSequenceLookup(await search(SEQUENCE_EVENTS_INDEX, query));
                if (isSequenceDockerNoise(candidate, lookup)) {
                    count += 1;
                    if (candidate.id) sequenceNoiseIds.push(candidate.id);
                }
            } catch {
                // On error the finding stays visible: never count it hidden.
            }
        }
        if (candidates.length > budget) {
            return { hiddenNoise: { available: true, count, capped: true }, sequenceNoiseIds };
        }
    }
    return { hiddenNoise: { available: true, count, capped }, sequenceNoiseIds };
}

export async function fetchWazuhFindingContext(
    search: DeviceSearchLike,
    request: FindingContextRequest,
    options: FindingContextOptions
): Promise<FindingContextResult> {
    // Field validation independent of the wall clock: the route already ran
    // parseFindingContextBody with the real now; re-check the stable parts.
    if (!isValidAgentId(request.agentId) || !RULE_ID.test(request.ruleId) || !readFolder(request.folder).ok) {
        throw new Error('invalid_input');
    }
    if (!isFiniteNumber(request.sinceMs) || !isFiniteNumber(request.untilMs) || request.untilMs <= request.sinceMs) {
        throw new Error('invalid_input');
    }
    const { searchAfter, ...input } = request;
    const exclusion = findingContextExclusion(options.noise, options.mutes ?? [], input.agentId);

    // Sequence-noise first: confirmed dockerd findings are excluded from the
    // stats and the item list, so "How often" matches the group row.
    const hidden = await hiddenNoiseFor(search, input, exclusion, options).catch(
        (): { hiddenNoise: FindingContextResult['hiddenNoise']; sequenceNoiseIds: string[] } => ({
            hiddenNoise: { available: false, count: 0, capped: true },
            sequenceNoiseIds: [],
        })
    );
    const hiddenNoise = hidden.hiddenNoise;
    const sequenceNoiseIds = hidden.sequenceNoiseIds;

    const [statsResult, itemsResult, otherResult] = await Promise.allSettled([
        search(FINDINGS_INDEX, buildContextStatsQuery(input, exclusion, sequenceNoiseIds)),
        search(FINDINGS_INDEX, buildContextItemsQuery(input, exclusion, searchAfter, FINDING_CONTEXT_PAGE_SIZE, sequenceNoiseIds)),
        search(FINDINGS_INDEX, buildOtherDevicesQuery(input, exclusion)),
    ]);

    const stats = statsResult.status === 'fulfilled'
        ? { available: true, ...parseContextStats(statsResult.value) }
        : { available: false, count: 0, firstSeen: 0, lastSeen: 0, buckets: [] as SearchHistogramBucket[] };
    const parsedItems = itemsResult.status === 'fulfilled'
        ? parseSearchResponse(itemsResult.value, FINDING_CONTEXT_PAGE_SIZE)
        : null;
    const items = parsedItems
        ? {
              available: true,
              hits: parsedItems.hits.filter(hit => !sequenceNoiseIds.includes(hit.id)),
              nextSearchAfter: parsedItems.nextSearchAfter,
          }
        : { available: false, hits: [] as WazuhSearchHit[], nextSearchAfter: null as [number, string] | null };
    const otherDevices = otherResult.status === 'fulfilled'
        ? { available: true, devices: parseOtherDevices(otherResult.value, input.agentId) }
        : { available: false, devices: [] as OtherDevice[] };

    let latest: FindingContextResult['latest'] = { available: false, occurrence: null };
    let assessment: FindingContextResult['assessment'] = { available: false, verdict: null, reasonKey: null };
    let surrounding: FindingContextResult['surrounding'] = {
        available: false,
        anchorMs: null,
        items: [],
        logins: [],
        loginsAvailable: false,
    };

    if (items.available && items.hits.length > 0) {
        const occurrence = await enrichOccurrenceWithSequence(search, parseOccurrence(items.hits[0]), input.agentId);
        latest = { available: true, occurrence };
        const verdict = assessOccurrence(occurrence);
        assessment = { available: true, verdict: verdict.verdict, reasonKey: verdict.reasonKey };
        if (occurrence.time > 0) {
            const [aroundResult, loginResult] = await Promise.allSettled([
                search(FINDINGS_INDEX, buildSurroundingQuery(input, occurrence.time, exclusion)),
                search(SEQUENCE_EVENTS_INDEX, buildLoginEventsQuery(input.agentId, occurrence.time - FINDING_CONTEXT_SURROUNDING_WINDOW_MS, occurrence.time + FINDING_CONTEXT_SURROUNDING_WINDOW_MS)),
            ]);
            surrounding = {
                available: aroundResult.status === 'fulfilled',
                anchorMs: occurrence.time,
                items: aroundResult.status === 'fulfilled' ? parseSurrounding(aroundResult.value) : [],
                logins: loginResult.status === 'fulfilled'
                    ? parseLoginEventsResponse(loginResult.value)
                        .slice(0, FINDING_CONTEXT_MAX_LOGINS)
                        .map(event => ({ time: event.time, user: event.user, source: event.source, outcome: event.outcome }))
                    : [],
                loginsAvailable: loginResult.status === 'fulfilled',
            };
        }
    }

    return { input, stats, latest, assessment, items, otherDevices, hiddenNoise, surrounding };
}
