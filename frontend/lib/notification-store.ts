// Notification outbox + persisted state.
//
// `enqueue` and `deliverOutbox` are pure/injectable (no I/O, clock and send
// injected) so `node --test` can exercise them. The file helpers use the same
// data volume and 0600 / temp+rename pattern as the other config files.

import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';

import type { NotificationChannel, NotificationPayload } from './notification-channels';
import type { ConditionState, NotificationEvent, RuleState } from './notification-rules';

export interface OutboxEntry {
    id: string;
    channel: NotificationChannel;
    payload: NotificationPayload;
    createdAt: number;
    attempts: number;
    nextAttemptAt: number;
}

export interface DeliveryStatus {
    lastSuccessAt?: number;
    lastError?: string;
    lastErrorAt?: number;
}

export type DeliveryRecord = Record<NotificationChannel, DeliveryStatus>;

export interface NotificationStateFile {
    rules: RuleState;
    outbox: OutboxEntry[];
    delivery: DeliveryRecord;
}

const CHANNELS: NotificationChannel[] = ['ntfy', 'telegram', 'webhook'];
const RETRY_DELAYS_MS = [1, 2, 5, 15, 30].map(minutes => minutes * 60 * 1000);
const MAX_ATTEMPTS_WITHOUT_BACKOFF = RETRY_DELAYS_MS.length;
const MAX_OUTBOX_ENTRIES = 100;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const LATE_THRESHOLD_MS = 5 * 60 * 1000;

const DOCKER_STATE_PATH = '/app/data_mount/notification-state.json';

export function getNotificationStatePath(): string {
    if (typeof window !== 'undefined') {
        throw new Error('Notification state can only be accessed server-side');
    }
    if (existsSync('/app/data_mount')) {
        return DOCKER_STATE_PATH;
    }
    return path.resolve(process.cwd(), '..', 'data', 'notification-state.json');
}

export function createEmptyDeliveryRecord(): DeliveryRecord {
    return { ntfy: {}, telegram: {}, webhook: {} };
}

export function createEmptyNotificationState(): NotificationStateFile {
    return {
        rules: emptyRuleState(),
        outbox: [],
        delivery: createEmptyDeliveryRecord(),
    };
}

function emptyRuleState(): RuleState {
    return {
        version: 1,
        activeEvents: [],
        baselined: [],
        knownMacs: {},
        conditions: {},
    };
}

/**
 * Structural sanity check only; the detailed validation (dropping conditions
 * that never alerted, ...) is `restoreState` from the rules module, applied by
 * the monitor. Keeping it here would require a runtime import of another local
 * module, which would break `node --test` type stripping.
 */
function asStoredRules(value: unknown): RuleState {
    const data = asRecord(value);
    if (!data || data.version !== 1) return emptyRuleState();

    const activeEvents = Array.isArray(data.activeEvents)
        ? data.activeEvents.filter((item): item is string => typeof item === 'string')
        : [];
    const baselined = Array.isArray(data.baselined)
        ? data.baselined.filter((item): item is string => typeof item === 'string')
        : [];

    const knownMacs: Record<string, string> = {};
    const macs = asRecord(data.knownMacs);
    if (macs) {
        for (const [key, item] of Object.entries(macs)) {
            if (typeof item === 'string') knownMacs[key] = item;
        }
    }

    const conditions: Record<string, ConditionState> = {};
    const stored = asRecord(data.conditions);
    if (stored) {
        for (const [key, item] of Object.entries(stored)) {
            const condition = asRecord(item);
            if (!condition) continue;
            if (typeof condition.since !== 'number') continue;
            if (typeof condition.alerted !== 'boolean') continue;
            if (typeof condition.label !== 'string') continue;
            const next: ConditionState = {
                since: condition.since,
                alerted: condition.alerted,
                label: condition.label,
            };
            if (typeof condition.detail === 'string') next.detail = condition.detail;
            conditions[key] = next;
        }
    }

    return { version: 1, activeEvents, baselined, knownMacs, conditions };
}

/** Delay before the next attempt; attempts = failed attempts so far. */
export function retryDelayMs(attempts: number): number {
    const index = Math.min(Math.max(1, attempts), MAX_ATTEMPTS_WITHOUT_BACKOFF) - 1;
    return RETRY_DELAYS_MS[index];
}

function lateSuffix(minutes: number, language: string): string {
    const useHours = minutes >= 120;
    const amount = useHours ? Math.round(minutes / 60) : minutes;

    if (language === 'de') {
        if (!useHours) return `Meldung von vor ${amount} Minuten`;
        return `Meldung von vor ${amount} Stunden`;
    }
    if (!useHours) return `reported ${amount} minutes ago`;
    return `reported ${amount} hours ago`;
}

