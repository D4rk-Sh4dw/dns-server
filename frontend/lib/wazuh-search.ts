// Search over all findings (wazuh-findings-v5*), newest first.
//
// Pure logic with an injected search function, like wazuh-inventory.ts:
// `node --test` feeds fixed answers, the API route binds the real indexer
// search. Every value that reaches a query is validated here first.

import type { WazuhLevel } from './wazuh-types';
import { WAZUH_LEVELS } from './wazuh-types.ts';
import { asLevel, asRecord, cleanText, keyText, numberOrZero, readPath } from './wazuh-shared.ts';
import { isValidAgentId } from './wazuh-devices.ts';
import { maskCommandLine } from './wazuh-device-extra.ts';

export const SEARCH_PAGE_SIZE = 50;
export const SEARCH_EXPORT_PAGE_SIZE = 1000;
export const SEARCH_TOTAL_CAP = 10_000;
export const SEARCH_EXPORT_MAX = 5_000;
export const SEARCH_MAX_RANGE_MS = 90 * 24 * 60 * 60 * 1000;
export const SEARCH_TEXT_MAX_RANGE_MS = 7 * 24 * 60 * 60 * 1000;
export const SEARCH_MAX_TEXT = 200;
export const SEARCH_TEXT_MAX_WORDS = 5;
export const SEARCH_TEXT_MIN_WORD_LENGTH = 3;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export const SEARCH_RANGES = [
    { id: '1h', ms: HOUR_MS },
    { id: '24h', ms: DAY_MS },
    { id: '7d', ms: 7 * DAY_MS },
    { id: '30d', ms: 30 * DAY_MS },
] as const;

export type SearchRangePreset = (typeof SEARCH_RANGES)[number]['id'] | 'custom';

/**
 * Keyword fields for the free-text search: a word matches as a
 * case-insensitive wildcard on any of these (simple_query_string only
 * matches whole keyword values, so it is not used). `message` is
 * match_only_text and is searched with a match query instead.
 */
export const SEARCH_TEXT_FIELDS = [
    'wazuh.rule.title',
    'event.reason',
    'user.name',
    'process.name',
    'process.command_line',
    'file.path',
    'wazuh.agent.name',
] as const;
export const SEARCH_TEXT_MATCH_FIELD = 'message';

const FINDINGS_INDEX = 'wazuh-findings-v5*';

export interface WazuhSearchFilters {
    agentId: string | null;
    sinceMs: number;
    untilMs: number;
    levels: readonly WazuhLevel[];
    integration: string | null;
    ruleTitle: string | null;
    user: string | null;
    ip: string | null;
    filePath: string | null;
    process: string | null;
    text: string | null;
}

export interface SearchField {
    key: string;
    value: string;
}

export interface WazuhSearchHit {
    id: string;
    index: string;
    time: number;
    agentId: string;
    agentName: string;
    level: WazuhLevel;
    title: string;
    ruleId: string;
    integration: string;
    category: string;
    techniques: string[];
    sourceIp: string | null;
    destinationIp: string | null;
    userName: string | null;
    processName: string | null;
    filePath: string | null;
    /** event.reason as plain text, or null. */
    reason: string | null;
    /** message as plain text, or null. */
    message: string | null;
    /** process.command_line, already masked; '' when absent. */
    commandLine: string;
    /** All source fields, flattened, for the detail view. */
    fields: SearchField[];
    /** event.original as plain text, or null. */
    original: string | null;
}

export interface WazuhSearchResult {
    hits: WazuhSearchHit[];
    /** Count capped at SEARCH_TOTAL_CAP; totalCapped means "more than". */
    total: number;
    totalCapped: boolean;
    /** Sort values of the last hit for the next page, or null at the end. */
    nextSearchAfter: [number, string] | null;
}

export interface SearchHistogramBucket {
    keyMs: number;
    count: number;
}

export type DeviceSearchLike = (index: string, body: Record<string, unknown>) => Promise<unknown>;

// ==================== validation ====================

