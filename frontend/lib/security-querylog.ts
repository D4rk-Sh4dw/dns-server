// Pure reader for AdGuard's query log.
//
// This module must stay importable by `node --test` through Node's type
// stripping: it only uses a type-only import, every side effect (fetching the
// pages, resolving a device) is injected.
//
// AdGuard logs a query when it COMPLETES but with the time it STARTED. A query
// that took longer than the polling interval therefore arrives "in the past".
// We solve that with a 30 s overlap window plus an in-memory `seen` set, so no
// query is counted twice and none is lost.

import type { SecurityQuery } from './security-types';

const PAGE_SIZE = 500;
const MAX_PAGES = 20;
const OVERLAP_MS = 30_000;
const MAX_NAME_LENGTH = 64;

export interface ResolvedDevice {
    deviceKey: string;
    deviceName: string;
}

/** Injected name resolver: AdGuard's client name may be empty. */
export type ResolveDevice = (ip: string, infoName: string | null) => ResolvedDevice;

interface LeaseLike {
    mac?: string;
    ip?: string;
    hostname?: string;
}

export interface BuildDeviceResolverParams {
    leases?: ReadonlyArray<LeaseLike> | null;
    clientNames?: ReadonlyMap<string, string> | Record<string, string> | null;
}

export interface ReadNewQueriesParams {
    fetchPage: (limit: number, olderThan?: string) => Promise<unknown>;
    cursorMs: number | null;
    now: number;
    seen: Map<string, number>;
    resolveDevice: ResolveDevice;
}

export interface ReadNewQueriesResult {
    queries: SecurityQuery[];
    cursorMs: number;
    truncated: boolean;
    seen: Map<string, number>;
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
 * Removes control characters and collapses whitespace. Device names come from
 * DHCP leases and AdGuard clients, so they must never reach a notification or
 * the UI unfiltered.
 */
function cleanName(value: unknown): string {
    if (typeof value !== 'string') return '';
    return value
        .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, MAX_NAME_LENGTH);
}

function normalizeMac(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!/^[0-9a-f]{2}([:-]?[0-9a-f]{2}){5}$/i.test(trimmed)) return null;

    const hex = trimmed.toLowerCase().replace(/[:-]/g, '');
    if (hex.length !== 12) return null;
    if (hex === '000000000000' || hex === 'ffffffffffff') return null;
    return hex;
}

function normalizeDomain(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const domain = value.trim().toLowerCase().replace(/\.$/, '');
    if (!domain) return null;
    if (/[\u0000-\u001F\u007F-\u009F]/.test(domain)) return null;
    return domain;
}

function parseTimeMs(value: unknown): number | null {
    if (typeof value !== 'string' || !value) return null;
    const timeMs = Date.parse(value);
    return Number.isFinite(timeMs) ? timeMs : null;
}

interface ParsedEntry {
    query: SecurityQuery;
    key: string;
    timeMs: number;
}

function parseEntry(raw: unknown, resolveDevice: ResolveDevice): ParsedEntry | null {
    const data = asRecord(raw);
    if (!data) return null;

    const timeText = typeof data.time === 'string' ? data.time : '';
    const timeMs = parseTimeMs(timeText);
    if (timeMs === null) return null;

    if (typeof data.client !== 'string') return null;
    const ip = data.client.trim();
    if (!ip) return null;

    const question = asRecord(data.question);
    if (!question) return null;

    const domain = normalizeDomain(question.name);
    if (domain === null) return null;

    if (typeof question.type !== 'string') return null;
    const qtype = question.type.trim().toUpperCase();
    if (!qtype) return null;

    const clientInfo = asRecord(data.client_info);
    const infoName = cleanName(clientInfo?.name) || null;

    const { deviceKey, deviceName } = resolveDevice(ip, infoName);

    const filterListIds: number[] = [];
    if (Array.isArray(data.rules)) {
        for (const item of data.rules) {
            const rule = asRecord(item);
            if (!rule) continue;
            const id = rule.filter_list_id;
            if (!isFiniteNumber(id)) continue;
            if (!filterListIds.includes(id)) filterListIds.push(id);
        }
    }

    return {
        timeMs,
        key: `${timeText}|${ip}|${domain}|${qtype}`,
        query: {
            timeMs,
            deviceKey,
            deviceName,
            ip,
            domain,
            qtype,
            rcode: typeof data.status === 'string' ? data.status : '',
            reason: typeof data.reason === 'string' ? data.reason : '',
            filterListIds,
        },
    };
}

/** Parses one `/control/querylog` item. Invalid entries become null. */
export function parseQueryLogEntry(
    raw: unknown,
    resolveDevice: ResolveDevice
): SecurityQuery | null {
    return parseEntry(raw, resolveDevice)?.query ?? null;
}

/**
 * Builds the IP -> device mapping once per run. A known lease MAC wins over the
 * raw IP, so a device keeps its identity across DHCP address changes.
 */
