// Orchestration of the exposure check.
//
// Each part is independent: one failing backend never stops another part. The
// findings are written to the security state BEFORE the observation state, so
// a crash between the two writes repeats the part instead of losing a finding;
// the merge key of applyFindings prevents a doubled incident.
//
// This module only observes. It never imports response-actions and never
// changes a device, AdGuard, OPNsense or a DNS record.

import { randomUUID } from 'node:crypto';
import { networkInterfaces } from 'node:os';

import { addressOwner, loadDeviceInventory } from './device-inventory';
import { applyFindings, updateSecurityState } from './security-store';
import { restoreDetectorState } from './security-rules';
import { loadSecurityConfig } from './security-config';
import { loadExposureConfig } from './exposure-config';
import { loadExposureState, updateExposureState } from './exposure-state';
import type {
    ExposureConfig,
    ExposurePart,
    ExposureStateFile,
} from './exposure-types';
import {
    DEVICE_KEY_NETWORK,
    EXPOSURE_PARTS,
    EXPOSURE_PORTS,
    createPartStatus,
    exposureRunDecision,
} from './exposure-types';
import {
    collectDeviceTargets,
    pruneDeviceStates,
    runPortScanDevices,
} from './exposure-scan';
import {
    collectCertificateTargets,
    devicesForCertificateScan,
    evaluateCertificate,
    failedCertificateState,
    certificateTargetId,
} from './exposure-certs';
import type { Finding } from './security-types';
import {
    createPortScanScheduler,
    createDnsProbe,
    ExposureProbeError,
    fetchCrtSh,
    readCertificate,
} from './exposure-probe';
import {
    applyPortForwardRead,
    applyTransparencyFailure,
    applyTransparencySnapshot,
    evaluateDanglingRecords,
    parseCrtShRows,
    type DnsProbe,
    type PortForwardRead,
} from './exposure-outside';
import { readDanglingCandidates, readPortForwards } from './exposure-outside-net';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const PORT_SCAN_HARD_LIMIT_MS = 10 * 60 * 1000;
const CERTIFICATE_INTERVAL_MS = DAY;
const PORT_FORWARD_INTERVAL_MS = 6 * HOUR;
const DANGLING_INTERVAL_MS = 6 * HOUR;
const TRANSPARENCY_INTERVAL_MS = DAY;
const DUE_TOLERANCE_MS = 5000;

const PROBE_PORTS = EXPOSURE_PORTS.map(entry => entry.port);

type RunGuard = Record<ExposurePart, boolean>;

function getGuard(): RunGuard {
    const scoped = globalThis as typeof globalThis & {
        __dnsExposureGuard?: RunGuard;
    };
    if (!scoped.__dnsExposureGuard) {
        scoped.__dnsExposureGuard = {
            portScan: false,
            certificates: false,
            portForwards: false,
            danglingDns: false,
            transparency: false,
        };
    }
    return scoped.__dnsExposureGuard;
}

function delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

const SAFE_ERROR_CODES: ReadonlySet<string> = new Set([
    'address_refused',
    'dns_unavailable',
    'exposure_state_corrupt',
    'handshake_failed',
    'http_error',
    'invalid_certificate',
    'invalid_response',
    'missing_permission',
    'monitor_disabled',
    'no_certificate',
    'no_certificates',
    'not_configured',
    'not_supported',
    'redirect',
    'resolve_failed',
    'timeout',
    'too_large',
    'unreachable',
]);

function errorCode(error: unknown): string {
    if (error instanceof ExposureProbeError) return error.code;
    if (error instanceof Error && SAFE_ERROR_CODES.has(error.message)) {
        return error.message;
    }
    // Never derive a code from an arbitrary message: it may carry a host.
    return 'error';
}

function partEnabled(config: ExposureConfig, part: ExposurePart): boolean {
    switch (part) {
        case 'portScan':
            return config.portScan.enabled;
        case 'certificates':
            return config.certificates.enabled;
        case 'portForwards':
            return config.portForwards.enabled;
        case 'danglingDns':
            return config.danglingDns.enabled;
        case 'transparency':
            return config.transparency.enabled;
    }
}

