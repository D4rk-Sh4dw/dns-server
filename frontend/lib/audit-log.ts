// Audit log for configuration changes.
//
// Storage is JSON lines (one entry per line) in the persistent data volume,
// mode 0600, appended under a process-wide lock. The module only uses Node
// builtins, so `node --test` can load it through type stripping; the route
// wrapper lives in audited.ts.

import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';

export interface AuditEntry {
    id: string;
    time: number;
    user: string;
    ip: string;
    action: string;
    method: string;
    status: number;
    ok: boolean;
    summary: Record<string, string | number | boolean>;
}

const DOCKER_LOG_PATH = '/app/data_mount/audit-log.jsonl';
const MAX_FILE_BYTES = 1024 * 1024;
const KEEP_ENTRIES = 2000;
const MAX_FIELD_LENGTH = 200;

/**
 * The only request fields that may ever reach the log. Everything else (API
 * tokens, passwords, nested objects) is reduced to a count.
 */
const SUMMARY_ALLOWLIST: ReadonlySet<string> = new Set([
    'action',
    'setting',
    'enabled',
    'domain',
    'name',
    'zone',
    'type',
    'ip',
    'mac',
    'hostname',
    'answer',
    'rule',
    'url',
    'whitelist',
    'protection',
    'duration',
    'durationMinutes',
    'filterUrl',
    'interval',
    'id',
    'scope',
    'kind',
    'target',
    'approval',
    'blockAlias',
    'attackerAlias',
    'incidentId',
    'sid',
    'remote',
    'hostId',
    'packageCount',
]);

export function getAuditLogPath(): string {
    if (typeof window !== 'undefined') {
        throw new Error('Audit log can only be accessed server-side');
    }
    if (existsSync('/app/data_mount')) {
        return DOCKER_LOG_PATH;
    }
    return path.resolve(process.cwd(), '..', 'data', 'audit-log.jsonl');
}

/** Reduces an http(s) URL to origin + pathname (no user info, query, hash). */
function asHttpUrl(value: string): string | null {
    if (!/^https?:\/\//i.test(value)) return null;
    try {
        const url = new URL(value);
        if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
        return `${url.origin}${url.pathname}`;
    } catch {
        return null;
    }
}

function summarizeString(value: string): string {
    const clean = value.replace(/[\u0000-\u001F\u007F-\u009F]/g, '');
    const result = asHttpUrl(clean) ?? clean;
    return result.slice(0, MAX_FIELD_LENGTH);
}

/**
 * Builds the small, secret-free summary of a request body. Only top-level
 * scalars of allowlisted keys are kept; every other value only increments
 * `otherFields`, so passwords, tokens and nested structures never appear.
 */
export function summarizeBody(value: unknown): Record<string, string | number | boolean> {
    const summary: Record<string, string | number | boolean> = {};
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
        return summary;
    }

    let otherFields = 0;
    for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
        if (!SUMMARY_ALLOWLIST.has(key)) {
            otherFields += 1;
            continue;
        }
        if (typeof raw === 'string') {
            summary[key] = summarizeString(raw);
            continue;
        }
        if (typeof raw === 'boolean') {
            summary[key] = raw;
            continue;
        }
        if (typeof raw === 'number' && Number.isFinite(raw)) {
            summary[key] = raw;
            continue;
        }
        if (raw === null || raw === undefined) continue;
        // Nested values are never written out, they are only counted.
        otherFields += 1;
    }

    if (otherFields > 0) summary.otherFields = otherFields;
    return summary;
}

type LockMap = Map<string, Promise<void>>;

function getLocks(): LockMap {
    const scoped = globalThis as typeof globalThis & {
        __auditLogLocks?: LockMap;
    };
    if (!scoped.__auditLogLocks) {
        scoped.__auditLogLocks = new Map();
    }
    return scoped.__auditLogLocks;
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

function parseEntry(line: string): AuditEntry | null {
    let parsed: unknown;
    try {
        parsed = JSON.parse(line);
    } catch {
        return null;
    }
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return null;

    const entry = parsed as Record<string, unknown>;
    if (
        typeof entry.id !== 'string' ||
        typeof entry.time !== 'number' ||
        typeof entry.user !== 'string' ||
        typeof entry.ip !== 'string' ||
        typeof entry.action !== 'string' ||
        typeof entry.method !== 'string' ||
        typeof entry.status !== 'number' ||
        typeof entry.ok !== 'boolean'
    ) {
        return null;
    }
    if (entry.summary === null || typeof entry.summary !== 'object' || Array.isArray(entry.summary)) {
        return null;
    }

    return {
        id: entry.id,
        time: entry.time,
        user: entry.user,
        ip: entry.ip,
        action: entry.action,
        method: entry.method,
        status: entry.status,
        ok: entry.ok,
        summary: entry.summary as Record<string, string | number | boolean>,
    };
}

/** Newest first, corrupt lines skipped. A missing file is an empty log. */
export async function readAudit(
    limit: number,
    logPath: string = getAuditLogPath()
): Promise<AuditEntry[]> {
    const max = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 0;
    if (max === 0) return [];

    let raw: string;
    try {
        raw = await fs.readFile(logPath, 'utf-8');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
        throw error;
    }

    const lines = raw.split('\n');
    const entries: AuditEntry[] = [];
    for (let index = lines.length - 1; index >= 0 && entries.length < max; index--) {
        const line = lines[index].trim();
        if (!line) continue;
        const entry = parseEntry(line);
        if (entry) entries.push(entry);
    }
    return entries;
}

async function rotate(logPath: string): Promise<void> {
    let size: number;
    try {
        size = (await fs.stat(logPath)).size;
    } catch {
        return;
    }
    if (size <= MAX_FILE_BYTES) return;

    const newest = await readAudit(KEEP_ENTRIES, logPath);
    const body = newest.reverse().map(entry => JSON.stringify(entry)).join('\n');

    const tempPath = `${logPath}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
    await fs.writeFile(tempPath, body ? `${body}\n` : '', {
        encoding: 'utf-8',
        mode: 0o600,
    });
    await fs.chmod(tempPath, 0o600).catch(() => undefined);
    await fs.rename(tempPath, logPath);
    await fs.chmod(logPath, 0o600).catch(() => undefined);
}

/**
 * Appends one entry. The file is created 0600 and once it grows beyond 1 MB it
 * is rewritten with the newest 2000 entries (temp file + rename).
 */
export async function appendAudit(
    entry: AuditEntry,
    logPath: string = getAuditLogPath()
): Promise<void> {
    await withLock(logPath, async () => {
        await fs.mkdir(path.dirname(logPath), { recursive: true });
        await fs.appendFile(logPath, `${JSON.stringify(entry)}\n`, {
            encoding: 'utf-8',
            mode: 0o600,
        });
        await fs.chmod(logPath, 0o600).catch(() => undefined);
        await rotate(logPath);
    });
}
