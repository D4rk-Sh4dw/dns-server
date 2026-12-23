// Configuration of the exposure check ("Netzprüfung").
//
// The merge is pure and importable by `node --test` (the local runtime imports
// use explicit .ts specifiers). All features are off by default: the page only
// starts observing after the user enables a part.

import fs from 'fs/promises';
import { existsSync } from 'fs';
import { isIP } from 'node:net';
import path from 'path';

import type {
    ExposureCertificateTarget,
    ExposureConfig,
    PortScanIntervalHours,
} from './exposure-types';
import { getDefaultExposureConfig } from './exposure-types.ts';
import { registrableDomain } from './security-hosts.ts';

export { getDefaultExposureConfig } from './exposure-types.ts';

export type ExposureConfigErrorCode =
    | 'invalid_port_scan'
    | 'invalid_interval'
    | 'invalid_excluded_keys'
    | 'invalid_certificates'
    | 'invalid_targets'
    | 'invalid_warn_days'
    | 'invalid_domains';

export type ExposureConfigMergeResult =
    | { config: ExposureConfig }
    | { error: ExposureConfigErrorCode };

const MAX_EXCLUDED_KEYS = 500;
const MAX_CERTIFICATE_TARGETS = 50;
const MAX_TRANSPARENCY_DOMAINS = 10;
const MAX_KEY_LENGTH = 128;
const MAX_HOST_LENGTH = 253;

const INTERVALS: readonly PortScanIntervalHours[] = [6, 24, 168];

const HOSTNAME_PATTERN =
    /^(?=.{1,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)(?:\.(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?))*$/;

const DOCKER_CONFIG_PATH = '/app/config_mount/exposure-config.json';
export function getExposureConfigPath(): string {
    if (typeof window !== 'undefined') {
        throw new Error('Exposure config can only be accessed server-side');
    }
    if (existsSync('/app/config_mount')) return DOCKER_CONFIG_PATH;
    return path.resolve(process.cwd(), '..', 'config', 'exposure-config.json');
}

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function clean(value: unknown, max: number): string {
    if (typeof value !== 'string') return '';
    return value
        .replace(/[\u0000-\u001F\u007F-\u009F]/g, '')
        .trim()
        .slice(0, max);
}

/** Host name or IP address without scheme, port or path. */
export function isValidExposureHost(value: unknown): boolean {
    if (typeof value !== 'string') return false;
    const host = value.trim();
    if (!host || host.length > MAX_HOST_LENGTH) return false;
    if (isIP(host) !== 0) return true;
    if (/[\u0000-\u0020\u007F-\u009F/\\?#@:]/.test(host)) return false;
    return HOSTNAME_PATTERN.test(host);
}

/** True for a registrable public domain (eTLD+1) typed by the user. */
export function isPublicDomain(value: unknown): boolean {
    if (typeof value !== 'string') return false;
    const domain = value.trim().toLowerCase().replace(/\.$/, '');
    if (!domain || domain.length > MAX_HOST_LENGTH) return false;
    if (isIP(domain) !== 0) return false;
    const labels = domain.split('.');
    if (labels.length < 2) return false;
    if (labels.some(label => !label || !/^[a-z0-9-]+$/.test(label))) return false;
    return registrableDomain(domain) === domain;
}

function readInterval(value: unknown, fallback: PortScanIntervalHours): PortScanIntervalHours | null {
    if (value === undefined || value === null) return fallback;
    return (INTERVALS as readonly unknown[]).includes(value)
        ? (value as PortScanIntervalHours)
        : null;
}

function readExcludedKeys(value: unknown, fallback: string[]): string[] | null {
    if (value === undefined || value === null) return [...fallback];
    if (!Array.isArray(value) || value.length > MAX_EXCLUDED_KEYS) return null;

    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of value) {
        if (typeof item !== 'string') return null;
        const key = clean(item, MAX_KEY_LENGTH);
        if (!key || key.length > MAX_KEY_LENGTH) return null;
        if (seen.has(key)) continue;
        seen.add(key);
        result.push(key);
    }
    return result;
}

function readTargets(value: unknown, fallback: ExposureCertificateTarget[]): ExposureCertificateTarget[] | null {
    if (value === undefined || value === null) return fallback.map(target => ({ ...target }));
    if (!Array.isArray(value) || value.length > MAX_CERTIFICATE_TARGETS) return null;

    const seen = new Set<string>();
    const result: ExposureCertificateTarget[] = [];
    for (const item of value) {
        const data = asRecord(item);
        const host = data ? clean(data.host, MAX_HOST_LENGTH) : '';
        const port = data?.port;
        if (!isValidExposureHost(host)) return null;
        if (typeof port !== 'number' || !Number.isInteger(port) || port < 1 || port > 65535) {
            return null;
        }
        const id = `${host}:${port}`;
        if (seen.has(id)) continue;
        seen.add(id);
        result.push({ host, port });
    }
    return result;
}

function readWarnDays(value: unknown, fallback: number): number | null {
    if (value === undefined || value === null) return fallback;
    const parsed = typeof value === 'number' ? value : Number(value);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 90) return null;
    return parsed;
}

function readDomains(value: unknown, fallback: string[]): string[] | null {
    if (value === undefined || value === null) return [...fallback];
    if (!Array.isArray(value) || value.length > MAX_TRANSPARENCY_DOMAINS) return null;

    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of value) {
        const domain = clean(item, MAX_HOST_LENGTH).toLowerCase().replace(/\.$/, '');
        if (!isPublicDomain(domain)) return null;
        if (seen.has(domain)) continue;
        seen.add(domain);
        result.push(domain);
    }
    return result;
}

