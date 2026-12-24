// Dry-run port-scan detection from the OPNsense firewall log.
//
// Pure logic only: no file access and no backend writes. This module never
// blocks anything; it only records which public IPv4 sources would have been
// blocked, so a scanner that only sends pure SYN packets to many closed
// ports stands out from ordinary traffic.

import { isIP } from 'node:net';

import { isPublicRemoteAddress, normalizeAddress } from './response-actions.ts';
import { parseIpv4Range } from './sensors-config.ts';

export const PORT_SCAN_MAX_PER_HOUR = 50;
export const PORT_SCAN_MAX_PER_DAY = 200;
export const PORT_SCAN_MAX_SOURCES = 5000;
export const PORT_SCAN_MAX_PORTS_PER_SOURCE = 200;
export const PORT_SCAN_MAX_ENTRIES = 500;
export const PORT_SCAN_MAX_EXCEPTIONS = 100;
export const PORT_SCAN_MAX_SAMPLE_PORTS = 20;
export const PORT_SCAN_GAP_MS = 5 * 60 * 1000;
export const PORT_SCAN_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

// ==================== config ====================

export interface PortScanConfig {
    enabled: boolean;
    minPorts: number;
    windowMinutes: number;
    exceptions: string[];
}

export type PortScanConfigErrorCode =
    | 'invalid_config'
    | 'invalid_enabled'
    | 'invalid_min_ports'
    | 'invalid_window'
    | 'invalid_exceptions'
    | 'unknown_field';

export type PortScanConfigMergeResult = { config: PortScanConfig } | { error: PortScanConfigErrorCode };

export function getDefaultPortScanConfig(): PortScanConfig {
    return { enabled: true, minPorts: 10, windowMinutes: 10, exceptions: [] };
}

const CONFIG_FIELDS = new Set(['enabled', 'minPorts', 'windowMinutes', 'exceptions']);

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function cloneConfig(config: PortScanConfig): PortScanConfig {
    return {
        enabled: config.enabled,
        minPorts: config.minPorts,
        windowMinutes: config.windowMinutes,
        exceptions: [...config.exceptions],
    };
}

function readInteger(value: unknown, fallback: number, min: number, max: number): number | null {
    if (value === undefined) return fallback;
    if (typeof value !== 'number' || !Number.isInteger(value)) return null;
    if (value < min || value > max) return null;
    return value;
}

export function mergePortScanConfig(
    stored: PortScanConfig,
    input: unknown
): PortScanConfigMergeResult {
    const base = cloneConfig(stored);
    const data = asRecord(input);
    if (!data) return { error: 'invalid_config' };

    for (const key of Object.keys(data)) {
        if (!CONFIG_FIELDS.has(key)) return { error: 'unknown_field' };
    }

    let enabled = base.enabled;
    if (data.enabled !== undefined) {
        if (typeof data.enabled !== 'boolean') return { error: 'invalid_enabled' };
        enabled = data.enabled;
    }

    const minPorts = readInteger(data.minPorts, base.minPorts, 5, 100);
    if (minPorts === null) return { error: 'invalid_min_ports' };

    const windowMinutes = readInteger(data.windowMinutes, base.windowMinutes, 1, 60);
    if (windowMinutes === null) return { error: 'invalid_window' };

    let exceptions = base.exceptions;
    if (data.exceptions !== undefined) {
        if (!Array.isArray(data.exceptions) || data.exceptions.length > PORT_SCAN_MAX_EXCEPTIONS) {
            return { error: 'invalid_exceptions' };
        }
        const result: string[] = [];
        for (const item of data.exceptions) {
            if (typeof item !== 'string') return { error: 'invalid_exceptions' };
            const trimmed = item.trim();
            if (!trimmed || parseIpv4Range(trimmed) === null) return { error: 'invalid_exceptions' };
            if (!result.includes(trimmed)) result.push(trimmed);
        }
        exceptions = result;
    }

    return { config: { enabled, minPorts, windowMinutes, exceptions } };
}

// ==================== row parsing ====================

export interface PortScanRow {
    ip: string;
    port: number;
}

function readDstPort(value: unknown): number | null {
    if (typeof value === 'number') {
        return Number.isInteger(value) && value >= 1 && value <= 65535 ? value : null;
    }
    if (typeof value !== 'string') return null;
    const text = value.trim();
    if (!/^\d{1,5}$/.test(text)) return null;
    const port = Number(text);
    return port >= 1 && port <= 65535 ? port : null;
}

