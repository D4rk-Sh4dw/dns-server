// Unusual uploads from the OPNsense NetFlow table.
//
// The firewall reports the octets a device sent through it (direction "in").
// Only private IPv4 addresses are mapped to devices; an address without a
// stable owner is never evaluated. The findings are observation only.
//
// Everything here is pure or injection-friendly so `node --test` can exercise
// the median rule, the 7-day catch-up and the no_data behaviour.

import type { DeviceInventoryFile, DeviceRecord } from './device-types';
import type { Finding } from './security-types';
import type { UploadDayState } from './sensors-types';
import { UPLOAD_FACTOR, UPLOAD_GIB, UPLOAD_MIN_DAYS, UPLOAD_RETENTION_DAYS, UPLOAD_WINDOW_DAYS } from './sensors-types.ts';
import { addressOwner } from './device-inventory.ts';

export const DAY_MS = 24 * 60 * 60 * 1000;
const REPORT_AFTER_UTC_MS = (2 * 60 + 30) * 60 * 1000;

export interface FlowRow {
    address: string;
    total: number;
    lastSeen: number | null;
}

export type FlowRead =
    | { ok: true; rows: FlowRow[] }
    | { ok: false; code: 'no_data' | 'invalid_response' };

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Normalizes the answer. `[]` and `{}` mean "no data" (NetFlow is probably
 * off); the caller keeps the stored days unchanged in that case.
 */
export function parseFlowTotals(raw: unknown): FlowRead {
    if (Array.isArray(raw)) {
        if (raw.length === 0) return { ok: false, code: 'no_data' };
        const rows: FlowRow[] = [];
        for (const item of raw) {
            const data = asRecord(item);
            if (!data) continue;
            const address = typeof data.src_addr === 'string' ? data.src_addr.trim() : '';
            // The last row may be the "(other)" sum with an empty address.
            if (!address) continue;
            const total = data.total;
            if (!isFiniteNumber(total) || total < 0) continue;
            const lastSeen = isFiniteNumber(data.last_seen) ? data.last_seen : null;
            rows.push({ address, total, lastSeen });
        }
        return { ok: true, rows };
    }

    const data = asRecord(raw);
    if (data && Object.keys(data).length === 0) return { ok: false, code: 'no_data' };
    return { ok: false, code: 'invalid_response' };
}

export function isPrivateIpv4(value: unknown): boolean {
    if (typeof value !== 'string') return false;
    const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(value.trim());
    if (!match) return false;
    const octets = match.slice(1).map(part => Number(part));
    if (octets.some(octet => octet > 255)) return false;
    const [a, b] = octets;
    if (a === 10) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    return false;
}

export function startOfUtcDay(ms: number): number {
    return Math.floor(ms / DAY_MS) * DAY_MS;
}

export function utcDayKey(ms: number): string {
    return new Date(startOfUtcDay(ms)).toISOString().slice(0, 10);
}

export function dayKeyToMs(day: string): number | null {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
    const ms = Date.parse(`${day}T00:00:00Z`);
    return Number.isFinite(ms) ? ms : null;
}

/**
 * The completed UTC days that are due right now, oldest first, at most seven.
 * The newest day is only due after 02:30 UTC. A day that was already handled
 * is not returned again.
 */
export function uploadsDueDays(params: {
    now: number;
    lastProcessedDay: string | null;
    maxDays?: number;
}): string[] {
    const maxDays = Math.max(1, params.maxDays ?? 7);
    const todayStart = startOfUtcDay(params.now);
    const yesterday = todayStart - DAY_MS;
    const afterCutoff = params.now - todayStart >= REPORT_AFTER_UTC_MS;
    const newest = afterCutoff ? yesterday : yesterday - DAY_MS;

    const result: string[] = [];
    for (let index = 0; index < maxDays; index++) {
        const key = utcDayKey(newest - index * DAY_MS);
        if (params.lastProcessedDay && key <= params.lastProcessedDay) continue;
        result.push(key);
    }
    return result.reverse();
}