function isIpv4(value: string): boolean {
    const parts = value.split('.');
    if (parts.length !== 4) return false;
    return parts.every(part => {
        if (!/^\d{1,3}$/.test(part)) return false;
        if (part.length > 1 && part.startsWith('0')) return false;
        return Number(part) <= 255;
    });
}

function isIpv6(value: string): boolean {
    if (!value.includes(':')) return false;
    if (value.includes('::') && value.indexOf('::') !== value.lastIndexOf('::')) return false;
    // Embedded IPv4 tail, e.g. ::ffff:192.0.2.1
    const lastColon = value.lastIndexOf(':');
    const tail = value.slice(lastColon + 1);
    let head = value;
    if (tail.includes('.')) {
        if (!isIpv4(tail)) return false;
        head = value.slice(0, lastColon + 1);
    }
    const groups = head.split(':').filter(Boolean);
    if (groups.some(group => !/^[0-9a-fA-F]{1,4}$/.test(group))) return false;
    if (head.includes('::')) return groups.length <= 7;
    return groups.length === (tail.includes('.') ? 6 : 8);
}

export function isValidIpFilter(value: string): boolean {
    if (typeof value !== 'string' || !value.trim() || value.length > 64) return false;
    const text = value.trim();
    if (!text.includes('/')) return isIpv4(text) || isIpv6(text);
    const parts = text.split('/');
    if (parts.length !== 2 || !/^\d{1,3}$/.test(parts[1])) return false;
    const prefix = Number(parts[1]);
    if (isIpv4(parts[0])) return prefix <= 32;
    if (isIpv6(parts[0])) return prefix <= 128;
    return false;
}

function cleanOrNull(value: unknown, max: number): string | null {
    const text = cleanText(value, max).trim();
    return text || null;
}

export function validateSearchFilters(filters: WazuhSearchFilters): boolean {
    if (!filters || typeof filters !== 'object') return false;
    if (filters.agentId !== null && !isValidAgentId(filters.agentId)) return false;
    if (!Number.isFinite(filters.sinceMs) || !Number.isFinite(filters.untilMs)) return false;
    if (filters.sinceMs < 0 || filters.untilMs <= filters.sinceMs) return false;
    if (filters.untilMs - filters.sinceMs > SEARCH_MAX_RANGE_MS) return false;
    if (!Array.isArray(filters.levels)) return false;
    if (filters.levels.some(level => !(WAZUH_LEVELS as readonly string[]).includes(level))) {
        return false;
    }
    if (filters.integration !== null && (typeof filters.integration !== 'string' || filters.integration.length > 120)) {
        return false;
    }
    if (filters.ruleTitle !== null && (typeof filters.ruleTitle !== 'string' || filters.ruleTitle.length > SEARCH_MAX_TEXT)) {
        return false;
    }
    if (filters.user !== null && (typeof filters.user !== 'string' || filters.user.length > 120)) return false;
    if (filters.process !== null && (typeof filters.process !== 'string' || filters.process.length > 200)) {
        return false;
    }
    if (filters.text !== null && (typeof filters.text !== 'string' || filters.text.length > SEARCH_MAX_TEXT)) {
        return false;
    }
    if (filters.filePath !== null && (typeof filters.filePath !== 'string' || filters.filePath.length > 1000)) {
        return false;
    }
    if (filters.ip !== null && !isValidIpFilter(filters.ip)) return false;
    if (searchTextError(filters)) return false;
    return true;
}

/** Words of a free-text search (at most 5, first ones win), or [] when empty. */
export function searchTextWords(text: string): string[] {
    return text.split(/\s+/).filter(Boolean).slice(0, SEARCH_TEXT_MAX_WORDS);
}

/**
 * Why a free-text search is refused, or null. Every word needs at least
 * SEARCH_TEXT_MIN_WORD_LENGTH characters and the range must be <= 7 days.
 */
