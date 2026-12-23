// Persistent observation state of the exposure check.
//
// A missing file is an empty state; a corrupt file is an ERROR and is never
// overwritten silently. The file helpers use the same data volume, 0600 and
// temp+rename pattern as the other stores, with one global promise lock.

import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';

import type { Severity } from './security-types';
import type {
    DanglingRecordState,
    ExposureCertificateState,
    ExposureDeviceState,
    ExposurePart,
    ExposurePartStatus,
    ExposurePortState,
    ExposureStateFile,
    PortForwardState,
    TransparencyCertificateState,
    TransparencyDomainState,
} from './exposure-types';
import { EXPOSURE_PARTS, createEmptyExposureState } from './exposure-types.ts';

const MAX_DEVICES = 2000;
const MAX_PORTS = 200;
const MAX_CERTIFICATES = 100;
const MAX_FORWARDS = 2000;
const MAX_DANGLING = 500;
const MAX_DOMAINS = 10;
const MAX_DOMAIN_CERTIFICATES = 500;
const MAX_STRING = 256;

const DOCKER_STATE_PATH = '/app/data_mount/exposure-state.json';

const SEVERITIES: readonly Severity[] = ['low', 'medium', 'high'];

export class ExposureStateError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'ExposureStateError';
    }
}

export function getExposureStatePath(): string {
    if (typeof window !== 'undefined') {
        throw new Error('Exposure state can only be accessed server-side');
    }
    if (existsSync('/app/data_mount')) return DOCKER_STATE_PATH;
    return path.resolve(process.cwd(), '..', 'data', 'exposure-state.json');
}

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

function readString(value: unknown, max = MAX_STRING): string {
    if (typeof value !== 'string') return '';
    return value
        .replace(/[\u0000-\u001F\u007F-\u009F]/g, '')
        .trim()
        .slice(0, max);
}

function readStringArray(value: unknown, max: number, maxLength = MAX_STRING): string[] {
    if (!Array.isArray(value)) return [];
    const result: string[] = [];
    for (const item of value) {
        const text = readString(item, maxLength);
        if (!text) continue;
        if (result.includes(text)) continue;
        result.push(text);
        if (result.length >= max) break;
    }
    return result;
}

function readPort(value: unknown): number | null {
    return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 65535
        ? value
        : null;
}

function readSeverity(value: unknown): Severity | null {
    return typeof value === 'string' && (SEVERITIES as readonly string[]).includes(value)
        ? (value as Severity)
        : null;
}

function readPartStatus(value: unknown): ExposurePartStatus {
    const data = asRecord(value) ?? {};
    return {
        lastRunAt: isFiniteNumber(data.lastRunAt) ? data.lastRunAt : null,
        lastSuccessAt: isFiniteNumber(data.lastSuccessAt) ? data.lastSuccessAt : null,
        lastError: typeof data.lastError === 'string' ? readString(data.lastError, 64) : null,
    };
}

function parsePort(value: unknown): ExposurePortState | null {
    const data = asRecord(value);
    if (!data) return null;
    const port = readPort(data.port);
    if (port === null) return null;
    if (!isFiniteNumber(data.firstSeen) || !isFiniteNumber(data.lastSeen)) return null;
    const misses =
        typeof data.misses === 'number' && Number.isInteger(data.misses) && data.misses >= 0
            ? Math.min(data.misses, 10)
            : 0;
    return { port, firstSeen: data.firstSeen, lastSeen: data.lastSeen, misses };
}

function parseDevice(key: string, value: unknown): ExposureDeviceState | null {
    const data = asRecord(value);
    if (!data || !key) return null;
    const lastResult =
        data.lastResult === 'ok' || data.lastResult === 'unreachable' ? data.lastResult : null;
    const ports: ExposurePortState[] = [];
    if (Array.isArray(data.ports)) {
        for (const item of data.ports) {
            const port = parsePort(item);
            if (!port) continue;
            if (ports.some(entry => entry.port === port.port)) continue;
            ports.push(port);
            if (ports.length >= MAX_PORTS) break;
        }
    }
    ports.sort((a, b) => a.port - b.port);
    return {
        deviceKey: readString(data.deviceKey, 128) || key,
        deviceName: readString(data.deviceName, 64),
        address: readString(data.address, 64),
        baselineAt: isFiniteNumber(data.baselineAt) ? data.baselineAt : null,
        lastScanAt: isFiniteNumber(data.lastScanAt) ? data.lastScanAt : null,
        lastResult,
        ports,
    };
}

