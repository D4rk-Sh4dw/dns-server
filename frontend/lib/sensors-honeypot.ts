// Honeypot listeners: fixed TCP ports inside the dashboard container.
//
// The listeners never send a byte and never store received data. A connection
// is counted, its source address recorded, and the socket is destroyed after
// at most two seconds. Everything here observes only; no device or backend is
// ever changed.
//
// The manager is stored on globalThis so a hot reload can never leave a second
// listener set behind. All external dependencies (clock, /proc/net/route
// reader, own addresses, the exposure port check state) are injected, so
// `node --test` can run real sockets on port 0.

import fs from 'fs/promises';
import net from 'node:net';
import { networkInterfaces } from 'node:os';

import type { HoneypotService, HoneypotServiceState } from './sensors-types';
import { HONEYPOT_SERVICE_DEFS } from './sensors-types.ts';

const MAX_OPEN_SOCKETS = 50;
const SOCKET_LIFETIME_MS = 2000;
const FLUSH_INTERVAL_MS = 60 * 1000;
const GATEWAY_GRACE_MS = 30 * 1000;
const MAX_PENDING_ENTRIES = 5000;

export interface HoneypotEntry {
    service: HoneypotService;
    source: string;
    /** True when the source is the container gateway and could not be told apart. */
    masked: boolean;
    count: number;
    firstSeen: number;
    lastSeen: number;
}

export interface HoneypotDeps {
    now: () => number;
    readDefaultGateway: () => Promise<string | null>;
    ownAddresses: () => string[];
    /** True while the exposure port scan is running. */
    isPortCheckRunning: () => boolean;
    /** End time (ms) of the last finished port scan, or null. */
    portCheckFinishedAt: () => number | null;
    /** Ports to listen on; tests use 0 for an ephemeral port. */
    ports?: Partial<Record<HoneypotService, number>>;
    maxOpenSockets?: number;
}

function defaultDeps(): HoneypotDeps {
    return {
        now: () => Date.now(),
        readDefaultGateway: () => readDefaultGatewayFromSystem(),
        ownAddresses: () => ownIpv4Addresses(),
        isPortCheckRunning: () => false,
        portCheckFinishedAt: () => null,
    };
}

/** Normalizes a socket address; a mapped IPv6 address becomes plain IPv4. */
export function normalizeHoneypotAddress(value: unknown): string {
    if (typeof value !== 'string') return '';
    let text = value.trim();
    if (text.startsWith('[') && text.endsWith(']')) text = text.slice(1, -1);
    const zone = text.indexOf('%');
    if (zone !== -1) text = text.slice(0, zone);
    const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(text);
    if (mapped) return mapped[1];
    return text.toLowerCase();
}

/**
 * Parses /proc/net/route and returns the default gateway as IPv4 text.
 * The file stores the address little-endian as 8 hex digits.
 */
export function parseDefaultGateway(raw: string): string | null {
    for (const line of raw.split('\n')) {
        const fields = line.trim().split(/\s+/);
        if (fields.length < 4) continue;
        const destination = fields[1];
        const flags = fields[3];
        const gatewayHex = fields[2];
        if (destination !== '00000000') continue;
        const flagsValue = Number.parseInt(flags, 16);
        if (!Number.isFinite(flagsValue) || (flagsValue & 0x2) === 0) continue;
        if (!/^[0-9a-fA-F]{8}$/.test(gatewayHex)) continue;
        const value = Number.parseInt(gatewayHex, 16);
        const octets = [
            value & 0xff,
            (value >>> 8) & 0xff,
            (value >>> 16) & 0xff,
            (value >>> 24) & 0xff,
        ];
        if (octets.every(octet => octet === 0)) continue;
        return octets.join('.');
    }
    return null;
}

export async function readDefaultGatewayFromSystem(): Promise<string | null> {
    try {
        const raw = await fs.readFile('/proc/net/route', 'utf-8');
        return parseDefaultGateway(raw);
    } catch {
        return null;
    }
}

function ownIpv4Addresses(): string[] {
    const result: string[] = [];
    const interfaces = networkInterfaces();
    for (const entries of Object.values(interfaces)) {
        for (const entry of entries ?? []) {
            if (entry.family === 'IPv4' && entry.address) result.push(entry.address);
        }
    }
    return result;
}

export interface HoneypotApplyParams {
    enabled: boolean;
    services: HoneypotService[];
    ignoredSources: string[];
}

