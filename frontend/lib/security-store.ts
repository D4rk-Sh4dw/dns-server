// Persistent security store: incidents, mutes, new domains and file access.
//
// The pure mutators are injection-friendly so `node --test` can exercise them.
// The file helpers use the same data volume, 0600 and temp+rename pattern as
// the other stores. `restoreDetectorState` is injected: a runtime import of
// security-rules would break type stripping.

import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';

import type {
    DetectorState,
    Finding,
    Incident,
    IncidentType,
    MonitorStatus,
    MuteRule,
    NewDomainEntry,
    SecurityStateFile,
    Severity,
} from './security-types';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const MAX_INCIDENTS = 1000;
const MAX_NEW_DOMAINS = 1000;
const MAX_PENDING_AGE_MS = HOUR;
const MERGE_WINDOW_MS = DAY;

// Runtime copy of the incident type names for validation. Importing the const
// from security-types at runtime would break `node --test` type stripping.
const INCIDENT_TYPE_NAMES = [
    'malware',
    'dnsBypass',
    'dnsDirect',
    'tunneling',
    'queryAnomaly',
    'nxdomainAnomaly',
    'quietDeviceNewDomain',
    'newDomainBurst',
    'ids',
    'loginAttack',
    'newOpenPort',
    'certificateExpiring',
    'newPortForward',
    'danglingDns',
    'newCertificate',
    'honeypotHit',
    'syslogLogin',
    'uploadSpike',
    'wazuhFinding',
    'wazuhOffline',
    'wazuhNewPort',
    'wazuhNewUser',
    'wazuhExceptionRemoved',
    'wazuhHealth',
    'containerLoop',
    'diskSpace',
] as const satisfies readonly IncidentType[];

const SEVERITIES: readonly Severity[] = ['low', 'medium', 'high'];
const SEVERITY_RANK: Record<Severity, number> = { low: 0, medium: 1, high: 2 };

export type RestoreDetectorState = (raw: unknown) => DetectorState;

type MatchTarget = Pick<Incident, 'type' | 'deviceKey' | 'subject'>;

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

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

function isIncidentType(value: unknown): value is IncidentType {
    return (
        typeof value === 'string' &&
        (INCIDENT_TYPE_NAMES as readonly string[]).includes(value)
    );
}

function isSeverity(value: unknown): value is Severity {
    return typeof value === 'string' && (SEVERITIES as readonly string[]).includes(value);
}

function createEmptyDetectorState(): DetectorState {
    return { version: 1, learningSince: null, knownDomains: {}, devices: {} };
}

function createEmptyMonitorStatus(): MonitorStatus {
    return {
        lastRunAt: null,
        lastSuccessAt: null,
        lastError: null,
        cursorMs: null,
        truncated: false,
        opnsenseIds: 'unconfigured',
        opnsenseFirewall: 'unconfigured',
        firewallDigest: null,
        idsCursorMs: null,
    };
}

export function createEmptySecurityState(): SecurityStateFile {
    return {
        version: 1,
        incidents: [],
        mutes: [],
        newDomains: [],
        detector: createEmptyDetectorState(),
        status: createEmptyMonitorStatus(),
    };
}

function cloneDetails(
    details: Record<string, string | number | boolean>
): Record<string, string | number | boolean> {
    const copy: Record<string, string | number | boolean> = {};
    for (const [key, value] of Object.entries(details)) setOwn(copy, key, value);
    return copy;
}

function cloneIncident(incident: Incident): Incident {
    return { ...incident, details: cloneDetails(incident.details) };
}

function cloneMute(mute: MuteRule): MuteRule {
    return { ...mute };
}

function cloneNewDomain(entry: NewDomainEntry): NewDomainEntry {
    return { ...entry };
}

function muteMatches(mute: MuteRule, target: MatchTarget): boolean {
    if (mute.type !== target.type) return false;
    if (mute.deviceKey !== null && mute.deviceKey !== target.deviceKey) return false;
    if (mute.subject !== null && mute.subject !== target.subject) return false;
    return true;
}

