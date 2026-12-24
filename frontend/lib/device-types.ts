// Data model of the device inventory and the response actions. Types and
// constants only, so `node --test` type stripping can load every consumer.

export const DEVICE_TYPES = [
    'computer', 'phone', 'tablet', 'tv', 'iot', 'camera', 'printer',
    'server', 'network', 'console', 'other',
] as const;
export type DeviceType = (typeof DEVICE_TYPES)[number];

/** `new` = nobody looked at it yet. Approval never changes network access. */
export type DeviceApproval = 'new' | 'approved' | 'rejected';

export type DeviceSource = 'adguard' | 'technitium' | 'opnsense' | 'arp' | 'dns';

export interface DeviceAddress {
    address: string;
    /** Last time this device was observed with exactly this address. */
    lastSeen: number;
}

export interface DeviceRecord {
    /** `mac:<12 hex>` or `ip:<address>`, identical to the incident device key. */
    key: string;
    /** Set by the user; wins over observedName. '' = not set. */
    customName: string;
    observedName: string;
    /** Most recently seen first. An old entry may belong to another device now. */
    ips: DeviceAddress[];
    vendor: string;
    /** Locally administered MAC: the same phone may show up again as new. */
    randomMac: boolean;
    type: DeviceType | null;
    owner: string;
    notes: string;
    approval: DeviceApproval;
    /** Already present when the inventory was created. */
    baseline: boolean;
    firstSeen: number;
    /** Last real activity (ARP or DNS). A lease alone does not count. */
    lastSeen: number;
    sources: DeviceSource[];
}

export interface DeviceInventoryFile {
    version: 1;
    /** null until the first successful collection. */
    createdAt: number | null;
    devices: Record<string, DeviceRecord>;
}

/** One observation from a lease, the ARP table or the query log. */
export interface DeviceObservation {
    key: string;
    ip: string;
    name: string;
    vendor: string;
    source: DeviceSource;
    seenAt: number;
}

export type BlockKind =
    | 'domain' // AdGuard custom rule for everybody
    | 'deviceDns' // AdGuard access list: no DNS answers for the device
    | 'deviceInternet' // address added to one fixed OPNsense alias
    | 'remoteIp'; // public attacker address added to the attacker alias

export interface ActiveBlock {
    id: string;
    kind: BlockKind;
    /** Domain for `domain`, otherwise the device key. */
    target: string;
    label: string;
    /**
     * What this block really added to the backend (rule or addresses). Only
     * these entries may ever be removed again: entries that existed before
     * belong to the user.
     */
    applied: string[];
    /** Alias the addresses were written to; '' for the other kinds. */
    alias: string;
    createdAt: number;
    /** null = until removed by hand. */
    expiresAt: number | null;
    createdBy: string;
    /** Short code of the last failed apply/remove, null when in sync. */
    lastError: string | null;
}

export interface BlockFile {
    version: 1;
    blocks: ActiveBlock[];
}
