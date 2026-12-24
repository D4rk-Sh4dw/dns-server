// Persistent state for health checks and findings retention.
//
// Same rules as the other Wazuh state files: data volume, 0600,
// temp file + rename, promise lock, and a damaged file raises instead of
// being overwritten.

import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';

import type { HealthSample, HealthIncidentState } from './wazuh-health.ts';
import {
    diskIncidentKey,
    isOpsAgentId,
    pruneDiskSamples,
    type ContainerLoopState,
    type DeviceDiskMount,
    type DiskIncidentState,
    type DiskSample,
    type SilentCheck,
} from './wazuh-ops-checks.ts';
import {
    isFindingsStream,
    isValidDeleteByQueryTaskId,
    isValidRetentionDays,
    type WazuhRetentionDays,
} from './wazuh-storage.ts';
import { asRecord, cleanText, isFiniteNumber } from './wazuh-shared.ts';

export interface WazuhRetentionStreamError {
    stream: string;
    /** Machine-readable only (e.g. 'failed', 'partial', 'task_lost'). */
    error: string;
}

export interface WazuhRetentionState {
    enabled: boolean;
    days: WazuhRetentionDays;
    /** Set when a whole queue of findings streams has been processed. */
    lastRunAt: number | null;
    lastPreviewCount: number | null;
    lastPreviewAt: number | null;
    /** The days the stored preview count belongs to. */
    lastPreviewDays: WazuhRetentionDays | null;
    /** Absolute cutoff (epoch ms) the stored preview count belongs to. */
    lastPreviewCutoffMs: number | null;
    /** Findings streams still to process, in order. */
    queue: string[];
    /** Absolute cutoff (epoch ms) for the whole current queue / run. */
    queueCutoffMs: number | null;
    /** The running delete_by_query task, if any (never two at a time). */
    currentTaskId: string | null;
    currentStream: string | null;
    /** Last failure, machine-readable only (e.g. 'failed', 'start_failed'). */
    lastError: string | null;
    /** One entry per failed stream of the current run; never cleared by a later stream. */
    runErrors: WazuhRetentionStreamError[];
}

export interface WazuhOpsState {
    version: 1;
    health: HealthIncidentState;
    samples: HealthSample[];
    retention: WazuhRetentionState;
    containerLoops: Record<string, ContainerLoopState>;
    diskIncidents: Record<string, DiskIncidentState>;
    /** Latest df -P line per agent and mount (from the 5-minute round). */
    diskLatest: Record<string, DeviceDiskMount[]>;
    diskSamples: DiskSample[];
    silentChecks: Record<string, SilentCheck[]>;
    dockerIntegration: { id: string; enabled: boolean } | null;
    opsCheckedAt: number | null;
}

const DOCKER_STATE_PATH = '/app/data_mount/wazuh-ops.json';
const DAY_MS = 24 * 60 * 60 * 1000;

export function getWazuhOpsStatePath(): string {
    if (typeof window !== 'undefined') {
        throw new Error('Wazuh ops state can only be accessed server-side');
    }
    if (existsSync('/app/data_mount')) return DOCKER_STATE_PATH;
    return path.resolve(process.cwd(), '..', 'data', 'wazuh-ops.json');
}

export function emptyWazuhOpsState(): WazuhOpsState {
    return {
        version: 1,
        health: { failures: {}, active: [] },
        samples: [],
        retention: {
            enabled: false,
            days: 90,
            lastRunAt: null,
            lastPreviewCount: null,
            lastPreviewAt: null,
            lastPreviewDays: null,
            lastPreviewCutoffMs: null,
            queue: [],
            queueCutoffMs: null,
            currentTaskId: null,
            currentStream: null,
            lastError: null,
            runErrors: [],
        },
        containerLoops: {},
        diskIncidents: {},
        diskLatest: {},
        diskSamples: [],
        silentChecks: {},
        dockerIntegration: null,
        opsCheckedAt: null,
    };
}

const OPS_AGENT_ID = /^\d{3,10}$/;
const INTEGRATION_ID = /^[A-Za-z0-9._-]{1,128}$/;
const SILENT_FEATURES = ['docker', 'fileIntegrity', 'inventory', 'rootkit', 'configCheck'] as const;
const SILENT_STATUSES = ['delivering', 'silent', 'unknown', 'off', 'not_applicable'] as const;
const SILENT_REASONS = ['none', 'no_data', 'no_state', 'source_off', 'source_unknown', 'python_module_missing', 'check_unavailable'] as const;

function isPercent(value: unknown): value is number {
    return isFiniteNumber(value) && value >= 0 && value <= 100;
}

