// Background security monitor: reads new query log entries, runs the detection
// engine and persists incidents, detector state and status.
//
// Modelled on notification-monitor.ts: every backend call is time-bounded, the
// whole run is guarded against overlapping executions, and a broken backend
// must never stop the job or advance the cursor.
//
// The API routes only write incidents and mutes; this job is the single writer
// of the detector state, the cursor and the status block.

import { randomUUID } from 'node:crypto';

import { getDhcpStatus, getFiltering, getQueryLog, getStatus } from './adguard';
import {
    collectLeaseDevices,
    collectQueryDevices,
    type LeaseGroups,
} from './device-collector';
import {
    collectOpnsenseLeases,
    mapAdGuardLeases,
    mapTechnitiumLeases,
} from './notification-monitor';
import type { RuleLease } from './notification-rules';
import { getAdminAddresses } from './admin-addresses';
import { fetchFirewallLog, fetchIdsAlerts } from './opnsense';
import { loadOpnsenseConfig } from './opnsense-config';
import {
    collectOpnsenseSecurityFindings,
    newFirewallRows,
} from './opnsense-security';
import { runPortScanStep } from './port-scan-store';
import { loadSecurityConfig } from './security-config';
import { classifyBypassHost, registrableDomain } from './security-hosts';
import {
    analyze,
    createEmptyDetectorState,
    createTunnelMemory,
    restoreDetectorState,
    type TunnelMemory,
} from './security-rules';
import { applyFindings, loadSecurityState, updateSecurityState } from './security-store';
import { listDHCPLeases } from './technitium';
import {
    buildDeviceResolver,
    readNewQueries,
    type ReadNewQueriesResult,
    type ResolveDevice,
} from './security-querylog';
import type {
    Finding,
    Incident,
    MonitorStatus,
    SecurityStateFile,
} from './security-types';
import { THREAT_LIST_URLS } from '../constants/predefined-lists';

const CALL_TIMEOUT_MS = 8000;
const LEASE_REFRESH_INTERVAL_MS = 5 * 60 * 1000;
const THREAT_REFRESH_INTERVAL_MS = 5 * 60 * 1000;
const OPNSENSE_FETCH_INTERVAL_MS = 60 * 1000;
const REFRESH_TOLERANCE_MS = 10 * 1000;
const DAY = 24 * 60 * 60 * 1000;

type LeaseCache = {
    adguard: RuleLease[] | null;
    technitium: RuleLease[] | null;
    opnsense: RuleLease[] | null;
};

type SecurityGuard = {
    running: boolean;
    /** Short-lived tunnel memory; intentionally not persisted. */
    memory: TunnelMemory;
    /** Keys of already processed query log entries for the overlap window. */
    seen: Map<string, number>;
    leases: LeaseCache;
    lastLeaseRefreshAt: number;
    lastThreatRefreshAt: number;
    threatListIds: Set<number>;
    lastLoggedError: string | null;
    /** Last OPNsense fetch attempt (the API is polled at most every 60 s). */
    lastOpnsenseFetchAt: number;
    /** Last status per OPNsense source, for logging only on a change. */
    opnsenseStatus: {
        ids: MonitorStatus['opnsenseIds'];
        firewall: MonitorStatus['opnsenseFirewall'];
    };
};

function getGuard(): SecurityGuard {
    const scoped = globalThis as typeof globalThis & {
        __dnsSecurityMonitor?: SecurityGuard;
    };
    if (!scoped.__dnsSecurityMonitor) {
        scoped.__dnsSecurityMonitor = {
            running: false,
            memory: createTunnelMemory(),
            seen: new Map(),
            leases: { adguard: null, technitium: null, opnsense: null },
            lastLeaseRefreshAt: 0,
            lastThreatRefreshAt: 0,
            threatListIds: new Set(),
            lastLoggedError: null,
            lastOpnsenseFetchAt: 0,
            opnsenseStatus: { ids: 'unconfigured', firewall: 'unconfigured' },
        };
    }
    return scoped.__dnsSecurityMonitor;
}

async function withTimeout<T>(task: Promise<T>, ms: number = CALL_TIMEOUT_MS): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await Promise.race([
            task,
            new Promise<never>((_, reject) => {
                timer = setTimeout(() => reject(new Error('timeout')), ms);
            }),
        ]);
    } finally {
        if (timer) clearTimeout(timer);
    }
}

async function safely<T>(
    label: string,
    fn: () => Promise<T>,
    ms: number = CALL_TIMEOUT_MS
): Promise<T | null> {
    try {
        return await withTimeout(Promise.resolve().then(fn), ms);
    } catch (error) {
        console.warn(
            `[Security] ${label} unavailable:`,
            error instanceof Error ? error.message : error
        );
        return null;
    }
}

