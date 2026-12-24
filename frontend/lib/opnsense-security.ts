// Pure detection for the OPNsense sources of the security monitor: Suricata
// IDS alerts and the live firewall log.
//
// No I/O and no runtime imports (type-only imports keep this module loadable by
// `node --test` through type stripping): the fetchers, the clock, the device
// resolver and the persisted cursors are all injected by the caller.
//
// Every field that leaves this module is bounded: log lines are untrusted, so
// signatures are cleaned and capped, addresses are parsed instead of trusted,
// and details only ever contain short scalar facts.

import type { Finding, MonitorStatus } from './security-types';
import type { ResolveDevice } from './security-querylog';

const MAX_SUBJECT_LENGTH = 160;
const MAX_SID_LENGTH = 32;
const MAX_ADDRESS_LENGTH = 64;
const MAX_DIGEST_LENGTH = 128;
/** Hard cap for a rotated firewall log whose digest is gone. */
const MAX_FIREWALL_ROWS = 5000;
const DEFAULT_TIMEOUT_MS = 10_000;

const CONTROL_CHARS = /[\u0000-\u001F\u007F-\u009F]/g;
const HAS_CONTROL_CHARS = /[\u0000-\u001F\u007F-\u009F]/;

// ==================== small helpers ====================

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

/** Single-line, control-character free text with a hard length cap. */
function cleanText(value: unknown, maxLength: number): string {
    if (typeof value !== 'string') return '';
    return value
        .replace(CONTROL_CHARS, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, maxLength);
}

/** Trims an address-looking string; no format validation here. */
function readAddress(value: unknown): string {
    if (typeof value !== 'string') return '';
    const address = value.trim();
    if (!address || address.length > MAX_ADDRESS_LENGTH) return '';
    if (HAS_CONTROL_CHARS.test(address)) return '';
    return address;
}

/** Returns the address only when it parses as IPv4 or IPv6. */
function readIp(value: unknown): string {
    const address = readAddress(value);
    if (!address) return '';
    return parseIpv4(address) || parseIpv6(address) ? address : '';
}

/** Ports arrive as strings in the firewall log and as numbers in the IDS. */
function readPort(value: unknown): number {
    const text = typeof value === 'number' ? String(value) : cleanText(value, 8);
    if (!/^\d{1,5}$/.test(text)) return 0;
    const port = Number(text);
    return port >= 0 && port <= 65535 ? port : 0;
}

/** Digest values are exact opaque strings; reject anything unusable. */
function readDigest(value: unknown): string {
    if (typeof value !== 'string') return '';
    const digest = value.trim();
    if (!digest || digest.length > MAX_DIGEST_LENGTH) return '';
    if (HAS_CONTROL_CHARS.test(digest)) return '';
    return digest;
}

// ==================== timestamps ====================

// Suricata eve time: `2026-01-01T12:00:00.123456+0100`. The offset has no
// colon, which Date.parse rejects on every engine, so it is normalized first.
const SURICATA_TIME =
    /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(Z|[+-]\d{2}:?\d{2})$/;

/**
 * Converts a Suricata eve timestamp to milliseconds. Returns null for anything
 * that is not a complete date-time, so a garbage row is skipped instead of
 * being dated "now".
 */
export function parseSuricataTimestamp(value: unknown): number | null {
    if (typeof value !== 'string') return null;
    const match = SURICATA_TIME.exec(value.trim());
    if (!match) return null;

    const [, year, month, day, hour, minute, second, fraction = '', zone] = match;
    const millis = fraction.padEnd(3, '0').slice(0, 3);

    let offset = 'Z';
    if (zone && zone !== 'Z') {
        const digits = zone.slice(1).replace(':', '');
        offset = `${zone[0]}${digits.slice(0, 2)}:${digits.slice(2, 4)}`;
    }

    const parsed = Date.parse(
        `${year}-${month}-${day}T${hour}:${minute}:${second}.${millis}${offset}`
    );
    return Number.isFinite(parsed) ? parsed : null;
}

// ==================== address classification ====================

function parseIpv4(value: string): number[] | null {
    const parts = value.split('.');
    if (parts.length !== 4) return null;

    const bytes: number[] = [];
    for (const part of parts) {
        if (!/^\d{1,3}$/.test(part)) return null;
        const byte = Number(part);
        if (byte > 255) return null;
        bytes.push(byte);
    }
    return bytes;
}

