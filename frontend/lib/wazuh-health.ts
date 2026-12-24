// Pure parsing and evaluation of the Wazuh health check.
//
// The client fetches the raw answers; everything that decides "ok", "info",
// "warn" or "problem" lives here so `node --test` can cover it with missing
// and null fields. A part that could not be read is 'unknown', never 'ok'.

import type { Finding } from './security-types';
import type { WazuhAgent } from './wazuh-types';
import { asRecord, cleanText, isFiniteNumber, numericValue } from './wazuh-shared.ts';

export type WazuhHealthState = 'ok' | 'info' | 'warn' | 'problem' | 'unknown';

export interface WazuhHealthPart {
    state: WazuhHealthState;
    /** Short machine-readable detail, never backend text. */
    detail: string;
}

export interface WazuhDiskInfo {
    usedBytes: number | null;
    totalBytes: number | null;
    usedPercent: number | null;
}

export interface WazuhGrowthInfo {
    available: boolean;
    bytesPerDay: number | null;
    daysUntilFull: number | null;
}

export interface WazuhRulesInfo {
    status: string | null;
    localOffset: number | null;
    remoteOffset: number | null;
    updatedAt: number | null;
    pendingSyncPhases: number | null;
}

export interface WazuhHealthReport {
    generatedAt: number;
    manager: WazuhHealthPart;
    indexer: WazuhHealthPart;
    disk: WazuhDiskInfo & { state: WazuhHealthState };
    growth: WazuhGrowthInfo;
    rules: WazuhRulesInfo & { state: WazuhHealthState };
    /** Last received event per active agent, agentId -> epoch ms. */
    lastEventByAgent: Record<string, number>;
    /** Active agents without an event for 24 h: a hint only, never a problem. */
    quietAgents: string[];
    /** Cause ids that are currently problems: manager, indexer, disk, rules. */
    problems: string[];
}

export interface HealthSample {
    at: number;
    usedBytes: number;
    totalBytes: number;
}

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

function firstAffected(raw: unknown): Record<string, unknown> | null {
    const data = asRecord(asRecord(raw)?.data);
    const items = Array.isArray(data?.affected_items) ? data.affected_items : [];
    return asRecord(items[0]) ?? asRecord(data) ?? null;
}

function statusOf(record: Record<string, unknown> | null): string {
    if (!record) return '';
    const candidates = [
        record.status,
        asRecord(record.cluster)?.status,
        asRecord(record.data)?.status,
    ];
    for (const candidate of candidates) {
        if (typeof candidate === 'string' && candidate.trim()) return candidate.trim();
    }
    return '';
}

/** GET /cluster/status -> {"data":{"running":"yes"},"error":0}. */
export function parseClusterStatus(raw: unknown): WazuhHealthPart {
    const record = asRecord(raw);
    if (!record) return { state: 'unknown', detail: 'no_answer' };
    if (typeof record.error === 'number' && record.error !== 0) {
        return { state: 'problem', detail: 'error' };
    }
    const data = asRecord(record.data);
    if (data && typeof data.running === 'string') {
        return data.running === 'yes'
            ? { state: 'ok', detail: 'running' }
            : { state: 'problem', detail: 'not_running' };
    }
    const status = statusOf(firstAffected(raw));
    if (/^enabled$/i.test(status)) return { state: 'ok', detail: 'enabled' };
    if (status) return { state: 'problem', detail: 'not_enabled' };
    return { state: 'unknown', detail: 'no_answer' };
}

/** GET /cluster/healthcheck: affected manager entries, no failed items. */
export function parseClusterHealthcheck(raw: unknown): WazuhHealthPart {
    const record = asRecord(raw);
    if (!record) return { state: 'unknown', detail: 'no_answer' };
    if (typeof record.error === 'number' && record.error !== 0) {
        return { state: 'problem', detail: 'error' };
    }
    const data = asRecord(record.data);
    if (!data) return { state: 'unknown', detail: 'no_answer' };
    if (typeof data.error === 'number' && data.error !== 0) {
        return { state: 'problem', detail: 'error' };
    }
    const failed = numericValue(data.total_failed_items);
    if (failed !== null && failed > 0) return { state: 'problem', detail: 'failed_items' };
    const items = Array.isArray(data.affected_items) ? data.affected_items : [];
    if (items.length > 0) return { state: 'ok', detail: 'healthy' };
    return { state: 'unknown', detail: 'no_answer' };
}

