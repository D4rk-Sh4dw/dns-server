// Client-side mirrors of the device and block API.
//
// Only types are imported from the server model, so the browser bundle never
// pulls in a server module.

import type { ActiveBlock, DeviceRecord } from '@/lib/device-types';
import type { WazuhLight } from '@/lib/wazuh-explain';

export interface SeverityCounts {
    high: number;
    medium: number;
    low: number;
}

/** Answer of GET /api/devices: one record plus what the page shows next to it. */
export interface DeviceWithMeta extends DeviceRecord {
    openIncidents: SeverityCounts;
    /** Ids of the active device blocks of this device. */
    blocks: string[];
    /** Light of an active Wazuh agent that owns this device's IP now. */
    wazuhLight: WazuhLight | null;
}

export interface DeviceListResponse {
    devices: DeviceWithMeta[];
    createdAt: number | null;
}

/** Answer of GET /api/blocks. */
export interface BlocksResponse {
    blocks: ActiveBlock[];
    capabilities: { internet: boolean; remoteIp?: boolean };
}

export type { ActiveBlock };