function withLateSuffix(payload: NotificationPayload, now: number, language: string): NotificationPayload {
    const lateBy = now - payload.timestamp;
    if (!(lateBy > LATE_THRESHOLD_MS)) return payload;

    const minutes = Math.max(1, Math.round(lateBy / 60000));
    return {
        ...payload,
        message: `${payload.message}\n\n(${lateSuffix(minutes, language)})`,
    };
}

/**
 * Creates one outbox entry per event and enabled channel and prunes the queue.
 * Pure: the passed array is never mutated.
 */
export function enqueue(params: {
    outbox: OutboxEntry[];
    events: NotificationEvent[];
    channels: NotificationChannel[];
    now: number;
    render: (event: NotificationEvent) => NotificationPayload;
    createId?: () => string;
}): OutboxEntry[] {
    const { outbox, events, channels, now, render } = params;
    const enabled = new Set(channels);

    const kept = (outbox ?? []).filter(entry => enabled.has(entry.channel));

    const created: OutboxEntry[] = [];
    for (const event of events ?? []) {
        const payload = render(event);
        for (const channel of channels) {
            created.push({
                id: params.createId ? params.createId() : `${channel}:${payload.id}`,
                channel,
                payload,
                createdAt: now,
                attempts: 0,
                nextAttemptAt: now,
            });
        }
    }

    const combined = [...kept, ...created];
    if (combined.length <= MAX_OUTBOX_ENTRIES) return combined;

    // Drop the oldest entries first.
    return combined.slice(combined.length - MAX_OUTBOX_ENTRIES);
}

export interface DeliverOutboxResult {
    outbox: OutboxEntry[];
    delivery: DeliveryRecord;
}

/**
 * Delivers due outbox entries, strictly in order per channel. A failed entry
 * blocks later entries of the same channel until its retry time.
 * Pure/injectable: `send` performs the actual HTTP request.
 */
export async function deliverOutbox(params: {
    outbox: OutboxEntry[];
    delivery: DeliveryRecord;
    send: (channel: NotificationChannel, payload: NotificationPayload) => Promise<void>;
    now: number;
    language: 'en' | 'de' | string;
}): Promise<DeliverOutboxResult> {
    const { send, now, language } = params;

    const delivery: DeliveryRecord = createEmptyDeliveryRecord();
    for (const channel of CHANNELS) {
        delivery[channel] = { ...(params.delivery?.[channel] ?? {}) };
    }

    const removed = new Set<string>();
    const updated = new Map<string, OutboxEntry>();

    for (const channel of CHANNELS) {
        const entries = (params.outbox ?? [])
            .filter(entry => entry.channel === channel)
            .sort((a, b) => a.createdAt - b.createdAt);

        for (const entry of entries) {
            if (now - entry.createdAt >= MAX_AGE_MS) {
                removed.add(entry.id);
                continue;
            }

            if (entry.nextAttemptAt > now) {
                // Keep the order: later entries of this channel have to wait.
                break;
            }

            const payload = withLateSuffix(entry.payload, now, language);

            try {
                await send(channel, payload);
                removed.add(entry.id);
                delivery[channel].lastSuccessAt = now;
                delete delivery[channel].lastError;
                delete delivery[channel].lastErrorAt;
            } catch (error) {
                const message =
                    error instanceof Error && error.message ? error.message : 'connection failed';
                const attempts = entry.attempts + 1;
                updated.set(entry.id, {
                    ...entry,
                    attempts,
                    nextAttemptAt: now + retryDelayMs(attempts),
                });
                delivery[channel].lastError = message;
                delivery[channel].lastErrorAt = now;
                break;
            }
        }
    }

    const outbox: OutboxEntry[] = [];
    for (const entry of params.outbox ?? []) {
        if (removed.has(entry.id)) continue;
        outbox.push(updated.get(entry.id) ?? entry);
    }

    return { outbox, delivery };
}

// ==================== File storage ====================

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function isChannel(value: unknown): value is NotificationChannel {
    return value === 'ntfy' || value === 'telegram' || value === 'webhook';
}

function isValidPayload(value: unknown): value is NotificationPayload {
    const payload = asRecord(value);
    if (!payload) return false;
    return (
        typeof payload.id === 'string' &&
        typeof payload.kind === 'string' &&
        (payload.status === 'alert' || payload.status === 'resolved') &&
        typeof payload.title === 'string' &&
        typeof payload.message === 'string' &&
        (payload.priority === 'high' || payload.priority === 'default') &&
        Array.isArray(payload.tags) &&
        typeof payload.timestamp === 'number'
    );
}