/** GET /_cluster/health: yellow is normal on one node (info), red is a problem. */
export function parseIndexerHealth(raw: unknown): WazuhHealthPart {
    const record = asRecord(raw);
    if (!record) return { state: 'unknown', detail: 'no_answer' };
    const status = cleanText(record.status, 20).toLowerCase();
    if (status === 'green') return { state: 'ok', detail: 'green' };
    if (status === 'yellow') return { state: 'info', detail: 'yellow' };
    if (status === 'red') return { state: 'problem', detail: 'red' };
    return { state: 'unknown', detail: 'no_status' };
}

function bytesOf(value: unknown): number | null {
    const numeric = numericValue(value);
    return numeric !== null && numeric >= 0 ? numeric : null;
}

/**
 * GET /_cat/allocation?format=json&bytes=b: flat dotted string keys.
 * UNASSIGNED rows carry null values and are skipped.
 */
export function parseAllocation(raw: unknown): WazuhDiskInfo {
    const rows = Array.isArray(raw) ? raw : [];
    let used = 0;
    let total = 0;
    let seen = false;
    let percentSum = 0;
    let percentCount = 0;
    for (const item of rows) {
        const record = asRecord(item);
        if (!record) continue;
        const rowUsed = bytesOf(record['disk.used']);
        const rowTotal = bytesOf(record['disk.total']);
        if (rowUsed !== null && rowTotal !== null) {
            seen = true;
            used += rowUsed;
            total += rowTotal;
        }
        const percent = bytesOf(record['disk.percent']);
        if (percent !== null) {
            percentSum += percent;
            percentCount += 1;
        }
    }
    if (!seen) {
        return {
            usedBytes: null,
            totalBytes: null,
            usedPercent: percentCount ? percentSum / percentCount : null,
        };
    }
    return {
        usedBytes: used,
        totalBytes: total,
        usedPercent: total > 0 ? (used / total) * 100 : null,
    };
}

/** Disk state: warn at 80 %, problem at 88 %. Unknown when no numbers. */
export function diskState(info: WazuhDiskInfo): WazuhHealthState {
    if (info.usedPercent === null || !Number.isFinite(info.usedPercent)) return 'unknown';
    if (info.usedPercent >= 88) return 'problem';
    if (info.usedPercent >= 80) return 'warn';
    return 'ok';
}

/** Growth from hourly samples over the last 7 days; needs >= 24 h of span. */
export function computeDiskGrowth(
    samples: readonly HealthSample[],
    totalBytes: number | null,
    now: number
): WazuhGrowthInfo {
    const valid = samples
        .filter(
            sample =>
                isFiniteNumber(sample.at) &&
                isFiniteNumber(sample.usedBytes) &&
                sample.usedBytes >= 0 &&
                sample.at <= now &&
                now - sample.at <= 7 * DAY_MS
        )
        .slice()
        .sort((a, b) => a.at - b.at);
    if (valid.length < 2) return { available: false, bytesPerDay: null, daysUntilFull: null };
    const first = valid[0];
    const last = valid[valid.length - 1];
    const spanMs = last.at - first.at;
    if (spanMs < DAY_MS) return { available: false, bytesPerDay: null, daysUntilFull: null };
    const bytesPerDay = ((last.usedBytes - first.usedBytes) / spanMs) * DAY_MS;
    let daysUntilFull: number | null = null;
    if (bytesPerDay > 0 && totalBytes !== null && totalBytes > last.usedBytes) {
        daysUntilFull = Math.ceil((totalBytes - last.usedBytes) / bytesPerDay);
    }
    return { available: true, bytesPerDay, daysUntilFull };
}

/**
 * All .wazuh-cti-consumers documents (ruleset, iocs, vulnerabilities, global).
 * Consumer documents carry status/local_offset/remote_offset/
 * pending_sync_phases (an array); the aggregate is the worst of them.
 * Missing fields stay null. A single hit is handled the same way.
 */