function asObject(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function isRefreshDue(lastRunAt: number, now: number, intervalMs: number): boolean {
    return (
        lastRunAt === 0 ||
        now - lastRunAt < 0 ||
        now - lastRunAt >= intervalMs - REFRESH_TOLERANCE_MS
    );
}

/**
 * Refreshes all lease sources at most every five minutes and keeps the last
 * good value of a source independently: one unreachable backend must not wipe
 * the device names the others still provide.
 */
async function refreshLeases(
    guard: SecurityGuard,
    now: number
): Promise<LeaseGroups | null> {
    if (!isRefreshDue(guard.lastLeaseRefreshAt, now, LEASE_REFRESH_INTERVAL_MS)) return null;

    const [adguardStatus, adguardDhcp, technitiumLeases, opnsenseLeases] = await Promise.all([
        safely('AdGuard status', () => getStatus()),
        safely('AdGuard DHCP status', () => getDhcpStatus()),
        safely('Technitium leases', () => listDHCPLeases().then(mapTechnitiumLeases)),
        safely('OPNsense leases', () => collectOpnsenseLeases()),
    ]);

    // Only a source that answered in THIS refresh may feed the inventory:
    // replaying a cached lease list as new would fake fresh addresses.
    const refreshed: LeaseGroups = { adguard: null, technitium: null, opnsense: null };

    if (adguardStatus !== null) {
        const mapped = mapAdGuardLeases(adguardDhcp);
        if (mapped !== null) {
            guard.leases.adguard = mapped;
            refreshed.adguard = mapped;
        }
    }
    if (technitiumLeases !== null) {
        guard.leases.technitium = technitiumLeases;
        refreshed.technitium = technitiumLeases;
    }
    if (opnsenseLeases !== null) {
        guard.leases.opnsense = opnsenseLeases;
        refreshed.opnsense = opnsenseLeases;
    }

    guard.lastLeaseRefreshAt = now;
    return refreshed;
}

/** Merges every lease source into the list used by the device resolver. */
function flattenLeases(guard: SecurityGuard): RuleLease[] {
    return [
        ...(guard.leases.adguard ?? []),
        ...(guard.leases.technitium ?? []),
        ...(guard.leases.opnsense ?? []),
    ];
}

/**
 * Maps the enabled AdGuard filters to the ids that belong to a threat list.
 * A failed lookup keeps the previous ids; an installation without such a list
 * simply gets an empty set and never reports a threat-list hit.
 */
async function refreshThreatListIds(guard: SecurityGuard, now: number): Promise<void> {
    if (!isRefreshDue(guard.lastThreatRefreshAt, now, THREAT_REFRESH_INTERVAL_MS)) return;

    const response = await safely('AdGuard filtering status', () => getFiltering());
    guard.lastThreatRefreshAt = now;

    const data = asObject(response);
    if (!data || !Array.isArray(data.filters)) return;

    const ids = new Set<number>();
    for (const item of data.filters) {
        const filter = asObject(item);
        if (!filter) continue;
        if (filter.enabled !== true) continue;
        if (typeof filter.url !== 'string' || !THREAT_LIST_URLS.has(filter.url)) continue;
        if (typeof filter.id === 'number' && Number.isFinite(filter.id)) ids.add(filter.id);
    }
    guard.threatListIds = ids;
}

/**
 * Logs one OPNsense source once per state change. The error itself is never
 * logged: the API error text carries the request URL and a response snippet.
 */
function logOpnsenseStatus(
    guard: SecurityGuard,
    source: 'ids' | 'firewall',
    status: MonitorStatus['opnsenseIds']
): void {
    if (guard.opnsenseStatus[source] === status) return;

    const label = source === 'ids' ? 'IDS' : 'firewall log';
    if (status === 'error') {
        console.warn(`[Security] OPNsense ${label} unavailable`);
    } else if (status === 'ok' && guard.opnsenseStatus[source] === 'error') {
        console.log(`[Security] OPNsense ${label} recovered`);
    }

    guard.opnsenseStatus[source] = status;
}

/**
 * Extension point for the OPNsense IDS/firewall ticket: fetches both sources at
 * most once a minute, turns them into findings and returns the cursor update
 * that belongs to this batch. The caller persists findings and cursors in the
 * same state write.
 */
export interface OpnsenseFindingsResult {
    findings: Finding[];
    status: Partial<MonitorStatus>;
}

export async function collectOpnsenseFindings(): Promise<OpnsenseFindingsResult> {
    const guard = getGuard();
    const now = Date.now();

    // Poll the API at most every 60 s, no matter how often the job runs.
    // The tolerance keeps timer drift from skipping every other run.
    if (!isRefreshDue(guard.lastOpnsenseFetchAt, now, OPNSENSE_FETCH_INTERVAL_MS)) {
        return { findings: [], status: {} };
    }
    guard.lastOpnsenseFetchAt = now;

    try {
        const [config, opnsenseConfig, state] = await Promise.all([
            loadSecurityConfig(),
            loadOpnsenseConfig(),
            loadSecurityState(restoreDetectorState),
        ]);

        if (!opnsenseConfig) {
            logOpnsenseStatus(guard, 'ids', 'unconfigured');
            logOpnsenseStatus(guard, 'firewall', 'unconfigured');
            return {
                findings: [],
                status: { opnsenseIds: 'unconfigured', opnsenseFirewall: 'unconfigured' },
            };
        }

        let firewallResponse: unknown;
        const result = await collectOpnsenseSecurityFindings({
            now,
            idsEnabled: config.detectors.opnsenseIds,
            firewallEnabled: config.detectors.opnsenseFirewall,
            ignoredIps: config.ignoredIps,
            idsCursorMs: state.status.idsCursorMs,
            firewallDigest: state.status.firewallDigest,
            resolveDevice: buildDeviceResolver({ leases: flattenLeases(guard) }),
            fetchIds: () => fetchIdsAlerts(opnsenseConfig),
            fetchFirewall: async () => {
                const value = await fetchFirewallLog(opnsenseConfig, {
                    limit: 5000,
                    digest: state.status.firewallDigest,
                });
                firewallResponse = value;
                return value;
            },
        });

        if (result.status.opnsenseIds) {
            logOpnsenseStatus(guard, 'ids', result.status.opnsenseIds);
        }
        if (result.status.opnsenseFirewall) {
            logOpnsenseStatus(guard, 'firewall', result.status.opnsenseFirewall);
        }

        if (result.status.opnsenseFirewall === 'ok' && firewallResponse !== undefined) {
            try {
                await runPortScanStep({
                    rows: newFirewallRows(firewallResponse, state.status.firewallDigest),
                    now,
                    ignoredIps: config.ignoredIps,
                    getAdminAddresses: () => getAdminAddresses(),
                });
            } catch {
                console.warn('[Security] Port scan detection failed');
            }
        }

        return result;
    } catch (error) {
        // Never let an OPNsense problem escape into the monitor run.
        console.warn(
            '[Security] OPNsense collection failed:',
            error instanceof Error ? error.message : error
        );
        return { findings: [], status: {} };
    }
}

async function resetLearnedData(): Promise<void> {
    await updateSecurityState(restoreDetectorState, state => {
        const detector = state.detector;
        const detectorEmpty =
            detector.learningSince === null &&
            Object.keys(detector.knownDomains).length === 0 &&
            Object.keys(detector.devices).length === 0;

        if (detectorEmpty && state.newDomains.length === 0) return null;

        return {
            ...state,
            newDomains: [],
            detector: createEmptyDetectorState(),
        };
    });
}

async function recordError(
    now: number,
    code: 'querylog_unavailable' | 'internal',
    cause: unknown
): Promise<void> {
    const guard = getGuard();
    const changed = await updateSecurityState(restoreDetectorState, state => {
        if (state.status.lastError === code) return null;
        return {
            ...state,
            status: { ...state.status, lastRunAt: now, lastError: code },
        };
    });

    // Log once per state change, not once per minute.
    if (changed !== null) {
        console.warn(
            `[Security] Monitor run failed: ${code}:`,
            cause instanceof Error ? cause.message : cause
        );
    }
    guard.lastLoggedError = code;
}

export async function runSecurityCheck(): Promise<void> {
    const guard = getGuard();
    if (guard.running) return;

    guard.running = true;
    const now = Date.now();
    let readFailed = false;

    try {
        const config = await loadSecurityConfig();

        if (!config.enabled) {
            // Disabling the monitor deletes everything the newDomains detector
            // learned. The write is idempotent, so this happens once.
            guard.memory = createTunnelMemory();
            guard.seen.clear();
            await resetLearnedData();
            guard.lastLoggedError = null;
            return;
        }

        const refreshedLeases = await refreshLeases(guard, now);
        if (refreshedLeases) {
            // The inventory is independent of every detector: a broken source
            // must never stop the monitor run.
            try {
                await collectLeaseDevices({
                    leases: refreshedLeases,
                    now,
                });
            } catch {
                // The error is never logged: it may carry a backend response.
                console.warn('[Security] Device inventory (leases) failed');
            }
        }
        await refreshThreatListIds(guard, now);

        const before = await loadSecurityState(restoreDetectorState);
        const resolveDevice: ResolveDevice = buildDeviceResolver({
            leases: flattenLeases(guard),
        });

        let read: ReadNewQueriesResult;
        try {
            read = await readNewQueries({
                fetchPage: (limit, olderThan) =>
                    withTimeout(
                        Promise.resolve().then(() => getQueryLog(limit, olderThan))
                    ),
                cursorMs: before.status.cursorMs,
                now,
                seen: guard.seen,
                resolveDevice,
            });
        } catch (error) {
            readFailed = true;
            throw error;
        }

        try {
            await collectQueryDevices({
                queries: read.queries,
                ignoredIps: config.ignoredIps,
                now,
            });
        } catch {
            console.warn('[Security] Device inventory (queries) failed');
        }

        const opnsense = await collectOpnsenseFindings();
        let analysisMemory: TunnelMemory | null = null;
        let applied = false;

        await updateSecurityState(restoreDetectorState, state => {
            // Another worker may have advanced the cursor while we were reading
            // the query log. Applying this batch would count its entries twice.
            if ((state.status.cursorMs ?? null) !== (before.status.cursorMs ?? null)) {
                return null;
            }

            const analysis = analyze({
                state: state.detector,
                memory: guard.memory,
                queries: read.queries,
                config,
                threatListIds: guard.threatListIds,
                now,
                classifyBypassHost,
                registrableDomain,
            });
            analysisMemory = analysis.memory;

            const findings = [...analysis.findings, ...opnsense.findings];
            const next = applyFindings({
                state,
                findings,
                newDomains: config.detectors.newDomains ? analysis.newDomains : [],
                retentionDays: config.retentionDays,
                now,
                createId: () => randomUUID(),
            });

            next.detector = analysis.state;
            if (!config.detectors.newDomains) next.newDomains = [];

            // Keep the cursor monotonic and never ahead of the wall clock.
            const cursorMs = Math.max(
                state.status.cursorMs ?? 0,
                Math.min(read.cursorMs, now)
            );

            next.status = {
                ...next.status,
                ...opnsense.status,
                lastRunAt: now,
                lastSuccessAt: now,
                lastError: null,
                cursorMs,
                truncated: read.truncated,
            };

            applied = true;
            return next;
        });

        if (!applied) {
            // The cursor moved under us (another worker). Drop this batch; the
            // next run starts from the newer cursor.
            console.warn('[Security] Cursor changed during the run, skipping batch');
            return;
        }

        // Only remember the processed entries and detector memory once the
        // state was written; a failed write retries the same batch next run.
        guard.seen = read.seen;
        if (analysisMemory !== null) guard.memory = analysisMemory;

        if (before.status.lastError !== null || guard.lastLoggedError !== null) {
            console.log('[Security] Monitor recovered');
            guard.lastLoggedError = null;
        }
    } catch (error) {
        const code = readFailed ? 'querylog_unavailable' : 'internal';
        try {
            await recordError(now, code, error);
        } catch (recordFailure) {
            console.error(
                '[Security] Failed to record monitor error:',
                recordFailure instanceof Error ? recordFailure.message : recordFailure
            );
        }
    } finally {
        guard.running = false;
    }
}

export interface SecurityOverview {
    enabled: boolean;
    status: MonitorStatus;
    learning: { active: boolean; until: number } | null;
    incidents: Incident[];
    mutes: SecurityStateFile['mutes'];
    newDomains: SecurityStateFile['newDomains'];
    counts: { openHigh: number; openMedium: number; openLow: number };
}

/**
 * Browser-safe view for GET /api/security. The detector state (hashes, device
 * profiles) is never part of this shape.
 */
export async function getSecurityOverview(): Promise<SecurityOverview> {
    const [config, state] = await Promise.all([
        loadSecurityConfig(),
        loadSecurityState(restoreDetectorState),
    ]);

    const now = Date.now();
    const learningSince = state.detector.learningSince;
    const until =
        learningSince === null
            ? null
            : learningSince + Math.max(0, config.learningDays) * DAY;
    const learning =
        config.detectors.newDomains && until !== null
            ? { active: now < until, until }
            : null;

    const incidents = [...state.incidents].sort((a, b) => b.lastSeen - a.lastSeen);

    const counts = { openHigh: 0, openMedium: 0, openLow: 0 };
    for (const incident of incidents) {
        if (incident.status !== 'open') continue;
        if (incident.severity === 'high') counts.openHigh++;
        else if (incident.severity === 'medium') counts.openMedium++;
        else counts.openLow++;
    }

    return {
        enabled: config.enabled,
        status: { ...state.status },
        learning,
        incidents,
        mutes: state.mutes.map(mute => ({ ...mute })),
        newDomains: [...state.newDomains].sort((a, b) => b.firstSeen - a.firstSeen),
        counts,
    };
}
