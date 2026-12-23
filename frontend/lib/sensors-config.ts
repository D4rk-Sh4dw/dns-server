// Configuration of the "Fallen & Protokolle" (sensors) page.
//
// The merge is pure and importable by `node --test` (the local runtime imports
// use explicit .ts specifiers). All parts are off by default: the page only
// starts observing after the user enables a part.

import fs from 'fs/promises';
import { existsSync } from 'fs';
import { isIP } from 'node:net';
import path from 'path';

import type { HoneypotService, SensorsConfig } from './sensors-types';
import { HONEYPOT_SERVICES, getDefaultSensorsConfig } from './sensors-types.ts';

export { getDefaultSensorsConfig } from './sensors-types.ts';

export type SensorsConfigErrorCode =
    | 'invalid_honeypot'
    | 'invalid_services'
    | 'invalid_ignored_sources'
    | 'invalid_syslog'
    | 'invalid_allowed_sources'
    | 'invalid_report'
    | 'invalid_weekday'
    | 'invalid_hour';

export type SensorsConfigMergeResult = { config: SensorsConfig } | { error: SensorsConfigErrorCode };

const MAX_IGNORED_SOURCES = 50;
const MAX_ALLOWED_SOURCES = 50;
const MAX_SOURCE_LENGTH = 64;

const DOCKER_CONFIG_PATH = '/app/config_mount/sensors-config.json';

export function getSensorsConfigPath(): string {
    if (typeof window !== 'undefined') {
        throw new Error('Sensors config can only be accessed server-side');
    }
    if (existsSync('/app/config_mount')) return DOCKER_CONFIG_PATH;
    return path.resolve(process.cwd(), '..', 'config', 'sensors-config.json');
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

export interface Ipv4Range {
    base: number;
    mask: number;
}

function ipv4ToNumber(address: string): number | null {
    const parts = address.split('.');
    if (parts.length !== 4) return null;
    let value = 0;
    for (const part of parts) {
        if (!/^\d{1,3}$/.test(part)) return null;
        const octet = Number(part);
        if (octet > 255) return null;
        value = value * 256 + octet;
    }
    return value >>> 0;
}

/**
 * Parses one IPv4 address or CIDR network. Only `a.b.c.d` and `a.b.c.d/n` are
 * accepted; a prefix below 8 is rejected as "the whole internet".
 */
export function parseIpv4Range(value: unknown): Ipv4Range | null {
    if (typeof value !== 'string') return null;
    const text = value.trim();
    if (!text || text.length > MAX_SOURCE_LENGTH) return null;

    const slash = text.indexOf('/');
    const address = slash === -1 ? text : text.slice(0, slash);
    const prefixText = slash === -1 ? '32' : text.slice(slash + 1);
    if (isIP(address) !== 4) return null;
    if (!/^\d{1,2}$/.test(prefixText)) return null;

    const prefix = Number(prefixText);
    if (prefix < 8 || prefix > 32) return null;
    const base = ipv4ToNumber(address);
    if (base === null) return null;
    if (base === 0 && prefix === 8) {
        // 0.0.0.0/8 and all wider forms are the whole internet.
        return null;
    }
    const mask = prefix === 32 ? 0xffffffff : (0xffffffff << (32 - prefix)) >>> 0;
    return { base: base & mask, mask };
}

export function isValidAllowedSource(value: unknown): boolean {
    return parseIpv4Range(value) !== null;
}

function readBoolean(value: unknown, fallback: boolean): boolean {
    return typeof value === 'boolean' ? value : fallback;
}

function readServices(value: unknown, fallback: HoneypotService[]): HoneypotService[] | null {
    if (value === undefined || value === null) return [...fallback];
    if (!Array.isArray(value)) return null;

    const result: HoneypotService[] = [];
    for (const item of value) {
        if (typeof item !== 'string') return null;
        if (!(HONEYPOT_SERVICES as readonly string[]).includes(item)) return null;
        const service = item as HoneypotService;
        if (!result.includes(service)) result.push(service);
    }
    return result;
}

function readIgnoredSources(value: unknown, fallback: string[]): string[] | null {
    if (value === undefined || value === null) return [...fallback];
    if (!Array.isArray(value) || value.length > MAX_IGNORED_SOURCES) return null;

    const result: string[] = [];
    for (const item of value) {
        const address = clean(item, MAX_SOURCE_LENGTH);
        if (!address || isIP(address) === 0) return null;
        if (result.includes(address)) continue;
        result.push(address);
        if (result.length > MAX_IGNORED_SOURCES) return null;
    }
    return result;
}

function readAllowedSources(value: unknown, fallback: string[]): string[] | null {
    if (value === undefined || value === null) return [...fallback];
    if (!Array.isArray(value) || value.length > MAX_ALLOWED_SOURCES) return null;

    const result: string[] = [];
    for (const item of value) {
        const source = clean(item, MAX_SOURCE_LENGTH);
        if (!isValidAllowedSource(source)) return null;
        if (result.includes(source)) continue;
        result.push(source);
        if (result.length > MAX_ALLOWED_SOURCES) return null;
    }
    return result;
}

function readWeekday(value: unknown, fallback: number): number | null {
    if (value === undefined || value === null) return fallback;
    const parsed = typeof value === 'number' ? value : Number(value);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 6) return null;
    return parsed;
}