export function median(values: number[]): number {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    if (sorted.length % 2 === 1) return sorted[middle];
    return (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * Bytes per day of one device. Days without data are simply absent and are
 * never treated as zero.
 */
export function dailyBytesForDevice(days: UploadDayState[], deviceKey: string): Map<string, number> {
    const result = new Map<string, number>();
    for (const entry of days) {
        if (entry.deviceKey !== deviceKey) continue;
        result.set(entry.day, (result.get(entry.day) ?? 0) + entry.bytes);
    }
    return result;
}

export interface UploadEvaluation {
    bytes: number;
    median: number;
    earlierDays: number;
    spike: boolean;
}

/** The spike rule: >= 1 GiB and >= 5 x median of at least 7 earlier days. */
export function evaluateUploadSpike(
    days: UploadDayState[],
    deviceKey: string,
    day: string
): UploadEvaluation {
    const targetMs = dayKeyToMs(day);
    if (targetMs === null) return { bytes: 0, median: 0, earlierDays: 0, spike: false };

    const perDay = dailyBytesForDevice(days, deviceKey);
    const bytes = perDay.get(day) ?? 0;
    const windowStart = targetMs - UPLOAD_WINDOW_DAYS * DAY_MS;

    const earlier: number[] = [];
    for (const [otherDay, value] of perDay) {
        if (otherDay === day) continue;
        const otherMs = dayKeyToMs(otherDay);
        if (otherMs === null || otherMs >= targetMs || otherMs < windowStart) continue;
        earlier.push(value);
    }

    if (earlier.length < UPLOAD_MIN_DAYS) {
        return { bytes, median: 0, earlierDays: earlier.length, spike: false };
    }
    const middle = median(earlier);
    return {
        bytes,
        median: middle,
        earlierDays: earlier.length,
        spike: middle > 0 && bytes >= UPLOAD_GIB && bytes >= UPLOAD_FACTOR * middle,
    };
}

/**
 * The owner of an address that was stable for the whole day. An address whose
 * owner differs between the start and the end of the day, that was not seen
 * that day, or whose record was created during the day is not evaluated.
 */
export function resolveStableUploadOwner(
    inventory: DeviceInventoryFile,
    address: string,
    dayStart: number,
    dayEnd: number
): DeviceRecord | null {
    const ownerAtEnd = addressOwner(inventory, address, dayEnd);
    if (!ownerAtEnd) return null;

    const ownerAtStart = addressOwner(inventory, address, dayStart);
    if (ownerAtStart && ownerAtStart.key !== ownerAtEnd.key) return null;

    const entry = ownerAtEnd.ips.find(candidate => candidate.address === address);
    if (!entry || entry.lastSeen < dayStart) return null;
    if (ownerAtEnd.firstSeen > dayStart) return null;

    return ownerAtEnd;
}

export interface ApplyUploadDayResult {
    days: UploadDayState[];
    findings: Finding[];
}

/**
 * Stores one completed UTC day for the devices found in the flow rows. The
 * rows are already filtered to direction "in" (sent through the firewall).
 */
export function applyUploadDay(params: {
    existing: UploadDayState[];
    day: string;
    rows: FlowRow[];
    inventory: DeviceInventoryFile;
    now: number;
    retentionDays?: number;
}): ApplyUploadDayResult {
    const dayStart = dayKeyToMs(params.day);
    if (dayStart === null) return { days: params.existing, findings: [] };
    const dayEnd = dayStart + DAY_MS;

    const perDevice = new Map<string, number>();
    for (const row of params.rows) {
        if (!isPrivateIpv4(row.address)) continue;
        if (row.total <= 0) continue;
        const owner = resolveStableUploadOwner(params.inventory, row.address, dayStart, dayEnd);
        if (!owner) continue;
        perDevice.set(owner.key, (perDevice.get(owner.key) ?? 0) + row.total);
    }

    const existing = params.existing.filter(entry => entry.day !== params.day);
    const alreadyStored = new Set(
        params.existing.filter(entry => entry.day === params.day).map(entry => entry.deviceKey)
    );
    const previousSameDay = params.existing.filter(entry => entry.day === params.day);
    const added: UploadDayState[] = [];
    for (const [deviceKey, bytes] of perDevice) {
        if (bytes <= 0) continue;
        added.push({ deviceKey, day: params.day, bytes });
    }
    // A read that resolves no device must not delete a day that was already
    // stored (e.g. a changed owner or NetFlow's "(other)" row only). Entries
    // for devices this read did resolve are replaced.
    const addedKeys = new Set(added.map(entry => entry.deviceKey));
    const keptSameDay = previousSameDay.filter(entry => !addedKeys.has(entry.deviceKey));
    let days = [...existing, ...keptSameDay, ...added];

    const retentionDays = params.retentionDays ?? UPLOAD_RETENTION_DAYS;
    const cutoff = params.now - retentionDays * DAY_MS;
    const validDevices = new Set(Object.keys(params.inventory.devices));
    days = days.filter(entry => {
        const ms = dayKeyToMs(entry.day);
        if (ms === null || ms < cutoff) return false;
        return validDevices.has(entry.deviceKey);
    });
    days.sort((a, b) => (a.day === b.day ? a.deviceKey.localeCompare(b.deviceKey) : a.day.localeCompare(b.day)));

    const findings: Finding[] = [];
    for (const entry of added) {
        // One finding per device and day, even if the same day is reprocessed.
        if (alreadyStored.has(entry.deviceKey)) continue;
        const evaluation = evaluateUploadSpike(days, entry.deviceKey, params.day);
        if (!evaluation.spike) continue;
        const owner = params.inventory.devices[entry.deviceKey] ?? null;
        findings.push({
            type: 'uploadSpike',
            severity: 'medium',
            deviceKey: entry.deviceKey,
            deviceName: owner ? owner.customName || owner.observedName || entry.deviceKey : entry.deviceKey,
            ip: owner?.ips[0]?.address ?? '',
            // One finding per device and day: the day is part of the merge key.
            subject: params.day,
            details: {
                bytes: Math.round(evaluation.bytes),
                median: Math.round(evaluation.median),
                day: params.day,
            },
            timeMs: params.now,
            count: 1,
        });
    }

    return { days, findings };
}

export interface IngestUploadDayResult {
    status: 'ok' | 'no_data' | 'invalid_response';
    days: UploadDayState[];
    findings: Finding[];
}

export type UploadInventoryLoad =
    | { ok: true; inventory: DeviceInventoryFile }
    | { ok: false; code: 'inventory_unavailable' };

/**
 * Strict inventory read for the daily upload job. An unreadable inventory must
 * never be replaced by an empty one: that would prune every stored device and
 * day.
 */
export async function loadInventoryForUploads(
    load: () => Promise<DeviceInventoryFile>
): Promise<UploadInventoryLoad> {
    try {
        return { ok: true, inventory: await load() };
    } catch {
        return { ok: false, code: 'inventory_unavailable' };
    }
}

/**
 * Applies one raw NetFlow answer. `no_data` and an invalid answer keep the
 * stored days exactly as they are, so a switched-off NetFlow never looks like
 * zero uploads.
 */
export function ingestUploadDay(params: {
    existing: UploadDayState[];
    day: string;
    raw: unknown;
    inventory: DeviceInventoryFile;
    now: number;
}): IngestUploadDayResult {
    const read = parseFlowTotals(params.raw);
    if (!read.ok) {
        return { status: read.code, days: params.existing, findings: [] };
    }
    const applied = applyUploadDay({
        existing: params.existing,
        day: params.day,
        rows: read.rows,
        inventory: params.inventory,
        now: params.now,
    });
    return { status: 'ok', days: applied.days, findings: applied.findings };
}

/** German size formatting: 2,4 GB / 980 MB / 512 KB. */export function formatBytesDe(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    const units = [
        { size: 1024 ** 4, label: 'TB' },
        { size: 1024 ** 3, label: 'GB' },
        { size: 1024 ** 2, label: 'MB' },
        { size: 1024, label: 'KB' },
    ];
    for (const unit of units) {
        if (bytes < unit.size) continue;
        const value = bytes / unit.size;
        const text =
            value >= 100
                ? String(Math.round(value))
                : value.toFixed(1).replace('.', ',');
        return `${text.replace(/,0$/, '')} ${unit.label}`;
    }
    return `${Math.round(bytes)} B`;
}