function partInterval(config: ExposureConfig, part: ExposurePart): number {
    switch (part) {
        case 'portScan':
            return config.portScan.intervalHours * HOUR;
        case 'certificates':
            return CERTIFICATE_INTERVAL_MS;
        case 'portForwards':
            return PORT_FORWARD_INTERVAL_MS;
        case 'danglingDns':
            return DANGLING_INTERVAL_MS;
        case 'transparency':
            return TRANSPARENCY_INTERVAL_MS;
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

/** Writes findings to the security state, but only while the monitor is on. */
async function persistFindings(findings: Finding[], now: number): Promise<void> {
    if (findings.length === 0) return;
    const security = await loadSecurityConfig();
    if (!security.enabled) return;

    await updateSecurityState(restoreDetectorState, state =>
        applyFindings({
            state,
            findings,
            newDomains: [],
            retentionDays: security.retentionDays,
            now,
            createId: () => randomUUID(),
        })
    );
}

interface CommitParams {
    part: ExposurePart;
    findings: Finding[];
    apply: (state: ExposureStateFile) => ExposureStateFile;
    now: number;
    success: boolean;
    error: string | null;
}

/**
 * The single write order: findings first, exposure state second. The exposure
 * state also keeps the part status.
 */
async function commit(params: CommitParams): Promise<void> {
    await persistFindings(params.findings, params.now);
    await updateExposureState(state => {
        const next = params.apply(state);
        const previous = next.parts[params.part] ?? createPartStatus();
        return {
            ...next,
            parts: {
                ...next.parts,
                [params.part]: {
                    lastRunAt: params.now,
                    lastSuccessAt: params.success ? params.now : previous.lastSuccessAt,
                    lastError: params.error,
                },
            },
        };
    });
}

async function recordPartError(part: ExposurePart, code: string, now: number): Promise<void> {
    try {
        await commit({
            part,
            findings: [],
            apply: state => state,
            now,
            success: false,
            error: code,
        });
    } catch {
        // A corrupt state file is never overwritten; the caller only logs.
    }
}

// ==================== port scan ====================

async function runPortScanPart(config: ExposureConfig, state: ExposureStateFile, now: number): Promise<void> {
    const inventory = await loadDeviceInventory();
    const targets = collectDeviceTargets({
        inventory,
        now,
        excludedKeys: config.portScan.excludedKeys,
        ownAddresses: ownIpv4Addresses(),
        ownerOf: (address, at) => addressOwner(inventory, address, at),
    });

    const deadline = now + PORT_SCAN_HARD_LIMIT_MS;
    const scheduler = createPortScanScheduler();

    const result = await runPortScanDevices({
        previous: state.devices,
        targets,
        ports: PROBE_PORTS,
        deadline,
        workers: 4,
        now: () => Date.now(),
        delay,
        loadOwner: async (address, at) => {
            const current = await loadDeviceInventory();
            return addressOwner(current, address, at)?.key ?? null;
        },
        scanDevice: (deviceKey, address, ports) =>
            scheduler.scanDevice(deviceKey, address, ports),
    });

    // Remove devices that left the inventory or are excluded now.
    const devices = pruneDeviceStates({
        devices: result.devices,
        inventory,
        excludedKeys: config.portScan.excludedKeys,
    });

    await commit({
        part: 'portScan',
        findings: result.findings,
        apply: current => ({ ...current, devices }),
        now,
        success: true,
        error: result.timedOut ? 'timeout' : null,
    });
}

// ==================== certificates ====================

async function runCertificatePart(
    config: ExposureConfig,
    state: ExposureStateFile,
    now: number
): Promise<void> {
    const inventory = config.portScan.enabled ? await loadDeviceInventory() : null;
    const scanDevices = inventory
        ? devicesForCertificateScan({
              devices: Object.values(state.devices),
              intervalHours: config.portScan.intervalHours,
              now,
              ownerOf: address => addressOwner(inventory, address, now)?.key ?? null,
          })
        : [];

    const targets = collectCertificateTargets({
        configured: config.certificates.targets,
        devices: scanDevices,
        includeFromPortScan: config.portScan.enabled,
    });

    const previous = new Map(state.certificates.map(entry => [entry.id, entry]));
    const next: ExposureStateFile['certificates'] = [];
    const findings: Finding[] = [];
    let firstError: string | null = null;
    let successes = 0;

    for (const target of targets) {
        const id = certificateTargetId(target.host, target.port);
        try {
            const observed = await readCertificate(target);
            const evaluation = evaluateCertificate({
                previous: previous.get(id) ?? null,
                observed,
                now,
                warnDays: config.certificates.warnDays,
            });
            next.push(evaluation.next);
            if (evaluation.finding) findings.push(evaluation.finding);
            successes++;
        } catch (error) {
            const code = errorCode(error);
            firstError = firstError ?? code;
            next.push(
                failedCertificateState({
                    previous: previous.get(id) ?? null,
                    host: target.host,
                    port: target.port,
                    code,
                    now,
                })
            );
        }
    }

    await commit({
        part: 'certificates',
        findings,
        apply: current => ({ ...current, certificates: next }),
        now,
        success: targets.length === 0 || successes > 0,
        error: firstError,
    });
}

// ==================== outside view ====================

async function runPortForwardPart(state: ExposureStateFile, now: number): Promise<void> {
    const read: PortForwardRead = await readPortForwards();
    const applied = applyPortForwardRead({
        stored: state.portForwards,
        read,
        now,
    });

    await commit({
        part: 'portForwards',
        findings: applied.findings,
        apply: current => ({
            ...current,
            portForwards: { baselineAt: applied.baselineAt, entries: applied.entries },
        }),
        now,
        success: read.ok,
        error: applied.error,
    });
}

async function runDanglingPart(state: ExposureStateFile, now: number): Promise<void> {
    const probe = createDnsProbe();

    // A broken resolver must never be read as "everything is dangling".
    if (!(await probe.control())) {
        await commit({
            part: 'danglingDns',
            findings: [],
            apply: current => current,
            now,
            success: false,
            error: 'dns_unavailable',
        });
        return;
    }

    const candidates = await readDanglingCandidates();
    if (!candidates.ok) {
        await commit({
            part: 'danglingDns',
            findings: [],
            apply: current => current,
            now,
            success: false,
            error: candidates.code,
        });
        return;
    }

    const resolution = new Map<string, DnsProbe>();
    const targets = [...new Set(candidates.value.records.map(record => record.target))];
    for (const target of targets.slice(0, 500)) {
        resolution.set(target, await probe.probe(target));
    }

    const applied = evaluateDanglingRecords({
        stored: state.dangling.entries,
        records: candidates.value.records,
        resolution,
        ownZones: candidates.value.ownZones,
        ownRecordNames: candidates.value.ownRecordNames,
        now,
    });

    await commit({
        part: 'danglingDns',
        findings: applied.findings,
        apply: current => ({ ...current, dangling: { entries: applied.entries } }),
        now,
        success: true,
        error: null,
    });
}

async function runTransparencyPart(
    config: ExposureConfig,
    state: ExposureStateFile,
    now: number
): Promise<void> {
    const domains = config.transparency.domains;
    if (domains.length === 0) {
        await commit({
            part: 'transparency',
            findings: [],
            apply: current => current,
            now,
            success: true,
            error: null,
        });
        return;
    }

    const nextDomains = { ...state.transparency.domains };
    const findings: Finding[] = [];
    let firstError: string | null = null;
    let successes = 0;
    let processed = 0;

    for (const domain of domains) {
        const previous = nextDomains[domain] ?? null;
        if (
            previous?.lastQueriedAt != null &&
            now - previous.lastQueriedAt < TRANSPARENCY_INTERVAL_MS - DUE_TOLERANCE_MS
        ) {
            continue;
        }

        processed++;
        try {
            const raw = await fetchCrtSh(domain);
            const entries = parseCrtShRows(raw);
            const applied = applyTransparencySnapshot({
                previous,
                domain,
                entries,
                now,
            });
            nextDomains[domain] = applied.next;
            findings.push(...applied.findings);
            successes++;
        } catch (error) {
            const code = errorCode(error);
            firstError = firstError ?? code;
            nextDomains[domain] = applyTransparencyFailure({
                previous,
                domain,
                code,
                now,
            });
        }
    }

    if (processed === 0) return;

    await commit({
        part: 'transparency',
        findings,
        apply: current => ({
            ...current,
            transparency: { domains: nextDomains },
        }),
        now,
        success: successes > 0,
        error: firstError,
    });
}

// ==================== runner ====================

async function executePart(
    part: ExposurePart
): Promise<'ok' | 'skipped' | 'error' | 'monitor_disabled'> {
    const now = Date.now();
    let config: ExposureConfig;
    let state: ExposureStateFile;
    let monitorEnabled: boolean;

    try {
        const [nextConfig, nextState, security] = await Promise.all([
            loadExposureConfig(),
            loadExposureState(),
            loadSecurityConfig(),
        ]);
        config = nextConfig;
        state = nextState;
        monitorEnabled = security.enabled;
    } catch (error) {
        await recordPartError(part, errorCode(error), now);
        return 'error';
    }

    const decision = exposureRunDecision(monitorEnabled, partEnabled(config, part));
    if (decision !== 'run') return decision;

    try {
        switch (part) {
            case 'portScan':
                await runPortScanPart(config, state, now);
                break;
            case 'certificates':
                await runCertificatePart(config, state, now);
                break;
            case 'portForwards':
                await runPortForwardPart(state, now);
                break;
            case 'danglingDns':
                await runDanglingPart(state, now);
                break;
            case 'transparency':
                await runTransparencyPart(config, state, now);
                break;
        }
        return 'ok';
    } catch (error) {
        const code = errorCode(error);
        console.warn(`[Exposure] ${part} failed: ${code}`);
        await recordPartError(part, code, now);
        return 'error';
    }
}

/** Runs one part; returns 'running' when it is already running. */
export async function runExposurePart(
    part: ExposurePart
): Promise<'ok' | 'skipped' | 'running' | 'error' | 'monitor_disabled'> {
    const guard = getGuard();
    if (guard[part]) return 'running';

    guard[part] = true;
    try {
        return await executePart(part);
    } finally {
        guard[part] = false;
        markPartFinished(part);
    }
}

type FinishedMap = Partial<Record<ExposurePart, number>>;

function getFinishedMap(): FinishedMap {
    const scoped = globalThis as typeof globalThis & {
        __dnsExposureFinished?: FinishedMap;
    };
    if (!scoped.__dnsExposureFinished) scoped.__dnsExposureFinished = {};
    return scoped.__dnsExposureFinished;
}

function markPartFinished(part: ExposurePart): void {
    getFinishedMap()[part] = Date.now();
}

/** True while the given exposure part is running (used by the honeypot). */
export function isExposurePartRunning(part: ExposurePart): boolean {
    return getGuard()[part];
}

/** Time the part last finished, or null when it never ran in this process. */
export function getExposurePartFinishedAt(part: ExposurePart): number | null {
    return getFinishedMap()[part] ?? null;
}

/** Starts a part in the background (for the 202 answer of the API route). */
export function startExposurePart(part: ExposurePart): 'started' | 'running' {
    const guard = getGuard();
    if (guard[part]) return 'running';

    guard[part] = true;
    void executePart(part).finally(() => {
        guard[part] = false;
        markPartFinished(part);
    });
    return 'started';
}

function isPartDue(
    part: ExposurePart,
    config: ExposureConfig,
    state: ExposureStateFile,
    now: number
): boolean {
    if (!partEnabled(config, part)) return false;

    if (part === 'transparency') {
        if (config.transparency.domains.length === 0) return false;
        return config.transparency.domains.some(domain => {
            const status = state.transparency.domains[domain];
            return (
                !status?.lastQueriedAt ||
                now - status.lastQueriedAt >= TRANSPARENCY_INTERVAL_MS - DUE_TOLERANCE_MS
            );
        });
    }

    const status = state.parts[part] ?? createPartStatus();
    return (
        status.lastRunAt === null ||
        now - status.lastRunAt >= partInterval(config, part) - DUE_TOLERANCE_MS
    );
}

/** The five-minute background job: runs every due part independently. */
export async function runExposureDueChecks(now: number = Date.now()): Promise<ExposurePart[]> {
    let config: ExposureConfig;
    let state: ExposureStateFile;
    let monitorEnabled: boolean;
    try {
        const [nextConfig, nextState, security] = await Promise.all([
            loadExposureConfig(),
            loadExposureState(),
            loadSecurityConfig(),
        ]);
        config = nextConfig;
        state = nextState;
        monitorEnabled = security.enabled;
    } catch {
        console.warn('[Exposure] State or config unreadable, skipping this round');
        return [];
    }

    if (!monitorEnabled) return [];

    const ran: ExposurePart[] = [];
    for (const part of EXPOSURE_PARTS) {
        if (!isPartDue(part, config, state, now)) continue;
        try {
            await runExposurePart(part);
            ran.push(part);
        } catch {
            // runExposurePart already records a short code.
        }
    }
    return ran;
}

// ==================== overview ====================

export interface ExposureOverview {
    config: ExposureConfig;
    state: ExposureStateFile;
    monitorEnabled: boolean;
    devices: Array<{ key: string; name: string; address: string }>;
}

/** Browser-safe answer of GET /api/exposure. */
export async function getExposureOverview(): Promise<ExposureOverview> {
    const [config, state, inventory, security] = await Promise.all([
        loadExposureConfig(),
        loadExposureState(),
        loadDeviceInventory(),
        loadSecurityConfig(),
    ]);

    const devices = Object.values(inventory.devices)
        .sort((a, b) => a.key.localeCompare(b.key))
        .map(device => ({
            key: device.key,
            name: device.customName || device.observedName || device.key,
            address: device.ips[0]?.address ?? '',
        }));

    return { config, state, monitorEnabled: security.enabled, devices };
}

/** Device key used by findings that do not belong to a single device. */
export { DEVICE_KEY_NETWORK };
