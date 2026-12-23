// Pure detection engine of the security monitor.
//
// This module has no I/O. The only import is a Node builtin (sha256 hashing);
// every other local module is imported as a type only, and the two domain
// helpers are injected by the caller. That keeps it loadable by `node --test`
// through type stripping.
//
// Performance: `analyze` clones the persisted state and the tunnel memory once
// per call, never per query. A 10,000-query run therefore stays linear.

import { createHash } from 'node:crypto';

import type {
    DetectorState,
    DeviceProfile,
    Finding,
    NewDomainEntry,
    SecurityConfig,
    SecurityQuery,
    Severity,
} from './security-types';
import type { BypassCategory } from './security-hosts';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const TUNNEL_WINDOW_MS = 10 * MINUTE;
const TUNNEL_REALERT_MS = 10 * MINUTE;
const TUNNEL_MIN_DISTINCT = 50;
const TUNNEL_MIN_LENGTH = 30;
const TUNNEL_MIN_ENTROPY = 3.2;
const TUNNEL_MAX_DISTINCT = 200;
const TUNNEL_MAX_KEYS = 2000;

const ANOMALY_MIN_HISTORY = 48;
const ANOMALY_MAX_HISTORY = 168;
const ANOMALY_MIN_QUERIES = 1000;
const ANOMALY_MIN_NXDOMAIN = 200;
const ANOMALY_NXDOMAIN_SHARE = 0.3;

const KNOWN_DOMAIN_MAX_AGE_DAYS = 90;
const KNOWN_DOMAINS_MAX = 50_000;

const DEVICE_MAX_AGE_MS = 60 * DAY;
const DEVICE_MAX = 500;

const TXT_QTYPES = new Set(['TXT', 'NULL', 'CNAME', 'MX']);

// Domains that legitimately produce long random-looking subdomains (security
// vendors, CDNs, update infrastructures). They must never trigger tunneling.
const KNOWN_LEGIT_DOMAINS = new Set([
    'sophosxl.net',
    'sophosxl.com',
    'mcafee.com',
    'avqs.mcafee.com',
    'spamhaus.org',
    'spamhaus.net',
    'trendmicro.com',
    'webcfs00.com',
    'cloudfront.net',
    'amazonaws.com',
    'akamaiedge.net',
    'akadns.net',
    'googleusercontent.com',
    'e5.sk',
    'avast.com',
]);

const SEVERITY_RANK: Record<Severity, number> = { low: 0, medium: 1, high: 2 };

/** One suspicious-subdomain bucket; in-memory only, never persisted. */
export interface TunnelBucket {
    /** Distinct suspicious subdomain -> last time it was seen. */
    subdomains: Map<string, number>;
    /** Suspicious query timestamps inside the window, ascending. */
    times: number[];
    /** Parallel to `times`: the query was TXT/NULL/CNAME/MX. */
    txt: boolean[];
    /** Index of the first live event in `times` / `txt`. */
    head: number;
    /** Last time a tunneling finding was raised for this key. */
    lastRaisedAt: number | null;
    /** Last query time, used to evict the least recently used buckets. */
    touchedAt: number;
}

/**
 * Short-lived detector memory. It is intentionally kept outside the persisted
 * state: after a restart the window simply starts empty.
 */
export interface TunnelMemory {
    version: 1;
    buckets: Map<string, TunnelBucket>;
    /** `${hourStart}\0${kind}\0${deviceKey}` -> hourStart (for pruning). */
    anomalyReported: Map<string, number>;
}

export function createTunnelMemory(): TunnelMemory {
    return { version: 1, buckets: new Map(), anomalyReported: new Map() };
}

export function createEmptyDetectorState(): DetectorState {
    return {
        version: 1,
        learningSince: null,
        knownDomains: {},
        devices: {},
    };
}

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function hasOwn(target: object, key: string): boolean {
    return Object.prototype.hasOwnProperty.call(target, key);
}

/**
 * Defines an own data property. Plain assignment would treat a key such as
 * `__proto__` specially; restored or external data must never reach the
 * prototype chain.
 */
function setOwn<T>(target: Record<string, T>, key: string, value: T): void {
    Object.defineProperty(target, key, {
        value,
        enumerable: true,
        configurable: true,
        writable: true,
    });
}

function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

export function hashDomain(domain: string): string {
    return createHash('sha256').update(domain).digest('hex').slice(0, 16);
}