export function parsePortScanRow(row: unknown): PortScanRow | null {
    const data = asRecord(row);
    if (!data) return null;

    const action = typeof data.action === 'string' ? data.action.trim().toLowerCase() : '';
    if (action !== 'block') return null;

    const dir = typeof data.dir === 'string' ? data.dir.trim().toLowerCase() : '';
    if (dir !== 'in') return null;

    const protoname = typeof data.protoname === 'string' ? data.protoname.trim().toLowerCase() : '';
    if (protoname !== 'tcp') return null;

    // Pure SYN only: anything else (replies, flags) is normal traffic.
    if (typeof data.tcpflags !== 'string') return null;
    if (data.tcpflags.trim().toUpperCase() !== 'S') return null;

    const ip = normalizeAddress(data.src);
    if (!ip || isIP(ip) !== 4) return null;
    if (!isPublicRemoteAddress(ip)) return null;

    const port = readDstPort(data.dstport);
    if (port === null) return null;

    return { ip, port };
}

// ==================== in-memory detection ====================

export interface PortScanMemory {
    sources: Map<string, Map<number, number>>;
    lastBatchAt: number | null;
}

export interface PortScanDetection {
    ip: string;
    ports: number[];
}

export function createPortScanMemory(): PortScanMemory {
    return { sources: new Map(), lastBatchAt: null };
}

export function updatePortScanMemory(params: {
    memory: PortScanMemory;
    rows: unknown[];
    now: number;
    minPorts: number;
    windowMinutes: number;
}): PortScanDetection[] {
    const { memory, rows, now, minPorts, windowMinutes } = params;
    const windowMs = Math.max(0, windowMinutes) * 60 * 1000;

    if (memory.lastBatchAt === null || now - memory.lastBatchAt > PORT_SCAN_GAP_MS) {
        // Unknown span: counting could merge unrelated days of activity.
        memory.sources.clear();
        memory.lastBatchAt = now;
        return [];
    }

    // Prune expired ports for every source once per batch, not per row.
    const cutoff = now - windowMs;
    for (const [ip, ports] of memory.sources) {
        for (const [port, seenAt] of ports) {
            if (seenAt <= cutoff) ports.delete(port);
        }
        if (ports.size === 0) memory.sources.delete(ip);
    }

    const touched = new Set<string>();
    for (const raw of rows) {
        const parsed = parsePortScanRow(raw);
        if (!parsed) continue;

        let ports = memory.sources.get(parsed.ip);
        if (!ports) {
            if (memory.sources.size >= PORT_SCAN_MAX_SOURCES) {
                // Insertion order: the first key is the least recently touched.
                const oldest = memory.sources.keys().next().value;
                if (oldest !== undefined) memory.sources.delete(oldest);
            }
            ports = new Map();
            memory.sources.set(parsed.ip, ports);
        } else {
            // Touch: move the source to the most-recent end, O(1).
            memory.sources.delete(parsed.ip);
            memory.sources.set(parsed.ip, ports);
        }

        if (ports.has(parsed.port)) {
            ports.delete(parsed.port);
        } else if (ports.size >= PORT_SCAN_MAX_PORTS_PER_SOURCE) {
            const oldestPort = ports.keys().next().value;
            if (oldestPort !== undefined) ports.delete(oldestPort);
        }
        ports.set(parsed.port, now);
        touched.add(parsed.ip);
    }

    memory.lastBatchAt = now;

    const detections: PortScanDetection[] = [];
    for (const ip of touched) {
        const ports = memory.sources.get(ip);
        if (!ports || ports.size < minPorts) continue;
        detections.push({ ip, ports: [...ports.keys()].sort((a, b) => a - b) });
    }
    return detections;
}

// ==================== decisions ====================

export type PortScanStatus = 'wouldBlock' | 'limit' | 'protected';
export type PortScanReason = 'exception' | 'ignored' | 'admin' | 'admins_unavailable';

export interface PortScanEntry {
    id: string;
    ip: string;
    status: PortScanStatus;
    reason: PortScanReason | null;
    ports: number[];
    portCount: number;
    firstSeen: number;
    lastSeen: number;
    decidedAt: number;
    until: number | null;
}

