// Data model of the "Netzprüfung" (exposure check) page.
//
// Types and constants only: no runtime imports, so `node --test` can load this
// module through type stripping. The exposure check only observes and reports;
// nothing in this module can block or change any device, backend or record.

import type { Severity } from './security-types';

export const EXPOSURE_PARTS = [
    'portScan',
    'certificates',
    'portForwards',
    'danglingDns',
    'transparency',
] as const;
export type ExposurePart = (typeof EXPOSURE_PARTS)[number];

/** Findings without a device use this key. It is never a real inventory key. */
export const DEVICE_KEY_NETWORK = 'network';

export type PortScanIntervalHours = 6 | 24 | 168;

export interface ExposureCertificateTarget {
    host: string;
    port: number;
}

export interface ExposureConfig {
    portScan: {
        enabled: boolean;
        /** 6, 24 or 168 hours. */
        intervalHours: PortScanIntervalHours;
        /** Device keys that are skipped completely. */
        excludedKeys: string[];
    };
    certificates: {
        enabled: boolean;
        /** At most 50 host:port targets. */
        targets: ExposureCertificateTarget[];
        /** Days before expiry that produce a low finding (1-90). */
        warnDays: number;
    };
    portForwards: { enabled: boolean };
    danglingDns: { enabled: boolean };
    transparency: {
        enabled: boolean;
        /** Registrable public domains typed by the user, at most 10. */
        domains: string[];
    };
}

export function getDefaultExposureConfig(): ExposureConfig {
    return {
        portScan: { enabled: false, intervalHours: 24, excludedKeys: [] },
        certificates: { enabled: false, targets: [], warnDays: 21 },
        portForwards: { enabled: false },
        danglingDns: { enabled: false },
        transparency: { enabled: false, domains: [] },
    };
}

/** One port of the fixed probe list plus the translation key of its label. */
export interface ExposurePortDefinition {
    port: number;
    key: string;
}

/**
 * Fixed list of ports that is probed on the user's own devices.
 *
 * Printing port 9100 is deliberately kept: the probe only opens a TCP
 * connection and sends NOTHING, so no print job can ever be triggered. This
 * rule is covered by a test and must not be changed.
 */
export const EXPOSURE_PORTS: readonly ExposurePortDefinition[] = [
    { port: 21, key: 'exposure.port.21' },
    { port: 22, key: 'exposure.port.22' },
    { port: 23, key: 'exposure.port.23' },
    { port: 25, key: 'exposure.port.25' },
    { port: 53, key: 'exposure.port.53' },
    { port: 80, key: 'exposure.port.80' },
    { port: 81, key: 'exposure.port.81' },
    { port: 110, key: 'exposure.port.110' },
    { port: 111, key: 'exposure.port.111' },
    { port: 135, key: 'exposure.port.135' },
    { port: 139, key: 'exposure.port.139' },
    { port: 143, key: 'exposure.port.143' },
    { port: 389, key: 'exposure.port.389' },
    { port: 443, key: 'exposure.port.443' },
    { port: 445, key: 'exposure.port.445' },
    { port: 515, key: 'exposure.port.515' },
    { port: 548, key: 'exposure.port.548' },
    { port: 554, key: 'exposure.port.554' },
    { port: 587, key: 'exposure.port.587' },
    { port: 631, key: 'exposure.port.631' },
    { port: 993, key: 'exposure.port.993' },
    { port: 995, key: 'exposure.port.995' },
    { port: 1433, key: 'exposure.port.1433' },
    { port: 1521, key: 'exposure.port.1521' },
    { port: 1723, key: 'exposure.port.1723' },
    { port: 1883, key: 'exposure.port.1883' },
    { port: 2049, key: 'exposure.port.2049' },
    { port: 2375, key: 'exposure.port.2375' },
    { port: 2376, key: 'exposure.port.2376' },
    { port: 3000, key: 'exposure.port.3000' },
    { port: 3306, key: 'exposure.port.3306' },
    { port: 3389, key: 'exposure.port.3389' },
    { port: 5000, key: 'exposure.port.5000' },
    { port: 5432, key: 'exposure.port.5432' },
    { port: 5555, key: 'exposure.port.5555' },
    { port: 5900, key: 'exposure.port.5900' },
    { port: 5985, key: 'exposure.port.5985' },
    { port: 6379, key: 'exposure.port.6379' },
    { port: 8000, key: 'exposure.port.8000' },
    { port: 8006, key: 'exposure.port.8006' },
    { port: 8080, key: 'exposure.port.8080' },
    { port: 8123, key: 'exposure.port.8123' },
    { port: 8443, key: 'exposure.port.8443' },
    { port: 8883, key: 'exposure.port.8883' },
    { port: 9000, key: 'exposure.port.9000' },
    { port: 9090, key: 'exposure.port.9090' },
    { port: 9100, key: 'exposure.port.9100' },
    { port: 9200, key: 'exposure.port.9200' },
    { port: 10000, key: 'exposure.port.10000' },
    { port: 11211, key: 'exposure.port.11211' },
    { port: 27017, key: 'exposure.port.27017' },
    { port: 32400, key: 'exposure.port.32400' },
];

