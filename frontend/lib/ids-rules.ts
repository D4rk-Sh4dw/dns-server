// Manual IDS rule switches: turning a Suricata rule off (and on again).
//
// The core is dependency-injected: every OPNsense call is passed in, so
// `node --test` can load this module through type stripping. The SID
// definition lives in lib/opnsense.ts and is imported from there. The state
// file lives on the data volume, is written 0600 through a temp file and
// every operation runs under one global promise lock.
//
// Safety rules:
//  - nothing is ever switched automatically; only disable()/enable() write;
//  - the entry is persisted BEFORE the backend is touched; an ambiguous
//    write outcome is settled by re-reading, never by blind rollback;
//  - after a write the rule is always re-read: a write that did not change
//    `enabled` is `not_applied`, never a success;
//  - an entry exists only when the dashboard really switched a rule off, and
//    only sids with an entry can be re-enabled here;
//  - a damaged state file raises and is never overwritten.

import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';

import { isValidSid, type IdsMode, type IdsRule } from './opnsense.ts';

export interface IdsRuleEntry {
    sid: string;
    msg: string;
    source: string;
    disabledAt: number;
    disabledBy: string;
    incidentId: string | null;
    reloaded: boolean;
}

export interface IdsRuleFile {
    version: 1;
    entries: IdsRuleEntry[];
}

export type IdsRuleState = 'enabled' | 'disabled' | 'unknown';

export type IdsRuleErrorCode =
    | 'not_configured'
    | 'invalid_input'
    | 'not_found'
    | 'already_disabled'
    | 'not_applied'
    | 'forbidden'
    | 'unreachable'
    | 'invalid_state_file';

export interface IdsBackend {
    fetchRule(sid: string): Promise<IdsRule | null>;
    fetchMode(): Promise<IdsMode>;
    setRuleEnabled(sid: string, enabled: boolean): Promise<void>;
    reloadRules(): Promise<void>;
}

export interface IdsRulesDeps {
    filePath: string | (() => string);
    backend: IdsBackend;
    now?: () => number;
    log?: (message: string) => void;
}

export interface DisableIdsRuleInput {
    sid: string;
    disabledBy: string;
    incidentId?: string | null;
}

export type DisableIdsRuleResult =
    | { ok: true; entry: IdsRuleEntry; reloaded: boolean }
    | { error: IdsRuleErrorCode };

export type EnableIdsRuleResult =
    | { ok: true; sid: string; reloaded: boolean }
    | { error: IdsRuleErrorCode };

export type ReloadIdsRulesResult =
    | { ok: true; reloaded: boolean }
    | { error: IdsRuleErrorCode };

export interface IdsRuleStore {
    list(): Promise<IdsRuleEntry[]>;
    listCurrent(): Promise<Array<IdsRuleEntry & { current: IdsRuleState }>>;
    getMode(): Promise<IdsMode>;
    disable(input: DisableIdsRuleInput): Promise<DisableIdsRuleResult>;
    disableByIncident(incident: unknown, disabledBy: string): Promise<DisableIdsRuleResult>;
    enable(sid: string): Promise<EnableIdsRuleResult>;
    reload(): Promise<ReloadIdsRulesResult>;
}

const DOCKER_DATA_FILE = '/app/data_mount/ids-rules.json';

export function getIdsRuleFilePath(): string {
    if (typeof window !== 'undefined') {
        throw new Error('IDS rules can only be accessed server-side');
    }
    if (existsSync('/app/data_mount')) {
        return DOCKER_DATA_FILE;
    }
    return path.resolve(process.cwd(), '..', 'data', 'ids-rules.json');
}

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

/**
 * The sid of an ids incident, taken only from its stored details. Returns
 * null for any other incident shape, so a sid can never come from the browser.
 */
export function extractIdsSid(incident: unknown): string | null {
    const data = asRecord(incident);
    if (!data || data.type !== 'ids') return null;
    const details = asRecord(data.details);
    if (!details) return null;
    const sid = typeof details.sid === 'number' ? String(Math.trunc(details.sid)) : details.sid;
    return isValidSid(sid) ? sid : null;
}

export function incidentIdOf(incident: unknown): string | null {
    const data = asRecord(incident);
    return typeof data?.id === 'string' && data.id ? data.id : null;
}

