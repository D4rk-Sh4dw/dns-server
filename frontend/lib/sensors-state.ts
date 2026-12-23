// Persistent observation state of the sensor page.
//
// A missing file is an empty state; a corrupt file is an ERROR and is never
// overwritten silently. The file helpers use the same data volume, 0600 and
// temp+rename pattern as the other stores, with one global promise lock.
//
// Nothing in this file ever stores received payload data: only counters,
// addresses, services and timestamps.

import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';

import type {
    HoneypotService,
    HoneypotServiceState,
    HoneypotSourceState,
    SensorPart,
    SensorPartStatus,
    SensorsStateFile,
    SyslogSenderState,
    UploadDayState,
} from './sensors-types';
import {
    HONEYPOT_SERVICES,
    HONEYPOT_SERVICE_DEFS,
    SENSOR_PARTS,
    createEmptySensorsState,
} from './sensors-types.ts';

const MAX_HONEYPOT_SOURCES = 1000;
const MAX_SYSLOG_SENDERS = 500;
const MAX_UPLOAD_DAYS = 20000;
const MAX_STRING = 256;

const DOCKER_STATE_PATH = '/app/data_mount/sensors-state.json';

export class SensorsStateError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'SensorsStateError';
    }
}

export function getSensorsStatePath(): string {
    if (typeof window !== 'undefined') {
        throw new Error('Sensors state can only be accessed server-side');
    }
    if (existsSync('/app/data_mount')) return DOCKER_STATE_PATH;
    return path.resolve(process.cwd(), '..', 'data', 'sensors-state.json');
}

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function setOwn<T>(target: Record<string, T>, key: string, value: T): void {
    Object.defineProperty(target, key, {
        value,
        enumerable: true,
        configurable: true,
        writable: true,
    });
}

function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

function readString(value: unknown, max = MAX_STRING): string {
    if (typeof value !== 'string') return '';
    return value
        .replace(/[\u0000-\u001F\u007F-\u009F]/g, '')
        .trim()
        .slice(0, max);
}

function readCount(value: unknown, max = Number.MAX_SAFE_INTEGER): number {
    if (!isFiniteNumber(value) || value < 0) return 0;
    return Math.min(Math.floor(value), max);
}

function readNullableTime(value: unknown): number | null {
    return isFiniteNumber(value) ? value : null;
}

function readPartStatus(value: unknown): SensorPartStatus {
    const data = asRecord(value) ?? {};
    return {
        lastRunAt: readNullableTime(data.lastRunAt),
        lastSuccessAt: readNullableTime(data.lastSuccessAt),
        lastError: typeof data.lastError === 'string' ? readString(data.lastError, 64) : null,
    };
}

function parseServiceState(service: HoneypotService, value: unknown): HoneypotServiceState {
    const data = asRecord(value) ?? {};
    return {
        port:
            typeof data.port === 'number' && Number.isInteger(data.port) && data.port >= 0 && data.port <= 65535
                ? data.port
                : HONEYPOT_SERVICE_DEFS[service].containerPort,
        listening: data.listening === true,
        lastError: typeof data.lastError === 'string' ? readString(data.lastError, 64) : null,
        lastHitAt: readNullableTime(data.lastHitAt),
        hits: readCount(data.hits),
    };
}

function parseHoneypotSource(value: unknown): HoneypotSourceState | null {
    const data = asRecord(value);
    if (!data) return null;
    const service = readString(data.service, 16) as HoneypotService;
    if (!(HONEYPOT_SERVICES as readonly string[]).includes(service)) return null;
    const source = readString(data.source, 64);
    if (!source) return null;
    if (!isFiniteNumber(data.firstSeen) || !isFiniteNumber(data.lastSeen)) return null;
    return {
        service,
        source,
        count: Math.max(1, readCount(data.count)),
        firstSeen: data.firstSeen,
        lastSeen: data.lastSeen,
    };
}

function parseSender(value: unknown): SyslogSenderState | null {
    const data = asRecord(value);
    if (!data) return null;
    if (!isFiniteNumber(data.lastSeen)) return null;
    return {
        lastSeen: data.lastSeen,
        messages: readCount(data.messages),
        failedLogins: readCount(data.failedLogins),
    };
}

