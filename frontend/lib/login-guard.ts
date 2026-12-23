// Login hardening for the dashboard: client IP, per-key lockout and credential
// verification.
//
// The guard state is deliberately in memory and lives on globalThis, so every
// route module of the same Node process shares the same counters. The module
// has no runtime import of another local module, which keeps it loadable by
// `node --test` through type stripping.

import { createHash, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';

export interface LoginGuardEntry {
    /** Failed attempts inside the current window. */
    failures: number;
    /** Start of the current failure window. */
    windowStart: number;
    lastFailure: number;
    lockedUntil: number;
    /** Duration of the most recent lock, doubled on every further failure. */
    lockMs: number;
}

export interface LoginGuardState {
    entries: Map<string, LoginGuardEntry>;
}

/** Failures must accumulate within this window to lock a key. */
export const WINDOW_MS = 15 * 60 * 1000;
/** First lock after 5 failures. */
export const LOCK_BASE_MS = 60 * 1000;
/** Every further failure doubles the lock, up to this value. */
export const LOCK_MAX_MS = 15 * 60 * 1000;
/** Entries disappear 30 minutes after the last failure. */
export const ENTRY_TTL_MS = 30 * 60 * 1000;
/** Upper bound for the in-memory table. */
export const MAX_KEYS = 10_000;

const FAILURES_TO_LOCK = 5;
const MAX_CREDENTIAL_LENGTH = 1024;

export function createLoginGuardState(): LoginGuardState {
    return { entries: new Map() };
}

/**
 * Process-wide guard state. The getter keeps the map on globalThis so that
 * Next.js route modules with separate module instances still share it.
 */
export function getLoginGuardState(): LoginGuardState {
    const scoped = globalThis as typeof globalThis & {
        __loginGuardState?: LoginGuardState;
    };
    if (!scoped.__loginGuardState) {
        scoped.__loginGuardState = createLoginGuardState();
    }
    return scoped.__loginGuardState;
}

function headerValue(headers: Record<string, unknown> | undefined, name: string): unknown {
    if (!headers) return undefined;

    // Node request headers are a plain object, but a Headers instance may be
    // passed in as well.
    const getter = (headers as { get?: unknown }).get;
    if (typeof getter === 'function') {
        const value = (getter as (key: string) => unknown).call(headers, name);
        if (typeof value === 'string') return value;
    }

    return (headers as Record<string, unknown>)[name];
}

/**
 * Returns the client address from `x-real-ip` only. nginx overwrites that
 * header with `$remote_addr`; `x-forwarded-for` is client-controlled and must
 * never be trusted here.
 */
export function clientIpFromHeaders(headers: Record<string, unknown> | undefined): string {
    const raw = headerValue(headers, 'x-real-ip');
    if (typeof raw !== 'string') return 'unknown';

    const value = raw.trim();
    // IPv4-mapped IPv6 (::ffff:1.2.3.4) counts as the plain IPv4 address.
    const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(value);
    const candidate = mapped ? mapped[1] : value;

    return isIP(candidate) === 0 ? 'unknown' : candidate;
}

function groupWeight(group: string): number {
    return group.includes('.') ? 2 : 1;
}

/** Expands an IPv6 address into its eight groups, `::` included. */
function expandIpv6(ip: string): string[] | null {
    let text = ip;
    const zone = text.indexOf('%');
    if (zone !== -1) text = text.slice(0, zone);

    let groups: string[];
    const gap = text.indexOf('::');
    if (gap !== -1) {
        if (text.indexOf('::', gap + 1) !== -1) return null;
        const left = text.slice(0, gap);
        const right = text.slice(gap + 2);
        const leftGroups = left ? left.split(':') : [];
        const rightGroups = right ? right.split(':') : [];
        const missing =
            8 -
            leftGroups.reduce((total, group) => total + groupWeight(group), 0) -
            rightGroups.reduce((total, group) => total + groupWeight(group), 0);
        if (missing < 1) return null;
        groups = [...leftGroups, ...new Array<string>(missing).fill('0'), ...rightGroups];
    } else {
        groups = text.split(':');
    }

    const expanded: string[] = [];
    for (const group of groups) {
        if (group.includes('.')) {
            const octets = group.split('.');
            if (octets.length !== 4) return null;
            const numbers = octets.map(part => (/^\d{1,3}$/.test(part) ? Number(part) : NaN));
            if (numbers.some(number => !Number.isInteger(number) || number < 0 || number > 255)) {
                return null;
            }
            expanded.push(((numbers[0] << 8) | numbers[1]).toString(16));
            expanded.push(((numbers[2] << 8) | numbers[3]).toString(16));
            continue;
        }
        if (!/^[0-9a-f]{1,4}$/i.test(group)) return null;
        expanded.push(parseInt(group, 16).toString(16));
    }

    return expanded.length === 8 ? expanded : null;
}

/**
 * Lockout key: the /64 prefix for IPv6 (one client usually owns a whole /64,
 * so locking single addresses would be pointless), the address otherwise.
 */
export function guardKey(ip: string): string {
    if (isIP(ip) === 6) {
        const expanded = expandIpv6(ip);
        if (expanded) {
            return `${expanded.slice(0, 4).join(':')}/64`;
        }
    }
    return ip;
}

function isExpired(entry: LoginGuardEntry, now: number): boolean {
    return now - entry.lastFailure > ENTRY_TTL_MS;
}

function pruneExpired(state: LoginGuardState, now: number): void {
    for (const [key, entry] of state.entries) {
        if (isExpired(entry, now)) state.entries.delete(key);
    }
}

/** Drops the entry that failed longest ago to stay below MAX_KEYS. */
function dropOldest(state: LoginGuardState): void {
    let oldestKey: string | null = null;
    let oldestTime = Number.POSITIVE_INFINITY;
    for (const [key, entry] of state.entries) {
        if (entry.lastFailure < oldestTime) {
            oldestTime = entry.lastFailure;
            oldestKey = key;
        }
    }
    if (oldestKey !== null) state.entries.delete(oldestKey);
}

/** True while the key must be rejected without checking the password. */
export function checkLogin(
    state: LoginGuardState,
    key: string,
    now: number
): { allowed: boolean; retryAfterMs: number } {
    const entry = state.entries.get(key);
    if (!entry || isExpired(entry, now)) {
        return { allowed: true, retryAfterMs: 0 };
    }
    if (now < entry.lockedUntil) {
        return { allowed: false, retryAfterMs: entry.lockedUntil - now };
    }
    return { allowed: true, retryAfterMs: 0 };
}

/**
 * Counts one failed attempt. Five failures within 15 minutes lock the key for
 * a minute; every further failure after a lock doubles the duration up to
 * 15 minutes. An attempt during an active lock is ignored entirely, so it can
 * never extend the lock.
 */
export function recordFailure(
    state: LoginGuardState,
    key: string,
    now: number
): { failures: number; locked: boolean } {
    const existing = state.entries.get(key);
    if (existing) {
        // An expired entry is treated like an unknown key.
        if (isExpired(existing, now)) {
            state.entries.delete(key);
        } else if (now < existing.lockedUntil) {
            return { failures: existing.failures, locked: true };
        }
    }

    let entry = state.entries.get(key);
    if (!entry) {
        if (state.entries.size >= MAX_KEYS) {
            pruneExpired(state, now);
            while (state.entries.size >= MAX_KEYS) dropOldest(state);
        }
        entry = {
            failures: 0,
            windowStart: now,
            lastFailure: now,
            lockedUntil: 0,
            lockMs: 0,
        };
        state.entries.set(key, entry);
    }

    // The window only decides when the first lock starts. Once a key was
    // locked, every further failure keeps doubling, so a client that keeps
    // hammering cannot reset its history by waiting out a lock.
    if (entry.lockMs === 0 && now - entry.windowStart > WINDOW_MS) {
        entry.failures = 0;
        entry.windowStart = now;
    }

    entry.failures += 1;
    entry.lastFailure = now;

    if (entry.failures >= FAILURES_TO_LOCK) {
        entry.lockMs =
            entry.failures === FAILURES_TO_LOCK
                ? LOCK_BASE_MS
                : Math.min((entry.lockMs || LOCK_BASE_MS) * 2, LOCK_MAX_MS);
        entry.lockedUntil = now + entry.lockMs;
    }

    return { failures: entry.failures, locked: entry.lockedUntil > now };
}

/** A successful login forgets every failure of that key. */
export function recordSuccess(state: LoginGuardState, key: string): void {
    state.entries.delete(key);
}

function sha256(value: string): Buffer {
    return createHash('sha256').update(value, 'utf8').digest();
}

function isUsableSecret(value: string | undefined): value is string {
    return typeof value === 'string' && value.length > 0;
}

/**
 * Compares dashboard credentials against the configured values.
 *
 * Unset or empty ADMIN_* variables never authenticate anybody (previously an
 * empty form plus unset variables logged in). Both fields are always hashed
 * and compared with timingSafeEqual, so neither the order of the checks nor
 * the field that failed leaks through timing.
 */
export function verifyCredentials(
    input: { username?: unknown; password?: unknown } | undefined,
    expected: { user?: string; password?: string }
): boolean {
    const expectedUser = isUsableSecret(expected?.user) ? expected.user : '';
    const expectedPassword = isUsableSecret(expected?.password) ? expected.password : '';

    const inputUserOk = typeof input?.username === 'string';
    const inputPasswordOk = typeof input?.password === 'string';
    const inputUser = inputUserOk ? (input?.username as string) : '';
    const inputPassword = inputPasswordOk ? (input?.password as string) : '';

    const lengthOk =
        inputUser.length <= MAX_CREDENTIAL_LENGTH &&
        inputPassword.length <= MAX_CREDENTIAL_LENGTH;

    const userMatch = timingSafeEqual(
        sha256(inputUser.slice(0, MAX_CREDENTIAL_LENGTH)),
        sha256(expectedUser)
    );
    const passwordMatch = timingSafeEqual(
        sha256(inputPassword.slice(0, MAX_CREDENTIAL_LENGTH)),
        sha256(expectedPassword)
    );

    return (
        isUsableSecret(expected?.user) &&
        isUsableSecret(expected?.password) &&
        inputUserOk &&
        inputPasswordOk &&
        lengthOk &&
        userMatch &&
        passwordMatch
    );
}