export function parseCtiConsumers(raw: unknown): WazuhRulesInfo {
    const hits = asRecord(asRecord(raw)?.hits);
    const documents = Array.isArray(hits?.hits) ? hits.hits : [];
    const consumers = documents
        .map(document => asRecord(asRecord(document)?._source))
        .filter((source): source is Record<string, unknown> => source !== null);
    const withOffsets = consumers.filter(
        source => bytesOf(source.local_offset) !== null || bytesOf(source.remote_offset) !== null
    );
    if (withOffsets.length === 0) {
        return {
            status: null,
            localOffset: null,
            remoteOffset: null,
            updatedAt: null,
            pendingSyncPhases: null,
        };
    }
    let status: string | null = null;
    let pendingSyncPhases = 0;
    let updatedAt: number | null = null;
    const locals: number[] = [];
    const remotes: number[] = [];
    for (const source of withOffsets) {
        const rawStatus = typeof source.status === 'string' ? cleanText(source.status, 40) : '';
        if (rawStatus && rawStatus.toLowerCase() !== 'ready' && !status) status = rawStatus;
        const local = bytesOf(source.local_offset);
        const remote = bytesOf(source.remote_offset);
        if (local !== null) locals.push(local);
        if (remote !== null) remotes.push(remote);
        const pending = Array.isArray(source.pending_sync_phases)
            ? source.pending_sync_phases.length
            : bytesOf(source.pending_sync_phases);
        if (pending !== null) pendingSyncPhases += pending;
        const updated = typeof source.updated_at === 'string' ? Date.parse(source.updated_at) : NaN;
        if (Number.isFinite(updated) && (updatedAt === null || updated > updatedAt)) {
            updatedAt = updated;
        }
    }
    return {
        status: status ?? 'ready',
        localOffset: locals.length ? Math.min(...locals) : null,
        remoteOffset: remotes.length ? Math.max(...remotes) : null,
        updatedAt,
        pendingSyncPhases,
    };
}

/** Kept for single-document callers; aggregates like parseCtiConsumers. */
export const parseCtiConsumer = parseCtiConsumers;

export function rulesState(rules: WazuhRulesInfo): WazuhHealthState {
    if (!rules.status && rules.localOffset === null && rules.remoteOffset === null) {
        return 'unknown';
    }
    const status = (rules.status ?? '').toLowerCase();
    if (['error', 'failed', 'outdated', 'broken', 'not_ready'].includes(status)) return 'problem';
    if ((rules.pendingSyncPhases ?? 0) > 0) return 'problem';
    if (rules.localOffset !== null && rules.remoteOffset !== null && rules.localOffset < rules.remoteOffset) {
        return 'warn';
    }
    return 'ok';
}

/** Aggregation answer: agentId -> newest @timestamp in ms. */
export function parseLastEventTimes(raw: unknown): Record<string, number> {
    const aggregations = asRecord(asRecord(raw)?.aggregations);
    const byAgent = asRecord(aggregations?.by_agent);
    const buckets = Array.isArray(byAgent?.buckets) ? byAgent.buckets : [];
    const result: Record<string, number> = {};
    for (const item of buckets) {
        const bucket = asRecord(item);
        const agentId = cleanText(bucket?.key, 16);
        const latest = asRecord(bucket?.latest);
        const value = latest?.value;
        if (agentId && isFiniteNumber(value) && value > 0) result[agentId] = value;
    }
    return result;
}

/** Keeps at most one sample per hour, only the last 7 days. */
export function recordHealthSample(
    samples: readonly HealthSample[],
    sample: HealthSample,
    now: number
): HealthSample[] {
    if (!isFiniteNumber(sample.at) || !isFiniteNumber(sample.usedBytes) || !isFiniteNumber(sample.totalBytes)) {
        return [...samples];
    }
    const hourStart = Math.floor(sample.at / HOUR_MS) * HOUR_MS;
    const kept = samples.filter(
        entry => Math.floor(entry.at / HOUR_MS) * HOUR_MS !== hourStart && now - entry.at <= 7 * DAY_MS
    );
    return [...kept, { ...sample }].sort((a, b) => a.at - b.at);
}

export interface HealthParts {
    manager: WazuhHealthPart;
    indexer: WazuhHealthPart;
    disk: WazuhDiskInfo;
    rules: WazuhRulesInfo;
    samples: readonly HealthSample[];
    lastEventByAgent: Record<string, number>;
    /** False when the last-event query failed: quiet agents are not known. */
    lastEventByAgentKnown?: boolean;
    agents: readonly WazuhAgent[];
    now: number;
}

