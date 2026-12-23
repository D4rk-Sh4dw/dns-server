// Syslog receiver (UDP, container port 5514) for login attacks.
//
// Raw lines are NEVER stored, logged or shown. Only per sender the counters
// (lastSeen, messages, failed logins) are persisted. User names are attacker
// controlled and are dropped by the parser: no user name ever leaves this
// module.
//
// UDP sender addresses can be forged; the allowlist limits who may send, but
// it cannot prove the true origin.
//
// The receiver is stored on globalThis so a hot reload cannot bind twice.

import dgram from 'node:dgram';
import { isIP } from 'node:net';

import type { Ipv4Range } from './sensors-config.ts';
import { parseIpv4Range } from './sensors-config.ts';

const SYSLOG_PORT = 5514;
const MAX_DATAGRAM_BYTES = 8 * 1024;
const MAX_MESSAGES_PER_SECOND = 200;
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const SUCCESS_THRESHOLD = 5;
const FAILURE_THRESHOLD = 10;
const MAX_WINDOW_KEYS = 5000;
const PROCESS_COUNTER_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING_EVENTS = 1000;
const MAX_PENDING_SENDERS = 1000;

export interface ParsedSyslog {
    pri: number;
    host: string;
    app: string;
    message: string;
}

export interface ParsedProgram {
    app: string;
    pid: string | null;
}

export type LoginEventKind = 'failure' | 'success';
export type FailureAttemptKind = 'invalidUser' | 'failedPassword' | 'pamFailure';

export interface DetectedLoginEvent {
    kind: LoginEventKind;
    /** Attacker address taken from the message, IPv4, mapped IPv4 or IPv6. */
    source: string;
    /** Only for failures: which kind of line this attempt was. */
    attemptKind?: FailureAttemptKind;
}

export interface SyslogLoginEvent {
    sender: string;
    attacker: string;
    severity: 'medium' | 'high';
    failures: number;
    success: boolean;
    timeMs: number;
}

export interface SyslogSenderDelta {
    sender: string;
    lastSeen: number;
    messages: number;
    failedLogins: number;
}

export interface SyslogDroppedDelta {
    disallowed: number;
    oversize: number;
    rateLimited: number;
}

export interface SyslogStatus {
    running: boolean;
    port: number;
    lastError: string | null;
    lastMessageAt: number | null;
}

export interface SyslogReceiver {
    apply(params: { enabled: boolean; allowedSources: string[]; now?: number }): Promise<void>;
    flush(now?: number): {
        events: SyslogLoginEvent[];
        senders: SyslogSenderDelta[];
        dropped: SyslogDroppedDelta;
    };
    getStatus(): SyslogStatus;
    /** Puts a flushed batch back after a failed persist/state write. */
    restoreFlushed(flushed: {
        events: SyslogLoginEvent[];
        senders: SyslogSenderDelta[];
        dropped: SyslogDroppedDelta;
    }): void;
    stop(): Promise<void>;
    /** Test helper: the bound UDP port. */
    port(): number | null;
}

/**
 * Normalizes an attacker address from a log line. Accepts IPv4, mapped IPv4
 * (`::ffff:a.b.c.d`, as Proxmox logs it) and IPv6. IPv6 is lowercased.
 */
export function normalizeAttackerAddress(value: string): string | null {
    let text = value.trim();
    while (text && '[\'"'.includes(text[0])) text = text.slice(1);
    while (text && ']\'",;.'.includes(text[text.length - 1])) text = text.slice(0, -1);
    const zone = text.indexOf('%');
    if (zone !== -1) text = text.slice(0, zone);
    const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(text);
    if (mapped && isIP(mapped[1]) === 4) return mapped[1];
    const family = isIP(text);
    if (family === 4) return text;
    if (family === 6) return text.toLowerCase();
    return null;
}

function parseProgramToken(token: string): ParsedProgram {
    const text = token.trim().replace(/:$/, '');
    const open = text.indexOf('[');
    if (open > 0 && text.endsWith(']')) {
        const pid = text.slice(open + 1, -1).trim();
        return {
            app: text.slice(0, open).slice(0, 64),
            pid: /^\d{1,10}$/.test(pid) ? pid : null,
        };
    }
    return { app: text.slice(0, 64), pid: null };
}

