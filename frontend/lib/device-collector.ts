// Device collection: turns leases, the ARP table and query log entries into
// inventory observations.
//
// This is wiring only: every source is fault-isolated, so a missing privilege
// or an unreachable backend only disables that one source. The inventory never
// influences a detector and never changes network access; when the security
// monitor is disabled the collector is not called at all.

import { applyObservations, normalizeDeviceKey, updateDeviceInventory } from './device-inventory';
import {
    buildArpObservations,
    buildLeaseObservations,
    type LeaseGroups,
} from './device-observations';
import { fetchArpTable, type OPNsenseConfig } from './opnsense';
import { loadOpnsenseConfig } from './opnsense-config';
import { isPrivateAddress, normalizeAddress } from './response-actions';
import type { DeviceObservation } from './device-types';
import type { SecurityQuery } from './security-types';

const MAX_NAME_LENGTH = 64;

export type { LeaseGroups } from './device-observations';

function cleanName(value: unknown): string {
    if (typeof value !== 'string') return '';
    return value
        .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, MAX_NAME_LENGTH);
}

/**
 * Only private addresses are taken from the query log: a public address that
 * shows up as a client is a misconfiguration, not a device. Ignored addresses
 * never enter the inventory.
 */
export function buildQueryObservations(
    queries: SecurityQuery[],
    ignoredIps: readonly string[],
    now: number
): DeviceObservation[] {
    const ignored = new Set<string>();
    for (const value of ignoredIps) {
        const address = normalizeAddress(value);
        if (address) ignored.add(address);
    }

    const observations: DeviceObservation[] = [];
    for (const query of queries) {
        const address = normalizeAddress(query.ip);
        if (!address) continue;
        if (!isPrivateAddress(address)) continue;
        if (ignored.has(address)) continue;

        const key =
            normalizeDeviceKey(query.deviceKey) ?? normalizeDeviceKey(`ip:${address}`);
        if (!key) continue;

        observations.push({
            key,
            ip: address,
            name: cleanName(query.deviceName),
            vendor: '',
            source: 'dns',
            seenAt: Math.min(query.timeMs, now),
        });
    }

    return observations;
}

function dedupe(observations: DeviceObservation[]): DeviceObservation[] {
    const merged = new Map<string, DeviceObservation>();

    for (const observation of observations) {
        const key = `${observation.key}|${observation.ip}|${observation.source}`;
        const existing = merged.get(key);
        if (!existing) {
            merged.set(key, observation);
            continue;
        }
        merged.set(key, {
            ...existing,
            name: existing.name || observation.name,
            vendor: existing.vendor || observation.vendor,
            seenAt: Math.max(existing.seenAt, observation.seenAt),
        });
    }

    return [...merged.values()];
}

async function store(observations: DeviceObservation[], now: number): Promise<void> {
    if (observations.length === 0) return;

    await updateDeviceInventory(inventory => {
        const next = applyObservations({ inventory, observations, now });
        // Unchanged inventories are not rewritten.
        return next === inventory ? null : next;
    });
}

type ArpGuard = { warned: boolean };

function getArpGuard(): ArpGuard {
    const scoped = globalThis as typeof globalThis & { __deviceArpGuard?: ArpGuard };
    if (!scoped.__deviceArpGuard) scoped.__deviceArpGuard = { warned: false };
    return scoped.__deviceArpGuard;
}

/**
 * The ARP table needs a privilege that many installations do not grant. A
 * failure disables this source; the error text is never logged.
 */
async function collectArpObservations(now: number): Promise<DeviceObservation[]> {
    let config: OPNsenseConfig | null;
    try {
        config = await loadOpnsenseConfig();
    } catch {
        return [];
    }
    if (!config) return [];

    try {
        return buildArpObservations(await fetchArpTable(config), now);
    } catch {
        const guard = getArpGuard();
        if (!guard.warned) {
            guard.warned = true;
            console.warn('[Devices] ARP table unavailable, ARP source disabled');
        }
        return [];
    }
}

/**
 * Lease and ARP observations of one refresh. Only sources that answered in
 * THIS refresh are passed in; a null source contributes nothing.
 */
export async function collectLeaseDevices(params: {
    leases: LeaseGroups;
    now: number;
}): Promise<void> {
    const observations = [
        ...buildLeaseObservations(params.leases, params.now),
        ...(await collectArpObservations(params.now)),
    ];
    await store(dedupe(observations), params.now);
}

/** Devices of the queries of one monitor run. */
export async function collectQueryDevices(params: {
    queries: SecurityQuery[];
    ignoredIps: readonly string[];
    now: number;
}): Promise<void> {
    const observations = buildQueryObservations(params.queries, params.ignoredIps, params.now);
    await store(dedupe(observations), params.now);
}
