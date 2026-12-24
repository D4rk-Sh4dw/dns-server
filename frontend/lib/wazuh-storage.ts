// Pure logic for storage: index families, old 4.x indices, findings data
// streams and retention.
//
// The delete-by-query body is built in exactly one place and contains only
// a range query on @timestamp. No I/O here. OpenSearch _cat answers carry
// every value as a string; `numericValue` accepts both shapes.

import { asRecord, cleanText, numericValue } from './wazuh-shared.ts';

export const OLD_INDEX_PATTERN = /^restored-wazuh-alerts-4\.x-\d{4}\.\d{2}\.\d{2}$/;
export const RETENTION_DAYS = [30, 90, 180, 365] as const;
export type WazuhRetentionDays = (typeof RETENTION_DAYS)[number];

export interface WazuhIndexRow {
    name: string;
    storeBytes: number;
    docs: number | null;
}

export interface WazuhOldIndex extends WazuhIndexRow {
    date: string;
}

export type StorageFamily =
    | 'findings'
    | 'events'
    | 'inventories'
    | 'rules'
    | 'old'
    | 'other';

export function isOldIndex(name: string): boolean {
    return OLD_INDEX_PATTERN.test(name);
}

export function oldIndexDate(name: string): string | null {
    const match = /^restored-wazuh-alerts-4\.x-(\d{4}\.\d{2}\.\d{2})$/.exec(name);
    return match ? match[1] : null;
}

/** Data stream backing indices start with `.ds-`; classify without it. */
export function classifyIndex(name: string): StorageFamily {
    if (isOldIndex(name)) return 'old';
    const bare = name.startsWith('.ds-') ? name.slice(4) : name;
    if (bare.startsWith('wazuh-findings-v5')) return 'findings';
    if (bare.startsWith('wazuh-events-v5')) return 'events';
    if (bare.startsWith('wazuh-states-') || bare.startsWith('wazuh-inventory')) return 'inventories';
    if (bare.startsWith('wazuh-threatintel-')) return 'rules';
    return 'other';
}

/** Parses GET /_cat/indices?format=json&bytes=b. Wrong types are skipped. */
export function parseCatIndices(raw: unknown): WazuhIndexRow[] {
    const rows = Array.isArray(raw) ? raw : [];
    const result: WazuhIndexRow[] = [];
    const seen = new Set<string>();
    for (const item of rows) {
        const record = asRecord(item);
        if (!record) continue;
        const name = cleanText(record.index, 200);
        if (!name || seen.has(name)) continue;
        seen.add(name);
        const store = numericValue(record['store.size'] ?? record.store_size);
        const docs = numericValue(record['docs.count'] ?? record.docs_count);
        result.push({
            name,
            storeBytes: store !== null && store >= 0 ? store : 0,
            docs: docs !== null && docs >= 0 ? Math.trunc(docs) : null,
        });
    }
    return result;
}

export interface StorageFamilySummary {
    family: StorageFamily;
    indices: number;
    storeBytes: number;
}

export function summarizeFamilies(rows: readonly WazuhIndexRow[]): StorageFamilySummary[] {
    const order: StorageFamily[] = ['findings', 'events', 'inventories', 'rules', 'old', 'other'];
    const byFamily = new Map<StorageFamily, StorageFamilySummary>();
    for (const family of order) {
        byFamily.set(family, { family, indices: 0, storeBytes: 0 });
    }
    for (const row of rows) {
        const summary = byFamily.get(classifyIndex(row.name));
        if (!summary) continue;
        summary.indices += 1;
        summary.storeBytes += row.storeBytes;
    }
    return order.map(family => byFamily.get(family) as StorageFamilySummary);
}

/** Old 4.x indices only, oldest first, with their date and total size. */
export function listOldIndices(rows: readonly WazuhIndexRow[]): {
    indices: WazuhOldIndex[];
    totalBytes: number;
} {
    const indices: WazuhOldIndex[] = [];
    for (const row of rows) {
        const date = oldIndexDate(row.name);
        if (date) indices.push({ ...row, date });
    }
    indices.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
    return {
        indices,
        totalBytes: indices.reduce((sum, row) => sum + row.storeBytes, 0),
    };
}

const FINDINGS_STREAM = /^wazuh-findings-v5-[a-z0-9][a-z0-9-]*$/;

/** True for real findings data streams (never the non-existent bare prefix). */
export function isFindingsStream(name: unknown): name is string {
    return typeof name === 'string' && FINDINGS_STREAM.test(name);
}

/** Findings streams from GET /_data_stream, sorted and de-duplicated. */
export function parseDataStreams(raw: unknown): string[] {
    const streams = asRecord(raw)?.data_streams;
    const items = Array.isArray(streams) ? (streams as unknown[]) : [];
    const names = new Set<string>();
    for (const item of items) {
        const name = cleanText(asRecord(item)?.name, 128);
        if (isFindingsStream(name)) names.add(name);
    }
    return [...names].sort();
}

export function isValidRetentionDays(value: unknown): value is WazuhRetentionDays {
    return (
        typeof value === 'number' &&
        Number.isFinite(value) &&
        (RETENTION_DAYS as readonly number[]).includes(value)
    );
}

