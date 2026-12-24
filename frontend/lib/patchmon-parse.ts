// Pure PatchMon helpers, safe to import from client components: no Node APIs.
// All PatchMon values are untrusted, so everything is cleaned here.

import type {
    PatchmonHost,
    PatchmonHostRun,
    RebootReasonPart,
} from './patchmon-types';

function clean(value: unknown, max: number): string {
    if (typeof value !== 'string') return '';
    return value
        .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max);
}

/** Percentage used from a PatchMon disk size string, or null when unparseable. */
export function parseDiskUsedPercent(value: unknown): number | null {
    let text = '';
    if (typeof value === 'string') {
        text = value;
    } else if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
        const size = (value as Record<string, unknown>).size;
        if (typeof size === 'string') text = size;
    }
    if (!text) return null;
    const match =
        /(\d+(?:[.,]\d+)?)\s*%\s*used/i.exec(text) ?? /(\d+(?:[.,]\d+)?)\s*%/.exec(text);
    if (!match) return null;
    const percent = Number.parseFloat(match[1].replace(',', '.'));
    return Number.isFinite(percent) && percent >= 0 && percent <= 100 ? percent : null;
}

/**
 * Splits a reboot_reason (" | "-joined) into structured parts. The display
 * text is built from translations in the UI; unknown parts stay as text.
 */
export function parseRebootReason(raw: unknown): RebootReasonPart[] {
    const rawParts: string[] = [];
    const collect = (part: unknown): void => {
        if (typeof part !== 'string') return;
        for (const piece of part.split(/\s*\|\s*/)) rawParts.push(piece);
    };
    if (Array.isArray(raw)) raw.forEach(collect);
    else collect(raw);

    const parts: RebootReasonPart[] = [];
    for (const rawPart of rawParts) {
        const text = clean(rawPart, 500);
        if (!text) continue;
        if (/^reboot flag file exists\b/i.test(text)) {
            parts.push({ kind: 'flag' });
            continue;
        }
        const kernel = /^running kernel:\s*(.+?)\s*,\s*installed kernel:\s*(.+)$/i.exec(text);
        if (kernel) {
            const running = clean(kernel[1], 120);
            const installed = clean(kernel[2], 120);
            if (running && installed) {
                parts.push({ kind: 'kernel', running, installed });
                continue;
            }
        }
        parts.push({ kind: 'unknown', text });
    }
    return parts;
}

/**
 * Hosts with security updates first, then hosts needing a reboot, then the
 * rest. Within a group: more security updates, then more updates.
 */
export function sortPatchmonHosts(hosts: readonly PatchmonHost[]): PatchmonHost[] {
    const rank = (host: PatchmonHost): number =>
        host.securityUpdatesCount > 0 ? 0 : host.needsReboot ? 1 : 2;
    return [...hosts].sort(
        (a, b) =>
            rank(a) - rank(b) ||
            b.securityUpdatesCount - a.securityUpdatesCount ||
            b.updatesCount - a.updatesCount
    );
}

/**
 * Ids of hosts whose remembered lastUpdate differs from the new overview.
 * Hosts with no remembered value (first load, newly seen host) are not
 * reported, so the caller only fills/updates the remembered map.
 */
export function findChangedHosts(
    previous: ReadonlyMap<string, number | null>,
    hosts: readonly { id: string; lastUpdate: number | null }[]
): string[] {
    const changed: string[] = [];
    for (const host of hosts) {
        if (previous.has(host.id) && previous.get(host.id) !== host.lastUpdate) {
            changed.push(host.id);
        }
    }
    return changed;
}

/** Scheduled, not yet started runs first; the rest keep their input order. */
export function sortPatchmonHostRuns(runs: readonly PatchmonHostRun[]): PatchmonHostRun[] {
    const scheduled = runs.filter(run => run.status === 'scheduled' && !run.startedAt);
    const rest = runs.filter(run => !(run.status === 'scheduled' && !run.startedAt));
    return [...scheduled, ...rest];
}