/** Maps a backend failure to a machine-readable code, never leaking text. */
export function classifyBackendError(error: unknown): IdsRuleErrorCode {
    if (error instanceof Error && error.message === 'not_configured') {
        return 'not_configured';
    }
    const status =
        error !== null && typeof error === 'object'
            ? (error as { status?: unknown }).status
            : undefined;
    if (status === 401 || status === 403) return 'forbidden';
    return 'unreachable';
}

export class IdsRuleFileError extends Error {
    constructor() {
        super('Unsupported IDS rule file');
        this.name = 'IdsRuleFileError';
    }
}

export function isIdsRuleFileError(error: unknown): boolean {
    return (
        error instanceof IdsRuleFileError ||
        (error instanceof Error && error.name === 'IdsRuleFileError')
    );
}

export function createEmptyIdsRuleFile(): IdsRuleFile {
    return { version: 1, entries: [] };
}

function parseEntry(value: unknown): IdsRuleEntry | null {
    const data = asRecord(value);
    if (!data || !isValidSid(data.sid)) return null;
    if (typeof data.msg !== 'string' || typeof data.source !== 'string') return null;
    if (!isFiniteNumber(data.disabledAt)) return null;
    if (typeof data.disabledBy !== 'string') return null;
    if (data.incidentId !== null && typeof data.incidentId !== 'string') return null;
    if (typeof data.reloaded !== 'boolean') return null;
    return {
        sid: data.sid,
        msg: data.msg,
        source: data.source,
        disabledAt: data.disabledAt,
        disabledBy: data.disabledBy,
        incidentId: data.incidentId,
        reloaded: data.reloaded,
    };
}

export function restoreIdsRuleFile(raw: unknown): IdsRuleFile {
    const data = asRecord(raw);
    if (!data || data.version !== 1 || !Array.isArray(data.entries)) {
        throw new IdsRuleFileError();
    }
    // Never silently drop entries: a malformed entry or a duplicate sid would
    // otherwise vanish on the next save. The file must be repaired by hand.
    const entries: IdsRuleEntry[] = [];
    const seen = new Set<string>();
    for (const item of data.entries) {
        const entry = parseEntry(item);
        if (!entry || seen.has(entry.sid)) throw new IdsRuleFileError();
        seen.add(entry.sid);
        entries.push(entry);
    }
    return { version: 1, entries };
}

type LockMap = Map<string, Promise<void>>;

function getLocks(): LockMap {
    const scoped = globalThis as typeof globalThis & { __idsRuleLocks?: LockMap };
    if (!scoped.__idsRuleLocks) scoped.__idsRuleLocks = new Map();
    return scoped.__idsRuleLocks;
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

async function loadIdsRules(filePath: string): Promise<IdsRuleFile> {
    let raw: string;
    try {
        raw = await fs.readFile(filePath, 'utf-8');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            return createEmptyIdsRuleFile();
        }
        throw error;
    }
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        console.error('[IDS rules] Rule file is not valid JSON');
        throw new IdsRuleFileError();
    }
    return restoreIdsRuleFile(parsed);
}