function restoreContainerLoops(raw: unknown): Record<string, ContainerLoopState> {
    const source = asRecord(raw);
    const result: Record<string, ContainerLoopState> = {};
    if (!source) return result;
    for (const [agentId, value] of Object.entries(source)) {
        const record = asRecord(value);
        if (!OPS_AGENT_ID.test(agentId) || !record || typeof record.active !== 'boolean') continue;
        if (!isFiniteNumber(record.peakPerHour) || record.peakPerHour < 0) continue;
        const containers = Array.isArray(record.containers)
            ? record.containers.flatMap(item => {
                  const row = asRecord(item);
                  if (!row || typeof row.name !== 'string' || !row.name) return [];
                  if (!isFiniteNumber(row.count) || row.count < 0) return [];
                  return [
                      {
                          name: cleanText(row.name, 120),
                          count: Math.trunc(row.count),
                          stopped: isFiniteNumber(row.stopped) && row.stopped >= 0 ? Math.trunc(row.stopped) : Math.trunc(row.count),
                          started: isFiniteNumber(row.started) && row.started >= 0 ? Math.trunc(row.started) : Math.trunc(row.count),
                      },
                  ];
              })
            : [];
        result[agentId] = {
            active: record.active,
            peakPerHour: Math.trunc(record.peakPerHour),
            since: isFiniteNumber(record.since) && record.since > 0 ? record.since : null,
            lastCheckedAt: isFiniteNumber(record.lastCheckedAt) && record.lastCheckedAt > 0 ? record.lastCheckedAt : 0,
            ...(containers.length > 0 ? { containers } : {}),
        };
    }
    return result;
}

function restoreDiskIncidents(raw: unknown): Record<string, DiskIncidentState> {
    const source = asRecord(raw);
    const result: Record<string, DiskIncidentState> = {};
    if (!source) return result;
    for (const [key, value] of Object.entries(source)) {
        const [agentId, mount] = key.split('\u0000');
        const record = asRecord(value);
        if (!agentId || !OPS_AGENT_ID.test(agentId) || !mount || !mount.startsWith('/') || !record || typeof record.active !== 'boolean') continue;
        if ((record.severity !== 'medium' && record.severity !== 'high') || !isPercent(record.lastPercent)) continue;
        result[diskIncidentKey(agentId, mount)] = {
            active: record.active,
            severity: record.severity,
            lastPercent: record.lastPercent,
            updatedAt: isFiniteNumber(record.updatedAt) && record.updatedAt > 0 ? record.updatedAt : 0,
        };
    }
    return result;
}

function restoreDiskMount(value: unknown): DeviceDiskMount | null {
    const record = asRecord(value);
    if (!record || !isOpsAgentId(record.agentId) || typeof record.device !== 'string' || !record.device) return null;
    if (typeof record.mount !== 'string' || !record.mount.startsWith('/')) return null;
    if (!isFiniteNumber(record.at) || record.at <= 0) return null;
    if (!isFiniteNumber(record.totalBytes) || record.totalBytes <= 0) return null;
    if (!isFiniteNumber(record.usedBytes) || record.usedBytes < 0 || record.usedBytes > record.totalBytes) return null;
    if (!isFiniteNumber(record.freeBytes) || record.freeBytes < 0) return null;
    if (!isPercent(record.usedPercent)) return null;
    return {
        agentId: record.agentId,
        device: cleanText(record.device, 200),
        mount: cleanText(record.mount, 200),
        kind: record.kind === 'network' ? 'network' : 'local',
        totalBytes: Math.trunc(record.totalBytes),
        usedBytes: Math.trunc(record.usedBytes),
        freeBytes: Math.trunc(record.freeBytes),
        usedPercent: record.usedPercent,
        at: record.at,
        daysUntilFull: isFiniteNumber(record.daysUntilFull) && record.daysUntilFull > 0 ? Math.trunc(record.daysUntilFull) : null,
    };
}

function restoreDiskLatest(raw: unknown): Record<string, DeviceDiskMount[]> {
    const source = asRecord(raw);
    const result: Record<string, DeviceDiskMount[]> = {};
    if (!source) return result;
    for (const [agentId, value] of Object.entries(source)) {
        if (!OPS_AGENT_ID.test(agentId) || !Array.isArray(value)) continue;
        const mounts = value.map(restoreDiskMount).filter((mount): mount is DeviceDiskMount => mount !== null && mount.agentId === agentId);
        if (mounts.length > 0) result[agentId] = mounts.slice(0, 40);
    }
    return result;
}

