// Findings retention job (run from the five-minute watch job).
//
// Enabling (via the storage route) stores a queue of all findings data
// streams and the absolute cutoff of the preview. This job polls the running
// delete_by_query task with GET /_tasks/<id> and starts the next stream only
// when the previous task is completed (or failed/cancelled, which is
// recorded). Never two at a time, never while the disk is above 90 %. A new
// daily run computes one cutoff and uses it for every stream of that run.
// Fail closed: unreadable lists, storage answers or disk usage mean "try
// again next round", never "finished" and never a lastRunAt. Wazuh's own ISM
// policy is never edited.
//
// One global promise lock (globalThis) serializes the whole job and the
// enable/disable handling in the storage route.

import { loadWazuhConfig } from './wazuh-config.ts';
import {
    cancelDeleteByQueryTask,
    deleteFindingsOlderThan,
    fetchDeleteByQueryTask,
    fetchWazuhFindingsStreams,
    fetchWazuhStorage,
    type WazuhStorageData,
} from './wazuh-client.ts';
import type { WazuhConfig } from './wazuh-types.ts';
import {
    loadWazuhOpsState,
    updateWazuhOpsState,
    type WazuhOpsState,
    type WazuhRetentionStreamError,
} from './wazuh-ops-state.ts';
import {
    isRetentionDue,
    isValidDeleteByQueryTaskId,
    retentionCutoffMs,
    retentionSkippedForDisk,
    type DeleteByQueryTaskStatus,
} from './wazuh-storage.ts';

const CANCEL_WAIT_MS = 30_000;
const CANCEL_POLL_MS = 1_000;

export interface WazuhRetentionDeps {
    loadConfig?: () => Promise<WazuhConfig | null>;
    loadState?: () => Promise<WazuhOpsState | null>;
    updateState?: (
        fn: (state: WazuhOpsState) => WazuhOpsState | null | Promise<WazuhOpsState | null>
    ) => Promise<WazuhOpsState | null>;
    fetchStreams?: (config: WazuhConfig) => Promise<string[]>;
    fetchStorage?: (config: WazuhConfig) => Promise<WazuhStorageData>;
    startDelete?: (config: WazuhConfig, stream: string, cutoffMs: number) => Promise<string | null>;
    fetchTask?: (config: WazuhConfig, taskId: string) => Promise<DeleteByQueryTaskStatus>;
    cancelTask?: (config: WazuhConfig, taskId: string) => Promise<void>;
}

function defaultDeps(): Required<WazuhRetentionDeps> {
    return {
        loadConfig: () => loadWazuhConfig().catch(() => null),
        loadState: () => loadWazuhOpsState().catch(() => null),
        updateState: fn => updateWazuhOpsState(fn),
        fetchStreams: config => fetchWazuhFindingsStreams(config),
        fetchStorage: config => fetchWazuhStorage(config),
        startDelete: (config, stream, cutoffMs) => deleteFindingsOlderThan(config, stream, cutoffMs),
        fetchTask: (config, taskId) => fetchDeleteByQueryTask(config, taskId),
        cancelTask: (config, taskId) => cancelDeleteByQueryTask(config, taskId),
    };
}

type LockMap = Map<string, Promise<void>>;

function getLocks(): LockMap {
    const scoped = globalThis as typeof globalThis & { __wazuhRetentionLocks?: LockMap };
    if (!scoped.__wazuhRetentionLocks) scoped.__wazuhRetentionLocks = new Map();
    return scoped.__wazuhRetentionLocks;
}

/** Serializes the retention job and enable/disable. Same pattern as the state locks. */
export async function withWazuhRetentionLock<T>(task: () => Promise<T>): Promise<T> {
    const locks = getLocks();
    const previous = locks.get('retention') ?? Promise.resolve();
    const run = previous.then(task, task);
    const settled = run.then(
        () => undefined,
        () => undefined
    );
    locks.set('retention', settled);
    try {
        return await run;
    } finally {
        if (locks.get('retention') === settled) locks.delete('retention');
    }
}

export async function runWazuhRetention(now: number = Date.now(), deps?: WazuhRetentionDeps): Promise<void> {
    await withWazuhRetentionLock(() => runWazuhRetentionLocked(now, deps));
}