function highestSeverity(a: Severity, b: Severity): Severity {
    return SEVERITY_RANK[a] >= SEVERITY_RANK[b] ? a : b;
}

function removeOldestIncident(incidents: Incident[]): void {
    let index = -1;
    let oldestAcknowledged = Number.POSITIVE_INFINITY;

    for (let current = 0; current < incidents.length; current++) {
        const incident = incidents[current];
        if (incident.status !== 'acknowledged') continue;
        if (incident.lastSeen < oldestAcknowledged) {
            oldestAcknowledged = incident.lastSeen;
            index = current;
        }
    }

    if (index === -1) {
        for (let current = 0; current < incidents.length; current++) {
            if (index === -1 || incidents[current].firstSeen < incidents[index].firstSeen) {
                index = current;
            }
        }
    }

    if (index !== -1) incidents.splice(index, 1);
}

/**
 * Merges findings and new domains into the persisted state and prunes it.
 * Pure: the passed state is never mutated.
 */
export function applyFindings(params: {
    state: SecurityStateFile;
    findings: Finding[];
    newDomains: NewDomainEntry[];
    retentionDays: number;
    now: number;
    createId: () => string;
}): SecurityStateFile {
    const { findings, newDomains, retentionDays, now, createId } = params;
    const incidents = params.state.incidents.map(cloneIncident);
    const mutes = params.state.mutes.map(cloneMute);

    for (const finding of findings) {
        if (mutes.some(mute => muteMatches(mute, finding))) continue;

        let matchIndex = -1;
        for (let index = 0; index < incidents.length; index++) {
            const incident = incidents[index];
            if (
                incident.type !== finding.type ||
                incident.deviceKey !== finding.deviceKey ||
                incident.subject !== finding.subject
            ) {
                continue;
            }
            if (finding.timeMs - incident.lastSeen > MERGE_WINDOW_MS) continue;
            if (matchIndex === -1 || incident.lastSeen > incidents[matchIndex].lastSeen) {
                matchIndex = index;
            }
        }

        if (matchIndex !== -1) {
            const incident = incidents[matchIndex];
            const isLatest = finding.timeMs >= incident.lastSeen;

            incident.count += finding.count;
            incident.firstSeen = Math.min(incident.firstSeen, finding.timeMs);
            incident.lastSeen = Math.max(incident.lastSeen, finding.timeMs);
            if (isLatest) {
                incident.deviceName = finding.deviceName;
                incident.ip = finding.ip;
                incident.details = cloneDetails(finding.details);
            }

            const rises = SEVERITY_RANK[finding.severity] > SEVERITY_RANK[incident.severity];
            if (rises) {
                incident.severity = highestSeverity(incident.severity, finding.severity);
                // A rising problem must not stay silently acknowledged.
                if (incident.status === 'acknowledged') {
                    incident.status = 'open';
                    incident.notifiedAt = null;
                }
            }
            continue;
        }

        incidents.push({
            id: createId(),
            type: finding.type,
            severity: finding.severity,
            deviceKey: finding.deviceKey,
            deviceName: finding.deviceName,
            ip: finding.ip,
            subject: finding.subject,
            details: cloneDetails(finding.details),
            count: finding.count,
            firstSeen: finding.timeMs,
            lastSeen: finding.timeMs,
            status: 'open',
            notifiedAt: null,
        });
    }

    const allNewDomains = params.state.newDomains.map(cloneNewDomain);
    for (const entry of newDomains) allNewDomains.push(cloneNewDomain(entry));

    const cutoff = now - Math.max(1, retentionDays) * DAY;
    const keptIncidents = incidents.filter(incident => incident.lastSeen >= cutoff);
    const keptNewDomains = allNewDomains.filter(entry => entry.firstSeen >= cutoff);

    while (keptIncidents.length > MAX_INCIDENTS) removeOldestIncident(keptIncidents);

    keptNewDomains.sort((a, b) => b.firstSeen - a.firstSeen);
    const cappedNewDomains =
        keptNewDomains.length > MAX_NEW_DOMAINS
            ? keptNewDomains.slice(0, MAX_NEW_DOMAINS)
            : keptNewDomains;

    return {
        version: 1,
        incidents: keptIncidents,
        mutes,
        newDomains: cappedNewDomains,
        detector: params.state.detector ?? createEmptyDetectorState(),
        status: { ...(params.state.status ?? createEmptyMonitorStatus()) },
    };
}

