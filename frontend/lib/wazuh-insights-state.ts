// Persistent "Wazuh insights" state: the mutes, the watcher cursor and the
// agents whose silence was already reported.
//
// Same data volume and 0600 temp+rename pattern as wazuh-state.ts, and the
// same read-modify-write promise lock as security-store.ts. A corrupt file is
// archived next to itself instead of being overwritten.

import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';

import type { WazuhMute } from './wazuh-types';
import { asRecord, cleanText, isFiniteNumber } from './wazuh-shared.ts';
import { criticalLevelTerm } from './wazuh-noise.ts';
import { mutePathClause } from './wazuh-folder.ts';

export type { WazuhMute };

export const MAX_WAZUH_MUTES = 200;
const MAX_OFFLINE_IDS = 5000;
const MAX_FOLDER = 300;

export interface WazuhInsightsState {
    version: 1;
    mutes: WazuhMute[];
    cursorMs: number | null;
    offlineReported: string[];
}

const DOCKER_STATE_PATH = '/app/data_mount/wazuh-insights.json';

export function getWazuhInsightsStatePath(): string {
    if (typeof window !== 'undefined') {
        throw new Error('Wazuh insights can only be accessed server-side');
    }
    if (existsSync('/app/data_mount')) return DOCKER_STATE_PATH;
    return path.resolve(process.cwd(), '..', 'data', 'wazuh-insights.json');
}

export function emptyWazuhInsightsState(): WazuhInsightsState {
    return { version: 1, mutes: [], cursorMs: null, offlineReported: [] };
}

// ==================== validation ====================

const AGENT_ID = /^\d{1,8}$/;
const RULE_ID = /^[A-Za-z0-9._-]{1,80}$/;
const CONTROL = /[\u0000-\u001F\u007F-\u009F]/;

/** A folder is either absent, or an absolute path without control characters. */
function readFolder(value: unknown): { ok: true; folder: string | null } | { ok: false } {
    if (value === null || value === undefined) return { ok: true, folder: null };
    if (typeof value !== 'string') return { ok: false };
    const trimmed = value.trim();
    const folder = trimmed.length > 1 ? trimmed.replace(/\/+$/, '') : trimmed;
    if (!folder.startsWith('/') || folder.length > MAX_FOLDER) return { ok: false };
    if (CONTROL.test(folder)) return { ok: false };
    return { ok: true, folder };
}

export interface WazuhMuteInput {
    agentId: string;
    ruleId: string;
    folder: string | null;
}

/**
 * Validates the browser input of POST /api/wazuh/mutes. The title never comes
 * from the client; the route copies it from the current group.
 */
export function parseWazuhMuteInput(value: unknown): WazuhMuteInput | null {
    const data = asRecord(value);
    if (!data) return null;

    // Validate the raw text: clipping an over-long id would make it valid.
    const agentId = typeof data.agentId === 'string' ? data.agentId.trim() : '';
    if (!AGENT_ID.test(agentId)) return null;

    const ruleId = typeof data.ruleId === 'string' ? data.ruleId.trim() : '';
    if (!RULE_ID.test(ruleId)) return null;

    const folder = readFolder(data.folder);
    if (!folder.ok) return null;

    return { agentId, ruleId, folder: folder.folder };
}

function parseMute(value: unknown): WazuhMute | null {
    const data = asRecord(value);
    if (!data) return null;

    const id = cleanText(data.id, 120);
    if (!id) return null;

    const agentId = typeof data.agentId === 'string' ? data.agentId.trim() : '';
    if (!AGENT_ID.test(agentId)) return null;

    const ruleId = typeof data.ruleId === 'string' ? data.ruleId.trim() : '';
    if (!RULE_ID.test(ruleId)) return null;

    const folder = readFolder(data.folder);
    if (!folder.ok) return null;

    const title = cleanText(data.title, 300);
    if (!isFiniteNumber(data.createdAt) || data.createdAt < 0) return null;

    return {
        id,
        agentId,
        ruleId,
        folder: folder.folder,
        title,
        createdAt: data.createdAt,
    };
}

const MUTE_SEPARATOR = '\u0000';

function muteKey(mute: Pick<WazuhMute, 'agentId' | 'ruleId' | 'folder'>): string {
    return `${mute.agentId}${MUTE_SEPARATOR}${mute.ruleId}${MUTE_SEPARATOR}${mute.folder ?? ''}`;
}

// ==================== restore ====================

export function restoreWazuhInsightsState(raw: unknown): WazuhInsightsState {
    const empty = emptyWazuhInsightsState();
    const data = asRecord(raw);
    if (!data || data.version !== 1) return empty;

    const mutes: WazuhMute[] = [];
    const seenMutes = new Set<string>();
    if (Array.isArray(data.mutes)) {
        for (const item of data.mutes) {
            const mute = parseMute(item);
            if (!mute) continue;
            const key = muteKey(mute);
            if (seenMutes.has(key)) continue;
            seenMutes.add(key);
            mutes.push(mute);
        }
    }

    const offlineReported: string[] = [];
    if (Array.isArray(data.offlineReported)) {
        for (const item of data.offlineReported) {
            const id = cleanText(item, 8);
            if (!AGENT_ID.test(id) || offlineReported.includes(id)) continue;
            offlineReported.push(id);
            if (offlineReported.length >= MAX_OFFLINE_IDS) break;
        }
    }

    return {
        version: 1,
        mutes: mutes.slice(-MAX_WAZUH_MUTES),
        cursorMs: isFiniteNumber(data.cursorMs) && data.cursorMs > 0 ? data.cursorMs : null,
        offlineReported,
    };
}

