// Temporary DNS unblock entries (AdGuard exception rules with an expiry).
//
// The core store is dependency-injected so it can be tested without AdGuard.
// The real AdGuard functions are imported lazily below to avoid pulling the
// HTTP client into the unit tests.

import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';

export interface TemporaryUnblock {
    id: string;
    rule: string;
    domain: string;
    clientLabel: string | null;
    expiresAt: string;
}

export interface UnblockStoreOptions {
    /** Store file path (or a getter for it). */
    filePath: string | (() => string);
    /** Returns the current AdGuard custom rules. */
    getRules: () => Promise<string[]>;
    /** Adds one AdGuard custom rule. */
    addRule: (rule: string) => Promise<void>;
    /** Removes one AdGuard custom rule. */
    removeRule: (rule: string) => Promise<void>;
    /** Clock, defaults to Date.now. */
    now?: () => number;
}

export interface UnblockRequest {
    rule: string;
    domain: string;
    clientLabel: string | null;
    /** null means permanent. */
    durationMinutes: number | null;
}

export interface UnblockResult {
    /** The rule already existed as a non-temporary (permanent) rule. */
    alreadyPermanent: boolean;
    /** The created or extended temporary entry, if any. */
    entry: TemporaryUnblock | null;
}

export interface UnblockStore {
    list(): Promise<TemporaryUnblock[]>;
    unblock(request: UnblockRequest): Promise<UnblockResult>;
    revoke(id: string): Promise<boolean>;
    /** Removes expired entries; returns how many rules were removed. */
    expire(): Promise<number>;
}

// One promise chain per store file. API routes and the background job may run
// in separate bundles, so the mutex lives on globalThis.
type LockMap = Map<string, Promise<void>>;

