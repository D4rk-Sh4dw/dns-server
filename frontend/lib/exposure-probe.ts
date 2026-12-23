// Network probes of the exposure check: plain TCP connect, TLS certificate
// read and crt.sh. Node builtins only, so `node --test` can load this module.
//
// Nothing here sends a payload. Port 9100 (raw printing) is in the list only
// because the probe opens the connection and immediately destroys it.

import net from 'node:net';
import tls from 'node:tls';
import { createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { Resolver } from 'node:dns/promises';
import { isIP } from 'node:net';

import type { DnsProbe } from './exposure-outside';
import type { PortProbeResult } from './exposure-types';
import { isRefusedCertificateAddress } from './exposure-certs.ts';

export const TCP_TIMEOUT_MS = 1000;
export const OVERALL_SOCKET_LIMIT = 16;
export const PER_DEVICE_SOCKET_LIMIT = 4;
export const TLS_TIMEOUT_MS = 5000;
export const CRT_TIMEOUT_MS = 30_000;
export const CRT_MAX_BYTES = 5 * 1024 * 1024;

export class ExposureProbeError extends Error {
    code: string;

    constructor(code: string) {
        super(code);
        this.name = 'ExposureProbeError';
        this.code = code;
    }
}

/** One TCP connect, no write, socket destroyed immediately. */
export function tcpProbe(
    address: string,
    port: number,
    timeoutMs: number = TCP_TIMEOUT_MS
): Promise<PortProbeResult> {
    return new Promise(resolve => {
        let settled = false;
        const socket = new net.Socket();

        const finish = (result: PortProbeResult): void => {
            if (settled) return;
            settled = true;
            socket.destroy();
            resolve(result);
        };

        socket.setTimeout(timeoutMs);
        socket.once('connect', () => finish('open'));
        socket.once('timeout', () => finish('unknown'));
        socket.once('error', (error: NodeJS.ErrnoException) => {
            finish(error.code === 'ECONNREFUSED' ? 'closed' : 'unknown');
        });

        // No socket.write() anywhere: the probe never sends a byte.
        socket.connect(port, address);
    });
}

export type Limiter = <T>(task: () => Promise<T>) => Promise<T>;

/** Simple FIFO limiter; at most `max` tasks run at the same time. */
export function createLimiter(max: number): Limiter {
    const limit = Math.max(1, Math.trunc(max));
    let active = 0;
    const queue: Array<() => void> = [];

    const release = (): void => {
        active--;
        const next = queue.shift();
        if (next) next();
    };

    return <T>(task: () => Promise<T>): Promise<T> =>
        new Promise<T>((resolve, reject) => {
            const run = (): void => {
                active++;
                Promise.resolve()
                    .then(task)
                    .then(resolve, reject)
                    .finally(release);
            };
            if (active < limit) run();
            else queue.push(run);
        });
}

export interface PortScanScheduler {
    scanDevice(
        deviceId: string,
        address: string,
        ports: readonly number[]
    ): Promise<Map<number, PortProbeResult>>;
}

/**
 * Shared socket limits for the whole run: 16 sockets overall and 4 per device.
 */
export function createPortScanScheduler(options: {
    overall?: number;
    perDevice?: number;
    timeoutMs?: number;
    probe?: (address: string, port: number, timeoutMs: number) => Promise<PortProbeResult>;
} = {}): PortScanScheduler {
    const overall = createLimiter(options.overall ?? OVERALL_SOCKET_LIMIT);
    const perDeviceLimit = Math.max(1, Math.trunc(options.perDevice ?? PER_DEVICE_SOCKET_LIMIT));
    const timeoutMs = options.timeoutMs ?? TCP_TIMEOUT_MS;
    const probe = options.probe ?? tcpProbe;
    const devices = new Map<string, Limiter>();

    const limiterFor = (deviceId: string): Limiter => {
        const current = devices.get(deviceId);
        if (current) return current;
        const created = createLimiter(perDeviceLimit);
        devices.set(deviceId, created);
        return created;
    };

    return {
        async scanDevice(deviceId, address, ports) {
            const deviceLimiter = limiterFor(deviceId);
            const results = await Promise.all(
                ports.map(port =>
                    deviceLimiter(() => overall(() => probe(address, port, timeoutMs)))
                )
            );
            const map = new Map<number, PortProbeResult>();
            ports.forEach((port, index) => map.set(port, results[index]));
            return map;
        },
    };
}

export interface ObservedCertificate {
    host: string;
    port: number;
    subject: string;
    sans: string[];
    issuer: string;
    validTo: number;
    selfSigned: boolean;
    nameMatches: boolean;
    fingerprint: string;
}

function parseSans(subjectAltName: unknown): string[] {
    if (typeof subjectAltName !== 'string') return [];
    const result: string[] = [];
    for (const part of subjectAltName.split(',')) {
        const value = part.slice(part.indexOf(':') + 1).trim();
        if (!value || result.includes(value)) continue;
        result.push(value);
        if (result.length >= 20) break;
    }
    return result;
}

function readSubjectField(subject: unknown, key: string): string {
    if (subject === null || typeof subject !== 'object') return '';
    const value = (subject as Record<string, unknown>)[key];
    return typeof value === 'string' ? value : '';
}

/** Resolves a host once; refuses loopback, link-local, unspecified, multicast. */
export async function resolveCertificateAddress(
    host: string,
    resolver: (name: string) => Promise<{ address: string }[]> = name => lookup(name, { all: true })
): Promise<string> {
    if (isIP(host) !== 0) {
        if (isRefusedCertificateAddress(host)) throw new ExposureProbeError('address_refused');
        return host;
    }

    let addresses: Array<{ address: string }>;
    try {
        addresses = await resolver(host);
    } catch {
        throw new ExposureProbeError('resolve_failed');
    }

    if (addresses.length === 0) throw new ExposureProbeError('resolve_failed');
    if (addresses.some(entry => isRefusedCertificateAddress(entry.address))) {
        throw new ExposureProbeError('address_refused');
    }
    return addresses[0].address;
}

/**
 * TLS handshake only. `rejectUnauthorized: false` is used for this one socket
 * because we read and display the certificate; we do not trust it. Nothing is
 * written and the socket is destroyed right after the handshake.
 */
export async function readCertificate(options: {
    host: string;
    port: number;
    timeoutMs?: number;
    resolve?: (name: string) => Promise<{ address: string }[]>;
}): Promise<ObservedCertificate> {
    const { host, port } = options;
    const timeoutMs = options.timeoutMs ?? TLS_TIMEOUT_MS;
    const address = await resolveCertificateAddress(host, options.resolve);

    return new Promise<ObservedCertificate>((resolve, reject) => {
        let settled = false;
        const socket = tls.connect({
            host: address,
            port,
            servername: isIP(host) === 0 ? host : undefined,
            rejectUnauthorized: false,
            timeout: timeoutMs,
        });

        const finish = (error: ExposureProbeError | null, value?: ObservedCertificate): void => {
            if (settled) return;
            settled = true;
            socket.destroy();
            if (error) reject(error);
            else if (value) resolve(value);
        };

        socket.once('timeout', () => finish(new ExposureProbeError('timeout')));
        socket.once('error', () => finish(new ExposureProbeError('handshake_failed')));
        socket.once('secureConnect', () => {
            try {
                const cert = socket.getPeerCertificate(true);
                if (!cert || !cert.valid_to) {
                    finish(new ExposureProbeError('no_certificate'));
                    return;
                }

                const raw = (cert as { raw?: Buffer }).raw;
                const fingerprint =
                    cert.fingerprint256 ||
                    cert.fingerprint ||
                    (raw ? createHash('sha256').update(raw).digest('hex') : '');

                const subject = readSubjectField(cert.subject, 'CN');
                const issuerObject = cert.issuer;
                const issuerOrg = readSubjectField(issuerObject, 'O');
                const issuerCn = readSubjectField(issuerObject, 'CN');
                const issuer = [issuerOrg, issuerCn].filter(Boolean).join(', ');

                const issuerCertificate = (cert as { issuerCertificate?: { fingerprint256?: string } })
                    .issuerCertificate;
                const selfSigned = issuerCertificate?.fingerprint256
                    ? issuerCertificate.fingerprint256 === cert.fingerprint256
                    : !!issuer && issuer === subject;

                let nameMatches = false;
                try {
                    nameMatches = tls.checkServerIdentity(host, cert) === undefined;
                } catch {
                    nameMatches = false;
                }

                finish(null, {
                    host,
                    port,
                    subject,
                    sans: parseSans(cert.subjectaltname),
                    issuer,
                    validTo: Date.parse(cert.valid_to),
                    selfSigned,
                    nameMatches,
                    fingerprint,
                });
            } catch {
                finish(new ExposureProbeError('invalid_certificate'));
            }
        });
    });
}

export interface CrtShOptions {
    baseUrl?: string;
    timeoutMs?: number;
    maxBytes?: number;
}

/**
 * Queries crt.sh for a domain and for `%.<domain>`. Only the domain is sent,
 * the User-Agent is the fixed "dns-dashboard", redirects to other hosts are
 * refused and the answer is capped at 5 MB.
 */
export async function fetchCrtSh(
    domain: string,
    options: CrtShOptions = {}
): Promise<unknown[]> {
    const baseUrl = (options.baseUrl ?? 'https://crt.sh').replace(/\/$/, '');
    const timeoutMs = options.timeoutMs ?? CRT_TIMEOUT_MS;
    const maxBytes = options.maxBytes ?? CRT_MAX_BYTES;
    const rows: unknown[] = [];

    for (const query of [domain, `%.${domain}`]) {
        const url = `${baseUrl}/?q=${encodeURIComponent(query)}&output=json`;
        let response: Response;
        try {
            response = await fetch(url, {
                headers: {
                    Accept: 'application/json',
                    'User-Agent': 'dns-dashboard',
                },
                redirect: 'manual',
                signal: AbortSignal.timeout(timeoutMs),
            });
        } catch {
            throw new ExposureProbeError('unreachable');
        }

        if (response.status >= 300 && response.status < 400) {
            throw new ExposureProbeError('redirect');
        }
        if (!response.ok) throw new ExposureProbeError('http_error');

        const length = Number(response.headers.get('content-length'));
        if (Number.isFinite(length) && length > maxBytes) {
            throw new ExposureProbeError('too_large');
        }

        // Read the stream and stop at the cap instead of buffering a huge body.
        let body: string;
        if (!response.body) {
            body = await response.text().catch(() => '');
            if (Buffer.byteLength(body, 'utf-8') > maxBytes) {
                throw new ExposureProbeError('too_large');
            }
        } else {
            const reader = response.body.getReader();
            const chunks: Buffer[] = [];
            let total = 0;
            for (;;) {
                const { done, value } = await reader.read();
                if (done) break;
                if (!value) continue;
                total += value.byteLength;
                if (total > maxBytes) {
                    await reader.cancel().catch(() => undefined);
                    throw new ExposureProbeError('too_large');
                }
                chunks.push(Buffer.from(value));
            }
            body = Buffer.concat(chunks).toString('utf-8');
        }

        if (!body) throw new ExposureProbeError('invalid_response');

        let parsed: unknown;
        try {
            parsed = JSON.parse(body);
        } catch {
            throw new ExposureProbeError('invalid_response');
        }
        if (!Array.isArray(parsed)) throw new ExposureProbeError('invalid_response');
        rows.push(...parsed);
    }

    return rows;
}

// ==================== DNS for dangling records ====================

export interface DnsProbeService {
    control(): Promise<boolean>;
    probe(target: string): Promise<DnsProbe>;
}

function timeout<T>(task: Promise<T>, ms: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('timeout')), ms);
        task.then(
            value => {
                clearTimeout(timer);
                resolve(value);
            },
            error => {
                clearTimeout(timer);
                reject(error);
            }
        );
    });
}

/**
 * Only a definite NXDOMAIN (ENOTFOUND) counts. ENODATA, SERVFAIL and timeouts
 * are `unknown`, so they never confirm a dangling record.
 */
export function createDnsProbe(options: {
    resolver?: { resolve4(name: string): Promise<string[]> };
    timeoutMs?: number;
} = {}): DnsProbeService {
    const resolver = options.resolver ?? new Resolver();
    const timeoutMs = options.timeoutMs ?? 5000;

    return {
        async control() {
            try {
                const addresses = await timeout(resolver.resolve4('example.com'), timeoutMs);
                return Array.isArray(addresses) && addresses.length > 0;
            } catch {
                return false;
            }
        },
        async probe(target) {
            try {
                const addresses = await timeout(resolver.resolve4(target), timeoutMs);
                return Array.isArray(addresses) && addresses.length > 0 ? 'exists' : 'unknown';
            } catch (error) {
                const code = (error as NodeJS.ErrnoException).code;
                return code === 'ENOTFOUND' ? 'nxdomain' : 'unknown';
            }
        },
    };
}
