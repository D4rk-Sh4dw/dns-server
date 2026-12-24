// One place that maps an address to the device the dashboard already knows.
//
// Shared by the sensor findings and the Wazuh watcher so both merge into the
// same incident device key. Read-only: the inventory is never changed here.

import { addressOwner } from './device-inventory.ts';
import type { DeviceInventoryFile } from './device-types.ts';

export interface ResolvedDevice {
    key: string;
    name: string;
    ip: string;
}

export function deviceFor(
    inventory: DeviceInventoryFile,
    address: string,
    now: number
): ResolvedDevice {
    const owner = addressOwner(inventory, address, now);
    if (owner) {
        return {
            key: owner.key,
            name: owner.customName || owner.observedName || owner.key,
            ip: address,
        };
    }
    return { key: `ip:${address}`, name: '', ip: address };
}