export interface HoneypotManager {
    apply(params: HoneypotApplyParams): Promise<void>;
    /** Flushes hits: new sources at once, repeats at most once per minute. */
    flush(now?: number, force?: boolean): HoneypotEntry[];
    /** Puts a flushed batch back after a failed persist/state write. */
    restoreEntries(entries: HoneypotEntry[]): void;
    getStatuses(): Record<HoneypotService, HoneypotServiceState>;
    /** Seeds the persisted totals once per process. */
    seedHits(services: Partial<Record<HoneypotService, number>>): void;
    /** Wires the exposure port check state without creating an import cycle. */
    configurePortCheck(isRunning: () => boolean, finishedAt: () => number | null): void;
    stop(): Promise<void>;
    openSocketCount(): number;
    /** Exposed for tests: the real bound port (or configured port). */
    portOf(service: HoneypotService): number | null;
}

function emptyStatuses(): Record<HoneypotService, HoneypotServiceState> {
    const result = {} as Record<HoneypotService, HoneypotServiceState>;
    for (const service of Object.keys(HONEYPOT_SERVICE_DEFS) as HoneypotService[]) {
        const definition = HONEYPOT_SERVICE_DEFS[service];
        result[service] = {
            port: definition.containerPort,
            listening: false,
            lastError: null,
            lastHitAt: null,
            hits: 0,
        };
    }
    return result;
}