function parseOutbox(value: unknown): OutboxEntry[] {
    if (!Array.isArray(value)) return [];
    const entries: OutboxEntry[] = [];
    for (const item of value) {
        const entry = asRecord(item);
        if (!entry) continue;
        if (typeof entry.id !== 'string' || !isChannel(entry.channel)) continue;
        if (!isValidPayload(entry.payload)) continue;
        if (typeof entry.createdAt !== 'number' || !Number.isFinite(entry.createdAt)) continue;
        entries.push({
            id: entry.id,
            channel: entry.channel,
            payload: entry.payload,
            createdAt: entry.createdAt,
            attempts: typeof entry.attempts === 'number' && Number.isFinite(entry.attempts) ? entry.attempts : 0,
            nextAttemptAt:
                typeof entry.nextAttemptAt === 'number' && Number.isFinite(entry.nextAttemptAt)
                    ? entry.nextAttemptAt
                    : entry.createdAt,
        });
    }
    return entries;
}

function parseDelivery(value: unknown): DeliveryRecord {
    const delivery = createEmptyDeliveryRecord();
    const record = asRecord(value);
    if (!record) return delivery;

    for (const channel of CHANNELS) {
        const status = asRecord(record[channel]);
        if (!status) continue;
        const next: DeliveryStatus = {};
        if (typeof status.lastSuccessAt === 'number' && Number.isFinite(status.lastSuccessAt)) {
            next.lastSuccessAt = status.lastSuccessAt;
        }
        if (typeof status.lastError === 'string') next.lastError = status.lastError;
        if (typeof status.lastErrorAt === 'number' && Number.isFinite(status.lastErrorAt)) {
            next.lastErrorAt = status.lastErrorAt;
        }
        delivery[channel] = next;
    }

    return delivery;
}

type NotificationLockMap = Map<string, Promise<void>>;

function getNotificationLocks(): NotificationLockMap {
    const scoped = globalThis as typeof globalThis & {
        __notificationStateLocks?: NotificationLockMap;
    };
    if (!scoped.__notificationStateLocks) scoped.__notificationStateLocks = new Map();
    return scoped.__notificationStateLocks;
}

async function withNotificationLock<T>(key: string, task: () => Promise<T>): Promise<T> {
    const locks = getNotificationLocks();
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

async function loadNotificationStateUnlocked(): Promise<NotificationStateFile> {
    const statePath = getNotificationStatePath();

    let raw: string;
    try {
        raw = await fs.readFile(statePath, 'utf-8');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
            console.error('[Notifications] Failed to read state file, starting fresh:', error);
        }
        return createEmptyNotificationState();
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch (error) {
        console.error('[Notifications] Corrupt state file, starting fresh:', error);
        return createEmptyNotificationState();
    }

    const data = asRecord(parsed);
    if (!data) {
        console.error('[Notifications] Corrupt state file, starting fresh');
        return createEmptyNotificationState();
    }

    return {
        rules: asStoredRules(data.rules),
        outbox: parseOutbox(data.outbox),
        delivery: parseDelivery(data.delivery),
    };
}

/** Writes the state file only when the serialized content actually changed. */
async function saveNotificationStateUnlocked(state: NotificationStateFile): Promise<boolean> {
    const statePath = getNotificationStatePath();
    const serialized = JSON.stringify(state, null, 2);

    try {
        const current = await fs.readFile(statePath, 'utf-8');
        if (current === serialized) return false;
    } catch {
        // Missing/unreadable file: write it.
    }

    await fs.mkdir(path.dirname(statePath), { recursive: true });
    const tempPath = `${statePath}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
    await fs.writeFile(tempPath, serialized, { encoding: 'utf-8', mode: 0o600 });
    await fs.chmod(tempPath, 0o600).catch(() => undefined);
    await fs.rename(tempPath, statePath);
    await fs.chmod(statePath, 0o600).catch(() => undefined);
    return true;
}

export async function loadNotificationState(): Promise<NotificationStateFile> {
    return withNotificationLock(getNotificationStatePath(), loadNotificationStateUnlocked);
}

export async function saveNotificationState(state: NotificationStateFile): Promise<boolean> {
    return withNotificationLock(getNotificationStatePath(), () =>
        saveNotificationStateUnlocked(state)
    );
}

/**
 * One locked read-modify-write shared by all writers (notification round,
 * weekly report, automation). `fn` returns the next state, or null to leave
 * the file untouched. This is the only safe way to change the outbox when
 * several writers run in parallel.
 */
export async function updateNotificationState(
    fn: (
        state: NotificationStateFile
    ) => NotificationStateFile | null | Promise<NotificationStateFile | null>
): Promise<NotificationStateFile | null> {
    return withNotificationLock(getNotificationStatePath(), async () => {
        const current = await loadNotificationStateUnlocked();
        const next = await fn(current);
        if (next === null) return null;
        await saveNotificationStateUnlocked(next);
        return next;
    });
}

/**
 * Clears the active-event flags so a later re-enable re-baselines new devices
 * instead of flooding the user with every known device.
 */
export async function clearActiveEvents(): Promise<void> {
    await updateNotificationState(state => {
        if (state.rules.activeEvents.length === 0) return null;
        return { ...state, rules: { ...state.rules, activeEvents: [] } };
    });
}