function readPri(line: string): { pri: number; rest: string } | null {
    if (!line.startsWith('<')) return null;
    const close = line.indexOf('>');
    if (close < 2 || close > 5) return null;
    const digits = line.slice(1, close);
    if (!/^\d{1,3}$/.test(digits)) return null;
    const pri = Number(digits);
    if (pri > 191) return null;
    return { pri, rest: line.slice(close + 1) };
}

/** Skips RFC5424 STRUCTURED-DATA, including several `[...]` elements. */
function skipStructuredData(rest: string): string {
    let index = 0;
    while (index < rest.length && rest[index] === ' ') index++;
    if (rest[index] === '-') {
        index++;
        while (index < rest.length && rest[index] === ' ') index++;
        return rest.slice(index);
    }
    while (rest[index] === '[') {
        let depth = 0;
        let quoted = false;
        while (index < rest.length) {
            const char = rest[index];
            if (char === '\\') {
                index += 2;
                continue;
            }
            if (char === '"') {
                // A bracket inside a quoted value is data, not structure.
                quoted = !quoted;
                index++;
                continue;
            }
            if (!quoted && char === '[') depth++;
            if (!quoted && char === ']') {
                depth--;
                if (depth === 0) {
                    index++;
                    break;
                }
            }
            index++;
        }
        while (index < rest.length && rest[index] === ' ') index++;
    }
    return rest.slice(index);
}

function takeToken(text: string, start: number): { token: string; next: number } {
    let index = start;
    while (index < text.length && text[index] === ' ') index++;
    const begin = index;
    while (index < text.length && text[index] !== ' ') index++;
    return { token: text.slice(begin, index), next: index };
}

function isIsoTimestampStart(value: string): boolean {
    return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(value);
}

function buildHostProgram(host: string, remainder: string, pri: number): ParsedSyslog {
    const programToken = (remainder.split(/\s+/, 1)[0] ?? '').replace(/:$/, '');
    const program = parseProgramToken(programToken);
    const colon = remainder.indexOf(':');
    const message = colon === -1 ? '' : remainder.slice(colon + 1).trimStart();
    return { pri, host: host.slice(0, 253), app: program.app, message };
}

/** Parses `HOST APP[pid]: MSG` that follows an already consumed timestamp. */
function parseHostProgram(hostAndRest: string, pri: number): ParsedSyslog | null {
    const space = hostAndRest.indexOf(' ');
    if (space === -1) return null;
    return buildHostProgram(
        hostAndRest.slice(0, space),
        hostAndRest.slice(space + 1),
        pri
    );
}

/**
 * Parses RFC3164, RFC5424 and rsyslog's RFC3164-like ForwardFormat with an ISO
 * timestamp. No backtracking-prone expressions are used: everything is token-,
 * index- and character-based.
 */
export function parseSyslogLine(line: string): ParsedSyslog | null {
    if (!line) return null;
    const head = readPri(line);
    if (!head) return null;

    const rest = head.rest;

    // rsyslog ForwardFormat: ISO timestamp instead of "MMM dd hh:mm:ss".
    if (isIsoTimestampStart(rest)) {
        const space = rest.indexOf(' ');
        if (space === -1) return null;
        const parsed = parseHostProgram(rest.slice(space + 1), head.pri);
        if (parsed) return parsed;
    }

    if (/^\d/.test(rest)) {
        // RFC5424: VERSION TIMESTAMP HOST APP PROCID MSGID STRUCTURED-DATA MSG
        let cursor = 0;
        const version = takeToken(rest, cursor);
        if (!/^\d{1,2}$/.test(version.token)) return null;
        cursor = version.next;
        const timestamp = takeToken(rest, cursor);
        cursor = timestamp.next;
        const host = takeToken(rest, cursor);
        cursor = host.next;
        const app = takeToken(rest, cursor);
        cursor = app.next;
        const procid = takeToken(rest, cursor);
        cursor = procid.next;
        const msgid = takeToken(rest, cursor);
        cursor = msgid.next;
        const message = skipStructuredData(rest.slice(cursor));
        return {
            pri: head.pri,
            host: host.token.slice(0, 253),
            app: parseProgramToken(app.token).app,
            message,
        };
    }

    // RFC3164: MMM dd hh:mm:ss HOST APP[pid]: MSG
    const match = /^([A-Z][a-z]{2})\s+(\d{1,2})\s+(\d{2}:\d{2}:\d{2})\s+(\S+)\s+([\s\S]*)$/.exec(
        rest
    );
    if (match) {
        return buildHostProgram(match[4], match[5], head.pri);
    }

    // A line without a timestamp still yields the message; no field is stored.
    return { pri: head.pri, host: '', app: '', message: rest.trim() };
}

