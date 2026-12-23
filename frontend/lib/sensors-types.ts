// Data model of the "Fallen & Protokolle" (sensors) page.
//
// Types and constants only: no runtime imports, so `node --test` can load this
// module through type stripping. Every part observes and reports only; nothing
// in this module can block or change a device, backend or record.

import type { Severity } from './security-types';

export const SENSOR_PARTS = ['honeypot', 'syslog', 'uploads', 'report'] as const;
export type SensorPart = (typeof SENSOR_PARTS)[number];

/** Fixed honeypot services. The container port is never the real service port. */
export const HONEYPOT_SERVICES = ['ftp', 'ssh', 'telnet', 'smb', 'rdp', 'vnc'] as const;
export type HoneypotService = (typeof HONEYPOT_SERVICES)[number];

export interface HoneypotServiceDefinition {
    id: HoneypotService;
    /** Port inside the dashboard container. */
    containerPort: number;
    /** The port an attacker believes to reach. */
    targetPort: number;
    /** German label for the UI. */
    label: string;
}

export const HONEYPOT_SERVICE_DEFS: Readonly<Record<HoneypotService, HoneypotServiceDefinition>> = {
    ftp: { id: 'ftp', containerPort: 12021, targetPort: 21, label: 'FTP (Port 21)' },
    ssh: { id: 'ssh', containerPort: 12022, targetPort: 22, label: 'SSH (Port 22)' },
    telnet: { id: 'telnet', containerPort: 12023, targetPort: 23, label: 'Telnet (Port 23)' },
    smb: { id: 'smb', containerPort: 12445, targetPort: 445, label: 'Windows-Dateifreigabe (Port 445)' },
    rdp: { id: 'rdp', containerPort: 13389, targetPort: 3389, label: 'Remote-Desktop (Port 3389)' },
    vnc: { id: 'vnc', containerPort: 15900, targetPort: 5900, label: 'VNC (Port 5900)' },
};

export interface SensorsConfig {
    honeypot: {
        enabled: boolean;
        /** Subset of HONEYPOT_SERVICES. */
        services: HoneypotService[];
        /** Source addresses that are never reported, at most 50. */
        ignoredSources: string[];
    };
    syslog: {
        enabled: boolean;
        /** IPv4 addresses or CIDR networks; required and non-empty to enable. */
        allowedSources: string[];
    };
    uploads: { enabled: boolean };
    report: {
        enabled: boolean;
        /** 0 = Sunday … 6 = Saturday, in the process time zone. */
        weekday: number;
        /** 0-23, in the process time zone. */
        hour: number;
    };
}

export function getDefaultSensorsConfig(): SensorsConfig {
    return {
        honeypot: { enabled: false, services: [], ignoredSources: [] },
        syslog: { enabled: false, allowedSources: [] },
        uploads: { enabled: false },
        report: { enabled: false, weekday: 1, hour: 8 },
    };
}

export interface HoneypotServiceState {
    port: number;
    listening: boolean;
    /** Short machine-readable code, never a raw error text. */
    lastError: string | null;
    lastHitAt: number | null;
    hits: number;
}

export interface HoneypotSourceState {
    service: HoneypotService;
    source: string;
    count: number;
    firstSeen: number;
    lastSeen: number;
}

export interface HoneypotState {
    services: Record<HoneypotService, HoneypotServiceState>;
    /** One row per source and service; never contains received data. */
    sources: Record<string, HoneypotSourceState>;
}

export interface SyslogSenderState {
    lastSeen: number;
    messages: number;
    failedLogins: number;
}

export interface SyslogState {
    senders: Record<string, SyslogSenderState>;
    lastMessageAt: number | null;
    dropped: {
        disallowed: number;
        oversize: number;
        rateLimited: number;
    };
}

export interface UploadDayState {
    deviceKey: string;
    /** Completed UTC day, `YYYY-MM-DD`. */
    day: string;
    /** Octets the device sent through the firewall (direction "in"). */
    bytes: number;
}

export interface UploadsState {
    days: UploadDayState[];
    /** Newest completed UTC day that was processed (success or no_data). */
    lastProcessedDay: string | null;
}

export interface ReportState {
    /** ISO week key (`YYYY-Www`) that was enqueued successfully. */
    lastSentWeek: string | null;
    /** Week that was missed by more than 24 hours and deliberately skipped. */
    lastSkippedWeek: string | null;
    lastAttemptAt: number | null;
    lastError: string | null;
}

export interface SensorPartStatus {
    lastRunAt: number | null;
    lastSuccessAt: number | null;
    /** Short machine-readable code, never a raw backend response. */
    lastError: string | null;
}

export function createSensorPartStatus(): SensorPartStatus {
    return { lastRunAt: null, lastSuccessAt: null, lastError: null };
}

export interface SensorsStateFile {
    version: 1;
    honeypot: HoneypotState;
    syslog: SyslogState;
    uploads: UploadsState;
    report: ReportState;
    parts: Record<SensorPart, SensorPartStatus>;
}

export function createEmptySensorsState(): SensorsStateFile {
    const services = {} as Record<HoneypotService, HoneypotServiceState>;
    for (const service of HONEYPOT_SERVICES) {
        services[service] = {
            port: HONEYPOT_SERVICE_DEFS[service].containerPort,
            listening: false,
            lastError: null,
            lastHitAt: null,
            hits: 0,
        };
    }

    return {
        version: 1,
        honeypot: { services, sources: {} },
        syslog: {
            senders: {},
            lastMessageAt: null,
            dropped: { disallowed: 0, oversize: 0, rateLimited: 0 },
        },
        uploads: { days: [], lastProcessedDay: null },
        report: {
            lastSentWeek: null,
            lastSkippedWeek: null,
            lastAttemptAt: null,
            lastError: null,
        },
        parts: {
            honeypot: createSensorPartStatus(),
            syslog: createSensorPartStatus(),
            uploads: createSensorPartStatus(),
            report: createSensorPartStatus(),
        },
    };
}

/**
 * A part may only run while the security monitor is enabled; without it the
 * findings would be dropped after the observation had already been stored.
 */
export function sensorRunDecision(
    monitorEnabled: boolean,
    partEnabled: boolean
): 'run' | 'skipped' | 'monitor_disabled' {
    if (!monitorEnabled) return 'monitor_disabled';
    return partEnabled ? 'run' : 'skipped';
}

/** Severity of a honeypot hit: every contact is worth a look. */
export const HONEYPOT_SEVERITY: Severity = 'high';

export const UPLOAD_GIB = 1024 * 1024 * 1024;
export const UPLOAD_FACTOR = 5;
export const UPLOAD_MIN_DAYS = 7;
export const UPLOAD_WINDOW_DAYS = 21;
export const UPLOAD_RETENTION_DAYS = 35;