function parseCertificate(value: unknown): ExposureCertificateState | null {
    const data = asRecord(value);
    if (!data) return null;
    const host = readString(data.host, 253);
    const port = readPort(data.port);
    if (!host || port === null) return null;
    if (!isFiniteNumber(data.validTo)) return null;
    return {
        id: `${host}:${port}`,
        host,
        port,
        subject: readString(data.subject, 256),
        sans: readStringArray(data.sans, 20, 253),
        issuer: readString(data.issuer, 256),
        validTo: data.validTo,
        selfSigned: data.selfSigned === true,
        nameMatches: data.nameMatches !== false,
        fingerprint: readString(data.fingerprint, 128),
        lastRunAt: isFiniteNumber(data.lastRunAt) ? data.lastRunAt : 0,
        lastError: typeof data.lastError === 'string' ? readString(data.lastError, 64) : null,
        reportedFingerprint:
            typeof data.reportedFingerprint === 'string'
                ? readString(data.reportedFingerprint, 128)
                : null,
        reportedLevel: readSeverity(data.reportedLevel),
    };
}

function parseForward(value: unknown): PortForwardState | null {
    const data = asRecord(value);
    if (!data) return null;
    const id = readString(data.id, 128);
    const hash = readString(data.hash, 128);
    if (!id || !hash) return null;
    return {
        id,
        hash,
        protocol: readString(data.protocol, 16),
        destinationPort: readString(data.destinationPort, 32),
        target: readString(data.target, 253),
        localPort: readString(data.localPort, 32),
        source: readString(data.source, 64),
        description: readString(data.description, 128),
        firstSeen: isFiniteNumber(data.firstSeen) ? data.firstSeen : 0,
        lastSeen: isFiniteNumber(data.lastSeen) ? data.lastSeen : 0,
    };
}

function parseDangling(value: unknown): DanglingRecordState | null {
    const data = asRecord(value);
    if (!data) return null;
    const name = readString(data.name, 253);
    const target = readString(data.target, 253);
    if (!name || !target) return null;
    return {
        name,
        target,
        zone: readString(data.zone, 253),
        nxdomainCount:
            typeof data.nxdomainCount === 'number' &&
            Number.isInteger(data.nxdomainCount) &&
            data.nxdomainCount >= 0
                ? Math.min(data.nxdomainCount, 100)
                : 0,
        confirmed: data.confirmed === true,
        firstSeen: isFiniteNumber(data.firstSeen) ? data.firstSeen : 0,
        lastSeen: isFiniteNumber(data.lastSeen) ? data.lastSeen : 0,
    };
}

function parseTransparencyCertificate(value: unknown): TransparencyCertificateState | null {
    const data = asRecord(value);
    if (!data) return null;
    const id = readString(data.id, 256);
    if (!id) return null;
    return {
        id,
        serial: readString(data.serial, 128),
        issuer: readString(data.issuer, 256),
        issuerOrganization: readString(data.issuerOrganization, 128),
        commonName: readString(data.commonName, 253),
        notBefore: isFiniteNumber(data.notBefore) ? data.notBefore : 0,
        notAfter: isFiniteNumber(data.notAfter) ? data.notAfter : 0,
        entryTimestamp: isFiniteNumber(data.entryTimestamp) ? data.entryTimestamp : 0,
        firstSeen: isFiniteNumber(data.firstSeen) ? data.firstSeen : 0,
    };
}

function parseTransparencyDomain(value: unknown): TransparencyDomainState | null {
    const data = asRecord(value);
    if (!data) return null;
    const certificates: TransparencyCertificateState[] = [];
    if (Array.isArray(data.certificates)) {
        for (const item of data.certificates) {
            const certificate = parseTransparencyCertificate(item);
            if (!certificate) continue;
            certificates.push(certificate);
            if (certificates.length >= MAX_DOMAIN_CERTIFICATES) break;
        }
    }
    return {
        baselineAt: isFiniteNumber(data.baselineAt) ? data.baselineAt : null,
        lastQueriedAt: isFiniteNumber(data.lastQueriedAt) ? data.lastQueriedAt : null,
        lastError: typeof data.lastError === 'string' ? readString(data.lastError, 64) : null,
        issuers: readStringArray(data.issuers, 200, 128),
        certificates,
    };
}