function programFromHostAndRest(hostAndRest: string): ParsedProgram {
    const space = hostAndRest.indexOf(' ');
    if (space === -1) return { app: '', pid: null };
    const remainder = hostAndRest.slice(space + 1);
    const token = (remainder.split(/\s+/, 1)[0] ?? '').replace(/:$/, '');
    return parseProgramToken(token);
}

/**
 * Program name and PID from the raw line. RFC5424 uses PROCID as the PID; an
 * RFC3164-like ISO line keeps the `app[pid]` form.
 */
export function syslogProgramOf(line: string): ParsedProgram {
    const head = readPri(line);
    if (!head) return { app: '', pid: null };
    const rest = head.rest;

    if (isIsoTimestampStart(rest)) {
        const space = rest.indexOf(' ');
        if (space === -1) return { app: '', pid: null };
        return programFromHostAndRest(rest.slice(space + 1));
    }

    if (/^\d/.test(rest)) {
        let cursor = 0;
        const version = takeToken(rest, cursor);
        if (!/^\d{1,2}$/.test(version.token)) return { app: '', pid: null };
        cursor = version.next;
        cursor = takeToken(rest, cursor).next;
        cursor = takeToken(rest, cursor).next;
        const app = takeToken(rest, cursor);
        cursor = app.next;
        const procid = takeToken(rest, cursor);
        const parsedApp = parseProgramToken(app.token);
        const pid = /^\d{1,10}$/.test(procid.token) ? procid.token : parsedApp.pid;
        return { app: parsedApp.app, pid };
    }

    const match = /^([A-Z][a-z]{2})\s+(\d{1,2})\s+(\d{2}:\d{2}:\d{2})\s+(\S+)\s+(\S+)/.exec(rest);
    if (!match) return { app: '', pid: null };
    return parseProgramToken(match[5]);
}

type SourceTail = 'openssh' | 'end';

function tailMatches(tailText: string, tail: SourceTail): boolean {
    if (tail === 'openssh') {
        return tailText === '' || /^port\s+\d+(?:\s|$)/.test(tailText);
    }
    return /^[,;.:]*$/.test(tailText);
}

/**
 * The LAST occurrence of each marker whose following token is a valid address
 * and whose remainder matches the expected tail. A user name is attacker
 * controlled and may itself contain " from <ip>"; only the real tail wins.
 */
function lastSourceIn(message: string, markers: string[], tail: SourceTail): string | null {
    let bestIndex = -1;
    let bestSource: string | null = null;

    for (const marker of markers) {
        let index = message.lastIndexOf(marker);
        while (index !== -1) {
            const rest = message.slice(index + marker.length).trimStart();
            const space = rest.search(/\s/);
            const token = space === -1 ? rest : rest.slice(0, space);
            const tailText = space === -1 ? '' : rest.slice(space).trim();
            const source = normalizeAttackerAddress(token);
            if (source && tailMatches(tailText, tail) && index > bestIndex) {
                bestIndex = index;
                bestSource = source;
                break;
            }
            index = message.lastIndexOf(marker, index - 1);
        }
    }

    return bestSource;
}

function proxmoxSource(message: string): string | null {
    const index = message.indexOf('rhost=');
    if (index === -1) return null;
    let rest = message.slice(index + 'rhost='.length);
    const userIndex = rest.indexOf(' user=');
    if (userIndex !== -1) rest = rest.slice(0, userIndex);
    const token = rest.trim().split(/\s+/, 1)[0] ?? '';
    return normalizeAttackerAddress(token);
}