/** Runs the job assuming the retention lock is already held (storage route). */
export async function runWazuhRetentionLocked(now: number = Date.now(), deps?: WazuhRetentionDeps): Promise<void> {
    const d = { ...defaultDeps(), ...deps };
    const config = await d.loadConfig().catch(() => null);
    if (!config) return;
    let ops = await d.loadState().catch(() => null);
    if (!ops) return;

    if (!ops.retention.enabled && ops.retention.currentTaskId) {
        await handleDisabledTask(d, ops);
        return;
    }
    if (!ops.retention.enabled) return;

    // A running task is only polled; never start a second one.
    if (ops.retention.currentTaskId) {
        let status: DeleteByQueryTaskStatus;
        try {
            status = await d.fetchTask(config, ops.retention.currentTaskId);
        } catch {
            return; // Unknown: do not start another task.
        }
        if (status === 'running' || status === 'unknown') return;
        const stream = ops.retention.currentStream;
        const errorFor = errorForTerminalStatus(status);
        await d.updateState(current => {
            const runErrors = appendRunError(current.retention.runErrors, stream, errorFor);
            const drained = current.retention.queue.length === 0;
            return {
                ...current,
                retention: {
                    ...current.retention,
                    currentTaskId: null,
                    currentStream: null,
                    queueCutoffMs: drained ? null : current.retention.queueCutoffMs,
                    runErrors,
                    lastError: runErrors[0]?.error ?? null,
                    lastRunAt: drained ? now : current.retention.lastRunAt,
                },
            };
        });
        ops = await d.loadState().catch(() => null);
        if (!ops || !ops.retention.enabled || ops.retention.currentTaskId) return;
    }

    let queue = [...ops.retention.queue];
    let cutoffMs: number | null = ops.retention.queueCutoffMs;
    if (queue.length === 0) {
        if (!isRetentionDue(ops.retention.lastRunAt, now)) return;
        let streams: string[];
        try {
            streams = await d.fetchStreams(config);
        } catch {
            return; // Unreadable stream list: try again next round, no lastRunAt.
        }
        if (streams.length === 0) {
            await d.updateState(current => ({
                ...current,
                retention: { ...current.retention, queue: [], queueCutoffMs: null, lastRunAt: now },
            }));
            return;
        }
        queue = [...streams];
        cutoffMs = retentionCutoffMs(ops.retention.days, now);
        await d.updateState(current => ({
            ...current,
            retention: {
                ...current.retention,
                queue,
                queueCutoffMs: cutoffMs,
                runErrors: [],
                lastError: null,
            },
        }));
    } else if (cutoffMs === null) {
        cutoffMs = retentionCutoffMs(ops.retention.days, now);
        await d.updateState(current => ({
            ...current,
            retention: { ...current.retention, queueCutoffMs: cutoffMs },
        }));
    }
    if (cutoffMs === null) return;

    let storage: WazuhStorageData;
    try {
        storage = await d.fetchStorage(config);
    } catch {
        return; // Fail closed: no storage answer, no start, no lastRunAt.
    }
    if (!storage || storage.disk.usedPercent === null || !Number.isFinite(storage.disk.usedPercent)) return;
    if (retentionSkippedForDisk(storage.disk.usedPercent)) return;

    const [stream, ...rest] = queue;
    let taskId: string | null = null;
    try {
        taskId = await d.startDelete(config, stream, cutoffMs);
    } catch {
        taskId = null;
    }
    if (!taskId || !isValidDeleteByQueryTaskId(taskId)) {
        // A start answer without a usable task id is start_failed, not done:
        // keep the stream in the queue for the next round.
        await d.updateState(current => {
            const runErrors = appendRunError(current.retention.runErrors, stream, 'start_failed');
            return {
                ...current,
                retention: { ...current.retention, runErrors, lastError: runErrors[0]?.error ?? 'start_failed' },
            };
        });
        return;
    }
    // Save the id unconditionally, even if retention was switched off while
    // the request was in flight; a task id is never dropped before it is
    // known to be finished.
    await d.updateState(current => ({
        ...current,
        retention: {
            ...current.retention,
            queue: rest,
            queueCutoffMs: cutoffMs,
            currentTaskId: taskId,
            currentStream: stream,
            lastError: current.retention.runErrors[0]?.error ?? current.retention.lastError,
        },
    }));
    const after = await d.loadState().catch(() => null);
    if (after && !after.retention.enabled && after.retention.currentTaskId === taskId) {
        try {
            await d.cancelTask(config, taskId);
        } catch {
            await d.updateState(current => ({
                ...current,
                retention: { ...current.retention, lastError: 'cancel_failed' },
            }));
        }
    }
}

