// Persistent dry-run port-scan state: configuration and would-block entries.
//
// A missing file is the defaults; a corrupt or invalid file is an ERROR and
// is never overwritten silently. The file helpers use the same data volume,
// 0600 and temp+rename pattern as the other stores, with one global lock.
// This file only ever writes its own state file - never a backend.

import fs from 'fs/promises';
import { existsSync } from 'fs';
import { randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import path from 'path';

import {
    createPortScanMemory,
    decidePortScans,
    getDefaultPortScanConfig,
    updatePortScanMemory,
    type PortScanConfig,
    type PortScanEntry,
    type PortScanMemory,
} from './port-scan.ts';
import { parseIpv4Range } from './sensors-config.ts';

export interface PortScanStateFile {
    version: 1;
    config: PortScanConfig;
    entries: PortScanEntry[];
}

const DOCKER_STATE_PATH = '/app/data_mount/port-scans.json';

export class PortScanStateError extends Error {
    constructor(message = 'port_scan_state_corrupt') {
        super(message);
        this.name = 'PortScanStateError';
    }
}

export function getPortScanStatePath(): string {
    if (typeof window !== 'undefined') {
        throw new Error('Port scan state can only be accessed server-side');
    }
    if (existsSync('/app/data_mount')) return DOCKER_STATE_PATH;
    return path.resolve(process.cwd(), '..', 'data', 'port-scans.json');
}

export function createEmptyPortScanState(): PortScanStateFile {
    return { version: 1, config: getDefaultPortScanConfig(), entries: [] };
}

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

function parseStoredConfig(value: unknown): PortScanConfig | null {
    const data = asRecord(value);
    if (!data) return null;
    if (typeof data.enabled !== 'boolean') return null;
    if (!isFiniteNumber(data.minPorts) || !Number.isInteger(data.minPorts) || data.minPorts < 5 || data.minPorts > 100) {
        return null;
    }
    if (
        !isFiniteNumber(data.windowMinutes) ||
        !Number.isInteger(data.windowMinutes) ||
        data.windowMinutes < 1 ||
        data.windowMinutes > 60
    ) {
        return null;
    }
    if (!Array.isArray(data.exceptions) || data.exceptions.length > 100) return null;
    const exceptions: string[] = [];
    for (const item of data.exceptions) {
        if (typeof item !== 'string' || parseIpv4Range(item.trim()) === null) return null;
        const trimmed = item.trim();
        if (!exceptions.includes(trimmed)) exceptions.push(trimmed);
    }
    return {
        enabled: data.enabled,
        minPorts: data.minPorts,
        windowMinutes: data.windowMinutes,
        exceptions,
    };
}

const STATUSES = ['wouldBlock', 'limit', 'protected'] as const;
const REASONS = ['exception', 'ignored', 'admin', 'admins_unavailable'] as const;

function parseStoredEntry(value: unknown): PortScanEntry | null {
    const data = asRecord(value);
    if (!data) return null;
    if (typeof data.id !== 'string' || !data.id) return null;
    if (typeof data.ip !== 'string' || isIP(data.ip) !== 4) return null;
    if (typeof data.status !== 'string' || !(STATUSES as readonly string[]).includes(data.status)) {
        return null;
    }
    if (data.reason !== null && !(REASONS as readonly string[]).includes(data.reason as string)) {
        return null;
    }
    if (!Array.isArray(data.ports) || data.ports.length > 20) return null;
    for (const port of data.ports) {
        if (!isFiniteNumber(port) || !Number.isInteger(port) || port < 1 || port > 65535) return null;
    }
    if (!isFiniteNumber(data.portCount) || !Number.isInteger(data.portCount) || data.portCount < 0) {
        return null;
    }
    if (!isFiniteNumber(data.firstSeen) || !isFiniteNumber(data.lastSeen) || !isFiniteNumber(data.decidedAt)) {
        return null;
    }
    if (data.until !== null && !isFiniteNumber(data.until)) return null;
    return {
        id: data.id,
        ip: data.ip,
        status: data.status as PortScanEntry['status'],
        reason: data.reason as PortScanEntry['reason'],
        ports: [...(data.ports as number[])],
        portCount: data.portCount,
        firstSeen: data.firstSeen,
        lastSeen: data.lastSeen,
        decidedAt: data.decidedAt,
        until: data.until,
    };
}

/** Validates a persisted port-scan state; null for anything invalid. */
export function restorePortScanState(raw: unknown): PortScanStateFile | null {
    const data = asRecord(raw);
    if (!data || data.version !== 1) return null;
    const config = parseStoredConfig(data.config);
    if (!config) return null;
    if (!Array.isArray(data.entries)) return null;
    const entries: PortScanEntry[] = [];
    const seen = new Set<string>();
    for (const item of data.entries) {
        const entry = parseStoredEntry(item);
        if (!entry || seen.has(entry.ip)) return null;
        seen.add(entry.ip);
        entries.push(entry);
    }
    return { version: 1, config, entries };
}

type LockMap = Map<string, Promise<void>>;

function getLocks(): LockMap {
    const scoped = globalThis as typeof globalThis & {
        __portScanStateLocks?: LockMap;
    };
    if (!scoped.__portScanStateLocks) scoped.__portScanStateLocks = new Map();
    return scoped.__portScanStateLocks;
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

export async function loadPortScanState(
    filePath: string = getPortScanStatePath()
): Promise<PortScanStateFile> {
    let raw: string;
    try {
        raw = await fs.readFile(filePath, 'utf-8');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            return createEmptyPortScanState();
        }
        throw error;
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        throw new PortScanStateError();
    }

    const restored = restorePortScanState(parsed);
    if (!restored) throw new PortScanStateError();
    return restored;
}

async function writePortScanState(filePath: string, state: PortScanStateFile): Promise<void> {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const tempPath = `${filePath}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
    await fs.writeFile(tempPath, JSON.stringify(state), { encoding: 'utf-8', mode: 0o600 });
    await fs.chmod(tempPath, 0o600).catch(() => undefined);
    await fs.rename(tempPath, filePath);
    await fs.chmod(filePath, 0o600).catch(() => undefined);
}

/** Read-modify-write under a global promise lock. null skips the write. */
export async function updatePortScanState(
    fn: (state: PortScanStateFile) => PortScanStateFile | null | Promise<PortScanStateFile | null>,
    filePath: string = getPortScanStatePath()
): Promise<PortScanStateFile | null> {
    return withLock(filePath, async () => {
        const current = await loadPortScanState(filePath);
        const next = await fn(current);
        if (next === null) return null;
        await writePortScanState(filePath, next);
        return next;
    });
}

type GlobalPortScan = {
    __portScanMemory?: PortScanMemory;
};

export function getPortScanMemory(): PortScanMemory {
    const scoped = globalThis as typeof globalThis & GlobalPortScan;
    if (!scoped.__portScanMemory) scoped.__portScanMemory = createPortScanMemory();
    return scoped.__portScanMemory;
}

export async function runPortScanStep(params: {
    rows: unknown[];
    now: number;
    ignoredIps: string[];
    getAdminAddresses: () => Promise<string[]> | string[];
    filePath?: string;
    memory?: PortScanMemory;
}): Promise<void> {
    const filePath = params.filePath ?? getPortScanStatePath();
    const memory = params.memory ?? getPortScanMemory();

    const initial = await loadPortScanState(filePath);
    if (!initial.config.enabled) {
        memory.sources.clear();
        memory.lastBatchAt = null;
        return;
    }

    const detections = updatePortScanMemory({
        memory,
        rows: params.rows,
        now: params.now,
        minPorts: initial.config.minPorts,
        windowMinutes: initial.config.windowMinutes,
    });
    if (detections.length === 0) return;

    let adminAddresses: string[] | null;
    try {
        const value = await params.getAdminAddresses();
        adminAddresses = Array.isArray(value)
            ? value.filter((entry): entry is string => typeof entry === 'string' && !!entry)
            : null;
    } catch {
        adminAddresses = null;
    }

    await updatePortScanState(state => {
        if (!state.config.enabled) return null;
        const entries = decidePortScans({
            entries: state.entries,
            detections,
            now: params.now,
            context: {
                exceptions: state.config.exceptions,
                ignoredIps: params.ignoredIps,
                adminAddresses,
            },
            createId: () => randomUUID(),
        });
        return { version: 1, config: state.config, entries };
    }, filePath);
}