export function buildDeviceResolver({
    leases,
    clientNames,
}: BuildDeviceResolverParams = {}): ResolveDevice {
    const byIp = new Map<string, { mac: string; hostname: string }>();

    for (const lease of leases ?? []) {
        const ip = typeof lease?.ip === 'string' ? lease.ip.trim() : '';
        if (!ip) continue;

        const mac = normalizeMac(lease?.mac) ?? '';
        const hostname = cleanName(lease?.hostname);
        const existing = byIp.get(ip);

        byIp.set(ip, {
            mac: mac || existing?.mac || '',
            hostname: hostname || existing?.hostname || '',
        });
    }

    const names = new Map<string, string>();
    if (clientNames instanceof Map) {
        for (const [ip, name] of clientNames) {
            const cleaned = cleanName(name);
            if (ip && cleaned) names.set(ip.trim(), cleaned);
        }
    } else if (clientNames && typeof clientNames === 'object') {
        for (const [ip, name] of Object.entries(clientNames)) {
            const cleaned = cleanName(name);
            if (ip && cleaned) names.set(ip.trim(), cleaned);
        }
    }

    return (ip: string, infoName: string | null): ResolvedDevice => {
        const address = typeof ip === 'string' ? ip.trim() : '';
        const lease = byIp.get(address);
        const mac = lease?.mac ?? '';

        const deviceKey = mac ? `mac:${mac}` : `ip:${address}`;
        const deviceName =
            cleanName(infoName) || lease?.hostname || names.get(address) || address;

        return { deviceKey, deviceName };
    };
}

function isWindowReached(timeMs: number, overlapStart: number): boolean {
    return timeMs < overlapStart;
}

/**
 * Reads every query newer than the cursor, newest page first, and returns them
 * ascending. `cursorMs === null` means "very first run": nothing is read and
 * the cursor is set to `now`, so the monitor never analyses the whole log.
 */
export async function readNewQueries({
    fetchPage,
    cursorMs,
    now,
    seen,
    resolveDevice,
}: ReadNewQueriesParams): Promise<ReadNewQueriesResult> {
    const nextSeen = new Map(seen);

    if (cursorMs === null) {
        return { queries: [], cursorMs: now, truncated: false, seen: nextSeen };
    }

    const overlapStart = cursorMs - OVERLAP_MS;
    // After a restart the overlap set is empty. Then only strictly newer
    // entries are accepted, otherwise the overlap would count them again.
    const firstAfterRestart = nextSeen.size === 0;
    const accepted: SecurityQuery[] = [];

    let olderThan: string | undefined;
    let truncated = false;

    for (let page = 0; page < MAX_PAGES; page++) {
        const response = await fetchPage(PAGE_SIZE, olderThan);
        const data = asRecord(response);
        if (!data || !Array.isArray(data.data)) {
            throw new Error('querylog_unavailable');
        }

        const entries = data.data;
        if (entries.length === 0) break;

        let pageOldest = Number.POSITIVE_INFINITY;

        for (const raw of entries) {
            const parsed = parseEntry(raw, resolveDevice);
            if (!parsed) continue;

            if (parsed.timeMs < pageOldest) pageOldest = parsed.timeMs;

            const inOverlap = parsed.timeMs >= overlapStart;
            if (firstAfterRestart) {
                if (parsed.timeMs <= cursorMs) {
                    // The previous process already handled these. Remember them
                    // so the next run's overlap does not count them again.
                    if (inOverlap && !nextSeen.has(parsed.key)) {
                        nextSeen.set(parsed.key, parsed.timeMs);
                    }
                    continue;
                }
            } else if (!inOverlap) {
                continue;
            }

            if (nextSeen.has(parsed.key)) continue;

            nextSeen.set(parsed.key, parsed.timeMs);
            accepted.push(parsed.query);
        }

        const oldestText = typeof data.oldest === 'string' ? data.oldest : '';
        if (!oldestText) break;
        // A backend that returns the same `oldest` again would page forever.
        if (olderThan !== undefined && oldestText === olderThan) break;

        const oldestMs = parseTimeMs(oldestText);
        olderThan = oldestText;

        if (isWindowReached(pageOldest, overlapStart)) break;
        if (oldestMs !== null && isWindowReached(oldestMs, overlapStart)) break;

        if (page === MAX_PAGES - 1) truncated = true;
    }

    accepted.sort((a, b) => a.timeMs - b.timeMs);

    let newest = cursorMs;
    for (const query of accepted) {
        if (query.timeMs > newest) newest = query.timeMs;
    }
    // Clock skew: a query timestamped in the future must not move the cursor
    // past `now`, or real queries would be skipped once the clock catches up.
    const nextCursor = Math.max(cursorMs, Math.min(newest, now));

    const pruneBefore = nextCursor - OVERLAP_MS;
    for (const [key, timeMs] of nextSeen) {
        if (timeMs < pruneBefore) nextSeen.delete(key);
    }

    return { queries: accepted, cursorMs: nextCursor, truncated, seen: nextSeen };
}