/** Expands an IPv6 literal to eight 16-bit groups, or null. */
function parseIpv6(value: string): number[] | null {
    let text = value.trim();
    if (!text.includes(':')) return null;
    if (text.startsWith('[') && text.endsWith(']')) text = text.slice(1, -1);

    const zoneIndex = text.indexOf('%');
    if (zoneIndex !== -1) text = text.slice(0, zoneIndex);

    const parseGroups = (part: string): number[] | null => {
        if (part === '') return [];
        const groups = part.split(':');
        const result: number[] = [];

        for (let index = 0; index < groups.length; index++) {
            const group = groups[index];
            if (!group) return null;

            // An embedded IPv4 tail (`::ffff:192.168.0.1`) counts as two groups.
            if (index === groups.length - 1 && group.includes('.')) {
                const ipv4 = parseIpv4(group);
                if (!ipv4) return null;
                result.push((ipv4[0] << 8) | ipv4[1], (ipv4[2] << 8) | ipv4[3]);
                continue;
            }

            if (!/^[0-9a-f]{1,4}$/i.test(group)) return null;
            result.push(parseInt(group, 16));
        }
        return result;
    };

    const halves = text.split('::');
    if (halves.length > 2) return null;

    if (halves.length === 1) {
        const groups = parseGroups(text);
        return groups && groups.length === 8 ? groups : null;
    }

    const head = parseGroups(halves[0]);
    const tail = parseGroups(halves[1]);
    if (!head || !tail) return null;
    if (head.length + tail.length > 7) return null;

    const zeros = new Array<number>(8 - head.length - tail.length).fill(0);
    return [...head, ...zeros, ...tail];
}

/**
 * True for every address that is not a global unicast address: RFC1918,
 * 100.64/10, loopback, link-local, 0.0.0.0/8, multicast, broadcast/reserved,
 * IPv6 ULA, link-local, `::1` and multicast. Everything else is public.
 */
export function isPrivateAddress(value: unknown): boolean {
    const address = readAddress(value);
    if (!address) return false;

    const ipv4 = parseIpv4(address);
    if (ipv4) {
        const [a, b] = ipv4;
        if (a === 0 || a === 10 || a === 127) return true;
        if (a === 100 && b >= 64 && b <= 127) return true;
        if (a === 169 && b === 254) return true;
        if (a === 172 && b >= 16 && b <= 31) return true;
        if (a === 192 && b === 168) return true;
        if (a >= 224) return true; // multicast, reserved, broadcast
        return false;
    }

    const ipv6 = parseIpv6(address);
    if (!ipv6) return false;

    const first = ipv6[0];
    if (ipv6.every(group => group === 0)) return true; // ::
    if (ipv6.slice(0, 7).every(group => group === 0) && ipv6[7] === 1) return true; // ::1
    if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 ULA
    if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if ((first & 0xff00) === 0xff00) return true; // ff00::/8 multicast

    const mapped = ipv6.slice(0, 5).every(group => group === 0) && ipv6[5] === 0xffff;
    if (mapped) {
        return isPrivateAddress(
            `${ipv6[6] >> 8}.${ipv6[6] & 0xff}.${ipv6[7] >> 8}.${ipv6[7] & 0xff}`
        );
    }

    return false;
}

/** True only for a well-formed address that is not in a non-public range. */
export function isPublicAddress(value: unknown): boolean {
    const address = readAddress(value);
    if (!address) return false;
    if (parseIpv4(address) === null && parseIpv6(address) === null) return false;
    return !isPrivateAddress(address);
}

function isIpv6Literal(value: string): boolean {
    return value.includes(':') && parseIpv6(value) !== null;
}

// ==================== IDS alerts ====================

export interface IdsDetectParams {
    /** `{ rows: [...] }`, newest first. `[]` when the IDS is not available. */
    response: unknown;
    cursorMs: number | null;
    now: number;
    resolveDevice: ResolveDevice;
    ignoredIps?: readonly string[];
}

export interface IdsDetectResult {
    findings: Finding[];
    /** Exclusive cursor for the next run, never ahead of `now`. */
    cursorMs: number;
}

interface ParsedAlert {
    timeMs: number;
    finding: Finding;
}

function readIdsRows(response: unknown): unknown[] {
    if (Array.isArray(response)) return response;
    const data = asRecord(response);
    if (data && Array.isArray(data.rows)) return data.rows;
    throw new Error('invalid_ids_response');
}