function getLocks(): LockMap {
    const scoped = globalThis as typeof globalThis & {
        __temporaryUnblockLocks?: LockMap;
    };
    if (!scoped.__temporaryUnblockLocks) {
        scoped.__temporaryUnblockLocks = new Map();
    }
    return scoped.__temporaryUnblockLocks;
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

function isTemporaryUnblock(value: unknown): value is TemporaryUnblock {
    if (!value || typeof value !== 'object') return false;
    const entry = value as Record<string, unknown>;
    return (
        typeof entry.id === 'string' &&
        typeof entry.rule === 'string' &&
        typeof entry.domain === 'string' &&
        (typeof entry.clientLabel === 'string' || entry.clientLabel === null) &&
        typeof entry.expiresAt === 'string'
    );
}

export function createUnblockStore(options: UnblockStoreOptions): UnblockStore {
    const now = options.now ?? (() => Date.now());
    const resolvePath = () =>
        typeof options.filePath === 'function' ? options.filePath() : options.filePath;

    async function load(filePath: string): Promise<TemporaryUnblock[]> {
        let raw: string;
        try {
            raw = await fs.readFile(filePath, 'utf-8');
        } catch (err) {
            if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
            throw err;
        }

        let parsed: unknown;
        try {
            parsed = JSON.parse(raw);
        } catch (err) {
            throw new Error(
                `Corrupt temporary unblock store ${filePath}: ${(err as Error).message}`
            );
        }

        if (!Array.isArray(parsed) || !parsed.every(isTemporaryUnblock)) {
            throw new Error(`Corrupt temporary unblock store ${filePath}: unexpected contents`);
        }

        return parsed;
    }

    async function save(filePath: string, entries: TemporaryUnblock[]): Promise<void> {
        await fs.mkdir(path.dirname(filePath), { recursive: true });
        const tempFile = `${filePath}.${process.pid}.${Date.now()}.tmp`;
        await fs.writeFile(tempFile, JSON.stringify(entries, null, 2), 'utf-8');
        await fs.rename(tempFile, filePath);
    }

    async function list(): Promise<TemporaryUnblock[]> {
        const filePath = resolvePath();
        return withLock(filePath, () => load(filePath));
    }

    async function unblock(request: UnblockRequest): Promise<UnblockResult> {
        const filePath = resolvePath();
        return withLock(filePath, async () => {
            const entries = await load(filePath);
            const existing = entries.find(entry => entry.rule === request.rule);

            if (request.durationMinutes === null) {
                await options.addRule(request.rule);
                if (existing) {
                    await save(
                        filePath,
                        entries.filter(entry => entry.rule !== request.rule)
                    );
                }
                return { alreadyPermanent: false, entry: null };
            }

            const expiresAt = new Date(
                now() + request.durationMinutes * 60_000
            ).toISOString();

            if (existing) {
                existing.expiresAt = expiresAt;
                const rules = await options.getRules();
                if (!rules.includes(request.rule)) {
                    await options.addRule(request.rule);
                }
                await save(filePath, entries);
                return { alreadyPermanent: false, entry: { ...existing } };
            }

            const rules = await options.getRules();
            if (rules.includes(request.rule)) {
                return { alreadyPermanent: true, entry: null };
            }

            const entry: TemporaryUnblock = {
                id: `${now()}-${Math.random().toString(36).slice(2, 11)}`,
                rule: request.rule,
                domain: request.domain,
                clientLabel: request.clientLabel,
                expiresAt,
            };

            // Persist before touching AdGuard so a crash cannot leave an
            // orphaned rule behind.
            entries.push(entry);
            await save(filePath, entries);

            try {
                await options.addRule(request.rule);
            } catch (err) {
                await save(
                    filePath,
                    entries.filter(candidate => candidate.id !== entry.id)
                );
                throw err;
            }

            return { alreadyPermanent: false, entry: { ...entry } };
        });
    }

    async function revoke(id: string): Promise<boolean> {
        const filePath = resolvePath();
        return withLock(filePath, async () => {
            const entries = await load(filePath);
            const entry = entries.find(candidate => candidate.id === id);
            if (!entry) return false;

            // Rule first: if AdGuard fails the entry stays and is retried.
            await options.removeRule(entry.rule);
            await save(
                filePath,
                entries.filter(candidate => candidate.id !== id)
            );
            return true;
        });
    }

    async function expire(): Promise<number> {
        const filePath = resolvePath();
        return withLock(filePath, async () => {
            const entries = await load(filePath);
            const current = now();
            const kept: TemporaryUnblock[] = [];
            let removed = 0;

            for (const entry of entries) {
                const expiresAt = Date.parse(entry.expiresAt);
                // An unparsable expiry must not turn into an endless unblock.
                if (!Number.isNaN(expiresAt) && expiresAt > current) {
                    kept.push(entry);
                    continue;
                }

                try {
                    await options.removeRule(entry.rule);
                    removed++;
                } catch (err) {
                    console.error(
                        `[TemporaryUnblocks] Failed to remove rule for ${entry.domain}:`,
                        err
                    );
                    kept.push(entry);
                }
            }

            if (kept.length !== entries.length) {
                await save(filePath, kept);
            }

            return removed;
        });
    }

    return { list, unblock, revoke, expire };
}

function getDataFilePath(): string {
    if (existsSync('/app/data_mount')) {
        return '/app/data_mount/temporary-unblocks.json';
    }
    return path.resolve(process.cwd(), '..', 'data', 'temporary-unblocks.json');
}

const store = createUnblockStore({
    filePath: getDataFilePath,
    getRules: async () => {
        const adguard = await import('./adguard');
        const rules: unknown = await adguard.getCustomRules();
        return Array.isArray(rules)
            ? rules.filter((rule): rule is string => typeof rule === 'string')
            : [];
    },
    addRule: async rule => {
        const adguard = await import('./adguard');
        await adguard.addCustomRule(rule);
    },
    removeRule: async rule => {
        const adguard = await import('./adguard');
        await adguard.removeCustomRule(rule);
    },
    now: () => Date.now(),
});

export function listUnblocks(): Promise<TemporaryUnblock[]> {
    return store.list();
}

export function unblockDomain(request: UnblockRequest): Promise<UnblockResult> {
    return store.unblock(request);
}

export function revokeUnblock(id: string): Promise<boolean> {
    return store.revoke(id);
}

export function expireUnblocks(): Promise<number> {
    return store.expire();
}