export function searchTextError(filters: Pick<WazuhSearchFilters, 'sinceMs' | 'untilMs' | 'text'>): 'text_too_short' | 'text_range_too_large' | null {
    if (!filters.text) return null;
    if (searchTextWords(filters.text).some(word => word.length < SEARCH_TEXT_MIN_WORD_LENGTH)) {
        return 'text_too_short';
    }
    if (filters.untilMs - filters.sinceMs > SEARCH_TEXT_MAX_RANGE_MS) return 'text_range_too_large';
    return null;
}

function termInsensitive(field: string, value: string): Record<string, unknown> {
    return { term: { [field]: { value, case_insensitive: true } } };
}

function anyTermInsensitive(field: string, values: readonly string[]): Record<string, unknown> {
    return {
        bool: { should: values.map(value => termInsensitive(field, value)), minimum_should_match: 1 },
    };
}

function ipQuery(ip: string): Record<string, unknown> {
    // No ip_range in this indexer: a term on an ip field matches a CIDR
    // value as well as an exact address. Source, related or destination.
    return {
        bool: {
            should: [
                { term: { 'source.ip': ip } },
                { term: { 'related.ip': ip } },
                { term: { 'destination.ip': ip } },
            ],
            minimum_should_match: 1,
        },
    };
}

export function escapeWildcard(value: string): string {
    return value.replace(/([\\*?])/g, '\\$1');
}

function bodyText(value: unknown, max: number): string | null {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'string') return null;
    const text = cleanText(value, max).trim();
    return text || null;
}