function parseUploadDay(value: unknown): UploadDayState | null {
    const data = asRecord(value);
    if (!data) return null;
    const deviceKey = readString(data.deviceKey, 128);
    const day = readString(data.day, 10);
    if (!deviceKey || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
    if (!isFiniteNumber(data.bytes) || data.bytes < 0) return null;
    return { deviceKey, day, bytes: Math.floor(data.bytes) };
}

/**
 * Validates a persisted sensors state. Returns null for anything that is not
 * a version 1 state; the loader turns that into an error.
 */
export function restoreSensorsState(raw: unknown): SensorsStateFile | null {
    const data = asRecord(raw);
    if (!data || data.version !== 1) return null;

    const empty = createEmptySensorsState();

    const honeypotData = asRecord(data.honeypot);
    const services = {} as Record<HoneypotService, HoneypotServiceState>;
    for (const service of HONEYPOT_SERVICES) {
        services[service] = parseServiceState(
            service,
            asRecord(honeypotData?.services)?.[service]
        );
    }

    const sources: Record<string, HoneypotSourceState> = {};
    const storedSources = asRecord(honeypotData?.sources);
    if (storedSources) {
        for (const [key, value] of Object.entries(storedSources)) {
            const source = parseHoneypotSource(value);
            if (!source) continue;
            if (Object.keys(sources).length >= MAX_HONEYPOT_SOURCES) break;
            setOwn(sources, key, source);
        }
    }

    const syslogData = asRecord(data.syslog);
    const senders: Record<string, SyslogSenderState> = {};
    const storedSenders = asRecord(syslogData?.senders);
    if (storedSenders) {
        for (const [key, value] of Object.entries(storedSenders)) {
            if (!key || key.length > 64) continue;
            const sender = parseSender(value);
            if (!sender) continue;
            if (Object.keys(senders).length >= MAX_SYSLOG_SENDERS) break;
            setOwn(senders, key, sender);
        }
    }
    const droppedData = asRecord(syslogData?.dropped);
    const dropped = {
        disallowed: readCount(droppedData?.disallowed),
        oversize: readCount(droppedData?.oversize),
        rateLimited: readCount(droppedData?.rateLimited),
    };

    const uploadsData = asRecord(data.uploads);
    const days: UploadDayState[] = [];
    if (Array.isArray(uploadsData?.days)) {
        const seen = new Set<string>();
        for (const item of uploadsData.days) {
            const entry = parseUploadDay(item);
            if (!entry) continue;
            const key = `${entry.deviceKey}|${entry.day}`;
            if (seen.has(key)) continue;
            seen.add(key);
            days.push(entry);
            if (days.length >= MAX_UPLOAD_DAYS) break;
        }
    }

    const reportData = asRecord(data.report);

    const partsData = asRecord(data.parts);
    const parts = {} as Record<SensorPart, SensorPartStatus>;
    for (const part of SENSOR_PARTS) parts[part] = readPartStatus(partsData?.[part]);

    return {
        version: 1,
        honeypot: { services, sources },
        syslog: {
            senders,
            lastMessageAt: readNullableTime(syslogData?.lastMessageAt),
            dropped,
        },
        uploads: {
            days,
            lastProcessedDay:
                typeof uploadsData?.lastProcessedDay === 'string' &&
                /^\d{4}-\d{2}-\d{2}$/.test(uploadsData.lastProcessedDay)
                    ? uploadsData.lastProcessedDay
                    : null,
        },
        report: {
            lastSentWeek:
                typeof reportData?.lastSentWeek === 'string'
                    ? readString(reportData.lastSentWeek, 32)
                    : null,
            lastSkippedWeek:
                typeof reportData?.lastSkippedWeek === 'string'
                    ? readString(reportData.lastSkippedWeek, 32)
                    : null,
            lastAttemptAt: readNullableTime(reportData?.lastAttemptAt),
            lastError:
                typeof reportData?.lastError === 'string'
                    ? readString(reportData.lastError, 64)
                    : null,
        },
        parts: parts ?? empty.parts,
    };
}

// ==================== file storage ====================

type LockMap = Map<string, Promise<void>>;

function getLocks(): LockMap {
    const scoped = globalThis as typeof globalThis & {
        __sensorsStateLocks?: LockMap;
    };
    if (!scoped.__sensorsStateLocks) scoped.__sensorsStateLocks = new Map();
    return scoped.__sensorsStateLocks;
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

/**
 * Reads the state. A missing file is empty, a corrupt file throws and is left
 * untouched, any other read error is rethrown.
 */
export async function loadSensorsState(
    filePath: string = getSensorsStatePath()
): Promise<SensorsStateFile> {
    let raw: string;
    try {
        raw = await fs.readFile(filePath, 'utf-8');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            return createEmptySensorsState();
        }
        throw error;
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        // Never log the parser error: it carries a snippet of the file.
        throw new SensorsStateError('sensors_state_corrupt');
    }

    const restored = restoreSensorsState(parsed);
    if (!restored) throw new SensorsStateError('sensors_state_corrupt');
    return restored;
}

async function writeSensorsState(filePath: string, state: SensorsStateFile): Promise<void> {
    await fs.mkdir(path.dirname(filePath), { recursive: true });

    const tempPath = `${filePath}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
    await fs.writeFile(tempPath, JSON.stringify(state), {
        encoding: 'utf-8',
        mode: 0o600,
    });
    await fs.chmod(tempPath, 0o600).catch(() => undefined);
    await fs.rename(tempPath, filePath);
    await fs.chmod(filePath, 0o600).catch(() => undefined);
}

/** Read-modify-write under a global promise lock. null skips the write. */
export async function updateSensorsState(
    fn: (state: SensorsStateFile) => SensorsStateFile | null | Promise<SensorsStateFile | null>,
    filePath: string = getSensorsStatePath()
): Promise<SensorsStateFile | null> {
    return withLock(filePath, async () => {
        const current = await loadSensorsState(filePath);
        const next = await fn(current);
        if (next === null) return null;
        await writeSensorsState(filePath, next);
        return next;
    });
}