async function saveIdsRules(filePath: string, file: IdsRuleFile): Promise<void> {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const tempPath = `${filePath}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
    await fs.writeFile(tempPath, JSON.stringify(file), {
        encoding: 'utf-8',
        mode: 0o600,
    });
    await fs.chmod(tempPath, 0o600).catch(() => undefined);
    await fs.rename(tempPath, filePath);
    await fs.chmod(filePath, 0o600).catch(() => undefined);
}

function cloneEntry(entry: IdsRuleEntry): IdsRuleEntry {
    return { ...entry };
}

export function createIdsRuleStore(deps: IdsRulesDeps): IdsRuleStore {
    const clock = deps.now ?? (() => Date.now());
    const log = deps.log ?? ((message: string) => console.warn(message));
    const resolvePath = (): string =>
        typeof deps.filePath === 'function' ? deps.filePath() : deps.filePath;

    async function list(): Promise<IdsRuleEntry[]> {
        return withLock(resolvePath(), async () => {
            const file = await loadIdsRules(resolvePath());
            return file.entries.map(cloneEntry);
        });
    }

    async function getMode(): Promise<IdsMode> {
        try {
            return await deps.backend.fetchMode();
        } catch {
            log('[IDS rules] Mode unavailable');
            return 'unknown';
        }
    }

    async function listCurrent(): Promise<Array<IdsRuleEntry & { current: IdsRuleState }>> {
        const entries = await list();
        const result: Array<IdsRuleEntry & { current: IdsRuleState }> = [];
        for (const entry of entries) {
            let current: IdsRuleState = 'unknown';
            try {
                const rule = await deps.backend.fetchRule(entry.sid);
                if (rule) current = rule.enabled ? 'enabled' : 'disabled';
            } catch {
                log('[IDS rules] Rule lookup failed');
                current = 'unknown';
            }
            result.push({ ...entry, current });
        }
        return result;
    }

    /** Drops only this sid's entry from the current file (never a stale copy). */
    async function removeOnlySid(sid: string): Promise<void> {
        const filePath = resolvePath();
        const current = await loadIdsRules(filePath);
        await saveIdsRules(filePath, {
            version: 1,
            entries: current.entries.filter(candidate => candidate.sid !== sid),
        });
    }

    async function disable(input: DisableIdsRuleInput): Promise<DisableIdsRuleResult> {
        if (!isValidSid(input.sid)) return { error: 'invalid_input' };
        const filePath = resolvePath();
        return withLock(filePath, async () => {
            const previous = await loadIdsRules(filePath);

            let current: IdsRule | null;
            try {
                current = await deps.backend.fetchRule(input.sid);
            } catch (error) {
                return { error: classifyBackendError(error) };
            }
            if (!current) return { error: 'not_found' };
            if (!current.enabled) return { error: 'already_disabled' };

            const entry: IdsRuleEntry = {
                sid: input.sid,
                msg: current.msg,
                source: current.source,
                disabledAt: clock(),
                disabledBy: input.disabledBy,
                incidentId: input.incidentId ?? null,
                reloaded: false,
            };
            const nextEntries = [
                ...previous.entries.filter(candidate => candidate.sid !== input.sid),
                entry,
            ];
            // Persist BEFORE touching the backend.
            await saveIdsRules(filePath, { version: 1, entries: nextEntries });

            // A throw from the toggle or from the verifying re-read does NOT
            // prove the write did not land (a timeout can arrive after the
            // write). Only a confirmed state may change the outcome.
            let toggleError: unknown;
            let hasToggleError = false;
            try {
                await deps.backend.setRuleEnabled(input.sid, false);
            } catch (error) {
                hasToggleError = true;
                toggleError = error;
            }

            let verified: IdsRule | null = null;
            let hasVerifyError = false;
            try {
                verified = await deps.backend.fetchRule(input.sid);
            } catch {
                hasVerifyError = true;
            }

            if (!hasToggleError && !hasVerifyError && verified && verified.enabled) {
                // Confirmed enabled: the write did not land.
                await removeOnlySid(input.sid);
                return { error: 'not_applied' };
            }

            if (hasToggleError || hasVerifyError || !verified) {
                // Ambiguous: re-read the rule once to settle it.
                let rechecked: IdsRule | null = null;
                try {
                    rechecked = await deps.backend.fetchRule(input.sid);
                } catch {
                    rechecked = null;
                }
                if (rechecked?.enabled) {
                    await removeOnlySid(input.sid);
                    return {
                        error: hasToggleError
                            ? classifyBackendError(toggleError)
                            : 'unreachable',
                    };
                }
                if (!rechecked || rechecked.enabled) {
                    // Still unknown: keep the entry (reloaded:false) so the
                    // change stays tracked, and report unreachable.
                    return { error: 'unreachable' };
                }
            }

            try {
                await deps.backend.reloadRules();
            } catch {
                // The write landed; only the apply is pending.
                return { ok: true, entry: cloneEntry(entry), reloaded: false };
            }
            entry.reloaded = true;
            await saveIdsRules(filePath, { version: 1, entries: nextEntries });
            return { ok: true, entry: cloneEntry(entry), reloaded: true };
        });
    }

    async function disableByIncident(
        incident: unknown,
        disabledBy: string
    ): Promise<DisableIdsRuleResult> {
        const sid = extractIdsSid(incident);
        if (!sid) return { error: 'invalid_input' };
        return disable({ sid, disabledBy, incidentId: incidentIdOf(incident) });
    }

    async function enable(sid: string): Promise<EnableIdsRuleResult> {
        if (!isValidSid(sid)) return { error: 'invalid_input' };
        const filePath = resolvePath();
        return withLock(filePath, async () => {
            const file = await loadIdsRules(filePath);
            const entry = file.entries.find(candidate => candidate.sid === sid);
            if (!entry) return { error: 'not_found' };

            let current: IdsRule | null;
            try {
                current = await deps.backend.fetchRule(sid);
            } catch (error) {
                return { error: classifyBackendError(error) };
            }
            if (!current) return { error: 'not_found' };
            if (current.enabled) {
                // Re-enabled by hand in OPNsense. If the apply is still
                // pending (reloaded:false), apply first: only a successful
                // reload may drop the entry.
                if (entry.reloaded) {
                    await saveIdsRules(filePath, {
                        version: 1,
                        entries: file.entries.filter(candidate => candidate.sid !== sid),
                    });
                    return { ok: true, sid, reloaded: true };
                }
                try {
                    await deps.backend.reloadRules();
                } catch {
                    return { ok: true, sid, reloaded: false };
                }
                await saveIdsRules(filePath, {
                    version: 1,
                    entries: file.entries.filter(candidate => candidate.sid !== sid),
                });
                return { ok: true, sid, reloaded: true };
            }

            try {
                await deps.backend.setRuleEnabled(sid, true);
            } catch (error) {
                return { error: classifyBackendError(error) };
            }

            let verified: IdsRule | null;
            try {
                verified = await deps.backend.fetchRule(sid);
            } catch (error) {
                return { error: classifyBackendError(error) };
            }
            if (!verified) return { error: 'not_found' };
            if (!verified.enabled) return { error: 'not_applied' };

            try {
                await deps.backend.reloadRules();
            } catch {
                // The write landed; keep the entry so "apply again" stays.
                const updated = file.entries.map(candidate =>
                    candidate.sid === sid ? { ...candidate, reloaded: false } : candidate
                );
                await saveIdsRules(filePath, { version: 1, entries: updated });
                return { ok: true, sid, reloaded: false };
            }

            await saveIdsRules(filePath, {
                version: 1,
                entries: file.entries.filter(candidate => candidate.sid !== sid),
            });
            return { ok: true, sid, reloaded: true };
        });
    }

    // A reload always applies to ALL rules, so there is no sid parameter.
    // Entries whose rule is confirmed enabled are dropped; the rest are
    // marked reloaded (an unknown lookup counts as "not confirmed enabled").
    async function reload(): Promise<ReloadIdsRulesResult> {
        const filePath = resolvePath();
        return withLock(filePath, async () => {
            const file = await loadIdsRules(filePath);
            try {
                await deps.backend.reloadRules();
            } catch (error) {
                return { error: classifyBackendError(error) };
            }
            const kept: IdsRuleEntry[] = [];
            for (const candidate of file.entries) {
                let confirmedEnabled = false;
                try {
                    const rule = await deps.backend.fetchRule(candidate.sid);
                    confirmedEnabled = rule?.enabled === true;
                } catch {
                    log('[IDS rules] Rule lookup failed during reload');
                }
                if (confirmedEnabled) continue;
                kept.push({ ...candidate, reloaded: true });
            }
            await saveIdsRules(filePath, { version: 1, entries: kept });
            return { ok: true, reloaded: true };
        });
    }

    return { list, listCurrent, getMode, disable, disableByIncident, enable, reload };
}

// ==================== default wiring ====================

let defaultStore: Promise<IdsRuleStore> | null = null;

async function createDefaultStore(): Promise<IdsRuleStore> {
    const opnsense = await import('./opnsense');
    const config = await import('./opnsense-config');

    async function connection() {
        const stored = await config.loadOpnsenseConfig();
        if (!stored) throw new Error('not_configured');
        return stored;
    }

    return createIdsRuleStore({
        filePath: getIdsRuleFilePath,
        backend: {
            fetchRule: async sid => opnsense.fetchIdsRule(await connection(), sid),
            fetchMode: async () => opnsense.fetchIdsMode(await connection()),
            setRuleEnabled: async (sid, enabled) =>
                opnsense.setIdsRuleEnabled(await connection(), sid, enabled),
            reloadRules: async () => opnsense.reloadIdsRules(await connection()),
        },
    });
}

export function getIdsRuleStore(): Promise<IdsRuleStore> {
    if (!defaultStore) {
        defaultStore = createDefaultStore().catch(error => {
            defaultStore = null;
            throw error;
        });
    }
    return defaultStore;
}

export async function listIdsRules(): Promise<IdsRuleEntry[]> {
    return (await getIdsRuleStore()).list();
}

export async function listIdsRulesWithCurrent(): Promise<
    Array<IdsRuleEntry & { current: IdsRuleState }>
> {
    return (await getIdsRuleStore()).listCurrent();
}
