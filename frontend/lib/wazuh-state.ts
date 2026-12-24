// Small state file of the Wazuh connector: the hash of the agent.conf the
// dashboard wrote last, per group. Kept on the data volume, 0600,
// temp file + rename, under a promise lock. A damaged file raises and is
// never overwritten.
//
// Migration: the old shape stored a single `lastWrittenHash`, which belongs
// to the `default` group; restoreWazuhState maps it there.

import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';

import { asRecord, cleanText } from './wazuh-shared.ts';
import { isValidGroupId } from './wazuh-devices.ts';

export interface WazuhState {
    version: 1;
    /** Kept for compatibility: the hash of the `default` group, if any. */
    lastWrittenHash: string | null;
    /** Ownership hash per group. */
    hashesByGroup: Record<string, string>;
}

const DOCKER_STATE_PATH = '/app/data_mount/wazuh-state.json';
const HASH_PATTERN = /^[0-9a-f]{64}$/;

export function getWazuhStatePath(): string {
    if (typeof window !== 'undefined') {
        throw new Error('Wazuh state can only be accessed server-side');
    }
    if (existsSync('/app/data_mount')) return DOCKER_STATE_PATH;
    return path.resolve(process.cwd(), '..', 'data', 'wazuh-state.json');
}

export function emptyWazuhState(): WazuhState {
    return { version: 1, lastWrittenHash: null, hashesByGroup: {} };
}

function validHash(value: unknown): string | null {
    return typeof value === 'string' && HASH_PATTERN.test(value) ? value : null;
}

export function hashForGroup(state: WazuhState, group: string): string | null {
    return state.hashesByGroup[group] ?? (group === 'default' ? state.lastWrittenHash : null);
}

export function withGroupHash(state: WazuhState, group: string, hash: string): WazuhState {
    const hashesByGroup = { ...state.hashesByGroup, [group]: hash };
    return {
        version: 1,
        lastWrittenHash: group === 'default' ? hash : state.lastWrittenHash,
        hashesByGroup,
    };
}

export function restoreWazuhState(raw: unknown): WazuhState {
    const data = asRecord(raw);
    if (!data || data.version !== 1) return emptyWazuhState();

    const hashesByGroup: Record<string, string> = {};
    const source = asRecord(data.hashesByGroup);
    if (source) {
        for (const [group, value] of Object.entries(source)) {
            const hash = validHash(value);
            if (isValidGroupId(group) && hash && group !== '__proto__') {
                hashesByGroup[group] = hash;
            }
        }
    }
    // Legacy shape: a single hash belongs to `default`.
    const legacy = validHash(data.lastWrittenHash);
    if (legacy && !('default' in hashesByGroup)) hashesByGroup['default'] = legacy;

    return {
        version: 1,
        lastWrittenHash: hashesByGroup['default'] ?? null,
        hashesByGroup,
    };
}

export async function loadWazuhState(filePath: string = getWazuhStatePath()): Promise<WazuhState> {
    let raw: string;
    try {
        raw = await fs.readFile(filePath, 'utf-8');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return emptyWazuhState();
        throw error;
    }
    // A damaged file raises instead of being replaced by an empty state.
    return restoreWazuhState(JSON.parse(raw));
}

type LockMap = Map<string, Promise<void>>;

function getLocks(): LockMap {
    const scoped = globalThis as typeof globalThis & { __wazuhStateLocks?: LockMap };
    if (!scoped.__wazuhStateLocks) scoped.__wazuhStateLocks = new Map();
    return scoped.__wazuhStateLocks;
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

async function writeWazuhStateFile(filePath: string, state: WazuhState): Promise<void> {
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

export async function saveWazuhState(
    state: WazuhState,
    filePath: string = getWazuhStatePath()
): Promise<void> {
    return withLock(filePath, () => writeWazuhStateFile(filePath, restoreWazuhState(state)));
}

/** Read-modify-write under a promise lock; null skips the write. */
export async function updateWazuhState(
    fn: (state: WazuhState) => WazuhState | null | Promise<WazuhState | null>,
    filePath: string = getWazuhStatePath()
): Promise<WazuhState | null> {
    return withLock(filePath, async () => {
        const current = await loadWazuhState(filePath);
        const next = await fn(current);
        if (next === null) return null;
        await writeWazuhStateFile(filePath, restoreWazuhState(next));
        return next;
    });
}

export function cleanGroupName(value: unknown): string {
    return cleanText(value, 128);
}