/**
 * Recognizes the supported login lines. The user name is deliberately never
 * returned: it is attacker controlled and often a mistyped password.
 */
export function detectLoginEvent(message: string): DetectedLoginEvent | null {
    const text = message.trim();

    if (text.startsWith('Failed password for ')) {
        const source = lastSourceIn(text, [' from '], 'openssh');
        return source ? { kind: 'failure', source, attemptKind: 'failedPassword' } : null;
    }
    if (text.startsWith('Invalid user ')) {
        const source = lastSourceIn(text, [' from '], 'openssh');
        return source ? { kind: 'failure', source, attemptKind: 'invalidUser' } : null;
    }
    for (const method of [
        'Accepted password ',
        'Accepted publickey ',
        'Accepted keyboard-interactive/pam ',
    ]) {
        if (text.startsWith(method)) {
            const source = lastSourceIn(text, [' from '], 'openssh');
            return source ? { kind: 'success', source } : null;
        }
    }

    if (text.startsWith("Web GUI authentication error for '")) {
        const source = lastSourceIn(text, [' from: ', ' from '], 'end');
        return source ? { kind: 'failure', source, attemptKind: 'pamFailure' } : null;
    }
    if (text.startsWith("Successful login for user '")) {
        const source = lastSourceIn(text, [' from: ', ' from '], 'end');
        return source ? { kind: 'success', source } : null;
    }

    if (text.includes('authentication failure') && text.includes('rhost=')) {
        const source = proxmoxSource(text);
        return source ? { kind: 'failure', source, attemptKind: 'pamFailure' } : null;
    }

    return null;
}

function senderAllowed(sender: string, ranges: Ipv4Range[]): boolean {
    const range = parseIpv4Range(sender);
    if (!range) return false;
    return ranges.some(candidate => (range.base & candidate.mask) === candidate.base);
}