/**
 * Validates a persisted exposure state. Returns null for anything that is not
 * a version 1 state; the loader turns that into an error.
 */
export function restoreExposureState(raw: unknown): ExposureStateFile | null {
    const data = asRecord(raw);
    if (!data || data.version !== 1) return null;

    const empty = createEmptyExposureState();

    const devices: Record<string, ExposureDeviceState> = {};
    const storedDevices = asRecord(data.devices);
    if (storedDevices) {
        for (const [key, value] of Object.entries(storedDevices)) {
            const device = parseDevice(key, value);
            if (!device) continue;
            if (Object.keys(devices).length >= MAX_DEVICES) break;
            setOwn(devices, key, device);
        }
    }

    const certificates: ExposureCertificateState[] = [];
    if (Array.isArray(data.certificates)) {
        for (const item of data.certificates) {
            const certificate = parseCertificate(item);
            if (certificate) certificates.push(certificate);
            if (certificates.length >= MAX_CERTIFICATES) break;
        }
    }

    const forwardsData = asRecord(data.portForwards);
    const forwardEntries: PortForwardState[] = [];
    if (Array.isArray(forwardsData?.entries)) {
        for (const item of forwardsData.entries) {
            const entry = parseForward(item);
            if (entry) forwardEntries.push(entry);
            if (forwardEntries.length >= MAX_FORWARDS) break;
        }
    }

    const danglingData = asRecord(data.dangling);
    const danglingEntries: DanglingRecordState[] = [];
    if (Array.isArray(danglingData?.entries)) {
        for (const item of danglingData.entries) {
            const entry = parseDangling(item);
            if (entry) danglingEntries.push(entry);
            if (danglingEntries.length >= MAX_DANGLING) break;
        }
    }

    const transparencyData = asRecord(data.transparency);
    const domains: Record<string, TransparencyDomainState> = {};
    const storedDomains = asRecord(transparencyData?.domains);
    if (storedDomains) {
        for (const [domain, value] of Object.entries(storedDomains)) {
            const parsed = parseTransparencyDomain(value);
            if (!parsed) continue;
            if (Object.keys(domains).length >= MAX_DOMAINS) break;
            setOwn(domains, domain, parsed);
        }
    }

    const partsData = asRecord(data.parts);
    const parts = {} as Record<ExposurePart, ExposurePartStatus>;
    for (const part of EXPOSURE_PARTS) {
        parts[part] = readPartStatus(partsData?.[part]);
    }

    // An empty object is a valid (fresh) state; a wrong shape is corrupt.
    return {
        version: 1,
        devices,
        certificates,
        portForwards: {
            baselineAt: isFiniteNumber(forwardsData?.baselineAt)
                ? forwardsData.baselineAt
                : null,
            entries: forwardEntries,
        },
        dangling: { entries: danglingEntries },
        transparency: { domains },
        parts: parts ?? empty.parts,
    };
}

// ==================== file storage ====================

type LockMap = Map<string, Promise<void>>;

function getLocks(): LockMap {
    const scoped = globalThis as typeof globalThis & {
        __exposureStateLocks?: LockMap;
    };
    if (!scoped.__exposureStateLocks) scoped.__exposureStateLocks = new Map();
    return scoped.__exposureStateLocks;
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

/**
 * Reads the state. A missing file is empty, a corrupt file throws and is left
 * untouched, any other read error is rethrown.
 */
export async function loadExposureState(
    filePath: string = getExposureStatePath()
): Promise<ExposureStateFile> {
    let raw: string;
    try {
        raw = await fs.readFile(filePath, 'utf-8');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            return createEmptyExposureState();
        }
        throw error;
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        // Never log the parser error: it carries a snippet of the file.
        throw new ExposureStateError('exposure_state_corrupt');
    }

    const restored = restoreExposureState(parsed);
    if (!restored) throw new ExposureStateError('exposure_state_corrupt');
    return restored;
}

async function writeExposureState(
    filePath: string,
    state: ExposureStateFile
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

/** Read-modify-write under a global promise lock. null skips the write. */
export async function updateExposureState(
    fn: (state: ExposureStateFile) => ExposureStateFile | null | Promise<ExposureStateFile | null>,
    filePath: string = getExposureStatePath()
): Promise<ExposureStateFile | null> {
    return withLock(filePath, async () => {
        const current = await loadExposureState(filePath);
        const next = await fn(current);
        if (next === null) return null;
        await writeExposureState(filePath, next);
        return next;
    });
}
