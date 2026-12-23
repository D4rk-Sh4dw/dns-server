// Security monitor configuration (server only).
//
// Modelled on notification-config.ts: defaults, a pure merge that validates
// user input, and a 0600 temp+rename file in the persistent data volume. The
// merge is importable by `node --test`; the only runtime import is a Node
// builtin (`isIP`).

import fs from 'fs/promises';
import { existsSync } from 'fs';
import { isIP } from 'node:net';
import path from 'path';

import type { Detector, SecurityConfig, Severity } from './security-types';

export type SecurityErrorCode =
    | 'invalid_learning_days'
    | 'invalid_quiet_limit'
    | 'invalid_burst_threshold'
    | 'invalid_retention'
    | 'invalid_severity'
    | 'invalid_ip';

export type SecurityMergeResult = { config: SecurityConfig } | { error: SecurityErrorCode };

// Runtime copy of the detector names: importing the constant from
// security-types at runtime would break `node --test` type stripping.
const DETECTOR_NAMES = [
    'malware',
    'bypass',
    'tunneling',
    'anomaly',
    'newDomains',
    'opnsenseIds',
    'opnsenseFirewall',
] as const satisfies readonly Detector[];

const SEVERITIES: readonly Severity[] = ['low', 'medium', 'high'];

const DOCKER_CONFIG_PATH = '/app/data_mount/security-config.json';

const MAX_IGNORED_IPS = 100;

export function getSecurityConfigPath(): string {
    if (typeof window !== 'undefined') {
        throw new Error('Security config can only be accessed server-side');
    }
    if (existsSync('/app/data_mount')) {
        return DOCKER_CONFIG_PATH;
    }
    return path.resolve(process.cwd(), '..', 'data', 'security-config.json');
}

export function getDefaultSecurityConfig(): SecurityConfig {
    return {
        enabled: true,
        detectors: {
            malware: true,
            bypass: true,
            tunneling: true,
            anomaly: true,
            newDomains: true,
            opnsenseIds: true,
            opnsenseFirewall: true,
        },
        learningDays: 7,
        quietDeviceMaxDomains: 30,
        burstThreshold: 40,
        retentionDays: 30,
        notifyMinSeverity: 'medium',
        ignoredIps: [],
    };
}

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function cloneConfig(config: SecurityConfig): SecurityConfig {
    return {
        enabled: config.enabled,
        detectors: { ...config.detectors },
        learningDays: config.learningDays,
        quietDeviceMaxDomains: config.quietDeviceMaxDomains,
        burstThreshold: config.burstThreshold,
        retentionDays: config.retentionDays,
        notifyMinSeverity: config.notifyMinSeverity,
        ignoredIps: [...config.ignoredIps],
    };
}

function readInteger(value: unknown, fallback: number, min: number, max: number): number | null {
    if (value === undefined || value === null) return fallback;
    const parsed = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) return null;
    if (parsed < min || parsed > max) return null;
    return parsed;
}

function isSeverity(value: unknown): value is Severity {
    return typeof value === 'string' && (SEVERITIES as readonly string[]).includes(value);
}

function readIgnoredIps(value: unknown, fallback: string[]): string[] | null {
    if (value === undefined || value === null) return [...fallback];
    if (!Array.isArray(value)) return null;

    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of value) {
        if (typeof item !== 'string') return null;
        const trimmed = item.trim();
        if (!trimmed || isIP(trimmed) === 0) return null;
        if (seen.has(trimmed)) continue;
        seen.add(trimmed);
        result.push(trimmed);
    }

    if (result.length > MAX_IGNORED_IPS) return null;
    return result;
}

/**
 * Merges user input into the stored config and validates the result.
 * Pure: never touches the disk and never mutates its arguments.
 */
export function mergeSecurityConfig(stored: SecurityConfig, input: unknown): SecurityMergeResult {
    const base = cloneConfig(stored);
    const data = asRecord(input) ?? {};

    const enabled = typeof data.enabled === 'boolean' ? data.enabled : base.enabled;

    const inputDetectors = asRecord(data.detectors);
    const detectors = {} as Record<Detector, boolean>;
    for (const detector of DETECTOR_NAMES) {
        const value = inputDetectors?.[detector];
        detectors[detector] = typeof value === 'boolean' ? value : base.detectors[detector];
    }

    const learningDays = readInteger(data.learningDays, base.learningDays, 1, 30);
    if (learningDays === null) return { error: 'invalid_learning_days' };

    const quietDeviceMaxDomains = readInteger(
        data.quietDeviceMaxDomains,
        base.quietDeviceMaxDomains,
        5,
        200
    );
    if (quietDeviceMaxDomains === null) return { error: 'invalid_quiet_limit' };

    const burstThreshold = readInteger(
        data.burstThreshold,
        base.burstThreshold,
        10,
        500
    );
    if (burstThreshold === null) return { error: 'invalid_burst_threshold' };

    const retentionDays = readInteger(data.retentionDays, base.retentionDays, 1, 365);
    if (retentionDays === null) return { error: 'invalid_retention' };

    let notifyMinSeverity = base.notifyMinSeverity;
    if (data.notifyMinSeverity !== undefined && data.notifyMinSeverity !== null) {
        if (!isSeverity(data.notifyMinSeverity)) return { error: 'invalid_severity' };
        notifyMinSeverity = data.notifyMinSeverity;
    }

    const ignoredIps = readIgnoredIps(data.ignoredIps, base.ignoredIps);
    if (ignoredIps === null) return { error: 'invalid_ip' };

    return {
        config: {
            enabled,
            detectors,
            learningDays,
            quietDeviceMaxDomains,
            burstThreshold,
            retentionDays,
            notifyMinSeverity,
            ignoredIps,
        },
    };
}

export async function loadSecurityConfig(): Promise<SecurityConfig> {
    const defaults = getDefaultSecurityConfig();
    const configPath = getSecurityConfigPath();

    let raw: string;
    try {
        raw = await fs.readFile(configPath, 'utf-8');
    } catch (error) {
        // Only a missing file means "not configured yet". Any other read error
        // must surface instead of silently overwriting the stored config.
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            return defaults;
        }
        throw error;
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch (err) {
        console.error('[Security] Failed to parse config file:', err);
        return defaults;
    }

    const merged = mergeSecurityConfig(defaults, parsed);
    if ('error' in merged) {
        console.error('[Security] Stored config is invalid:', merged.error);
        return defaults;
    }
    return merged.config;
}

export async function saveSecurityConfig(config: SecurityConfig): Promise<void> {
    const configPath = getSecurityConfigPath();
    await fs.mkdir(path.dirname(configPath), { recursive: true });

    const tempPath = `${configPath}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
    await fs.writeFile(tempPath, JSON.stringify(config, null, 2), {
        encoding: 'utf-8',
        mode: 0o600,
    });
    await fs.chmod(tempPath, 0o600).catch(() => undefined);
    await fs.rename(tempPath, configPath);
    await fs.chmod(configPath, 0o600).catch(() => undefined);
}