export function evaluateHealth(parts: HealthParts): WazuhHealthReport {
    const disk = { ...parts.disk, state: diskState(parts.disk) };
    const rules = { ...parts.rules, state: rulesState(parts.rules) };
    const problems: string[] = [];
    if (parts.manager.state === 'problem') problems.push('manager');
    if (parts.indexer.state === 'problem') problems.push('indexer');
    if (disk.state === 'problem') problems.push('disk');
    if (rules.state === 'problem') problems.push('rules');
    const quietAgents =
        parts.lastEventByAgentKnown === false
            ? []
            : activeAgents(parts.agents)
                  .filter(agent => {
                      const last = parts.lastEventByAgent[agent.id];
                      return last === undefined || parts.now - last >= DAY_MS;
                  })
                  .map(agent => agent.id)
                  .sort();
    return {
        generatedAt: parts.now,
        manager: parts.manager,
        indexer: parts.indexer,
        disk,
        growth: computeDiskGrowth(parts.samples, parts.disk.totalBytes, parts.now),
        rules,
        lastEventByAgent: { ...parts.lastEventByAgent },
        quietAgents,
        problems,
    };
}

export interface HealthIncidentState {
    /** Consecutive failed rounds per cause. */
    failures: Record<string, number>;
    /** Causes with an open incident. */
    active: string[];
}

export function emptyHealthIncidentState(): HealthIncidentState {
    return { failures: {}, active: [] };
}

export interface HealthIncidentPlan {
    findings: Finding[];
    /** Causes that recovered and whose incident should be acknowledged. */
    resolved: string[];
    next: HealthIncidentState;
}

function makeFinding(cause: string, now: number): Finding {
    return {
        type: 'wazuhHealth',
        severity: cause === 'manager' || cause === 'indexer' || cause === 'unreachable' ? 'high' : 'medium',
        deviceKey: 'wazuh:health',
        deviceName: '',
        ip: '',
        subject: cause,
        details: { cause },
        timeMs: now,
        count: 1,
    };
}

/**
 * One incident per cause, only after two failed rounds in a row. An
 * unreadable part (unknown) is a failed round, never ok. When manager,
 * indexer and disk all fail in the same rounds, only one incident
 * ("unreachable") is created instead of three. A cause that is no longer
 * failing resets its streak and, when active, is reported as resolved.
 */
export function planHealthIncidents(
    previous: HealthIncidentState,
    report: WazuhHealthReport,
    now: number
): HealthIncidentPlan {
    const failures: Record<string, number> = { ...previous.failures };
    const active = new Set(previous.active);
    const findings: Finding[] = [];
    const resolved: string[] = [];

    const failing: Record<string, boolean> = {
        manager: report.problems.includes('manager') || report.manager.state === 'unknown',
        indexer: report.problems.includes('indexer') || report.indexer.state === 'unknown',
        disk: report.problems.includes('disk') || report.disk.state === 'unknown',
        rules: report.problems.includes('rules'),
    };
    const allUnreachable = failing.manager && failing.indexer && failing.disk;

    if (allUnreachable) {
        failures.unreachable = (failures.unreachable ?? 0) + 1;
        for (const cause of ['manager', 'indexer', 'disk', 'rules']) failures[cause] = 0;
        if (failures.unreachable >= 2 && !active.has('unreachable')) {
            active.add('unreachable');
            findings.push(makeFinding('unreachable', now));
        }
        return { findings, resolved, next: { failures, active: [...active] } };
    }

    if (active.has('unreachable')) {
        active.delete('unreachable');
        resolved.push('unreachable');
    }
    failures.unreachable = 0;

    for (const cause of ['manager', 'indexer', 'disk', 'rules']) {
        if (failing[cause]) {
            failures[cause] = (failures[cause] ?? 0) + 1;
            if (failures[cause] >= 2 && !active.has(cause)) {
                active.add(cause);
                findings.push(makeFinding(cause, now));
            }
        } else {
            failures[cause] = 0;
            if (active.has(cause)) {
                active.delete(cause);
                resolved.push(cause);
            }
        }
    }
    return { findings, resolved, next: { failures, active: [...active] } };
}

/** Acknowledges open wazuhHealth incidents of recovered causes (pure). */
export function acknowledgeHealthIncidents<T extends { type: string; subject: string; status: string }>(
    incidents: readonly T[],
    causes: readonly string[]
): T[] {
    const wanted = new Set(causes);
    let changed = false;
    const result = incidents.map(incident => {
        if (
            incident.type === 'wazuhHealth' &&
            incident.status === 'open' &&
            wanted.has(incident.subject)
        ) {
            changed = true;
            return { ...incident, status: 'acknowledged' as T['status'] };
        }
        return incident;
    });
    return changed ? result : (incidents as T[]);
}

export function activeAgents(agents: readonly WazuhAgent[]): WazuhAgent[] {
    return agents.filter(agent => agent.status === 'active');
}