/** Ports whose presence deserves the higher "high" severity. */
const HIGH_PORTS: ReadonlySet<number> = new Set([23, 2375, 5555]);

/** Ports that are "medium" when they open unexpectedly. */
const MEDIUM_PORTS: ReadonlySet<number> = new Set([
    21, 135, 139, 445, 1433, 1521, 3306, 3389, 5432, 5900, 5985, 6379, 9200,
    11211, 27017, 2049, 1723,
]);

export function portSeverity(port: number): Severity {
    if (HIGH_PORTS.has(port)) return 'high';
    if (MEDIUM_PORTS.has(port)) return 'medium';
    return 'low';
}

/** Severity of a forwarded local port; anything unknown is medium. */
export function forwardSeverity(localPort: number): Severity {
    if (HIGH_PORTS.has(localPort)) return 'high';
    if (MEDIUM_PORTS.has(localPort)) return 'high';
    return 'medium';
}

/** Ports that are also tried for a TLS certificate when the port scan is on. */
export const CERTIFICATE_SCAN_PORTS: readonly number[] = [
    443, 8443, 8006, 9090, 993, 995, 8883,
];

export type PortProbeResult = 'open' | 'closed' | 'unknown';
export type DeviceScanResult = 'ok' | 'unreachable';

export interface ExposurePortState {
    port: number;
    firstSeen: number;
    lastSeen: number;
    /**
     * Consecutive reachable scans in which the port was not open. A stored port
     * is removed only after two such scans.
     */
    misses: number;
}

export interface ExposureDeviceState {
    deviceKey: string;
    deviceName: string;
    /** Address that was probed in the last successful run. */
    address: string;
    /** null until the first successful scan; that scan is the baseline. */
    baselineAt: number | null;
    lastScanAt: number | null;
    lastResult: DeviceScanResult | null;
    ports: ExposurePortState[];
}

export interface ExposureCertificateState {
    /** Stable id: `host:port`. */
    id: string;
    host: string;
    port: number;
    subject: string;
    sans: string[];
    issuer: string;
    /** End of validity in milliseconds. */
    validTo: number;
    selfSigned: boolean;
    nameMatches: boolean;
    fingerprint: string;
    lastRunAt: number;
    lastError: string | null;
    /** Fingerprint whose level was reported last. */
    reportedFingerprint: string | null;
    reportedLevel: Severity | null;
}

export interface PortForwardState {
    id: string;
    hash: string;
    protocol: string;
    destinationPort: string;
    target: string;
    localPort: string;
    source: string;
    description: string;
    firstSeen: number;
    lastSeen: number;
}

export interface DanglingRecordState {
    /** Record name whose target does not resolve. */
    name: string;
    target: string;
    zone: string;
    /** Consecutive runs with a definite NXDOMAIN. */
    nxdomainCount: number;
    confirmed: boolean;
    firstSeen: number;
    lastSeen: number;
}

export interface TransparencyCertificateState {
    /** `serial_number\u0000issuer_name`. */
    id: string;
    serial: string;
    issuer: string;
    issuerOrganization: string;
    commonName: string;
    /** Milliseconds; 0 when the field is missing or invalid. */
    notBefore: number;
    notAfter: number;
    entryTimestamp: number;
    firstSeen: number;
}

export interface TransparencyDomainState {
    /** null until the first successful query; that response is the baseline. */
    baselineAt: number | null;
    lastQueriedAt: number | null;
    lastError: string | null;
    /** Issuer organisations already known for this domain. */
    issuers: string[];
    certificates: TransparencyCertificateState[];
}

export interface ExposurePartStatus {
    lastRunAt: number | null;
    lastSuccessAt: number | null;
    /** Short machine-readable code, never a raw backend response. */
    lastError: string | null;
}

export function createPartStatus(): ExposurePartStatus {
    return { lastRunAt: null, lastSuccessAt: null, lastError: null };
}

export interface ExposureStateFile {
    version: 1;
    devices: Record<string, ExposureDeviceState>;
    certificates: ExposureCertificateState[];
    portForwards: {
        baselineAt: number | null;
        entries: PortForwardState[];
    };
    dangling: {
        entries: DanglingRecordState[];
    };
    transparency: {
        domains: Record<string, TransparencyDomainState>;
    };
    parts: Record<ExposurePart, ExposurePartStatus>;
}

export function createEmptyExposureState(): ExposureStateFile {
    return {
        version: 1,
        devices: {},
        certificates: [],
        portForwards: { baselineAt: null, entries: [] },
        dangling: { entries: [] },
        transparency: { domains: {} },
        parts: {
            portScan: createPartStatus(),
            certificates: createPartStatus(),
            portForwards: createPartStatus(),
            danglingDns: createPartStatus(),
            transparency: createPartStatus(),
        },
    };
}

/**
 * A part may only run while the security monitor is enabled; otherwise the
 * findings would be dropped after the observation had already been stored.
 */
export function exposureRunDecision(
    monitorEnabled: boolean,
    partEnabled: boolean
): 'run' | 'skipped' | 'monitor_disabled' {
    if (!monitorEnabled) return 'monitor_disabled';
    return partEnabled ? 'run' : 'skipped';
}