export interface PortScanDecisionContext {
    exceptions: string[];
    ignoredIps: string[];
    adminAddresses: string[] | null;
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

function isInExceptions(ip: string, exceptions: string[]): boolean {
    const value = ipv4ToNumber(ip);
    if (value === null) return false;
    for (const exception of exceptions) {
        const range = parseIpv4Range(exception);
        if (!range) continue;
        if ((value & range.mask) === range.base) return true;
    }
    return false;
}

function matchesNormalized(ip: string, candidates: string[]): boolean {
    const target = normalizeAddress(ip);
    if (!target) return false;
    return candidates.some(candidate => normalizeAddress(candidate) === target);
}

export function countPortScanDecisions(
    entries: readonly PortScanEntry[],
    now: number
): { hour: number; day: number } {
    let hour = 0;
    let day = 0;
    for (const entry of entries) {
        if (entry.status !== 'wouldBlock') continue;
        if (now - entry.decidedAt < HOUR_MS) hour++;
        if (now - entry.decidedAt < DAY_MS) day++;
    }
    return { hour, day };
}

function cloneEntry(entry: PortScanEntry): PortScanEntry {
    return { ...entry, ports: [...entry.ports] };
}

function trimPortScanEntries(entries: PortScanEntry[], now: number): PortScanEntry[] {
    const retained = entries.filter(entry => now - entry.lastSeen <= PORT_SCAN_RETENTION_MS);
    if (retained.length <= PORT_SCAN_MAX_ENTRIES) return retained;
    const result = [...retained];
    while (result.length > PORT_SCAN_MAX_ENTRIES) {
        let dropIndex = -1;
        let oldest = Number.POSITIVE_INFINITY;
        for (let index = 0; index < result.length; index++) {
            const entry = result[index];
            if (
                entry.status === 'wouldBlock' &&
                now - entry.decidedAt <= DAY_MS &&
                entry.decidedAt <= now
            ) {
                continue;
            }
            if (entry.lastSeen < oldest) {
                oldest = entry.lastSeen;
                dropIndex = index;
            }
        }
        if (dropIndex === -1) break;
        result.splice(dropIndex, 1);
    }
    return result;
}

export function decidePortScans(params: {
    entries: PortScanEntry[];
    detections: PortScanDetection[];
    now: number;
    context: PortScanDecisionContext;
    createId: () => string;
}): PortScanEntry[] {
    const { detections, now, context, createId } = params;
    const result: PortScanEntry[] = params.entries.map(cloneEntry);

    for (const detection of detections) {
        const ports = [...detection.ports].sort((a, b) => a - b).slice(0, PORT_SCAN_MAX_SAMPLE_PORTS);
        const portCount = detection.ports.length;
        const existingIndex = result.findIndex(entry => entry.ip === detection.ip);
        const existing = existingIndex === -1 ? undefined : result[existingIndex];

        // Protection first: a new exception overrides a running wouldBlock.
        let protectedReason: PortScanReason | null = null;
        if (isInExceptions(detection.ip, context.exceptions)) {
            protectedReason = 'exception';
        } else if (matchesNormalized(detection.ip, context.ignoredIps)) {
            protectedReason = 'ignored';
        } else if (context.adminAddresses === null) {
            protectedReason = 'admins_unavailable';
        } else if (matchesNormalized(detection.ip, context.adminAddresses)) {
            protectedReason = 'admin';
        }

        if (protectedReason !== null) {
            if (existing) {
                result[existingIndex] = {
                    ...existing,
                    status: 'protected',
                    reason: protectedReason,
                    ports,
                    portCount: Math.max(existing.portCount, portCount),
                    lastSeen: now,
                    decidedAt: now,
                    until: null,
                };
            } else {
                result.push({
                    id: createId(),
                    ip: detection.ip,
                    status: 'protected',
                    reason: protectedReason,
                    ports,
                    portCount,
                    firstSeen: now,
                    lastSeen: now,
                    decidedAt: now,
                    until: null,
                });
            }
            continue;
        }

        // Still-running wouldBlock: only refresh the observation.
        if (existing?.status === 'wouldBlock' && existing.until !== null && existing.until > now) {
            result[existingIndex] = {
                ...existing,
                ports,
                portCount: Math.max(existing.portCount, portCount),
                lastSeen: now,
            };
            continue;
        }

        // Limit check counts other wouldBlock decisions, including ones made
        // earlier in this same call.
        const others = existing ? result.filter(entry => entry !== existing) : result;
        const counts = countPortScanDecisions(others, now);
        const limited =
            counts.hour >= PORT_SCAN_MAX_PER_HOUR || counts.day >= PORT_SCAN_MAX_PER_DAY;

        const decided: PortScanEntry = existing
            ? {
                  ...existing,
                  status: limited ? 'limit' : 'wouldBlock',
                  reason: null,
                  ports,
                  portCount: Math.max(existing.portCount, portCount),
                  lastSeen: now,
                  decidedAt: now,
                  until: limited ? null : now + DAY_MS,
              }
            : {
                  id: createId(),
                  ip: detection.ip,
                  status: limited ? 'limit' : 'wouldBlock',
                  reason: null,
                  ports,
                  portCount,
                  firstSeen: now,
                  lastSeen: now,
                  decidedAt: now,
                  until: limited ? null : now + DAY_MS,
              };

        if (existing) result[existingIndex] = decided;
        else result.push(decided);
    }

    return trimPortScanEntries(result, now);
}