function shannonEntropy(text: string): number {
    if (!text) return 0;
    const counts = new Map<string, number>();
    for (const char of text) {
        counts.set(char, (counts.get(char) ?? 0) + 1);
    }

    let entropy = 0;
    for (const count of counts.values()) {
        const probability = count / text.length;
        entropy -= probability * Math.log2(probability);
    }
    return entropy;
}

/** Part left of the registrable domain, or null when it cannot be a label. */
function subdomainPart(domain: string, registrable: string): string | null {
    const suffix = `.${registrable}`;
    if (!domain.endsWith(suffix)) return null;
    const part = domain.slice(0, -suffix.length);
    return part ? part : null;
}

function isSuspiciousPart(part: string): boolean {
    const compact = part.replace(/\./g, '');
    return compact.length >= TUNNEL_MIN_LENGTH && shannonEntropy(compact) >= TUNNEL_MIN_ENTROPY;
}

function isTxtQtype(qtype: string): boolean {
    return TXT_QTYPES.has(qtype.toUpperCase());
}

function cloneProfile(profile: DeviceProfile): DeviceProfile {
    return {
        since: profile.since,
        name: profile.name,
        lastSeen: profile.lastSeen,
        hourStart: profile.hourStart,
        queries: profile.queries,
        nxdomain: profile.nxdomain,
        history: profile.history.map(entry => [entry[0], entry[1]] as [number, number]),
        quietDomains: profile.quietDomains === null ? null : [...profile.quietDomains],
        newInHour: profile.newInHour,
    };
}

function cloneState(state: DetectorState): DetectorState {
    const knownDomains: Record<string, number> = {};
    for (const [key, value] of Object.entries(state.knownDomains ?? {})) {
        if (isFiniteNumber(value)) setOwn(knownDomains, key, value);
    }

    const devices: Record<string, DeviceProfile> = {};
    for (const [key, value] of Object.entries(state.devices ?? {})) {
        setOwn(devices, key, cloneProfile(value));
    }

    return {
        version: 1,
        learningSince: isFiniteNumber(state.learningSince) ? state.learningSince : null,
        knownDomains,
        devices,
    };
}

function cloneBucket(bucket: TunnelBucket): TunnelBucket {
    return {
        subdomains: new Map(bucket.subdomains),
        times: [...bucket.times],
        txt: [...bucket.txt],
        head: bucket.head,
        lastRaisedAt: bucket.lastRaisedAt,
        touchedAt: bucket.touchedAt,
    };
}

function cloneMemory(memory: TunnelMemory): TunnelMemory {
    const buckets = new Map<string, TunnelBucket>();
    for (const [key, bucket] of memory.buckets) {
        buckets.set(key, cloneBucket(bucket));
    }
    return {
        version: 1,
        buckets,
        anomalyReported: new Map(memory.anomalyReported),
    };
}

function evictOldestBucket(memory: TunnelMemory): void {
    let oldestKey: string | null = null;
    let oldestAt = Number.POSITIVE_INFINITY;
    for (const [key, bucket] of memory.buckets) {
        if (bucket.touchedAt < oldestAt) {
            oldestAt = bucket.touchedAt;
            oldestKey = key;
        }
    }
    if (oldestKey !== null) memory.buckets.delete(oldestKey);
}

function recordSuspiciousQuery(
    memory: TunnelMemory,
    deviceKey: string,
    registrable: string,
    part: string,
    query: SecurityQuery
): TunnelBucket {
    const key = `${deviceKey}\u0000${registrable}`;
    let bucket = memory.buckets.get(key);

    if (!bucket) {
        bucket = {
            subdomains: new Map(),
            times: [],
            txt: [],
            head: 0,
            lastRaisedAt: null,
            touchedAt: query.timeMs,
        };
        memory.buckets.set(key, bucket);
        if (memory.buckets.size > TUNNEL_MAX_KEYS) evictOldestBucket(memory);
    }

    bucket.touchedAt = query.timeMs;
    const windowStart = query.timeMs - TUNNEL_WINDOW_MS;

    while (bucket.head < bucket.times.length && bucket.times[bucket.head] < windowStart) {
        bucket.head++;
    }
    // Compact occasionally so a long-running window does not grow forever.
    if (bucket.head > 512 && bucket.head * 2 > bucket.times.length) {
        bucket.times = bucket.times.slice(bucket.head);
        bucket.txt = bucket.txt.slice(bucket.head);
        bucket.head = 0;
    }

    for (const [subdomain, lastSeen] of bucket.subdomains) {
        if (lastSeen < windowStart) bucket.subdomains.delete(subdomain);
    }

    if (!bucket.subdomains.has(part) && bucket.subdomains.size >= TUNNEL_MAX_DISTINCT) {
        const oldest = bucket.subdomains.keys().next();
        if (!oldest.done) bucket.subdomains.delete(oldest.value);
    }
    bucket.subdomains.set(part, query.timeMs);
    bucket.times.push(query.timeMs);
    bucket.txt.push(isTxtQtype(query.qtype));

    return bucket;
}