function cleanSignature(value: unknown): string {
    return cleanText(value, MAX_SUBJECT_LENGTH);
}

function readSid(value: unknown): string {
    if (typeof value === 'number') {
        return Number.isFinite(value) && value >= 0
            ? String(Math.trunc(value)).slice(0, MAX_SID_LENGTH)
            : '';
    }
    const text = cleanText(value, MAX_SID_LENGTH);
    return /^[0-9]+$/.test(text) ? text : '';
}

function parseAlertRow(raw: unknown): {
    timeMs: number;
    action: 'allowed' | 'blocked';
    srcIp: string;
    destIp: string;
    signature: string;
    sid: string;
    port: number;
} | null {
    const row = asRecord(raw);
    if (!row) return null;

    const timeMs = parseSuricataTimestamp(row.timestamp);
    if (timeMs === null) return null;

    const signature = cleanSignature(row.alert);
    if (!signature) return null;

    const actionText = typeof row.alert_action === 'string'
        ? row.alert_action.trim().toLowerCase()
        : '';
    if (actionText !== 'allowed' && actionText !== 'blocked') return null;

    return {
        timeMs,
        action: actionText,
        srcIp: readIp(row.src_ip),
        destIp: readIp(row.dest_ip),
        signature,
        sid: readSid(row.alert_sid),
        port: readPort(row.dest_port),
    };
}

/**
 * Turns Suricata alerts into findings. The first run only sets the cursor, so
 * the existing backlog is never reported. Rows sharing exactly the cursor
 * millisecond are skipped on purpose: the cursor is exclusive.
 */
export function detectIdsFindings({
    response,
    cursorMs,
    now,
    resolveDevice,
    ignoredIps = [],
}: IdsDetectParams): IdsDetectResult {
    const ignored = new Set(ignoredIps.map(ip => ip.trim()).filter(Boolean));
    const parsed: ParsedAlert[] = [];
    let newest: number | null = null;

    for (const raw of readIdsRows(response)) {
        const alert = parseAlertRow(raw);
        if (!alert) continue;

        // The cursor follows every readable alert, even one that is filtered
        // out below, so a skipped row is not re-read on the next run.
        if (newest === null || alert.timeMs > newest) newest = alert.timeMs;

        const srcPrivate = isPrivateAddress(alert.srcIp);
        const destPrivate = isPrivateAddress(alert.destIp);

        let localIp: string;
        let remoteIp: string;
        let localIsSource: boolean;

        if (srcPrivate) {
            localIp = alert.srcIp;
            remoteIp = alert.destIp;
            localIsSource = true;
        } else if (destPrivate) {
            localIp = alert.destIp;
            remoteIp = alert.srcIp;
            localIsSource = false;
        } else if (isPublicAddress(alert.destIp)) {
            // Neither side is local (e.g. a spoofed/forwarded flow): the
            // destination is the best identity we have.
            localIp = alert.destIp;
            remoteIp = alert.srcIp;
            localIsSource = false;
        } else {
            continue;
        }

        if (!localIp || ignored.has(localIp)) continue;

        const severity = alert.action === 'blocked'
            ? 'low'
            : localIsSource
              ? 'high'
              : 'medium';

        const device = resolveDevice(localIp, null);

        parsed.push({
            timeMs: alert.timeMs,
            finding: {
                type: 'ids',
                severity,
                deviceKey: device.deviceKey,
                deviceName: device.deviceName,
                ip: localIp,
                subject: alert.signature,
                details: {
                    sid: alert.sid,
                    action: alert.action,
                    remote: remoteIp,
                    port: alert.port,
                },
                timeMs: Math.min(alert.timeMs, now),
                count: 1,
            },
        });
    }

    if (cursorMs === null) {
        return { findings: [], cursorMs: newest === null ? now : Math.min(newest, now) };
    }

    parsed.sort((a, b) => a.timeMs - b.timeMs);
    const findings = parsed
        .filter(alert => alert.timeMs > cursorMs)
        .map(alert => alert.finding);

    const next = newest === null ? cursorMs : Math.max(cursorMs, Math.min(newest, now));
    return { findings, cursorMs: next };
}

// ==================== firewall log ====================

export interface FirewallDetectParams {
    /** Raw firewall log, newest first. */
    response: unknown;
    /** Digest of the newest row of the previous run; null on the first run. */
    digest: string | null;
    now: number;
    resolveDevice: ResolveDevice;
    ignoredIps?: readonly string[];
}