export type RetentionInput =
    | { enabled: false; days: WazuhRetentionDays }
    | { enabled: true; days: WazuhRetentionDays; confirmCount: number };

/**
 * Enabling needs a fresh preview count (`confirmCount`) that the server
 * re-checks; disabling only needs the days to remember.
 */
export function parseRetentionInput(value: unknown): RetentionInput | null {
    const data = asRecord(value);
    if (!data || !isValidRetentionDays(data.days)) return null;
    if (data.enabled === false) return { enabled: false, days: data.days };
    if (data.enabled === true) {
        const count = numericValue(data.confirmCount);
        if (count === null || count < 0) return null;
        return { enabled: true, days: data.days, confirmCount: Math.trunc(count) };
    }
    return null;
}

/** A preview is only trusted for 15 minutes. */
export function isPreviewFresh(lastPreviewAt: number | null, now: number): boolean {
    return lastPreviewAt !== null && now - lastPreviewAt >= 0 && now - lastPreviewAt <= 15 * 60 * 1000;
}

/** Absolute cutoff for one preview / one daily run: `now - days`. */
export function retentionCutoffMs(days: WazuhRetentionDays, now: number): number {
    return now - days * 24 * 60 * 60 * 1000;
}

/** The one and only delete-by-query body: a range on @timestamp at a fixed cutoff. */
export function buildDeleteByQueryBody(cutoffMs: number): Record<string, unknown> {
    if (!Number.isFinite(cutoffMs) || cutoffMs <= 0) throw new RangeError('invalid cutoff');
    return {
        query: {
            range: {
                '@timestamp': { lt: cutoffMs, format: 'epoch_millis' },
            },
        },
    };
}

/**
 * The one shared validator for indexer delete_by_query task ids:
 * `<node id>:<number>`, e.g. `oTUltX4IQMOUUVeiohTt8A:12345`.
 */
export function isValidDeleteByQueryTaskId(value: unknown): value is string {
    return typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}:\d{1,20}$/.test(value);
}

export const DELETE_BY_QUERY_PARAMS =
    'conflicts=proceed&wait_for_completion=false&scroll_size=1000&requests_per_second=2000';

/** Task id from a delete_by_query answer, or null when there is none. */
export function parseDeleteByQueryTaskId(raw: unknown): string | null {
    const record = asRecord(raw) ?? asRecord(parseJsonSafe(raw));
    const task = cleanText(record?.task, 128);
    return isValidDeleteByQueryTaskId(task) ? task : null;
}

function parseJsonSafe(raw: unknown): unknown {
    if (typeof raw !== 'string') return null;
    try {
        return JSON.parse(raw) as unknown;
    } catch {
        return null;
    }
}

export type DeleteByQueryTaskStatus =
    | 'completed'
    | 'partial'
    | 'running'
    | 'failed'
    | 'cancelled'
    | 'lost'
    | 'unknown';

function hasFailuresOrConflicts(candidate: Record<string, unknown> | null): boolean {
    if (!candidate) return false;
    const failures = candidate.failures;
    if (Array.isArray(failures) && failures.length > 0) return true;
    if (typeof failures === 'number' && failures > 0) return true;
    const conflicts = candidate.version_conflicts;
    return typeof conflicts === 'number' && conflicts > 0;
}

/** GET /_tasks/<id>: the task object is either the body or nested in `task`. */
export function parseDeleteByQueryTaskStatus(raw: unknown): DeleteByQueryTaskStatus {
    const record = asRecord(raw) ?? asRecord(parseJsonSafe(raw));
    const task = asRecord(record?.task) ?? record;
    const status = cleanText(task?.status, 40).toLowerCase();
    if (status === 'completed' || status === 'complete') {
        // A completed task that dropped documents is partial, not clean.
        const response = asRecord(task?.response) ?? asRecord(record?.response);
        if (
            hasFailuresOrConflicts(response) ||
            hasFailuresOrConflicts(task) ||
            hasFailuresOrConflicts(record)
        ) {
            return 'partial';
        }
        return 'completed';
    }
    if (status === 'running' || status === 'started') return 'running';
    if (status === 'failed' || status === 'failure') return 'failed';
    if (status === 'cancelled' || status === 'canceled') return 'cancelled';
    return 'unknown';
}

export function isRetentionDue(lastRunAt: number | null, now: number): boolean {
    return lastRunAt === null || now - lastRunAt >= 24 * 60 * 60 * 1000;
}

export function retentionSkippedForDisk(usedPercent: number | null): boolean {
    return usedPercent !== null && Number.isFinite(usedPercent) && usedPercent > 90;
}

/** Display form of an index date: `2024.01.15` is shown as `15.01.2024`. */
export function formatOldIndexDate(date: string): string {
    const match = /^(\d{4})\.(\d{2})\.(\d{2})$/.exec(date.trim());
    return match ? `${match[3]}.${match[2]}.${match[1]}` : date;
}

/** Deleting one old index requires typing exactly the date as shown. */
export function isOldIndexDateConfirm(value: unknown, index: string): boolean {
    const date = oldIndexDate(index);
    return (
        typeof value === 'string' &&
        date !== null &&
        value.trim() === formatOldIndexDate(date)
    );
}