export function createSyslogReceiver(overrides: { port?: number; now?: () => number } = {}): SyslogReceiver {
    const nowFn = overrides.now ?? (() => Date.now());
    const portOption = overrides.port ?? SYSLOG_PORT;

    let socket: dgram.Socket | null = null;
    let ranges: Ipv4Range[] = [];
    let lastError: string | null = null;
    let lastMessageAt: number | null = null;
    let boundPort: number | null = null;

    let windowStart = 0;
    let windowCount = 0;

    const droppedCumulative = { disallowed: 0, oversize: 0, rateLimited: 0 };
    const droppedPending = { disallowed: 0, oversize: 0, rateLimited: 0 };

    const pendingSenders = new Map<string, SyslogSenderDelta>();
    const pendingEvents: SyslogLoginEvent[] = [];

    // key `${sender}|${attacker}` -> failure timestamps in the 10 min window.
    const loginWindows = new Map<string, { failures: number[]; successHandled: boolean }>();
    // key `${sender}|${pid}` -> per-line-kind counters for one process.
    const processCounters = new Map<
        string,
        { counts: Record<FailureAttemptKind, number>; at: number }
    >();

    function drop(kind: keyof SyslogDroppedDelta): void {
        droppedCumulative[kind] += 1;
        droppedPending[kind] += 1;
    }

    function enforceWindowBounds(now: number): void {
        for (const [key, entry] of loginWindows) {
            const cutoff = now - LOGIN_WINDOW_MS;
            while (entry.failures.length > 0 && entry.failures[0] < cutoff) entry.failures.shift();
            if (entry.failures.length === 0) loginWindows.delete(key);
        }
        while (loginWindows.size > MAX_WINDOW_KEYS) {
            const first = loginWindows.keys().next();
            if (first.done) break;
            loginWindows.delete(first.value);
        }
        for (const [key, entry] of processCounters) {
            if (now - entry.at > PROCESS_COUNTER_TTL_MS) processCounters.delete(key);
        }
        while (processCounters.size > MAX_WINDOW_KEYS) {
            const first = processCounters.keys().next();
            if (first.done) break;
            processCounters.delete(first.value);
        }
    }

    function countSender(sender: string, now: number, failed: boolean): void {
        const existing = pendingSenders.get(sender);
        if (existing) {
            existing.messages += 1;
            existing.lastSeen = Math.max(existing.lastSeen, now);
            if (failed) existing.failedLogins += 1;
            return;
        }
        pendingSenders.set(sender, {
            sender,
            lastSeen: now,
            messages: 1,
            failedLogins: failed ? 1 : 0,
        });
    }

    /**
     * Counts one failure line of a process. Several lines can belong to the
     * same attempt ("Invalid user" + "Failed password"); a line is a new
     * attempt only when its own kind counter passes the highest counter this
     * process already reached. That keeps real repeats from being dropped.
     */
    function processLineCounts(
        sender: string,
        pid: string,
        kind: FailureAttemptKind,
        now: number
    ): boolean {
        const key = `${sender}|${pid}`;
        const entry = processCounters.get(key) ?? {
            counts: { invalidUser: 0, failedPassword: 0, pamFailure: 0 },
            at: now,
        };
        const highestBefore = Math.max(
            entry.counts.invalidUser,
            entry.counts.failedPassword,
            entry.counts.pamFailure
        );
        entry.counts[kind] += 1;
        entry.at = now;
        processCounters.delete(key);
        processCounters.set(key, entry);
        return entry.counts[kind] > highestBefore;
    }

    function recordFailure(
        sender: string,
        attacker: string,
        now: number,
        pid: string | null,
        attemptKind: FailureAttemptKind
    ): boolean {
        if (pid && !processLineCounts(sender, pid, attemptKind, now)) {
            return false;
        }

        const key = `${sender}|${attacker}`;
        let entry = loginWindows.get(key);
        if (!entry) {
            entry = { failures: [], successHandled: false };
            loginWindows.set(key, entry);
        }
        const cutoff = now - LOGIN_WINDOW_MS;
        entry.failures = entry.failures.filter(at => at >= cutoff);
        if (entry.failures.length === 0) entry.successHandled = false;
        entry.failures.push(now);
        loginWindows.delete(key);
        loginWindows.set(key, entry);

        if (entry.failures.length >= FAILURE_THRESHOLD && entry.failures.length % FAILURE_THRESHOLD === 0) {
            pendingEvents.push({
                sender,
                attacker,
                severity: 'medium',
                failures: entry.failures.length,
                success: false,
                timeMs: now,
            });
        }
        return true;
    }

    function recordSuccess(sender: string, attacker: string, now: number): void {
        const key = `${sender}|${attacker}`;
        const entry = loginWindows.get(key);
        if (!entry) return;
        const cutoff = now - LOGIN_WINDOW_MS;
        entry.failures = entry.failures.filter(at => at >= cutoff);
        if (entry.failures.length >= SUCCESS_THRESHOLD && !entry.successHandled) {
            entry.successHandled = true;
            pendingEvents.push({
                sender,
                attacker,
                severity: 'high',
                failures: entry.failures.length,
                success: true,
                timeMs: now,
            });
        }
        loginWindows.delete(key);
        loginWindows.set(key, entry);
    }

    function handleMessage(raw: Buffer, remote: string): void {
        const now = nowFn();
        const sender = isIP(remote) === 4 ? remote : null;
        if (!sender) {
            drop('disallowed');
            return;
        }
        if (!senderAllowed(sender, ranges)) {
            drop('disallowed');
            return;
        }
        if (raw.length > MAX_DATAGRAM_BYTES) {
            drop('oversize');
            return;
        }

        if (now - windowStart >= 1000) {
            windowStart = now;
            windowCount = 0;
        }
        if (windowCount >= MAX_MESSAGES_PER_SECOND) {
            drop('rateLimited');
            return;
        }
        windowCount += 1;

        const line = raw.toString('utf8');
        const parsed = parseSyslogLine(line);
        if (!parsed) {
            // An unparseable line still counts as a received message.
            countSender(sender, now, false);
            lastMessageAt = now;
            return;
        }

        const detected = detectLoginEvent(parsed.message);
        lastMessageAt = now;

        if (!detected) {
            countSender(sender, now, false);
            return;
        }
        const program = syslogProgramOf(line);
        if (detected.kind === 'failure') {
            const counted = recordFailure(
                sender,
                detected.source,
                now,
                program.pid,
                detected.attemptKind ?? 'pamFailure'
            );
            countSender(sender, now, counted);
        } else {
            countSender(sender, now, false);
            recordSuccess(sender, detected.source, now);
        }
        enforceWindowBounds(now);
    }

    async function stopSocket(): Promise<void> {
        const current = socket;
        socket = null;
        boundPort = null;
        if (!current) return;
        await new Promise<void>(resolve => {
            try {
                current.close(() => resolve());
            } catch {
                resolve();
            }
        });
    }

    return {
        async apply(params) {
            ranges = params.allowedSources
                .map(source => parseIpv4Range(source))
                .filter((range): range is Ipv4Range => range !== null);

            if (!params.enabled) {
                lastError = null;
                await stopSocket();
                return;
            }
            if (ranges.length === 0) {
                lastError = 'invalid_allowed_sources';
                await stopSocket();
                return;
            }
            if (socket) return;

            const next = dgram.createSocket('udp4');
            socket = next;
            next.on('error', error => {
                const code = (error as NodeJS.ErrnoException).code;
                lastError = code === 'EADDRINUSE' ? 'address_in_use' : 'receiver_error';
                if (socket === next) {
                    socket = null;
                    boundPort = null;
                }
                try {
                    next.close();
                } catch {
                    // Already closed.
                }
            });
            next.on('message', (message, rinfo) => handleMessage(message, rinfo.address));

            await new Promise<void>(resolve => {
                let settled = false;
                const finish = () => {
                    if (settled) return;
                    settled = true;
                    resolve();
                };
                next.once('listening', () => {
                    lastError = null;
                    const address = next.address();
                    if (address && typeof address === 'object') boundPort = address.port;
                    finish();
                });
                next.once('error', finish);
                try {
                    next.bind(portOption, '0.0.0.0');
                } catch {
                    lastError = 'receiver_error';
                    finish();
                }
            });
        },

        flush() {
            const events = pendingEvents.splice(0, pendingEvents.length);
            const senders = [...pendingSenders.values()];
            pendingSenders.clear();
            const dropped = { ...droppedPending };
            droppedPending.disallowed = 0;
            droppedPending.oversize = 0;
            droppedPending.rateLimited = 0;
            return { events, senders, dropped };
        },

        restoreFlushed(flushed) {
            if (flushed.events.length > 0) {
                const room = Math.max(0, MAX_PENDING_EVENTS - pendingEvents.length);
                pendingEvents.push(...flushed.events.slice(0, room));
            }
            for (const delta of flushed.senders) {
                const existing = pendingSenders.get(delta.sender);
                if (existing) {
                    existing.messages += delta.messages;
                    existing.failedLogins += delta.failedLogins;
                    existing.lastSeen = Math.max(existing.lastSeen, delta.lastSeen);
                } else {
                    pendingSenders.set(delta.sender, { ...delta });
                }
            }
            while (pendingSenders.size > MAX_PENDING_SENDERS) {
                const first = pendingSenders.keys().next();
                if (first.done) break;
                pendingSenders.delete(first.value);
            }
            droppedPending.disallowed += flushed.dropped.disallowed;
            droppedPending.oversize += flushed.dropped.oversize;
            droppedPending.rateLimited += flushed.dropped.rateLimited;
        },

        getStatus() {
            return {
                running: socket !== null,
                port: boundPort ?? portOption,
                lastError,
                lastMessageAt,
            };
        },

        stop: stopSocket,

        port() {
            return boundPort;
        },
    };
}

type GlobalWithSyslog = typeof globalThis & {
    __dnsSyslogReceiver?: SyslogReceiver;
};

export function getSyslogReceiver(): SyslogReceiver {
    const scoped = globalThis as GlobalWithSyslog;
    if (!scoped.__dnsSyslogReceiver) {
        scoped.__dnsSyslogReceiver = createSyslogReceiver();
    }
    return scoped.__dnsSyslogReceiver;
}

export async function stopSyslog(): Promise<void> {
    const scoped = globalThis as GlobalWithSyslog;
    if (!scoped.__dnsSyslogReceiver) return;
    await scoped.__dnsSyslogReceiver.stop();
}

export { SYSLOG_PORT, MAX_DATAGRAM_BYTES, MAX_MESSAGES_PER_SECOND };