function restoreDiskSamples(raw: unknown): DiskSample[] {
    if (!Array.isArray(raw)) return [];
    const samples: DiskSample[] = [];
    for (const value of raw) {
        const record = asRecord(value);
        if (!record || !isOpsAgentId(record.agentId) || typeof record.mount !== 'string' || !record.mount.startsWith('/')) continue;
        if (!isFiniteNumber(record.at) || record.at <= 0) continue;
        if (!isFiniteNumber(record.totalBytes) || record.totalBytes <= 0) continue;
        if (!isFiniteNumber(record.usedBytes) || record.usedBytes < 0) continue;
        if (!isPercent(record.usedPercent)) continue;
        samples.push({
            at: record.at,
            agentId: record.agentId,
            mount: cleanText(record.mount, 200),
            device: cleanText(record.device, 200),
            usedBytes: Math.trunc(record.usedBytes),
            totalBytes: Math.trunc(record.totalBytes),
            usedPercent: record.usedPercent,
        });
    }
    return pruneDiskSamples(samples.sort((a, b) => a.at - b.at).slice(-10000));
}

function restoreSilentChecks(raw: unknown): Record<string, SilentCheck[]> {
    const source = asRecord(raw);
    const result: Record<string, SilentCheck[]> = {};
    if (!source) return result;
    for (const [agentId, value] of Object.entries(source)) {
        if (!OPS_AGENT_ID.test(agentId) || !Array.isArray(value)) continue;
        const checks: SilentCheck[] = [];
        for (const item of value) {
            const record = asRecord(item);
            if (!record || !(SILENT_FEATURES as readonly string[]).includes(String(record.feature))) continue;
            // Unknown persisted status/reason values (older or newer states)
            // must not drop the entry or the whole state: keep the check and
            // degrade it to `unknown` / `check_unavailable` instead.
            const status = (SILENT_STATUSES as readonly string[]).includes(String(record.status))
                ? (record.status as SilentCheck['status'])
                : 'unknown';
            const reason = (SILENT_REASONS as readonly string[]).includes(String(record.reason))
                ? (record.reason as SilentCheck['reason'])
                : 'check_unavailable';
            checks.push({
                feature: record.feature as SilentCheck['feature'],
                status,
                reason,
                dockerIntegrationId:
                    typeof record.dockerIntegrationId === 'string' && INTEGRATION_ID.test(record.dockerIntegrationId)
                        ? record.dockerIntegrationId
                        : null,
                checkedAt: isFiniteNumber(record.checkedAt) && record.checkedAt > 0 ? record.checkedAt : 0,
            });
        }
        if (checks.length > 0) result[agentId] = checks;
    }
    return result;
}

export function restoreWazuhOpsState(raw: unknown): WazuhOpsState {
    const data = asRecord(raw);
    if (!data || data.version !== 1) return emptyWazuhOpsState();

    const healthData = asRecord(data.health);
    const failures: Record<string, number> = {};
    const failuresRecord = healthData ? asRecord(healthData.failures) : null;
    if (failuresRecord) {
        for (const [cause, value] of Object.entries(failuresRecord)) {
            if (['manager', 'indexer', 'disk', 'rules', 'unreachable'].includes(cause) && isFiniteNumber(value) && value >= 0) {
                failures[cause] = Math.trunc(value);
            }
        }
    }
    const active = Array.isArray(healthData?.active)
        ? healthData.active.filter(
              (cause): cause is string =>
                  typeof cause === 'string' && ['manager', 'indexer', 'disk', 'rules', 'unreachable'].includes(cause)
          )
        : [];

    const samples: HealthSample[] = [];
    if (Array.isArray(data.samples)) {
        for (const item of data.samples) {
            const record = asRecord(item);
            if (
                record &&
                isFiniteNumber(record.at) &&
                isFiniteNumber(record.usedBytes) &&
                isFiniteNumber(record.totalBytes) &&
                record.at > 0
            ) {
                samples.push({ at: record.at, usedBytes: record.usedBytes, totalBytes: record.totalBytes });
            }
        }
    }

    const retentionData = asRecord(data.retention) ?? {};
    const retention: WazuhRetentionState = {
        enabled: retentionData.enabled === true,
        days: isValidRetentionDays(retentionData.days) ? retentionData.days : 90,
        lastRunAt: isFiniteNumber(retentionData.lastRunAt) && retentionData.lastRunAt > 0 ? retentionData.lastRunAt : null,
        lastPreviewCount:
            isFiniteNumber(retentionData.lastPreviewCount) && retentionData.lastPreviewCount >= 0
                ? Math.trunc(retentionData.lastPreviewCount)
                : null,
        lastPreviewAt:
            isFiniteNumber(retentionData.lastPreviewAt) && retentionData.lastPreviewAt > 0
                ? retentionData.lastPreviewAt
                : null,
        lastPreviewDays: isValidRetentionDays(retentionData.lastPreviewDays) ? retentionData.lastPreviewDays : null,
        lastPreviewCutoffMs:
            isFiniteNumber(retentionData.lastPreviewCutoffMs) && retentionData.lastPreviewCutoffMs > 0
                ? retentionData.lastPreviewCutoffMs
                : null,
        queue: Array.isArray(retentionData.queue)
            ? retentionData.queue.filter((entry): entry is string => isFindingsStream(entry))
            : [],
        queueCutoffMs:
            isFiniteNumber(retentionData.queueCutoffMs) && retentionData.queueCutoffMs > 0
                ? retentionData.queueCutoffMs
                : null,
        currentTaskId: isValidDeleteByQueryTaskId(retentionData.currentTaskId)
            ? retentionData.currentTaskId
            : null,
        currentStream: isValidDeleteByQueryTaskId(retentionData.currentTaskId) && isFindingsStream(retentionData.currentStream)
            ? retentionData.currentStream
            : null,
        lastError: typeof retentionData.lastError === 'string' && retentionData.lastError.trim() ? retentionData.lastError.slice(0, 60) : null,
        runErrors: Array.isArray(retentionData.runErrors)
            ? retentionData.runErrors.flatMap(entry => {
                  const row = asRecord(entry);
                  return row && isFindingsStream(row.stream) && typeof row.error === 'string' && row.error.trim()
                      ? [{ stream: row.stream, error: row.error.slice(0, 60) }]
                      : [];
              })
            : [],
    };

    const dockerRecord = asRecord(data.dockerIntegration);
    return {
        version: 1,
        health: { failures, active },
        samples,
        retention,
        containerLoops: restoreContainerLoops(data.containerLoops),
        diskIncidents: restoreDiskIncidents(data.diskIncidents),
        diskLatest: restoreDiskLatest(data.diskLatest),
        diskSamples: restoreDiskSamples(data.diskSamples),
        silentChecks: restoreSilentChecks(data.silentChecks),
        dockerIntegration:
            dockerRecord && typeof dockerRecord.enabled === 'boolean' && typeof dockerRecord.id === 'string' && INTEGRATION_ID.test(dockerRecord.id)
                ? { id: dockerRecord.id, enabled: dockerRecord.enabled }
                : null,
        opsCheckedAt: isFiniteNumber(data.opsCheckedAt) && data.opsCheckedAt > 0 ? data.opsCheckedAt : null,
    };
}