export function acknowledge(state: SecurityStateFile, id: string): SecurityStateFile | null {
    if (!state.incidents.some(incident => incident.id === id)) return null;

    return {
        ...state,
        incidents: state.incidents.map(incident => {
            const copy = cloneIncident(incident);
            if (copy.id === id) copy.status = 'acknowledged';
            return copy;
        }),
    };
}

export function reopen(state: SecurityStateFile, id: string): SecurityStateFile | null {
    if (!state.incidents.some(incident => incident.id === id)) return null;

    return {
        ...state,
        incidents: state.incidents.map(incident => {
            const copy = cloneIncident(incident);
            if (copy.id === id) {
                copy.status = 'open';
                // Reopening is an explicit request to look at it again, so the
                // notification outbox may pick it up once more.
                copy.notifiedAt = null;
            }
            return copy;
        }),
    };
}

export function addMute(params: {
    state: SecurityStateFile;
    id: string;
    scope: 'device' | 'everywhere';
    now: number;
    createId: () => string;
}): SecurityStateFile | null {
    const target = params.state.incidents.find(incident => incident.id === params.id);
    if (!target) return null;

    const mute: MuteRule = {
        id: params.createId(),
        type: target.type,
        deviceKey: params.scope === 'device' ? target.deviceKey : null,
        deviceName: target.deviceName,
        subject: target.subject,
        createdAt: params.now,
    };

    const incidents = params.state.incidents.map(incident => {
        const copy = cloneIncident(incident);
        if (copy.status === 'open' && muteMatches(mute, copy)) {
            copy.status = 'acknowledged';
        }
        return copy;
    });

    return {
        ...params.state,
        incidents,
        mutes: [...params.state.mutes.map(cloneMute), mute],
    };
}

export function removeMute(state: SecurityStateFile, id: string): SecurityStateFile | null {
    if (!state.mutes.some(mute => mute.id === id)) return null;

    return {
        ...state,
        mutes: state.mutes.filter(mute => mute.id !== id).map(cloneMute),
    };
}

/** Incidents that should be handed to the notification outbox right now. */
export function pendingNotifications(
    state: SecurityStateFile,
    minSeverity: Severity,
    now: number
): Incident[] {
    const minRank = SEVERITY_RANK[minSeverity] ?? 0;

    return state.incidents
        .filter(
            incident =>
                incident.status === 'open' &&
                incident.notifiedAt === null &&
                SEVERITY_RANK[incident.severity] >= minRank &&
                now - incident.lastSeen <= MAX_PENDING_AGE_MS
        )
        .map(cloneIncident);
}

export function markNotified(
    state: SecurityStateFile,
    ids: string[],
    now: number
): SecurityStateFile {
    const marked = new Set(ids);

    return {
        ...state,
        incidents: state.incidents.map(incident => {
            const copy = cloneIncident(incident);
            if (marked.has(copy.id) && copy.notifiedAt === null) copy.notifiedAt = now;
            return copy;
        }),
    };
}

// ==================== restore ====================

function parseDetails(value: unknown): Record<string, string | number | boolean> | null {
    const data = asRecord(value);
    if (!data) return null;

    const details: Record<string, string | number | boolean> = {};
    for (const [key, item] of Object.entries(data)) {
        if (typeof item === 'string' || typeof item === 'boolean') {
            setOwn(details, key, item);
        } else if (isFiniteNumber(item)) {
            setOwn(details, key, item);
        }
    }
    return details;
}