export interface FirewallDetectResult {
    findings: Finding[];
    /** Newest digest of the response, or null when there is nothing to store. */
    digest: string | null;
}

interface FirewallEvent {
    deviceKey: string;
    deviceName: string;
    ip: string;
    dst: string;
    port: number;
    blocked: boolean;
}

function parseFirewallEvent(
    raw: unknown,
    resolveDevice: ResolveDevice,
    ignored: Set<string>
): FirewallEvent | null {
    const row = asRecord(raw);
    if (!row) return null;

    const action = typeof row.action === 'string' ? row.action.trim().toLowerCase() : '';
    if (action !== 'pass' && action !== 'block') return null;

    const dir = typeof row.dir === 'string' ? row.dir.trim().toLowerCase() : '';
    if (dir !== 'in') return null;

    const port = readPort(row.dstport);
    if (port !== 53 && port !== 853) return null;

    const proto = typeof row.protoname === 'string' ? row.protoname.trim().toLowerCase() : '';
    if (proto !== 'tcp' && proto !== 'udp') return null;

    const src = readIp(row.src);
    const dst = readIp(row.dst);
    if (!src || !dst) return null;
    if (ignored.has(src)) return null;

    // The destination must be an external resolver; a local one is our own DNS.
    if (!isPublicAddress(dst)) return null;

    let localIp = '';
    if (isPrivateAddress(src)) {
        localIp = src;
    } else if (isIpv6Literal(src) && isPublicAddress(src)) {
        // A global IPv6 client is only ours when a lease / MAC resolves it.
        const resolved = resolveDevice(src, null);
        if (resolved.deviceKey.startsWith('mac:')) {
            localIp = src;
        }
    }
    if (!localIp) return null;

    const device = resolveDevice(localIp, null);

    return {
        deviceKey: device.deviceKey,
        deviceName: device.deviceName,
        ip: localIp,
        dst,
        port,
        blocked: action === 'block',
    };
}

function newestDigest(rows: readonly unknown[]): string | null {
    for (const row of rows) {
        const record = asRecord(row);
        const digest = readDigest(record?.__digest__);
        if (digest) return digest;
    }
    return null;
}

/**
 * Rows newer than the stored digest. A null digest means "first run" and
 * yields nothing; a rotated log (digest gone) yields at most the first
 * MAX_FIREWALL_ROWS rows. Throws for a non-array response, as the caller
 * expects.
 */
export function newFirewallRows(response: unknown, digest: string | null): unknown[] {
    if (!Array.isArray(response)) throw new Error('invalid_firewall_response');
    if (digest === null) return [];

    const index = response.findIndex(row => {
        const record = asRecord(row);
        return readDigest(record?.__digest__) === digest;
    });

    return index === -1 ? response.slice(0, MAX_FIREWALL_ROWS) : response.slice(0, index);
}

/**
 * Turns firewall log rows into `dnsDirect` findings (53/853 straight to an
 * external resolver). The digest is a cursor: every row newer than the stored
 * digest is new. A rotated log (digest gone) processes at most the first 5000
 * returned rows, which is the request limit.
 */
export function detectFirewallFindings({
    response,
    digest,
    now,
    resolveDevice,
    ignoredIps = [],
}: FirewallDetectParams): FirewallDetectResult {
    if (!Array.isArray(response)) throw new Error('invalid_firewall_response');

    const rows = response;
    const nextDigest = newestDigest(rows);
    if (digest === null) {
        // First run: learn the cursor, report nothing.
        return { findings: [], digest: nextDigest };
    }

    const candidates = newFirewallRows(response, digest);

    const ignored = new Set(ignoredIps.map(ip => ip.trim()).filter(Boolean));

    // One finding per device + external resolver per run.
    const aggregated = new Map<
        string,
        { event: FirewallEvent; count: number; passed: boolean; blocked: boolean }
    >();

    for (const raw of candidates) {
        const event = parseFirewallEvent(raw, resolveDevice, ignored);
        if (!event) continue;

        const key = `${event.deviceKey}\u0000${event.dst}`;
        const existing = aggregated.get(key);
        if (!existing) {
            aggregated.set(key, {
                event,
                count: 1,
                passed: !event.blocked,
                blocked: event.blocked,
            });
            continue;
        }

        existing.count++;
        if (event.blocked) existing.blocked = true;
        else existing.passed = true;
    }

    const findings: Finding[] = [];
    for (const entry of aggregated.values()) {
        const { event } = entry;
        // Any allowed connection is the more interesting medium event; a
        // purely blocked bucket stays low.
        const severity = entry.passed ? 'medium' : 'low';

        findings.push({
            type: 'dnsDirect',
            severity,
            deviceKey: event.deviceKey,
            deviceName: event.deviceName,
            ip: event.ip,
            subject: event.dst,
            details: {
                port: event.port,
                blocked: entry.blocked && !entry.passed,
            },
            timeMs: now,
            count: entry.count,
        });
    }

    findings.sort((a, b) =>
        a.subject === b.subject
            ? a.deviceKey.localeCompare(b.deviceKey)
            : a.subject.localeCompare(b.subject)
    );

    return { findings, digest: nextDigest };
}

