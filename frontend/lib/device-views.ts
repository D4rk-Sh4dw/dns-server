// Browser-safe views of the device inventory.
//
// Pure: no runtime import of another local module, so `node --test` can load
// it through type stripping. The ownership of an address is injected, because
// the inventory owns that rule.

import type { DeviceRecord } from './device-types';
import type { Incident } from './security-types';

export interface SeverityCounts {
    high: number;
    medium: number;
    low: number;
}

export type IncidentCounts = Map<string, SeverityCounts>;

function emptyCounts(): SeverityCounts {
    return { high: 0, medium: 0, low: 0 };
}

/** Open incidents per device key, counted by severity. */
export function incidentCounts(incidents: readonly Incident[]): IncidentCounts {
    const counts: IncidentCounts = new Map();

    for (const incident of incidents) {
        if (incident.status !== 'open') continue;
        const entry = counts.get(incident.deviceKey) ?? emptyCounts();
        entry[incident.severity] += 1;
        counts.set(incident.deviceKey, entry);
    }

    return counts;
}

/**
 * Open incidents of one device.
 *
 * A MAC key is unique and always counts. An `ip:<address>` incident counts
 * only for the record that owns the address right now: after a DHCP change the
 * incident would otherwise be attributed to a different device.
 */
export function deviceIncidentCounts(
    device: DeviceRecord,
    counts: IncidentCounts,
    ownerOf: (address: string) => string | null
): SeverityCounts {
    const result = emptyCounts();

    const add = (source: SeverityCounts | undefined): void => {
        if (!source) return;
        result.high += source.high;
        result.medium += source.medium;
        result.low += source.low;
    };

    if (device.key.startsWith('mac:')) add(counts.get(device.key));

    const addresses = new Set(device.ips.map(entry => entry.address));
    if (device.key.startsWith('ip:')) addresses.add(device.key.slice(3));

    for (const address of addresses) {
        if (ownerOf(address) !== device.key) continue;
        add(counts.get(`ip:${address}`));
    }

    return result;
}