function parseIncident(value: unknown): Incident | null {
    const data = asRecord(value);
    if (!data) return null;

    if (typeof data.id !== 'string' || !data.id) return null;
    if (!isIncidentType(data.type)) return null;
    if (!isSeverity(data.severity)) return null;
    if (typeof data.deviceKey !== 'string') return null;
    if (typeof data.deviceName !== 'string') return null;
    if (typeof data.ip !== 'string') return null;
    if (typeof data.subject !== 'string') return null;
    if (!isFiniteNumber(data.count) || data.count < 0) return null;
    if (!isFiniteNumber(data.firstSeen) || !isFiniteNumber(data.lastSeen)) return null;
    if (data.status !== 'open' && data.status !== 'acknowledged') return null;
    if (data.notifiedAt !== null && !isFiniteNumber(data.notifiedAt)) return null;

    const details = parseDetails(data.details);
    if (!details) return null;

    return {
        id: data.id,
        type: data.type,
        severity: data.severity,
        deviceKey: data.deviceKey,
        deviceName: data.deviceName,
        ip: data.ip,
        subject: data.subject,
        details,
        count: data.count,
        firstSeen: data.firstSeen,
        lastSeen: data.lastSeen,
        status: data.status,
        notifiedAt: data.notifiedAt,
    };
}

function parseMute(value: unknown): MuteRule | null {
    const data = asRecord(value);
    if (!data) return null;

    if (typeof data.id !== 'string' || !data.id) return null;
    if (!isIncidentType(data.type)) return null;
    if (data.deviceKey !== null && typeof data.deviceKey !== 'string') return null;
    if (typeof data.deviceName !== 'string') return null;
    if (data.subject !== null && typeof data.subject !== 'string') return null;
    if (!isFiniteNumber(data.createdAt)) return null;

    return {
        id: data.id,
        type: data.type,
        deviceKey: data.deviceKey,
        deviceName: data.deviceName,
        subject: data.subject,
        createdAt: data.createdAt,
    };
}

function parseNewDomain(value: unknown): NewDomainEntry | null {
    const data = asRecord(value);
    if (!data) return null;

    if (typeof data.domain !== 'string' || !data.domain) return null;
    if (typeof data.deviceKey !== 'string') return null;
    if (typeof data.deviceName !== 'string') return null;
    if (!isFiniteNumber(data.firstSeen)) return null;

    return {
        domain: data.domain,
        deviceKey: data.deviceKey,
        deviceName: data.deviceName,
        firstSeen: data.firstSeen,
    };
}

function numberOrNull(value: unknown, fallback: number | null): number | null {
    return isFiniteNumber(value) ? value : fallback;
}

function stringOrNull(value: unknown): string | null {
    return typeof value === 'string' ? value : null;
}

function opnsenseStatus(value: unknown): MonitorStatus['opnsenseIds'] {
    return value === 'ok' || value === 'error' || value === 'unconfigured'
        ? value
        : 'unconfigured';
}

function parseMonitorStatus(value: unknown): MonitorStatus {
    const data = asRecord(value) ?? {};
    return {
        lastRunAt: numberOrNull(data.lastRunAt, null),
        lastSuccessAt: numberOrNull(data.lastSuccessAt, null),
        lastError: stringOrNull(data.lastError),
        cursorMs: numberOrNull(data.cursorMs, null),
        truncated: typeof data.truncated === 'boolean' ? data.truncated : false,
        opnsenseIds: opnsenseStatus(data.opnsenseIds),
        opnsenseFirewall: opnsenseStatus(data.opnsenseFirewall),
        firewallDigest: stringOrNull(data.firewallDigest),
        idsCursorMs: numberOrNull(data.idsCursorMs, null),
    };
}