function percentile95(values: number[]): number {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * 0.95) - 1));
    return sorted[index];
}

function hourStartOf(timeMs: number): number {
    return Math.floor(timeMs / HOUR) * HOUR;
}

function anomalyKey(deviceKey: string, hourStart: number, kind: 'queries' | 'nxdomain'): string {
    return `${hourStart}\u0000${kind}\u0000${deviceKey}`;
}

function ensureDevice(state: DetectorState, query: SecurityQuery): DeviceProfile {
    if (!hasOwn(state.devices, query.deviceKey)) {
        setOwn(state.devices, query.deviceKey, {
            since: query.timeMs,
            name: query.deviceName,
            lastSeen: query.timeMs,
            hourStart: hourStartOf(query.timeMs),
            queries: 0,
            nxdomain: 0,
            history: [],
            quietDomains: [],
            newInHour: 0,
        });
    }
    return state.devices[query.deviceKey];
}

interface AnalyzeParams {
    state: DetectorState;
    memory: TunnelMemory;
    queries: SecurityQuery[];
    config: SecurityConfig;
    threatListIds: ReadonlySet<number>;
    now: number;
    classifyBypassHost: (
        domain: string
    ) => { category: BypassCategory; host: string } | null;
    registrableDomain: (domain: string) => string | null;
}

export interface AnalyzeResult {
    state: DetectorState;
    memory: TunnelMemory;
    findings: Finding[];
    newDomains: NewDomainEntry[];
}

/** Aggregates findings with the same type + device + subject within one run. */
function createFindingSink(): { findings: Finding[]; add: (finding: Finding) => void } {
    const findings: Finding[] = [];
    const byKey = new Map<string, Finding>();

    return {
        findings,
        add(finding: Finding) {
            const key = `${finding.type}\u0000${finding.deviceKey}\u0000${finding.subject}`;
            const existing = byKey.get(key);
            if (!existing) {
                byKey.set(key, finding);
                findings.push(finding);
                return;
            }

            existing.count += finding.count;
            if (finding.timeMs >= existing.timeMs) {
                existing.timeMs = finding.timeMs;
                existing.ip = finding.ip;
                existing.deviceName = finding.deviceName;
                existing.details = finding.details;
            }
            if (SEVERITY_RANK[finding.severity] > SEVERITY_RANK[existing.severity]) {
                existing.severity = finding.severity;
            }
        },
    };
}

/**
 * Runs all enabled detectors over one batch of queries. Pure: the passed
 * state, memory, query array and config are never mutated.
 */