export async function loadWazuhOpsState(
    filePath: string = getWazuhOpsStatePath()
): Promise<WazuhOpsState> {
    let raw: string;
    try {
        raw = await fs.readFile(filePath, 'utf-8');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return emptyWazuhOpsState();
        throw error;
    }
    // Damaged JSON raises; the file is never overwritten with an empty state.
    return restoreWazuhOpsState(JSON.parse(raw));
}

type LockMap = Map<string, Promise<void>>;

function getLocks(): LockMap {
    const scoped = globalThis as typeof globalThis & { __wazuhOpsLocks?: LockMap };
    if (!scoped.__wazuhOpsLocks) scoped.__wazuhOpsLocks = new Map();
    return scoped.__wazuhOpsLocks;
}

async function withLock<T>(key: string, task: () => Promise<T>): Promise<T> {
    const locks = getLocks();
    const previous = locks.get(key) ?? Promise.resolve();
    const run = previous.then(task, task);
    const settled = run.then(
        () => undefined,
        () => undefined
    );
    locks.set(key, settled);
    try {
        return await run;
    } finally {
        if (locks.get(key) === settled) locks.delete(key);
    }
}

async function writeWazuhOpsStateFile(filePath: string, state: WazuhOpsState): Promise<void> {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const tempPath = `${filePath}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
    await fs.writeFile(tempPath, JSON.stringify(state, null, 2), {
        encoding: 'utf-8',
        mode: 0o600,
    });
    await fs.chmod(tempPath, 0o600).catch(() => undefined);
    await fs.rename(tempPath, filePath);
    await fs.chmod(filePath, 0o600).catch(() => undefined);
}

/** Read-modify-write under a promise lock; null skips the write. */
export async function updateWazuhOpsState(
    fn: (state: WazuhOpsState) => WazuhOpsState | null | Promise<WazuhOpsState | null>,
    filePath: string = getWazuhOpsStatePath()
): Promise<WazuhOpsState | null> {
    return withLock(filePath, async () => {
        const current = await loadWazuhOpsState(filePath);
        const next = await fn(current);
        if (next === null) return null;
        const pruned = restoreWazuhOpsState(next);
        const newest = Math.max(0, ...pruned.samples.map(entry => entry.at));
        if (newest > 0) {
            pruned.samples = pruned.samples.filter(entry => newest - entry.at <= 7 * DAY_MS);
        }
        pruned.diskSamples = pruneDiskSamples(pruned.diskSamples);
        await writeWazuhOpsStateFile(filePath, pruned);
        return pruned;
    });
}