/** Validates a persisted security state. Garbage becomes a fresh state. */
export function restoreSecurityState(
    raw: unknown,
    restoreDetectorState: RestoreDetectorState
): SecurityStateFile {
    const empty = createEmptySecurityState();
    const data = asRecord(raw);
    if (!data || data.version !== 1) return empty;

    const incidents: Incident[] = [];
    if (Array.isArray(data.incidents)) {
        for (const item of data.incidents) {
            const incident = parseIncident(item);
            if (incident) incidents.push(incident);
        }
    }

    const mutes: MuteRule[] = [];
    if (Array.isArray(data.mutes)) {
        for (const item of data.mutes) {
            const mute = parseMute(item);
            if (mute) mutes.push(mute);
        }
    }

    const newDomains: NewDomainEntry[] = [];
    if (Array.isArray(data.newDomains)) {
        for (const item of data.newDomains) {
            const entry = parseNewDomain(item);
            if (entry) newDomains.push(entry);
        }
    }

    let detector: DetectorState;
    try {
        detector = restoreDetectorState(data.detector);
    } catch {
        detector = createEmptyDetectorState();
    }

    return {
        version: 1,
        incidents: incidents.slice(-MAX_INCIDENTS),
        mutes,
        newDomains: newDomains.slice(-MAX_NEW_DOMAINS),
        detector,
        status: parseMonitorStatus(data.status),
    };
}

// ==================== file storage ====================

export function getSecurityStatePath(): string {
    if (typeof window !== 'undefined') {
        throw new Error('Security state can only be accessed server-side');
    }
    if (existsSync('/app/data_mount')) {
        return '/app/data_mount/security-state.json';
    }
    return path.resolve(process.cwd(), '..', 'data', 'security-state.json');
}

type LockMap = Map<string, Promise<void>>;

function getLocks(): LockMap {
    const scoped = globalThis as typeof globalThis & {
        __securityStateLocks?: LockMap;
    };
    if (!scoped.__securityStateLocks) {
        scoped.__securityStateLocks = new Map();
    }
    return scoped.__securityStateLocks;
}

async function withLock<T>(key: string, task: () => Promise<T>): Promise<T> {
    const locks = getLocks();
    const previous = locks.get(key) ?? Promise.resolve();

    const run = previous.then(task, task);
    const settled = run.then(
        () => undefined,
        () => undefined
    );
    locks.set(key, settled);

    try {
        return await run;
    } finally {
        if (locks.get(key) === settled) locks.delete(key);
    }
}

async function archiveCorrupt(filePath: string): Promise<void> {
    try {
        await fs.rename(filePath, `${filePath}.corrupt`);
        console.error(`[Security] Corrupt state file moved to ${filePath}.corrupt`);
    } catch (error) {
        console.error('[Security] Failed to archive corrupt state file:', error);
    }
}

/**
 * Reads the state file. A missing file is an empty state, a corrupt file is
 * archived and replaced by an empty state, any other read error is thrown.
 */
export async function loadSecurityState(
    restoreDetectorState: RestoreDetectorState,
    filePath: string = getSecurityStatePath()
): Promise<SecurityStateFile> {
    let raw: string;
    try {
        raw = await fs.readFile(filePath, 'utf-8');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            return createEmptySecurityState();
        }
        throw error;
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch (error) {
        console.error('[Security] Failed to parse state file:', error);
        await archiveCorrupt(filePath);
        return createEmptySecurityState();
    }

    return restoreSecurityState(parsed, restoreDetectorState);
}

async function writeSecurityState(
    filePath: string,
    state: SecurityStateFile
): Promise<void> {
    await fs.mkdir(path.dirname(filePath), { recursive: true });

    const tempPath = `${filePath}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
    await fs.writeFile(tempPath, JSON.stringify(state), {
        encoding: 'utf-8',
        mode: 0o600,
    });
    await fs.chmod(tempPath, 0o600).catch(() => undefined);
    await fs.rename(tempPath, filePath);
    await fs.chmod(filePath, 0o600).catch(() => undefined);
}

/**
 * Read-modify-write under a global promise-chain lock. Returning null from
 * `fn` skips the write, which lets the monitor avoid pointless disk writes.
 */
export async function updateSecurityState(
    restoreDetectorState: RestoreDetectorState,
    fn: (state: SecurityStateFile) => SecurityStateFile | null | Promise<SecurityStateFile | null>,
    filePath: string = getSecurityStatePath()
): Promise<SecurityStateFile | null> {
    return withLock(filePath, async () => {
        const current = await loadSecurityState(restoreDetectorState, filePath);
        const next = await fn(current);
        if (next === null) return null;
        await writeSecurityState(filePath, next);
        return next;
    });
}