function readHour(value: unknown, fallback: number): number | null {
    if (value === undefined || value === null) return fallback;
    const parsed = typeof value === 'number' ? value : Number(value);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 23) return null;
    return parsed;
}

function cloneConfig(config: SensorsConfig): SensorsConfig {
    return {
        honeypot: {
            enabled: config.honeypot.enabled,
            services: [...config.honeypot.services],
            ignoredSources: [...config.honeypot.ignoredSources],
        },
        syslog: {
            enabled: config.syslog.enabled,
            allowedSources: [...config.syslog.allowedSources],
        },
        uploads: { enabled: config.uploads.enabled },
        report: {
            enabled: config.report.enabled,
            weekday: config.report.weekday,
            hour: config.report.hour,
        },
    };
}

/** Merges user input into the stored config. Pure and never mutates. */
export function mergeSensorsConfig(
    stored: SensorsConfig,
    input: unknown
): SensorsConfigMergeResult {
    const base = cloneConfig(stored);
    const data = asRecord(input);
    if (!data) return { config: base };

    const honeypot = asRecord(data.honeypot);
    if (data.honeypot !== undefined && data.honeypot !== null && !honeypot) {
        return { error: 'invalid_honeypot' };
    }

    const services = readServices(honeypot?.services, base.honeypot.services);
    if (services === null) return { error: 'invalid_services' };

    const ignoredSources = readIgnoredSources(honeypot?.ignoredSources, base.honeypot.ignoredSources);
    if (ignoredSources === null) return { error: 'invalid_ignored_sources' };

    const syslog = asRecord(data.syslog);
    if (data.syslog !== undefined && data.syslog !== null && !syslog) {
        return { error: 'invalid_syslog' };
    }

    const allowedSources = readAllowedSources(syslog?.allowedSources, base.syslog.allowedSources);
    if (allowedSources === null) return { error: 'invalid_allowed_sources' };

    const syslogEnabled = readBoolean(syslog?.enabled, base.syslog.enabled);
    // Without an allowlist the receiver would accept forged datagrams from
    // anywhere; enabling it needs at least one network.
    if (syslogEnabled && allowedSources.length === 0) return { error: 'invalid_allowed_sources' };

    const report = asRecord(data.report);
    if (data.report !== undefined && data.report !== null && !report) {
        return { error: 'invalid_report' };
    }

    const weekday = readWeekday(report?.weekday, base.report.weekday);
    if (weekday === null) return { error: 'invalid_weekday' };

    const hour = readHour(report?.hour, base.report.hour);
    if (hour === null) return { error: 'invalid_hour' };

    const reportEnabled = readBoolean(report?.enabled, base.report.enabled);

    const config: SensorsConfig = {
        honeypot: {
            enabled: readBoolean(honeypot?.enabled, base.honeypot.enabled),
            services,
            ignoredSources,
        },
        syslog: {
            enabled: syslogEnabled,
            allowedSources,
        },
        uploads: {
            enabled: readBoolean(asRecord(data.uploads)?.enabled, base.uploads.enabled),
        },
        report: {
            enabled: reportEnabled,
            weekday,
            hour,
        },
    };

    return { config };
}

/** Missing file = defaults; a corrupt file also falls back and is not written. */
export async function loadSensorsConfig(
    filePath: string = getSensorsConfigPath()
): Promise<SensorsConfig> {
    const defaults = getDefaultSensorsConfig();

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
        console.error('[Sensors] Config file is not valid JSON, using defaults');
        return defaults;
    }

    const merged = mergeSensorsConfig(defaults, parsed);
    if ('error' in merged) {
        console.error('[Sensors] Stored config is invalid, using defaults');
        return defaults;
    }
    return merged.config;
}

export async function saveSensorsConfig(
    config: SensorsConfig,
    filePath: string = getSensorsConfigPath()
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