async function handleDisabledTask(d: Required<WazuhRetentionDeps>, ops: WazuhOpsState): Promise<void> {
    const taskId = ops.retention.currentTaskId;
    if (!taskId) return;
    const config = await d.loadConfig().catch(() => null);
    if (!config) return;
    let status: DeleteByQueryTaskStatus;
    try {
        status = await d.fetchTask(config, taskId);
    } catch {
        return; // Unknown: keep the id, try again next round.
    }
    if (status === 'running' || status === 'unknown') {
        try {
            await d.cancelTask(config, taskId);
        } catch {
            await d.updateState(current => ({
                ...current,
                retention: { ...current.retention, lastError: 'cancel_failed' },
            }));
        }
        // A successful cancel keeps the id until a round sees it finished.
        return;
    }
    const errorFor = errorForTerminalStatus(status);
    await d.updateState(current => ({
        ...current,
        retention: {
            ...current.retention,
            queue: [],
            queueCutoffMs: null,
            currentTaskId: null,
            currentStream: null,
            lastError: errorFor,
        },
    }));
}

export function errorForTerminalStatus(status: DeleteByQueryTaskStatus): string | null {
    if (status === 'completed') return null;
    if (status === 'lost') return 'task_lost';
    return status; // failed, cancelled, partial
}

export function appendRunError(
    runErrors: readonly WazuhRetentionStreamError[],
    stream: string | null,
    error: string | null
): WazuhRetentionStreamError[] {
    if (!stream || !error) return [...runErrors];
    if (runErrors.some(entry => entry.stream === stream && entry.error === error)) return [...runErrors];
    return [...runErrors, { stream, error }];
}

export type CancelAndWaitOutcome =
    | { outcome: 'finished'; status: DeleteByQueryTaskStatus }
    | { outcome: 'running'; status: DeleteByQueryTaskStatus }
    | { outcome: 'cancel_failed' };

export interface CancelAndWaitOptions {
    timeoutMs?: number;
    pollMs?: number;
    sleep?: (ms: number) => Promise<void>;
    now?: () => number;
    fetchTask?: (config: WazuhConfig, taskId: string) => Promise<DeleteByQueryTaskStatus>;
    cancelTask?: (config: WazuhConfig, taskId: string) => Promise<void>;
}

/**
 * Cancels a task and waits until it is reported finished (max 30 s).
 * A failed cancel request is `cancel_failed`; other read errors keep
 * waiting until the deadline, then the outcome is `running`.
 */
export async function cancelDeleteByQueryTaskAndWait(
    config: WazuhConfig,
    taskId: string,
    options: CancelAndWaitOptions = {}
): Promise<CancelAndWaitOutcome> {
    const fetchTask = options.fetchTask ?? ((c: WazuhConfig, id: string) => fetchDeleteByQueryTask(c, id));
    const cancelTask = options.cancelTask ?? ((c: WazuhConfig, id: string) => cancelDeleteByQueryTask(c, id));
    const timeoutMs = options.timeoutMs ?? CANCEL_WAIT_MS;
    const pollMs = options.pollMs ?? CANCEL_POLL_MS;
    const sleep =
        options.sleep ?? ((ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms)));
    const now = options.now ?? Date.now;
    try {
        await cancelTask(config, taskId);
    } catch {
        return { outcome: 'cancel_failed' };
    }
    const startedAt = now();
    let lastStatus: DeleteByQueryTaskStatus = 'running';
    for (;;) {
        try {
            lastStatus = await fetchTask(config, taskId);
        } catch {
            // Unclear read: keep waiting until the deadline.
        }
        if (lastStatus !== 'running' && lastStatus !== 'unknown') {
            return { outcome: 'finished', status: lastStatus };
        }
        if (now() - startedAt >= timeoutMs) return { outcome: 'running', status: lastStatus };
        await sleep(pollMs);
    }
}