export function createHoneypotManager(overrides: Partial<HoneypotDeps> = {}): HoneypotManager {
    const deps: HoneypotDeps = { ...defaultDeps(), ...overrides };
    const servers = new Map<HoneypotService, net.Server>();
    const sockets = new Set<net.Socket>();
    const pending = new Map<string, HoneypotEntry>();
    const statuses = emptyStatuses();
    const baseline = {} as Record<HoneypotService, number>;
    const seeded = new Set<HoneypotService>();
    let gateway: string | null = null;
    let ignored = new Set<string>();
    let desired = new Set<HoneypotService>();
    const flushedAt = new Map<string, number>();

    function boundPort(service: HoneypotService): number | null {
        const server = servers.get(service);
        if (!server) return null;
        const address = server.address();
        if (address && typeof address === 'object') return address.port;
        return deps.ports?.[service] ?? HONEYPOT_SERVICE_DEFS[service].containerPort;
    }

    function countHit(service: HoneypotService, source: string, masked: boolean, now: number): void {
        const key = `${service}|${source}`;
        const existing = pending.get(key);
        if (existing) {
            existing.count += 1;
            existing.lastSeen = Math.max(existing.lastSeen, now);
            existing.masked = masked;
        } else {
            pending.set(key, {
                service,
                source,
                masked,
                count: 1,
                firstSeen: now,
                lastSeen: now,
            });
        }
        const status = statuses[service];
        status.hits += 1;
        status.lastHitAt = now;
    }

    function handleConnection(service: HoneypotService, socket: net.Socket): void {
        const now = deps.now();
        const source = normalizeHoneypotAddress(socket.remoteAddress);

        socket.on('error', () => {
            // A broken client must never surface as an unhandled error.
        });

        // The container's own addresses are our own traffic.
        if (!source || deps.ownAddresses().includes(source)) {
            socket.destroy();
            return;
        }
        if (ignored.has(source)) {
            socket.destroy();
            return;
        }

        let masked = false;
        if (gateway && source === gateway) {
            const finished = deps.portCheckFinishedAt();
            const withinGrace = finished !== null && now - finished <= GATEWAY_GRACE_MS;
            if (deps.isPortCheckRunning() || withinGrace) {
                // Our own port check against the Docker host. Never report it.
                socket.destroy();
                return;
            }
            masked = true;
        }

        // Count first: a connection above the socket limit still happened.
        countHit(service, source, masked, now);

        const limit = deps.maxOpenSockets ?? MAX_OPEN_SOCKETS;
        if (sockets.size >= limit) {
            socket.destroy();
            return;
        }

        sockets.add(socket);
        // Discard everything the peer sends. It is never buffered, logged or
        // written to the state file.
        socket.on('data', () => undefined);
        const timer = setTimeout(() => socket.destroy(), SOCKET_LIFETIME_MS);
        socket.on('close', () => {
            clearTimeout(timer);
            sockets.delete(socket);
        });
        // Nothing is ever written to the socket: no greeting, no banner.
    }

    async function startService(service: HoneypotService): Promise<void> {
        if (servers.has(service)) return;

        const port = deps.ports?.[service] ?? HONEYPOT_SERVICE_DEFS[service].containerPort;
        const status = statuses[service];
        status.port = port;

        const server = net.createServer(socket => handleConnection(service, socket));
        servers.set(service, server);

        server.on('error', error => {
            const code = (error as NodeJS.ErrnoException).code;
            status.listening = false;
            status.lastError = code === 'EADDRINUSE' ? 'address_in_use' : 'listener_error';
            servers.delete(service);
            try {
                server.close();
            } catch {
                // Already closed; nothing to do.
            }
        });

        await new Promise<void>(resolve => {
            let settled = false;
            const finish = () => {
                if (settled) return;
                settled = true;
                resolve();
            };
            server.once('listening', () => {
                status.listening = true;
                status.lastError = null;
                const address = server.address();
                if (address && typeof address === 'object') status.port = address.port;
                finish();
            });
            server.once('error', finish);
            try {
                server.listen(port, '0.0.0.0');
            } catch {
                status.listening = false;
                status.lastError = 'listener_error';
                finish();
            }
        });
    }

    async function stopService(service: HoneypotService): Promise<void> {
        const server = servers.get(service);
        if (!server) {
            statuses[service].listening = false;
            return;
        }
        servers.delete(service);
        await new Promise<void>(resolve => {
            try {
                server.close(() => resolve());
            } catch {
                resolve();
            }
        });
        statuses[service].listening = false;
    }

    async function stopAll(): Promise<void> {
        for (const socket of sockets) socket.destroy();
        sockets.clear();
        const services = [...servers.keys()];
        await Promise.all(services.map(service => stopService(service)));
    }

    return {
        async apply(params) {
            desired = new Set(params.enabled ? params.services : []);
            ignored = new Set(params.ignoredSources);
            gateway = await deps.readDefaultGateway();

            if (!params.enabled) {
                await stopAll();
                for (const service of Object.keys(statuses) as HoneypotService[]) {
                    statuses[service].listening = false;
                    statuses[service].lastError = null;
                }
                return;
            }

            for (const service of [...servers.keys()]) {
                if (!desired.has(service)) await stopService(service);
            }
            for (const service of Object.keys(statuses) as HoneypotService[]) {
                if (!desired.has(service)) {
                    statuses[service].listening = false;
                    statuses[service].lastError = null;
                }
            }
            for (const service of desired) {
                if (!servers.has(service)) await startService(service);
            }
        },

        flush(now = deps.now(), force = false) {
            for (const [key, at] of flushedAt) {
                if (now - at >= FLUSH_INTERVAL_MS) flushedAt.delete(key);
            }
            // A new source is written at once: a restart must not lose the
            // first hit. Only repeats are collected for up to a minute.
            const entries: HoneypotEntry[] = [];
            for (const [key, entry] of pending) {
                if (!force && flushedAt.has(key)) continue;
                entries.push(entry);
                pending.delete(key);
                flushedAt.set(key, now);
            }
            return entries;
        },

        restoreEntries(entries) {
            for (const entry of entries) {
                const key = `${entry.service}|${entry.source}`;
                flushedAt.delete(key);
                const existing = pending.get(key);
                if (existing) {
                    existing.count += entry.count;
                    existing.firstSeen = Math.min(existing.firstSeen, entry.firstSeen);
                    existing.lastSeen = Math.max(existing.lastSeen, entry.lastSeen);
                    existing.masked = existing.masked || entry.masked;
                } else {
                    pending.set(key, { ...entry });
                }
            }
            while (pending.size > MAX_PENDING_ENTRIES) {
                const first = pending.keys().next();
                if (first.done) break;
                pending.delete(first.value);
            }
        },

        getStatuses() {
            for (const [service, server] of servers) {
                statuses[service].listening = server.listening;
                const port = boundPort(service);
                if (port !== null) statuses[service].port = port;
            }
            return statuses;
        },

        seedHits(services) {
            for (const service of Object.keys(HONEYPOT_SERVICE_DEFS) as HoneypotService[]) {
                if (seeded.has(service)) continue;
                seeded.add(service);
                baseline[service] = Math.max(0, services[service] ?? 0);
                statuses[service].hits = baseline[service];
            }
        },

        configurePortCheck(isRunning, finishedAt) {
            deps.isPortCheckRunning = isRunning;
            deps.portCheckFinishedAt = finishedAt;
        },

        stop: stopAll,

        openSocketCount() {
            return sockets.size;
        },

        portOf(service) {
            if (servers.has(service)) return boundPort(service);
            return deps.ports?.[service] ?? statuses[service].port ?? null;
        },
    };
}

type GlobalWithHoneypot = typeof globalThis & {
    __dnsHoneypotManager?: HoneypotManager;
};

/** The one manager of this process, shared across hot reloads. */
export function getHoneypotManager(): HoneypotManager {
    const scoped = globalThis as GlobalWithHoneypot;
    if (!scoped.__dnsHoneypotManager) {
        scoped.__dnsHoneypotManager = createHoneypotManager();
    }
    return scoped.__dnsHoneypotManager;
}

/** Used by stopBackgroundJobs: closes every listener and socket. */
export async function stopHoneypot(): Promise<void> {
    const scoped = globalThis as GlobalWithHoneypot;
    if (!scoped.__dnsHoneypotManager) return;
    await scoped.__dnsHoneypotManager.stop();
}