function bodyMs(value: unknown): number | null {
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

export type ParseSearchBodyResult =
    | { ok: true; filters: WazuhSearchFilters; searchAfter: [number, string] | null; export: boolean }
    | { ok: false; error: 'invalid_filters' | 'text_too_short' | 'text_range_too_large' };

/**
 * Validates a POST JSON body (user, IP and free text must never travel in
 * the URL). Returns a discriminated result; the caller answers 400.
 * `nowMs` is injected so tests stay deterministic.
 */
export function parseSearchBody(body: unknown, nowMs: number): ParseSearchBodyResult {
    const invalid: ParseSearchBodyResult = { ok: false, error: 'invalid_filters' };
    if (!body || typeof body !== 'object' || Array.isArray(body)) return invalid;
    const input = body as Record<string, unknown>;

    let agentId: string | null = null;
    if (input.agentId !== undefined && input.agentId !== null) {
        if (typeof input.agentId !== 'string' || !isValidAgentId(input.agentId)) return invalid;
        agentId = input.agentId;
    }

    const range = input.range;
    if (typeof range !== 'string') return invalid;
    let sinceMs: number;
    let untilMs: number;
    const preset = SEARCH_RANGES.find(entry => entry.id === range);
    if (preset) {
        sinceMs = nowMs - preset.ms;
        untilMs = nowMs;
    } else if (range === 'custom') {
        const from = bodyMs(input.from);
        const to = bodyMs(input.to);
        if (from === null || to === null || to <= from || to > nowMs || to - from > SEARCH_MAX_RANGE_MS) return invalid;
        sinceMs = from;
        untilMs = to;
    } else {
        return invalid;
    }

    const levels: WazuhLevel[] = [];
    if (input.levels !== undefined && input.levels !== null) {
        if (!Array.isArray(input.levels)) return invalid;
        for (const raw of input.levels) {
            const level = asLevel(raw);
            if (!level) return invalid;
            if (!levels.includes(level)) levels.push(level);
        }
    }

    const stringFields: Array<[string, number]> = [
        ['integration', 120],
        ['ruleTitle', SEARCH_MAX_TEXT],
        ['user', 120],
        ['ip', 64],
        ['filePath', 1000],
        ['process', 200],
        ['text', SEARCH_MAX_TEXT],
    ];
    const cleaned: Record<string, string | null> = {};
    for (const [name, max] of stringFields) {
        if (input[name] !== undefined && input[name] !== null && typeof input[name] !== 'string') return invalid;
        cleaned[name] = bodyText(input[name], max);
    }

    let searchAfter: [number, string] | null = null;
    if (input.searchAfter !== undefined && input.searchAfter !== null) {
        if (!Array.isArray(input.searchAfter) || input.searchAfter.length !== 2) return invalid;
        const ts = bodyMs(input.searchAfter[0]);
        const id = input.searchAfter[1];
        if (ts === null || typeof id !== 'string' || !id || id.length > 120 || /[\s/]/.test(id)) return invalid;
        searchAfter = [ts, id];
    }

    let exportFlag = false;
    if (input.export !== undefined) {
        if (typeof input.export !== 'boolean') return invalid;
        exportFlag = input.export;
    }

    const filters: WazuhSearchFilters = {
        agentId,
        sinceMs,
        untilMs,
        levels,
        integration: cleaned.integration,
        ruleTitle: cleaned.ruleTitle,
        user: cleaned.user,
        ip: cleaned.ip,
        filePath: cleaned.filePath,
        process: cleaned.process,
        text: cleaned.text,
    };
    const textError = searchTextError(filters);
    if (textError) return { ok: false, error: textError };
    if (!validateSearchFilters(filters)) return invalid;
    return { ok: true, filters, searchAfter, export: exportFlag };
}

// ==================== queries ====================

export function buildSearchQuery(
    filters: WazuhSearchFilters,
    searchAfter: [number, string] | null = null,
    pageSize: number = SEARCH_PAGE_SIZE
): Record<string, unknown> {
    const queryFilters: Record<string, unknown>[] = [
        { range: { '@timestamp': { gte: filters.sinceMs, lte: filters.untilMs } } },
    ];
    if (filters.agentId) queryFilters.push({ term: { 'wazuh.agent.id': filters.agentId } });
    if (filters.levels.length > 0) queryFilters.push(anyTermInsensitive('wazuh.rule.level', filters.levels));
    if (filters.integration) queryFilters.push(termInsensitive('wazuh.integration.name', filters.integration));
    if (filters.ruleTitle) {
        queryFilters.push({
            wildcard: { 'wazuh.rule.title': { value: `*${escapeWildcard(filters.ruleTitle)}*`, case_insensitive: true } },
        });
    }
    if (filters.user) queryFilters.push(termInsensitive('user.name', filters.user));
    if (filters.ip) queryFilters.push(ipQuery(filters.ip));
    if (filters.filePath) queryFilters.push({ prefix: { 'file.path': filters.filePath } });
    if (filters.process) queryFilters.push(termInsensitive('process.name', filters.process));
    if (filters.text) {
        // All words must match; each word is a bool should of keyword
        // wildcards plus a match on the text field.
        queryFilters.push({
            bool: {
                must: searchTextWords(filters.text).map(word => ({
                    bool: {
                        should: [
                            ...SEARCH_TEXT_FIELDS.map(field => ({
                                wildcard: { [field]: { value: `*${escapeWildcard(word)}*`, case_insensitive: true } },
                            })),
                            { match: { [SEARCH_TEXT_MATCH_FIELD]: { query: word } } },
                        ],
                        minimum_should_match: 1,
                    },
                })),
            },
        });
    }
    return {
        size: pageSize,
        track_total_hits: SEARCH_TOTAL_CAP,
        // @timestamp is date_nanos: numeric_type date makes the sort
        // return milliseconds, which search_after takes back verbatim.
        sort: [
            { '@timestamp': { order: 'desc', numeric_type: 'date' } },
            { _id: 'asc' },
        ],
        ...(searchAfter ? { search_after: [searchAfter[0], searchAfter[1]] } : {}),
        query: { bool: { filter: queryFilters } },
    };
}

export function histogramInterval(rangeMs: number): string {
    if (rangeMs <= HOUR_MS) return '5m';
    if (rangeMs <= DAY_MS) return '1h';
    if (rangeMs <= 7 * DAY_MS) return '6h';
    return '1d';
}

export function buildHistogramQuery(filters: WazuhSearchFilters): Record<string, unknown> {
    // Same filters as the page query, without pagination, so the chart
    // always describes the same result set.
    const page = buildSearchQuery(filters);
    return {
        size: 0,
        track_total_hits: false,
        query: page.query,
        aggs: {
            over_time: {
                date_histogram: {
                    field: '@timestamp',
                    fixed_interval: histogramInterval(filters.untilMs - filters.sinceMs),
                    min_doc_count: 0,
                    extended_bounds: { min: filters.sinceMs, max: filters.untilMs },
                },
            },
        },
    };
}

// ==================== parsing ====================

function parseTimeValue(value: unknown): number {
    if (typeof value !== 'string' || !value.trim()) return 0;
    const time = Date.parse(value);
    return Number.isFinite(time) && time > 0 ? time : 0;
}

function scalarText(value: unknown): string {
    if (typeof value === 'string') return cleanText(value, 500);
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    if (typeof value === 'boolean') return value ? 'true' : 'false';
    if (value === null) return '';
    return '';
}

export function flattenFields(source: Record<string, unknown>, maxEntries = 200): SearchField[] {
    const fields: SearchField[] = [];
    const walk = (value: unknown, key: string): void => {
        if (fields.length >= maxEntries) return;
        // process.args is never sent to the browser.
        if (key === 'process.args') return;
        if (key === 'process.command_line') {
            fields.push({ key, value: maskCommandLine(value) });
            return;
        }
        if (value === null || value === undefined) {
            fields.push({ key, value: '' });
            return;
        }
        if (Array.isArray(value)) {
            const parts = value
                .map(item => (item !== null && typeof item === 'object' ? JSON.stringify(item).slice(0, 200) : scalarText(item)))
                .filter(Boolean);
            fields.push({ key, value: parts.join(', ').slice(0, 500) });
            return;
        }
        if (typeof value === 'object') {
            for (const [childKey, childValue] of Object.entries(value as Record<string, unknown>)) {
                walk(childValue, key ? `${key}.${childKey}` : childKey);
                if (fields.length >= maxEntries) return;
            }
            return;
        }
        fields.push({ key, value: scalarText(value) });
    };
    for (const [key, value] of Object.entries(source)) walk(value, key);
    return fields;
}

function parseOriginal(source: Record<string, unknown>): string | null {
    const value = readPath(source, 'event.original');
    if (typeof value !== 'string') return null;
    const cleaned = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ').trim();
    return cleaned ? cleaned.slice(0, 4000) : null;
}

function parseHit(document: unknown): WazuhSearchHit | null {
    const row = asRecord(document);
    const source = asRecord(row?._source);
    if (!row || !source) return null;
    const id = cleanText(row._id, 120);
    if (!id) return null;
    // Unknown/missing levels and titles stay visible: paging depends on
    // the page length, so a hit must never be dropped here.
    const level = asLevel(readPath(source, 'wazuh.rule.level')) ?? 'info';
    const techniques = (Array.isArray(readPath(source, 'wazuh.rule.mitre.technique.id'))
        ? (readPath(source, 'wazuh.rule.mitre.technique.id') as unknown[])
        : [readPath(source, 'wazuh.rule.mitre.technique.id')]
    )
        .map(value => cleanText(value, 20))
        .filter(technique => /^T\d{4}(?:\.\d{3})?$/.test(technique));
    return {
        id,
        index: cleanText(row._index, 120),
        time: parseTimeValue(source['@timestamp']),
        agentId: cleanText(readPath(source, 'wazuh.agent.id'), 10),
        agentName: cleanText(readPath(source, 'wazuh.agent.name'), 300),
        level,
        title: cleanText(readPath(source, 'wazuh.rule.title'), 300) || 'Ohne Titel',
        ruleId: cleanText(readPath(source, 'wazuh.rule.id'), 40),
        integration: cleanText(readPath(source, 'wazuh.integration.name'), 120),
        category: cleanText(readPath(source, 'wazuh.rule.category'), 300),
        techniques,
        sourceIp: cleanOrNull(readPath(source, 'source.ip'), 64),
        destinationIp: cleanOrNull(readPath(source, 'destination.ip'), 64),
        userName: cleanOrNull(readPath(source, 'user.name'), 120),
        processName: cleanOrNull(readPath(source, 'process.name'), 200),
        filePath: cleanOrNull(readPath(source, 'file.path'), 1000),
        reason: cleanOrNull(readPath(source, 'event.reason'), 1000),
        message: cleanOrNull(readPath(source, 'message'), 1000),
        commandLine: maskCommandLine(readPath(source, 'process.command_line')),
        fields: flattenFields(source),
        original: parseOriginal(source),
    };
}

function sortToSearchAfter(document: unknown, hit: WazuhSearchHit): [number, string] | null {
    const sort = asRecord(document)?.sort;
    if (Array.isArray(sort) && sort.length >= 2) {
        const rawTs = sort[0];
        const rawId = typeof sort[1] === 'string' ? sort[1] : keyText(sort[1], 120);
        const ts = typeof rawTs === 'string' ? parseTimeValue(rawTs) : typeof rawTs === 'number' && rawTs > 0 ? Math.trunc(rawTs) : 0;
        if (ts > 0 && rawId) return [ts, rawId];
    }
    return hit.time > 0 ? [hit.time, hit.id] : null;
}

export function parseSearchResponse(raw: unknown, pageSize: number = SEARCH_PAGE_SIZE): WazuhSearchResult {
    const root = asRecord(raw);
    const hitsRecord = asRecord(root?.hits);
    const documents = Array.isArray(hitsRecord?.hits) ? hitsRecord.hits : [];
    const hits: WazuhSearchHit[] = [];
    let nextSearchAfter: [number, string] | null = null;
    for (const document of documents) {
        const hit = parseHit(document);
        if (!hit) continue;
        hits.push(hit);
        nextSearchAfter = sortToSearchAfter(document, hit);
    }
    const totalRaw = hitsRecord?.total;
    let total = 0;
    let totalCapped = false;
    if (typeof totalRaw === 'number') {
        total = numberOrZero(totalRaw);
    } else {
        const totalObject = asRecord(totalRaw);
        total = numberOrZero(totalObject?.value);
        totalCapped = totalObject?.relation === 'gte';
    }
    return { hits, total, totalCapped, nextSearchAfter: hits.length === pageSize ? nextSearchAfter : null };
}

export function parseHistogramResponse(raw: unknown): SearchHistogramBucket[] {
    const overTime = asRecord(asRecord(asRecord(raw)?.aggregations)?.over_time);
    const buckets = Array.isArray(overTime?.buckets) ? overTime.buckets : [];
    const result: SearchHistogramBucket[] = [];
    for (const bucket of buckets) {
        const row = asRecord(bucket);
        if (!row) continue;
        const keyMs =
            typeof row.key === 'number' && Number.isFinite(row.key)
                ? Math.trunc(row.key)
                : parseTimeValue(typeof row.key_as_string === 'string' ? row.key_as_string : undefined);
        if (keyMs <= 0) continue;
        result.push({ keyMs, count: numberOrZero(row.doc_count) });
    }
    return result.sort((a, b) => a.keyMs - b.keyMs);
}

// ==================== fetchers ====================

export async function fetchWazuhSearch(
    search: DeviceSearchLike,
    filters: WazuhSearchFilters,
    searchAfter: [number, string] | null = null,
    pageSize: number = SEARCH_PAGE_SIZE
): Promise<WazuhSearchResult> {
    if (!validateSearchFilters(filters)) throw new Error(searchTextError(filters) ?? 'invalid_filters');
    return parseSearchResponse(
        await search(FINDINGS_INDEX, buildSearchQuery(filters, searchAfter, pageSize)),
        pageSize
    );
}

export async function fetchWazuhSearchHistogram(
    search: DeviceSearchLike,
    filters: WazuhSearchFilters
): Promise<SearchHistogramBucket[]> {
    if (!validateSearchFilters(filters)) throw new Error('invalid_filters');
    return parseHistogramResponse(await search(FINDINGS_INDEX, buildHistogramQuery(filters)));
}

export function isValidSearchIndex(index: string): boolean {
    // Backing indices only: .ds-wazuh-findings-v5-<stream>-NNNNNN.
    return /^\.ds-wazuh-findings-v5-[a-z-]{1,60}-\d{6}$/.test(index);
}

export function isValidSearchId(id: string): boolean {
    return id.length >= 1 && id.length <= 120 && !/[\s/]/.test(id);
}

export async function fetchWazuhSearchDetail(
    search: DeviceSearchLike,
    index: string,
    id: string
): Promise<WazuhSearchHit | null> {
    if (!isValidSearchIndex(index) || !isValidSearchId(id)) throw new Error('invalid_id');
    const result = parseSearchResponse(
        await search(index, { size: 1, query: { ids: { values: [id] } } })
    );
    return result.hits[0] ?? null;
}

// ==================== CSV export ====================

export function escapeCsvValue(value: string): string {
    // Formula injection: a leading = + - @ (after optional whitespace)
    // would be executed as a formula by a spreadsheet.
    let text = value;
    if (/^\s*[=+\-@]/.test(text)) text = `'${text}`;
    if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
    return text;
}

const CSV_COLUMNS: Array<[string, (hit: WazuhSearchHit) => string]> = [
    ['time', hit => (hit.time > 0 ? new Date(hit.time).toISOString() : '')],
    ['agent_id', hit => hit.agentId],
    ['agent_name', hit => hit.agentName],
    ['level', hit => hit.level],
    ['rule_id', hit => hit.ruleId],
    ['title', hit => hit.title],
    ['integration', hit => hit.integration],
    ['source_ip', hit => hit.sourceIp ?? ''],
    ['destination_ip', hit => hit.destinationIp ?? ''],
    ['user', hit => hit.userName ?? ''],
    ['process', hit => hit.processName ?? ''],
    ['file_path', hit => hit.filePath ?? ''],
    ['command_line', hit => hit.commandLine],
];

export function buildSearchCsv(hits: readonly WazuhSearchHit[]): string {
    const lines = [CSV_COLUMNS.map(([name]) => name).join(',')];
    for (const hit of hits) {
        lines.push(CSV_COLUMNS.map(([, pick]) => escapeCsvValue(pick(hit))).join(','));
    }
    return `${lines.join('\r\n')}\r\n`;
}

/** Pages through search_after until the cap or the end of the result set. */
export async function fetchSearchExport(
    search: DeviceSearchLike,
    filters: WazuhSearchFilters,
    max: number = SEARCH_EXPORT_MAX
): Promise<WazuhSearchHit[]> {
    if (!validateSearchFilters(filters)) throw new Error(searchTextError(filters) ?? 'invalid_filters');
    const limit = Math.min(Math.max(1, Math.trunc(max)), SEARCH_EXPORT_MAX);
    const rows: WazuhSearchHit[] = [];
    const seen = new Set<string>();
    let searchAfter: [number, string] | null = null;
    while (rows.length < limit) {
        const page = await fetchWazuhSearch(search, filters, searchAfter, SEARCH_EXPORT_PAGE_SIZE);
        if (page.hits.length === 0) break;
        for (const hit of page.hits) {
            const key = `${hit.index}:${hit.id}`;
            if (!seen.has(key)) {
                seen.add(key);
                rows.push(hit);
            }
            if (rows.length >= limit) break;
        }
        if (!page.nextSearchAfter || page.hits.length < SEARCH_EXPORT_PAGE_SIZE) break;
        if (page.nextSearchAfter[0] === searchAfter?.[0] && page.nextSearchAfter[1] === searchAfter?.[1]) break;
        searchAfter = page.nextSearchAfter;
    }
    return rows.slice(0, limit);
}
