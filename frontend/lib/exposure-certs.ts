// Certificate observation: target validation and the one-finding-per-level rule.
//
// Pure: the TLS handshake and the DNS resolution are injected by the caller.

import { isIP } from 'node:net';

import type { Finding, Severity } from './security-types';
import type {
    ExposureCertificateState,
    ExposureCertificateTarget,
    ExposureDeviceState,
} from './exposure-types';
import { CERTIFICATE_SCAN_PORTS, DEVICE_KEY_NETWORK } from './exposure-types.ts';

const MAX_HOST_LENGTH = 253;
export const MAX_CERTIFICATE_TARGETS = 200;

const HOSTNAME_PATTERN =
    /^(?=.{1,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)(?:\.(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?))*$/;

const SEVERITY_RANK: Record<Severity, number> = { low: 0, medium: 1, high: 2 };

function clean(value: unknown, max: number): string {
    if (typeof value !== 'string') return '';
    return value
        .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max);
}

/** Host name or IP, never a scheme, path, user info or an empty string. */
export function isValidCertificateHost(value: unknown): boolean {
    if (typeof value !== 'string') return false;
    const host = value.trim();
    if (!host || host.length > MAX_HOST_LENGTH) return false;
    if (/[\u0000-\u0020\u007F-\u009F/\\?#@]/.test(host)) return false;
    if (isIP(host) !== 0) return true;
    return HOSTNAME_PATTERN.test(host);
}

export function isValidCertificatePort(value: unknown): value is number {
    return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 65535;
}

function ipv4ToBytes(address: string): number[] | null {
    const parts = address.split('.');
    if (parts.length !== 4) return null;
    const bytes: number[] = [];
    for (const part of parts) {
        if (!/^\d{1,3}$/.test(part)) return null;
        const value = Number(part);
        if (value > 255) return null;
        bytes.push(value);
    }
    return bytes;
}

function expandIpv6(value: string): number[] | null {
    let text = value.trim();
    if (text.startsWith('[') && text.endsWith(']')) text = text.slice(1, -1);
    const zone = text.indexOf('%');
    if (zone !== -1) text = text.slice(0, zone);
    if (!text.includes(':')) return null;

    const parseGroups = (part: string): number[] | null => {
        if (part === '') return [];
        const groups = part.split(':');
        const result: number[] = [];
        for (let index = 0; index < groups.length; index++) {
            const group = groups[index];
            if (!group) return null;
            if (index === groups.length - 1 && group.includes('.')) {
                const bytes = ipv4ToBytes(group);
                if (!bytes) return null;
                result.push((bytes[0] << 8) | bytes[1], (bytes[2] << 8) | bytes[3]);
                continue;
            }
            if (!/^[0-9a-f]{1,4}$/i.test(group)) return null;
            result.push(parseInt(group, 16));
        }
        return result;
    };

    const halves = text.split('::');
    if (halves.length > 2) return null;
    if (halves.length === 1) {
        const groups = parseGroups(text);
        return groups && groups.length === 8 ? groups : null;
    }
    const head = parseGroups(halves[0]);
    const tail = parseGroups(halves[1]);
    if (!head || !tail || head.length + tail.length > 7) return null;
    return [...head, ...new Array(8 - head.length - tail.length).fill(0), ...tail];
}

/**
 * Addresses a certificate request must never reach: loopback, link-local /
 * metadata (169.254.0.0/16, fe80::/10), unspecified and multicast. This is
 * checked again after DNS resolution.
 */
export function isRefusedCertificateAddress(value: unknown): boolean {
    if (typeof value !== 'string') return true;
    const address = value.trim();
    if (!address) return true;

    const v4 = ipv4ToBytes(address);
    if (v4) {
        const [a, b] = v4;
        if (a === 0) return true;
        if (a === 127) return true;
        if (a === 169 && b === 254) return true;
        if (a >= 224) return true;
        return false;
    }

    const v6 = expandIpv6(address);
    if (!v6) return true;
    if (v6.every(group => group === 0)) return true; // ::
    if (v6.slice(0, 7).every(group => group === 0) && v6[7] === 1) return true; // ::1
    if ((v6[0] & 0xffc0) === 0xfe80) return true; // fe80::/10
    if ((v6[0] & 0xff00) === 0xff00) return true; // ff00::/8

    const mapped = v6.slice(0, 5).every(group => group === 0) && v6[5] === 0xffff;
    if (mapped) {
        return isRefusedCertificateAddress(
            `${v6[6] >> 8}.${v6[6] & 0xff}.${v6[7] >> 8}.${v6[7] & 0xff}`
        );
    }

    return false;
}

/** State entry for a target whose first check failed: visible, but grey. */
export function failedCertificateState(params: {
    previous: ExposureCertificateState | null;
    host: string;
    port: number;
    code: string;
    now: number;
}): ExposureCertificateState {
    if (params.previous) {
        return { ...params.previous, lastRunAt: params.now, lastError: params.code };
    }
    return {
        id: certificateTargetId(params.host, params.port),
        host: params.host,
        port: params.port,
        subject: '',
        sans: [],
        issuer: '',
        validTo: 0,
        selfSigned: false,
        nameMatches: false,
        fingerprint: '',
        lastRunAt: params.now,
        lastError: params.code,
        reportedFingerprint: null,
        reportedLevel: null,
    };
}

/** True when a state entry only contains a failed first check. */
export function isCertificateUnchecked(certificate: ExposureCertificateState): boolean {
    return !certificate.fingerprint && !!certificate.lastError;
}

/** Expired = high, at most 7 days = medium, at most warnDays = low. */
export function certificateLevel(
    validTo: number,
    now: number,
    warnDays: number
): Severity | null {
    if (!Number.isFinite(validTo)) return null;
    const remainingMs = validTo - now;
    if (remainingMs <= 0) return 'high';
    const days = remainingMs / (24 * 60 * 60 * 1000);
    if (days <= 7) return 'medium';
    if (days <= Math.max(1, warnDays)) return 'low';
    return null;
}

export function certificateTargetId(host: string, port: number): string {
    return `${host}:${port}`;
}

export interface CertificateEvaluation {
    next: ExposureCertificateState;
    finding: Finding | null;
}

/**
 * Evaluates one observed certificate. A self-signed certificate is shown
 * neutrally and never produces a finding. Per fingerprint and level at most
 * one finding is created; the reported level is stored with the state.
 */
export function evaluateCertificate(params: {
    previous: ExposureCertificateState | null;
    observed: {
        host: string;
        port: number;
        subject: string;
        sans: string[];
        issuer: string;
        validTo: number;
        selfSigned: boolean;
        nameMatches: boolean;
        fingerprint: string;
    };
    now: number;
    warnDays: number;
}): CertificateEvaluation {
    const { previous, observed, now, warnDays } = params;
    const level = observed.selfSigned
        ? null
        : certificateLevel(observed.validTo, now, warnDays);

    const report =
        level !== null &&
        (!previous ||
            previous.reportedFingerprint !== observed.fingerprint ||
            previous.reportedLevel !== level);

    const next: ExposureCertificateState = {
        id: certificateTargetId(observed.host, observed.port),
        host: observed.host,
        port: observed.port,
        subject: clean(observed.subject, 256),
        sans: observed.sans.slice(0, 20).map(value => clean(value, 253)).filter(Boolean),
        issuer: clean(observed.issuer, 256),
        validTo: observed.validTo,
        selfSigned: observed.selfSigned,
        nameMatches: observed.nameMatches,
        fingerprint: clean(observed.fingerprint, 128),
        lastRunAt: now,
        lastError: null,
        reportedFingerprint: report
            ? clean(observed.fingerprint, 128)
            : previous?.reportedFingerprint ?? null,
        reportedLevel: report ? level : previous?.reportedLevel ?? null,
    };

    if (!report || level === null) return { next, finding: null };

    const daysLeft = Math.max(
        0,
        Math.floor((observed.validTo - now) / (24 * 60 * 60 * 1000))
    );

    return {
        next,
        finding: {
            type: 'certificateExpiring',
            severity: level,
            deviceKey: DEVICE_KEY_NETWORK,
            deviceName: observed.host,
            ip: '',
            subject: certificateTargetId(observed.host, observed.port),
            details: {
                daysLeft,
                issuer: clean(observed.issuer, 256),
                selfSigned: observed.selfSigned,
                nameMatches: observed.nameMatches,
            },
            timeMs: now,
            count: 1,
        },
    };
}

/** True when a previous and a new severity are the same or the new one is lower. */
export function isSeverityRise(previous: Severity | null, next: Severity): boolean {
    if (previous === null) return true;
    return SEVERITY_RANK[next] > SEVERITY_RANK[previous];
}

/** Devices whose last scan is current enough and whose address is still owned. */
export function devicesForCertificateScan(params: {
    devices: readonly ExposureDeviceState[];
    intervalHours: number;
    now: number;
    ownerOf: (address: string) => string | null;
}): ExposureDeviceState[] {
    const maxAge = Math.max(1, params.intervalHours) * 60 * 60 * 1000 * 2;
    return params.devices.filter(device => {
        if (device.lastResult !== 'ok') return false;
        if (device.lastScanAt === null) return false;
        if (params.now - device.lastScanAt > maxAge) return false;
        return params.ownerOf(device.address) === device.deviceKey;
    });
}

/**
 * Configured host:port targets plus open TLS ports of the scanned devices.
 * Only valid host names/IPs and ports are accepted.
 */
export function collectCertificateTargets(params: {
    configured: readonly ExposureCertificateTarget[];
    devices: readonly ExposureDeviceState[];
    includeFromPortScan: boolean;
}): ExposureCertificateTarget[] {
    const result: ExposureCertificateTarget[] = [];
    const seen = new Set<string>();

    const add = (host: string, port: number): void => {
        if (!isValidCertificateHost(host) || !isValidCertificatePort(port)) return;
        const id = certificateTargetId(host, port);
        if (seen.has(id) || result.length >= MAX_CERTIFICATE_TARGETS) return;
        seen.add(id);
        result.push({ host, port });
    };

    for (const target of params.configured) add(target.host, target.port);

    if (params.includeFromPortScan) {
        for (const device of params.devices) {
            if (!isValidCertificateHost(device.address)) continue;
            for (const entry of device.ports) {
                if (CERTIFICATE_SCAN_PORTS.includes(entry.port)) {
                    add(device.address, entry.port);
                }
            }
        }
    }

    return result;
}