export function analyze(params: AnalyzeParams): AnalyzeResult {
    const { config, now, threatListIds } = params;
    const state = cloneState(params.state);
    const memory = cloneMemory(params.memory);
    const sink = createFindingSink();
    const newDomains: NewDomainEntry[] = [];

    const ignoredIps = new Set(config.ignoredIps ?? []);
    const queries = params.queries
        .filter(query => !ignoredIps.has(query.ip))
        .sort((a, b) => a.timeMs - b.timeMs);

    const detectors = config.detectors;
    const newDomainsOn = detectors.newDomains === true;
    const anomalyOn = detectors.anomaly === true;
    const tunnelingOn = detectors.tunneling === true;

    if (newDomainsOn) {
        if (state.learningSince === null) state.learningSince = now;
    } else {
        // Disabling the detector deletes everything it learned, so re-enabling
        // starts a fresh learning phase instead of comparing old data.
        state.learningSince = null;
        state.knownDomains = {};
        for (const profile of Object.values(state.devices)) profile.quietDomains = [];
    }

    const learningDaysMs = Math.max(0, config.learningDays) * DAY;
    const learning =
        state.learningSince !== null && now < state.learningSince + learningDaysMs;

    if (newDomainsOn) {
        const nowDay = Math.floor(now / DAY);
        for (const [key, day] of Object.entries(state.knownDomains)) {
            if (!isFiniteNumber(day) || nowDay - day > KNOWN_DOMAIN_MAX_AGE_DAYS) {
                delete state.knownDomains[key];
            }
        }
    }

    // p95 only changes when an hour is pushed into the history.
    const anomalyCache = new Map<string, { queries: number; nxdomain: number }>();
    const anomalyStats = (deviceKey: string, profile: DeviceProfile) => {
        let stats = anomalyCache.get(deviceKey);
        if (!stats) {
            stats = {
                queries: percentile95(profile.history.map(entry => entry[0])),
                nxdomain: percentile95(profile.history.map(entry => entry[1])),
            };
            anomalyCache.set(deviceKey, stats);
        }
        return stats;
    };

    for (const query of queries) {
        const device = ensureDevice(state, query);
        device.name = query.deviceName;
        device.lastSeen = Math.max(device.lastSeen, query.timeMs);

        // ---- hourly counters (maintained even while anomaly is disabled) ----
        const hourStart = hourStartOf(query.timeMs);
        // Late log entries of the previous hour count towards the running hour:
        // going back would push partial hours and distort the baseline.
        if (hourStart > device.hourStart) {
            device.history.push([device.queries, device.nxdomain]);
            if (device.history.length > ANOMALY_MAX_HISTORY) {
                device.history.splice(0, device.history.length - ANOMALY_MAX_HISTORY);
            }
            device.hourStart = hourStart;
            device.queries = 0;
            device.nxdomain = 0;
            device.newInHour = 0;
            anomalyCache.delete(query.deviceKey);
        }
        device.queries += 1;
        const nxdomain = query.rcode.toUpperCase() === 'NXDOMAIN';
        if (nxdomain) device.nxdomain += 1;

        if (anomalyOn && device.history.length >= ANOMALY_MIN_HISTORY) {
            const usual = anomalyStats(query.deviceKey, device);
            const queryThreshold = Math.max(ANOMALY_MIN_QUERIES, 3 * usual.queries);
            if (device.queries >= queryThreshold) {
                const key = anomalyKey(query.deviceKey, hourStart, 'queries');
                if (!memory.anomalyReported.has(key)) {
                    memory.anomalyReported.set(key, hourStart);
                    sink.add({
                        type: 'queryAnomaly',
                        severity: 'medium',
                        deviceKey: query.deviceKey,
                        deviceName: query.deviceName,
                        ip: query.ip,
                        subject: '',
                        details: { current: device.queries, usual: usual.queries },
                        timeMs: query.timeMs,
                        count: 1,
                    });
                }
            }

            const nxThreshold = Math.max(ANOMALY_MIN_NXDOMAIN, 3 * usual.nxdomain);
            if (
                device.nxdomain >= nxThreshold &&
                device.nxdomain >= ANOMALY_NXDOMAIN_SHARE * device.queries
            ) {
                const key = anomalyKey(query.deviceKey, hourStart, 'nxdomain');
                if (!memory.anomalyReported.has(key)) {
                    memory.anomalyReported.set(key, hourStart);
                    sink.add({
                        type: 'nxdomainAnomaly',
                        severity: 'medium',
                        deviceKey: query.deviceKey,
                        deviceName: query.deviceName,
                        ip: query.ip,
                        subject: '',
                        details: { current: device.nxdomain, usual: usual.nxdomain },
                        timeMs: query.timeMs,
                        count: 1,
                    });
                }
            }
        }

        // ---- malware ----
        if (detectors.malware === true) {
            let source: 'safebrowsing' | 'threatlist' | null = null;
            if (query.reason === 'FilteredSafeBrowsing') {
                source = 'safebrowsing';
            } else if (
                query.reason === 'FilteredBlackList' &&
                query.filterListIds.some(id => threatListIds.has(id))
            ) {
                source = 'threatlist';
            }

            if (source) {
                sink.add({
                    type: 'malware',
                    severity: 'high',
                    deviceKey: query.deviceKey,
                    deviceName: query.deviceName,
                    ip: query.ip,
                    subject: query.domain,
                    details: { source },
                    timeMs: query.timeMs,
                    count: 1,
                });
            }
        }

        // ---- bypass hosts ----
        if (detectors.bypass === true) {
            const match = params.classifyBypassHost(query.domain);
            if (match) {
                const blocked = query.reason.startsWith('Filtered');
                const severity: Severity =
                    blocked || match.category === 'relay' ? 'low' : 'medium';
                sink.add({
                    type: 'dnsBypass',
                    severity,
                    deviceKey: query.deviceKey,
                    deviceName: query.deviceName,
                    ip: query.ip,
                    subject: match.host,
                    details: { category: match.category, blocked },
                    timeMs: query.timeMs,
                    count: 1,
                });
            }
        }

        const registrable =
            tunnelingOn || newDomainsOn ? params.registrableDomain(query.domain) : null;

        // ---- tunneling ----
        if (tunnelingOn && registrable && !KNOWN_LEGIT_DOMAINS.has(registrable)) {
            const part = subdomainPart(query.domain, registrable);
            if (part && isSuspiciousPart(part)) {
                const bucket = recordSuspiciousQuery(
                    memory,
                    query.deviceKey,
                    registrable,
                    part,
                    query
                );

                const canRaise =
                    bucket.subdomains.size >= TUNNEL_MIN_DISTINCT &&
                    (bucket.lastRaisedAt === null ||
                        query.timeMs - bucket.lastRaisedAt >= TUNNEL_REALERT_MS);
                if (canRaise) {
                    const live = bucket.times.length - bucket.head;
                    let txtCount = 0;
                    for (let index = bucket.head; index < bucket.txt.length; index++) {
                        if (bucket.txt[index]) txtCount++;
                    }
                    bucket.lastRaisedAt = query.timeMs;
                    sink.add({
                        type: 'tunneling',
                        severity: 'high',
                        deviceKey: query.deviceKey,
                        deviceName: query.deviceName,
                        ip: query.ip,
                        subject: registrable,
                        details: {
                            uniqueSubdomains: bucket.subdomains.size,
                            txtShare: live > 0 ? Math.round((100 * txtCount) / live) : 0,
                        },
                        timeMs: query.timeMs,
                        count: 1,
                    });
                }
            }
        }

        // ---- new domains + quiet devices ----
        if (newDomainsOn && registrable) {
            const blocked = query.reason.startsWith('Filtered');
            const answered = query.rcode.toUpperCase() === 'NOERROR';
            if (!blocked && answered) {
                const day = Math.floor(query.timeMs / DAY);
                const hash = hashDomain(registrable);
                const known = hasOwn(state.knownDomains, hash)
                    ? state.knownDomains[hash]
                    : undefined;
                const networkNew = known === undefined;

                if (networkNew) {
                    setOwn(state.knownDomains, hash, day);
                } else if (day > known) {
                    // At most one write per domain per day.
                    state.knownDomains[hash] = day;
                }

                if (!learning && networkNew) {
                    newDomains.push({
                        domain: registrable,
                        deviceKey: query.deviceKey,
                        deviceName: query.deviceName,
                        firstSeen: query.timeMs,
                    });
                    device.newInHour += 1;
                    if (device.newInHour === config.burstThreshold) {
                        sink.add({
                            type: 'newDomainBurst',
                            severity: 'medium',
                            deviceKey: query.deviceKey,
                            deviceName: query.deviceName,
                            ip: query.ip,
                            subject: '',
                            details: { domains: device.newInHour },
                            timeMs: query.timeMs,
                            count: 1,
                        });
                    }
                }

                const stableSince = now - device.since >= learningDaysMs;
                // Always record while the device may still be quiet, so its usual
                // domains are known by the time alerts become active.
                if (device.quietDomains !== null) {
                    const quiet = device.quietDomains;
                    if (!quiet.includes(hash)) {
                        if (quiet.length >= config.quietDeviceMaxDomains) {
                            // This device is not quiet after all. Stop recording
                            // immediately: no browsing profile is kept.
                            device.quietDomains = null;
                        } else {
                            const shouldRaise = !learning && stableSince && quiet.length >= 1;
                            const knownBefore = quiet.length;
                            quiet.push(hash);
                            if (shouldRaise) {
                                sink.add({
                                    type: 'quietDeviceNewDomain',
                                    severity: 'medium',
                                    deviceKey: query.deviceKey,
                                    deviceName: query.deviceName,
                                    ip: query.ip,
                                    subject: registrable,
                                    details: { knownDomains: knownBefore },
                                    timeMs: query.timeMs,
                                    count: 1,
                                });
                            }
                        }
                    }
                }
            }
        }
    }

    // ---- maintenance ----
    if (newDomainsOn) {
        const keys = Object.keys(state.knownDomains);
        if (keys.length > KNOWN_DOMAINS_MAX) {
            keys.sort((a, b) => state.knownDomains[a] - state.knownDomains[b]);
            const excess = keys.length - KNOWN_DOMAINS_MAX;
            for (let index = 0; index < excess; index++) {
                delete state.knownDomains[keys[index]];
            }
        }
    }

    for (const [key, profile] of Object.entries(state.devices)) {
        if (now - profile.lastSeen > DEVICE_MAX_AGE_MS) delete state.devices[key];
    }
    const deviceKeys = Object.keys(state.devices);
    if (deviceKeys.length > DEVICE_MAX) {
        deviceKeys.sort((a, b) => state.devices[b].lastSeen - state.devices[a].lastSeen);
        for (const key of deviceKeys.slice(DEVICE_MAX)) delete state.devices[key];
    }

    for (const [key, bucket] of memory.buckets) {
        if (now - bucket.touchedAt > TUNNEL_WINDOW_MS) memory.buckets.delete(key);
    }
    const anomalyCutoff = hourStartOf(now) - HOUR;
    for (const [key, reportedHour] of memory.anomalyReported) {
        if (reportedHour < anomalyCutoff) memory.anomalyReported.delete(key);
    }

    return { state, memory, findings: sink.findings, newDomains };
}

