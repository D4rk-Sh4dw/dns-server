// Pure decision logic for the port check of the user's own devices.
//
// No I/O: the TCP probe, the clock, the inventory lookup and the device owner
// are injected. This module never sends a payload and never changes a device;
// it only turns probe results into observations and findings.

import { isIP } from 'node:net';

import type { DeviceInventoryFile, DeviceRecord } from './device-types';
import type { Finding } from './security-types';
import type {
    DeviceScanResult,
    ExposureDeviceState,
    ExposurePortState,
    PortProbeResult,
} from './exposure-types';
import { portSeverity } from './exposure-types.ts';
import { isPrivateAddress } from './opnsense-security.ts';

export const ADDRESS_WINDOW_MS = 24 * 60 * 60 * 1000;
export const MAX_DEVICES_PER_RUN = 256;

export interface ScanTarget {
    deviceKey: string;
    deviceName: string;
    address: string;
}

export type AddressOwnerLookup = (address: string, now: number) => DeviceRecord | null;

function ipv4ToNumber(address: string): number | null {
    const parts = address.split('.');
    if (parts.length !== 4) return null;
    let result = 0;
    for (const part of parts) {
        if (!/^\d{1,3}$/.test(part)) return null;
        const octet = Number(part);
        if (octet > 255) return null;
        result = result * 256 + octet;
    }
    return result >>> 0;
}

function inIpv4Network(address: string, base: string, bits: number): boolean {
    const value = ipv4ToNumber(address);
    const baseValue = ipv4ToNumber(base);
    if (value === null || baseValue === null) return false;
    const mask = bits >= 32 ? 0xffffffff : (0xffffffff << (32 - bits)) >>> 0;
    return (value & mask) === (baseValue & mask);
}

/**
 * True for an address that may be probed: a private IPv4 address that is
 * neither loopback, link-local, unspecified nor multicast.
 */
export function isProbeableIpv4(value: unknown): boolean {
    if (typeof value !== 'string') return false;
    const address = value.trim();
    if (isIP(address) !== 4) return false;
    if (!isPrivateAddress(address)) return false;

    if (inIpv4Network(address, '127.0.0.0', 8)) return false;
    if (inIpv4Network(address, '169.254.0.0', 16)) return false;
    if (inIpv4Network(address, '0.0.0.0', 8)) return false;
    if (inIpv4Network(address, '224.0.0.0', 4)) return false;
    if (inIpv4Network(address, '240.0.0.0', 4)) return false;
    if (inIpv4Network(address, '255.255.255.255', 32)) return false;

    return true;
}

function deviceName(record: DeviceRecord): string {
    return record.customName || record.observedName || record.key;
}

/**
 * Targets come exclusively from the inventory: one address per device that the
 * device owns right now (seen within 24 h), is private IPv4 and is not one of
 * the container's own interface addresses. Excluded device keys are skipped.
 */
export function collectDeviceTargets(params: {
    inventory: DeviceInventoryFile;
    now: number;
    excludedKeys?: readonly string[];
    ownAddresses?: readonly string[];
    ownerOf: AddressOwnerLookup;
}): ScanTarget[] {
    const { inventory, now, ownerOf } = params;
    const excluded = new Set(params.excludedKeys ?? []);
    const own = new Set(params.ownAddresses ?? []);

    const targets: ScanTarget[] = [];
    const usedAddresses = new Set<string>();

    const records = Object.values(inventory.devices).sort((a, b) => a.key.localeCompare(b.key));
    for (const record of records) {
        if (excluded.has(record.key)) continue;

        const candidates = [...record.ips]
            .filter(entry => now - entry.lastSeen <= ADDRESS_WINDOW_MS)
            .sort((a, b) => b.lastSeen - a.lastSeen || a.address.localeCompare(b.address));

        for (const entry of candidates) {
            if (!isProbeableIpv4(entry.address)) continue;
            if (own.has(entry.address)) continue;
            if (usedAddresses.has(entry.address)) continue;
            // A changed owner means the address belongs to another device now.
            if (ownerOf(entry.address, now)?.key !== record.key) continue;

            usedAddresses.add(entry.address);
            targets.push({
                deviceKey: record.key,
                deviceName: deviceName(record),
                address: entry.address,
            });
            break;
        }
    }

    return targets.slice(0, MAX_DEVICES_PER_RUN);
}