function readEnabled(value: unknown, fallback: boolean): boolean {
    return typeof value === 'boolean' ? value : fallback;
}

function cloneConfig(config: ExposureConfig): ExposureConfig {
    return {
        portScan: {
            enabled: config.portScan.enabled,
            intervalHours: config.portScan.intervalHours,
            excludedKeys: [...config.portScan.excludedKeys],
        },
        certificates: {
            enabled: config.certificates.enabled,
            targets: config.certificates.targets.map(target => ({ ...target })),
            warnDays: config.certificates.warnDays,
        },
        portForwards: { enabled: config.portForwards.enabled },
        danglingDns: { enabled: config.danglingDns.enabled },
        transparency: {
            enabled: config.transparency.enabled,
            domains: [...config.transparency.domains],
        },
    };
}

/** Merges user input into the stored config. Pure and never mutates. */
export function mergeExposureConfig(
    stored: ExposureConfig,
    input: unknown
): ExposureConfigMergeResult {
    const base = cloneConfig(stored);
    const data = asRecord(input);
    if (!data) return { config: base };

    const portScan = asRecord(data.portScan);
    if (data.portScan !== undefined && data.portScan !== null && !portScan) {
        return { error: 'invalid_port_scan' };
    }

    const intervalHours = readInterval(portScan?.intervalHours, base.portScan.intervalHours);
    if (intervalHours === null) return { error: 'invalid_interval' };

    const excludedKeys = readExcludedKeys(portScan?.excludedKeys, base.portScan.excludedKeys);
    if (excludedKeys === null) return { error: 'invalid_excluded_keys' };

    const certificates = asRecord(data.certificates);
    if (data.certificates !== undefined && data.certificates !== null && !certificates) {
        return { error: 'invalid_certificates' };
    }

    const targets = readTargets(certificates?.targets, base.certificates.targets);
    if (targets === null) return { error: 'invalid_targets' };

    const warnDays = readWarnDays(certificates?.warnDays, base.certificates.warnDays);
    if (warnDays === null) return { error: 'invalid_warn_days' };

    const transparency = asRecord(data.transparency);
    if (data.transparency !== undefined && data.transparency !== null && !transparency) {
        return { error: 'invalid_domains' };
    }

    const domains = readDomains(transparency?.domains, base.transparency.domains);
    if (domains === null) return { error: 'invalid_domains' };

    return {
        config: {
            portScan: {
                enabled: readEnabled(portScan?.enabled, base.portScan.enabled),
                intervalHours,
                excludedKeys,
            },
            certificates: {
                enabled: readEnabled(certificates?.enabled, base.certificates.enabled),
                targets,
                warnDays,
            },
            portForwards: {
                enabled: readEnabled(asRecord(data.portForwards)?.enabled, base.portForwards.enabled),
            },
            danglingDns: {
                enabled: readEnabled(asRecord(data.danglingDns)?.enabled, base.danglingDns.enabled),
            },
            transparency: {
                enabled: readEnabled(transparency?.enabled, base.transparency.enabled),
                domains,
            },
        },
    };
}

/** Missing file = defaults; a corrupt file also falls back and is not written. */
export async function loadExposureConfig(
    filePath: string = getExposureConfigPath()
): Promise<ExposureConfig> {
    const defaults = getDefaultExposureConfig();

    let raw: string;
    try {
        raw = await fs.readFile(filePath, 'utf-8');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return defaults;
        throw error;
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        console.error('[Exposure] Config file is not valid JSON, using defaults');
        return defaults;
    }

    const merged = mergeExposureConfig(defaults, parsed);
    if ('error' in merged) {
        console.error('[Exposure] Stored config is invalid, using defaults');
        return defaults;
    }
    return merged.config;
}

export async function saveExposureConfig(
    config: ExposureConfig,
    filePath: string = getExposureConfigPath()
): Promise<void> {
    await fs.mkdir(path.dirname(filePath), { recursive: true });

    const tempPath = `${filePath}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
    await fs.writeFile(tempPath, JSON.stringify(config, null, 2), {
        encoding: 'utf-8',
        mode: 0o600,
    });
    await fs.chmod(tempPath, 0o600).catch(() => undefined);
    await fs.rename(tempPath, filePath);
    await fs.chmod(filePath, 0o600).catch(() => undefined);
}