function parseProfile(value: unknown): DeviceProfile | null {
    const data = asRecord(value);
    if (!data) return null;

    if (!isFiniteNumber(data.since)) return null;
    if (!isFiniteNumber(data.lastSeen)) return null;
    if (!isFiniteNumber(data.hourStart)) return null;
    if (!isFiniteNumber(data.queries) || data.queries < 0) return null;
    if (!isFiniteNumber(data.nxdomain) || data.nxdomain < 0) return null;
    if (!isFiniteNumber(data.newInHour) || data.newInHour < 0) return null;
    if (typeof data.name !== 'string') return null;

    const history: [number, number][] = [];
    if (Array.isArray(data.history)) {
        for (const entry of data.history) {
            if (!Array.isArray(entry) || entry.length < 2) continue;
            if (!isFiniteNumber(entry[0]) || !isFiniteNumber(entry[1])) continue;
            history.push([entry[0], entry[1]]);
        }
    }

    let quietDomains: string[] | null = null;
    if (Array.isArray(data.quietDomains)) {
        quietDomains = data.quietDomains.filter(
            (item): item is string => typeof item === 'string'
        );
    } else if (data.quietDomains !== null) {
        return null;
    }

    return {
        since: data.since,
        name: data.name,
        lastSeen: data.lastSeen,
        hourStart: data.hourStart,
        queries: data.queries,
        nxdomain: data.nxdomain,
        history: history.slice(-ANOMALY_MAX_HISTORY),
        quietDomains,
        newInHour: data.newInHour,
    };
}

/** Validates persisted detector state. Garbage becomes a fresh state. */
export function restoreDetectorState(raw: unknown): DetectorState {
    const empty = createEmptyDetectorState();
    const data = asRecord(raw);
    if (!data || data.version !== 1) return empty;

    const knownDomains: Record<string, number> = {};
    const storedKnown = asRecord(data.knownDomains);
    if (storedKnown) {
        for (const [key, value] of Object.entries(storedKnown)) {
            if (isFiniteNumber(value) && value >= 0) setOwn(knownDomains, key, value);
        }
    }

    const devices: Record<string, DeviceProfile> = {};
    const storedDevices = asRecord(data.devices);
    if (storedDevices) {
        for (const [key, value] of Object.entries(storedDevices)) {
            const profile = parseProfile(value);
            if (profile) setOwn(devices, key, profile);
        }
    }

    return {
        version: 1,
        learningSince: isFiniteNumber(data.learningSince) ? data.learningSince : null,
        knownDomains,
        devices,
    };
}