/** Ports that are open in this scan but are not part of the stored state. */
export function newOpenPorts(
    previous: ExposureDeviceState | null,
    scan: ReadonlyMap<number, PortProbeResult>
): number[] {
    if (!previous || previous.baselineAt === null) return [];
    const known = new Set(previous.ports.map(entry => entry.port));
    const result: number[] = [];
    for (const [port, value] of scan) {
        if (value === 'open' && !known.has(port)) result.push(port);
    }
    result.sort((a, b) => a - b);
    return result;
}

export interface PortScanEvaluation {
    /** null when the address changed owner and there was no earlier state. */
    next: ExposureDeviceState | null;
    findings: Finding[];
}

/**
 * Evaluates one device. `confirmedOpen` contains the ports that answered open
 * a second time five seconds later; only those become a finding.
 */
export function evaluatePortScan(params: {
    previous: ExposureDeviceState | null;
    deviceKey: string;
    deviceName: string;
    address: string;
    scan: ReadonlyMap<number, PortProbeResult>;
    confirmedOpen?: ReadonlySet<number>;
    now: number;
    /** False when the address changed owner between probing and storing. */
    ownerStillMatches: boolean;
}): PortScanEvaluation {
    const { deviceKey, deviceName, address, scan, now, ownerStillMatches } = params;
    const previous: ExposureDeviceState = params.previous ?? {
        deviceKey,
        deviceName,
        address,
        baselineAt: null,
        lastScanAt: null,
        lastResult: null,
        ports: [],
    };

    if (!ownerStillMatches) {
        return { next: params.previous ? previous : null, findings: [] };
    }

    const reachable = [...scan.values()].some(value => value !== 'unknown');
    const lastResult: DeviceScanResult = reachable ? 'ok' : 'unreachable';
    const base = { ...previous, deviceKey, deviceName, address, lastScanAt: now, lastResult };

    if (!reachable) {
        // An unreachable device keeps its stored ports untouched.
        return { next: { ...base, ports: previous.ports.map(entry => ({ ...entry })) }, findings: [] };
    }

    const openPorts = [...scan.entries()]
        .filter(([, value]) => value === 'open')
        .map(([port]) => port)
        .sort((a, b) => a - b);

    if (previous.baselineAt === null) {
        // The first successful scan is the baseline and never an incident.
        const ports: ExposurePortState[] = openPorts.map(port => ({
            port,
            firstSeen: now,
            lastSeen: now,
            misses: 0,
        }));
        return {
            next: { ...base, baselineAt: now, ports },
            findings: [],
        };
    }

    const findings: Finding[] = [];
    const confirmed = params.confirmedOpen ?? new Set<number>();
    const kept = new Map<number, ExposurePortState>();

    for (const entry of previous.ports) {
        const result = scan.get(entry.port);
        if (result === 'open') {
            kept.set(entry.port, { ...entry, lastSeen: now, misses: 0 });
            continue;
        }
        // Closed or unknown in a reachable scan: remove only after two in a row.
        const misses = entry.misses + 1;
        if (misses < 2) kept.set(entry.port, { ...entry, misses });
    }

    for (const port of openPorts) {
        if (kept.has(port)) continue;
        if (!confirmed.has(port)) continue;

        kept.set(port, { port, firstSeen: now, lastSeen: now, misses: 0 });
        findings.push({
            type: 'newOpenPort',
            severity: portSeverity(port),
            deviceKey,
            deviceName,
            ip: address,
            subject: `tcp/${port}`,
            details: { port },
            timeMs: now,
            count: 1,
        });
    }

    const ports = [...kept.values()].sort((a, b) => a.port - b.port);
    return { next: { ...base, ports }, findings };
}

/** Ports of a device that should normally not be reachable at all. */
export function riskyPorts(device: Pick<ExposureDeviceState, 'ports'>): ExposurePortState[] {
    return device.ports
        .filter(entry => portSeverity(entry.port) !== 'low')
        .sort((a, b) => a.port - b.port);
}

export interface PortScanRunResult {
    devices: Record<string, ExposureDeviceState>;
    findings: Finding[];
    timedOut: boolean;
}