// ==================== mutators ====================

/** Adding an identical agent+rule+folder mute changes nothing. */
export function addWazuhMute(
    state: WazuhInsightsState,
    input: WazuhMuteInput,
    title: string,
    now: number,
    createId: () => string
): WazuhInsightsState {
    const key = muteKey(input);
    if (state.mutes.some(existing => muteKey(existing) === key)) return state;

    const mute: WazuhMute = {
        id: createId(),
        agentId: input.agentId,
        ruleId: input.ruleId,
        folder: input.folder,
        title: cleanText(title, 300),
        createdAt: now,
    };
    return {
        ...state,
        mutes: [...state.mutes.map(item => ({ ...item })), mute].slice(-MAX_WAZUH_MUTES),
    };
}

export function removeWazuhMute(state: WazuhInsightsState, id: string): WazuhInsightsState | null {
    if (!state.mutes.some(mute => mute.id === id)) return null;
    return {
        ...state,
        mutes: state.mutes.filter(mute => mute.id !== id).map(mute => ({ ...mute })),
    };
}

export function findWazuhMute(
    mutes: readonly WazuhMute[],
    input: WazuhMuteInput
): WazuhMute | null {
    const key = muteKey(input);
    return mutes.find(mute => muteKey(mute) === key) ?? null;
}

// ==================== filters ====================

/**
 * The mute fragments: agent and rule id, plus the exact folder or anything
 * below it. The critical guard sits on the combined filter.
 */
export function muteClauses(mutes: readonly WazuhMute[]): Record<string, unknown>[] {
    const clauses: Record<string, unknown>[] = [];
    for (const mute of mutes) {
        const filter: Record<string, unknown>[] = [
            { term: { 'wazuh.agent.id': mute.agentId } },
            { term: { 'wazuh.rule.id': mute.ruleId } },
        ];
        // A mute covers exactly what its group covered: direct children of a
        // plain folder, everything below a cut folder or a volume data root.
        if (mute.folder !== null) filter.push(mutePathClause(mute.folder));
        clauses.push({ bool: { filter } });
    }
    return clauses;
}

export function muteExclusionQuery(
    mutes: readonly WazuhMute[]
): Record<string, unknown> | null {
    const clauses = muteClauses(mutes);
    if (clauses.length === 0) return null;
    return {
        bool: {
            filter: [
                clauses.length === 1
                    ? clauses[0]
                    : { bool: { should: clauses, minimum_should_match: 1 } },
            ],
            must_not: [criticalLevelTerm()],
        },
    };
}

// ==================== file storage ====================

type LockMap = Map<string, Promise<void>>;

function getLocks(): LockMap {
    const scoped = globalThis as typeof globalThis & {
        __wazuhInsightsLocks?: LockMap;
    };
    if (!scoped.__wazuhInsightsLocks) scoped.__wazuhInsightsLocks = new Map();
    return scoped.__wazuhInsightsLocks;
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

async function archiveCorrupt(filePath: string): Promise<void> {
    try {
        await fs.rename(filePath, `${filePath}.corrupt`);
        console.error(`[Wazuh] Corrupt insights file moved to ${filePath}.corrupt`);
    } catch (error) {
        console.error('[Wazuh] Failed to archive corrupt insights file:', error);
    }
}

/**
 * Reads the file. Missing means empty, unparsable means archived + empty, any
 * other read error is thrown to the caller.
 */
export async function loadWazuhInsightsState(
    filePath: string = getWazuhInsightsStatePath()
): Promise<WazuhInsightsState> {
    let raw: string;
    try {
        raw = await fs.readFile(filePath, 'utf-8');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            return emptyWazuhInsightsState();
        }
        throw error;
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        await archiveCorrupt(filePath);
        return emptyWazuhInsightsState();
    }
    return restoreWazuhInsightsState(parsed);
}

async function writeWazuhInsightsState(
    filePath: string,
    state: WazuhInsightsState
): Promise<void> {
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

/** Read-modify-write under a promise lock; null skips the write. */
export async function updateWazuhInsightsState(
    fn: (
        state: WazuhInsightsState
    ) => WazuhInsightsState | null | Promise<WazuhInsightsState | null>,
    filePath: string = getWazuhInsightsStatePath()
): Promise<WazuhInsightsState | null> {
    return withLock(filePath, async () => {
        const current = await loadWazuhInsightsState(filePath);
        const next = await fn(current);
        if (next === null) return null;
        await writeWazuhInsightsState(filePath, next);
        return next;
    });
}