// ==================== orchestration ====================

export interface OpnsenseCollectionParams {
    now: number;
    idsEnabled: boolean;
    firewallEnabled: boolean;
    ignoredIps?: readonly string[];
    idsCursorMs: number | null;
    firewallDigest: string | null;
    resolveDevice: ResolveDevice;
    fetchIds: () => Promise<unknown>;
    fetchFirewall: () => Promise<unknown>;
    timeoutMs?: number;
}

export interface OpnsenseCollectionResult {
    findings: Finding[];
    /** Only successful sources contribute a cursor or digest. */
    status: Partial<MonitorStatus>;
}

type SourceOutcome =
    | { ok: true; value: unknown }
    | { ok: false; timedOut: boolean };

/** Time-bounded call that never rejects. */
async function runSource(task: () => Promise<unknown>, timeoutMs: number): Promise<SourceOutcome> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let timedOut = false;

    try {
        const value = await Promise.race([
            Promise.resolve().then(task),
            new Promise<never>((_, reject) => {
                timer = setTimeout(() => {
                    timedOut = true;
                    reject(new Error('timeout'));
                }, timeoutMs);
            }),
        ]);
        return { ok: true, value };
    } catch {
        return { ok: false, timedOut };
    } finally {
        if (timer) clearTimeout(timer);
    }
}

/**
 * Fetches both OPNsense sources in parallel and detects their findings. A
 * failing source degrades to `status: 'error'` and never affects the other one;
 * a cursor is only advanced for a source that answered.
 */
export async function collectOpnsenseSecurityFindings({
    now,
    idsEnabled,
    firewallEnabled,
    ignoredIps = [],
    idsCursorMs,
    firewallDigest,
    resolveDevice,
    fetchIds,
    fetchFirewall,
    timeoutMs = DEFAULT_TIMEOUT_MS,
}: OpnsenseCollectionParams): Promise<OpnsenseCollectionResult> {
    if (!idsEnabled && !firewallEnabled) {
        return {
            findings: [],
            status: { opnsenseIds: 'unconfigured', opnsenseFirewall: 'unconfigured' },
        };
    }

    const [idsOutcome, firewallOutcome] = await Promise.all([
        idsEnabled ? runSource(fetchIds, timeoutMs) : Promise.resolve(null),
        firewallEnabled ? runSource(fetchFirewall, timeoutMs) : Promise.resolve(null),
    ]);

    const findings: Finding[] = [];
    const status: Partial<MonitorStatus> = {};

    if (!idsEnabled) {
        status.opnsenseIds = 'unconfigured';
    } else if (!idsOutcome || !idsOutcome.ok) {
        status.opnsenseIds = 'error';
    } else {
        try {
            const detected = detectIdsFindings({
                response: idsOutcome.value,
                cursorMs: idsCursorMs,
                now,
                resolveDevice,
                ignoredIps,
            });
            findings.push(...detected.findings);
            status.opnsenseIds = 'ok';
            status.idsCursorMs = detected.cursorMs;
        } catch {
            status.opnsenseIds = 'error';
        }
    }

    if (!firewallEnabled) {
        status.opnsenseFirewall = 'unconfigured';
    } else if (!firewallOutcome || !firewallOutcome.ok) {
        status.opnsenseFirewall = 'error';
    } else {
        try {
            const detected = detectFirewallFindings({
                response: firewallOutcome.value,
                digest: firewallDigest,
                now,
                resolveDevice,
                ignoredIps,
            });
            findings.push(...detected.findings);
            status.opnsenseFirewall = 'ok';
            if (detected.digest !== null) status.firewallDigest = detected.digest;
        } catch {
            status.opnsenseFirewall = 'error';
        }
    }

    return { findings, status };
}