/**
 * Orchestrates the device queue with four workers. Every worker checks the
 * deadline and the address owner directly before it starts a device; after the
 * deadline no further probe (including the confirmation pass) is started.
 * Finished devices are evaluated and kept even when the run timed out.
 *
 * The clock, delay, inventory loader and probe are injected so `node --test`
 * can exercise the deadline and ownership rules without real time or sockets.
 */
export async function runPortScanDevices(params: {
    previous: Record<string, ExposureDeviceState>;
    targets: readonly ScanTarget[];
    ports: readonly number[];
    deadline: number;
    workers?: number;
    now: () => number;
    delay: (ms: number) => Promise<void>;
    loadOwner: (address: string, at: number) => Promise<string | null>;
    scanDevice: (
        deviceKey: string,
        address: string,
        ports: readonly number[]
    ) => Promise<Map<number, PortProbeResult>>;
    confirmDelayMs?: number;
}): Promise<PortScanRunResult> {
    const { previous, targets, ports, deadline, now, delay, loadOwner, scanDevice } = params;
    const workerCount = Math.max(1, Math.trunc(params.workers ?? 4));
    const confirmDelayMs = params.confirmDelayMs ?? 5000;

    const queue = [...targets];
    const firstPass = new Map<
        string,
        { target: ScanTarget; scan: Map<number, PortProbeResult> }
    >();

    const worker = async (): Promise<void> => {
        for (;;) {
            if (now() >= deadline) return;
            const target = queue.shift();
            if (!target) return;

            const owner = await loadOwner(target.address, now());
            if (owner !== target.deviceKey) continue;
            if (now() >= deadline) return;

            const scan = await scanDevice(target.deviceKey, target.address, ports);
            firstPass.set(target.deviceKey, { target, scan });
        }
    };

    await Promise.all(Array.from({ length: workerCount }, () => worker()));

    const candidates = new Map<string, number[]>();
    for (const [key, value] of firstPass) {
        const portsToConfirm = newOpenPorts(previous[key] ?? null, value.scan);
        if (portsToConfirm.length > 0) candidates.set(key, portsToConfirm);
    }

    const confirmed = new Map<string, Set<number>>();
    if (candidates.size > 0 && now() < deadline) {
        await delay(confirmDelayMs);
        for (const [key, portsToConfirm] of candidates) {
            if (now() >= deadline) break;
            const value = firstPass.get(key);
            if (!value) continue;
            const owner = await loadOwner(value.target.address, now());
            if (owner !== key) continue;
            if (now() >= deadline) break;

            const scan = await scanDevice(key, value.target.address, portsToConfirm);
            confirmed.set(
                key,
                new Set(
                    [...scan.entries()]
                        .filter(([, result]) => result === 'open')
                        .map(([port]) => port)
                )
            );
        }
    }

    const devices = { ...previous };
    const findings: Finding[] = [];
    for (const [key, value] of firstPass) {
        const owner = await loadOwner(value.target.address, now());
        if (owner !== key) continue;

        const evaluation = evaluatePortScan({
            previous: previous[key] ?? null,
            deviceKey: value.target.deviceKey,
            deviceName: value.target.deviceName,
            address: value.target.address,
            scan: value.scan,
            confirmedOpen: confirmed.get(key) ?? new Set<number>(),
            now: now(),
            ownerStillMatches: true,
        });
        if (evaluation.next) devices[key] = evaluation.next;
        findings.push(...evaluation.findings);
    }

    return { devices, findings, timedOut: now() >= deadline };
}

/** Devices that still exist in the inventory and are not excluded. */
export function pruneDeviceStates(params: {
    devices: Record<string, ExposureDeviceState>;
    inventory: DeviceInventoryFile;
    excludedKeys: readonly string[];
}): Record<string, ExposureDeviceState> {
    const excluded = new Set(params.excludedKeys);
    const kept: Record<string, ExposureDeviceState> = {};
    for (const [key, device] of Object.entries(params.devices)) {
        if (excluded.has(key)) continue;
        if (!Object.prototype.hasOwnProperty.call(params.inventory.devices, key)) continue;
        kept[key] = device;
    }
    return kept;
}
