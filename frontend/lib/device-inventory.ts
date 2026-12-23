// Device inventory: what the network has seen, enriched by the user.
//
// The pure part (applyObservations, updateDevice, ...) is dependency-free so
// `node --test` can exercise it through type stripping. The file access uses
// the same data volume, 0600 and temp+rename pattern as the other stores and
// one global promise lock per file.
//
// Every external value (names, vendors, addresses) is untrusted. Nothing here
// ever changes network access: the inventory only describes devices. Blocking
// is an explicit user action (see response-actions.ts).

import fs from 'fs/promises';
import { existsSync } from 'fs';
import { isIP } from 'node:net';
import path from 'path';

import type {
    DeviceAddress,
    DeviceApproval,
    DeviceInventoryFile,
    DeviceObservation,
    DeviceRecord,
    DeviceSource,
    DeviceType,
} from './device-types';

const DEVICE_TYPE_NAMES = [
    'computer',
    'phone',
    'tablet',
    'tv',
    'iot',
    'camera',
    'printer',
    'server',
    'network',
    'console',
    'other',
] as const satisfies readonly DeviceType[];

// Runtime copy for validation: importing the const from device-types at
// runtime would break `node --test` type stripping.
const DEVICE_SOURCES = [
    'adguard',
    'technitium',
    'opnsense',
    'arp',
    'dns',
] as const satisfies readonly DeviceSource[];

const APPROVALS = ['new', 'approved', 'rejected'] as const satisfies readonly DeviceApproval[];

const MAX_DEVICES = 2000;
const MAX_IPS = 5;
const MAX_NAME_LENGTH = 64;
const MAX_OWNER_LENGTH = 64;
const MAX_CUSTOM_NAME_LENGTH = 64;
const MAX_NOTES_LENGTH = 500;
const MAX_KEY_LENGTH = 128;

/** One address belongs to a device for this long (unless another one takes it). */
export const ADDRESS_WINDOW_MS = 24 * 60 * 60 * 1000;
/** Addresses and the activity timestamp are written at most this often. */
export const UPDATE_INTERVAL_MS = 5 * 60 * 1000;

/** Sources that prove real activity; a DHCP lease alone does not. */
const ACTIVITY_SOURCES: readonly DeviceSource[] = ['arp', 'dns'];

const DOCKER_DATA_FILE = '/app/data_mount/device-inventory.json';

// ==================== helpers ====================

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function setOwn<T>(target: Record<string, T>, key: string, value: T): void {
    Object.defineProperty(target, key, {
        value,
        enumerable: true,
        configurable: true,
        writable: true,
    });
}

function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

function isDeviceType(value: unknown): value is DeviceType {
    return typeof value === 'string' && (DEVICE_TYPE_NAMES as readonly string[]).includes(value);
}

function isDeviceSource(value: unknown): value is DeviceSource {
    return typeof value === 'string' && (DEVICE_SOURCES as readonly string[]).includes(value);
}

function isApproval(value: unknown): value is DeviceApproval {
    return typeof value === 'string' && (APPROVALS as readonly string[]).includes(value);
}

/** Removes control characters, collapses whitespace and caps the length. */
function cleanText(value: unknown, max: number): string {
    if (typeof value !== 'string') return '';
    return value
        .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max);
}

/** Notes may keep line breaks, every other control character is removed. */
function cleanNotes(value: string, max: number): string {
    return value
        .replace(/\r\n?/g, '\n')
        .replace(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g, '')
        .trim()
        .slice(0, max);
}

function normalizeAddress(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    let text = value.trim();
    if (text.startsWith('[') && text.endsWith(']')) text = text.slice(1, -1);
    const zone = text.indexOf('%');
    if (zone !== -1) text = text.slice(0, zone);
    if (!text) return null;
    const family = isIP(text);
    if (family === 0) return null;
    return family === 6 ? text.toLowerCase() : text;
}

function isRandomMac(hex: string): boolean {
    const first = Number.parseInt(hex.slice(0, 2), 16);
    if (!Number.isFinite(first)) return false;
    return (first & 0x02) !== 0;
}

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

function ipv4InNetwork(address: string, base: string, bits: number): boolean {
    const value = ipv4ToNumber(address);
    const baseValue = ipv4ToNumber(base);
    if (value === null || baseValue === null) return false;
    const mask = bits >= 32 ? 0xffffffff : (0xffffffff << (32 - bits)) >>> 0;
    return (value & mask) === (baseValue & mask);
}

/**
 * True for an address that may describe a real device. Loopback, the
 * unspecified address, multicast and the IPv4 broadcast never do; they must
 * not create an inventory record.
 */
export function isUsableAddress(value: unknown): boolean {
    const address = normalizeAddress(value);
    if (!address) return false;

    if (isIP(address) === 4) {
        if (address === '0.0.0.0' || address === '255.255.255.255') return false;
        if (ipv4InNetwork(address, '127.0.0.0', 8)) return false;
        if (ipv4InNetwork(address, '224.0.0.0', 4)) return false;
        return true;
    }

    const text = address.toLowerCase();
    if (text === '::' || text === '::1') return false;
    const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(text);
    if (mapped) return isUsableAddress(mapped[1]);
    // ff00::/8 is multicast.
    if (/^ff[0-9a-f]{2}:/.test(text)) return false;
    return true;
}

/**
 * Normalizes a device key to `mac:<12 hex>` or `ip:<address>`. Returns null
 * for anything else, which also keeps prototype keys out of the store.
 */
export function normalizeDeviceKey(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const text = value.trim();
    if (!text || text.length > MAX_KEY_LENGTH) return null;
    if (/[\u0000-\u001F\u007F-\u009F]/.test(text)) return null;

    if (text.startsWith('mac:')) {
        const hex = text.slice(4).toLowerCase().replace(/[^0-9a-f]/g, '');
        if (hex.length !== 12 || hex === '000000000000' || hex === 'ffffffffffff') return null;
        return `mac:${hex}`;
    }
    if (text.startsWith('ip:')) {
        const address = normalizeAddress(text.slice(3));
        return address ? `ip:${address}` : null;
    }

    const address = normalizeAddress(text);
    if (address) return `ip:${address}`;

    const hex = text.toLowerCase().replace(/[^0-9a-f]/g, '');
    if (hex.length === 12) return `mac:${hex}`;
    return null;
}

function normalizeSeenAt(value: unknown, now: number): number {
    if (isFiniteNumber(value) && value > 0) return Math.min(value, now);
    return now;
}

/** Most recently seen first; equal timestamps keep their order. */
function sortAddresses(addresses: DeviceAddress[]): DeviceAddress[] {
    return [...addresses].sort((a, b) => b.lastSeen - a.lastSeen);
}

// ==================== restore ====================

function parseAddresses(value: unknown, fallbackLastSeen: number): DeviceAddress[] {
    if (!Array.isArray(value)) return [];

    const addresses: DeviceAddress[] = [];
    for (const item of value) {
        // Old inventories only stored bare strings.
        if (typeof item === 'string') {
            const address = normalizeAddress(item);
            if (!address || addresses.some(entry => entry.address === address)) continue;
            addresses.push({ address, lastSeen: fallbackLastSeen });
            continue;
        }

        const data = asRecord(item);
        if (!data) continue;
        const address = normalizeAddress(data.address);
        if (!address) continue;
        const lastSeen = isFiniteNumber(data.lastSeen) ? data.lastSeen : 0;
        const existing = addresses.find(entry => entry.address === address);
        if (existing) {
            existing.lastSeen = Math.max(existing.lastSeen, lastSeen);
            continue;
        }
        addresses.push({ address, lastSeen });
    }

    return sortAddresses(addresses).slice(0, MAX_IPS);
}

function parseDeviceRecord(key: string, value: unknown): DeviceRecord | null {
    const normalizedKey = normalizeDeviceKey(key);
    if (!normalizedKey) return null;

    const data = asRecord(value);
    if (!data) return null;

    const lastSeen = isFiniteNumber(data.lastSeen) ? data.lastSeen : 0;

    const sources: DeviceSource[] = [];
    if (Array.isArray(data.sources)) {
        for (const item of data.sources) {
            if (!isDeviceSource(item) || sources.includes(item)) continue;
            sources.push(item);
        }
    }

    return {
        key: normalizedKey,
        customName: cleanText(data.customName, MAX_CUSTOM_NAME_LENGTH),
        observedName: cleanText(data.observedName, MAX_NAME_LENGTH),
        ips: parseAddresses(data.ips, lastSeen),
        vendor: cleanText(data.vendor, MAX_NAME_LENGTH),
        randomMac: data.randomMac === true,
        type: isDeviceType(data.type) ? data.type : null,
        owner: cleanText(data.owner, MAX_OWNER_LENGTH),
        notes: typeof data.notes === 'string' ? cleanNotes(data.notes, MAX_NOTES_LENGTH) : '',
        approval: isApproval(data.approval) ? data.approval : 'new',
        baseline: data.baseline === true,
        firstSeen: isFiniteNumber(data.firstSeen) ? data.firstSeen : 0,
        lastSeen,
        sources,
    };
}

/** Validates a persisted inventory. Garbage becomes an empty inventory. */
export function restoreDeviceInventory(raw: unknown): DeviceInventoryFile {
    const data = asRecord(raw);
    if (!data || data.version !== 1) return createEmptyDeviceInventory();

    const devices: Record<string, DeviceRecord> = {};
    const stored = asRecord(data.devices);
    if (stored) {
        for (const [key, value] of Object.entries(stored)) {
            const record = parseDeviceRecord(key, value);
            if (record) setOwn(devices, record.key, record);
        }
    }

    return {
        version: 1,
        createdAt: isFiniteNumber(data.createdAt) ? data.createdAt : null,
        devices,
    };
}

export function createEmptyDeviceInventory(): DeviceInventoryFile {
    return { version: 1, createdAt: null, devices: {} };
}

/** Own-property lookup that can never reach Object.prototype. */
export function getDeviceRecord(
    inventory: DeviceInventoryFile,
    key: unknown
): DeviceRecord | null {
    if (typeof key !== 'string' || !key) return null;
    const devices = inventory.devices;

    const normalized = normalizeDeviceKey(key);
    const candidate = normalized ?? key;
    if (!Object.prototype.hasOwnProperty.call(devices, candidate)) return null;
    return devices[candidate] ?? null;
}

// ==================== address ownership ====================

interface AddressClaim {
    key: string;
    record: DeviceRecord;
    lastSeen: number;
    tie: boolean;
}

/**
 * Claims among MAC records only. An `ip:` record is a placeholder for "MAC
 * unknown" and never competes with a real device.
 */
function computeMacClaims(records: Iterable<DeviceRecord>): Map<string, AddressClaim> {
    const claims = new Map<string, AddressClaim>();

    for (const record of records) {
        if (!record.key.startsWith('mac:')) continue;
        for (const entry of record.ips) {
            const current = claims.get(entry.address);
            if (!current) {
                claims.set(entry.address, {
                    key: record.key,
                    record,
                    lastSeen: entry.lastSeen,
                    tie: false,
                });
                continue;
            }
            if (entry.lastSeen > current.lastSeen) {
                claims.set(entry.address, {
                    key: record.key,
                    record,
                    lastSeen: entry.lastSeen,
                    tie: false,
                });
                continue;
            }
            // Same time on two MAC records: nobody may claim the address.
            if (entry.lastSeen === current.lastSeen && current.key !== record.key) {
                current.tie = true;
            }
        }
    }

    return claims;
}

/** True when a MAC record was seen with the address within the window. */
function macSeenWithin(
    inventory: DeviceInventoryFile,
    address: string,
    now: number,
    windowMs: number
): boolean {
    const cutoff = now - windowMs;
    for (const record of Object.values(inventory.devices)) {
        if (!record.key.startsWith('mac:')) continue;
        const entry = record.ips.find(candidate => candidate.address === address);
        if (entry && entry.lastSeen >= cutoff) return true;
    }
    return false;
}

/**
 * The one record that owns an address right now. Ownership is decided among
 * MAC records only. An `ip:` placeholder comes second and owns the address
 * only while no MAC record was seen with it within 24 h. Ties between MAC
 * records are ambiguous and have no owner.
 */
export function addressOwner(
    inventory: DeviceInventoryFile,
    address: unknown,
    now: number = Date.now()
): DeviceRecord | null {
    const normalized = normalizeAddress(address);
    if (!normalized) return null;

    const claim = computeMacClaims(Object.values(inventory.devices)).get(normalized);
    const recentCutoff = now - ADDRESS_WINDOW_MS;

    // A MAC seen within 24 h always owns the address, even against a newer
    // placeholder.
    if (claim && !claim.tie && claim.lastSeen >= recentCutoff) return claim.record;
    if (macSeenWithin(inventory, normalized, now, ADDRESS_WINDOW_MS)) return null;

    const placeholder = getDeviceRecord(inventory, `ip:${normalized}`);
    if (placeholder) return placeholder;

    // A stale MAC record still names the device when nothing else does.
    return claim && !claim.tie ? claim.record : null;
}

/**
 * True when another record was seen with the address at the same time or
 * later. Only MAC records take an address from another MAC record; an `ip:`
 * placeholder is taken over as soon as a MAC record was seen within 24 h.
 */
export function isAddressTakenByOther(
    inventory: DeviceInventoryFile,
    key: string,
    address: string,
    lastSeen: number,
    now: number = Date.now()
): boolean {
    const normalized = normalizeAddress(address);
    if (!normalized) return false;

    if (key.startsWith('ip:')) {
        return macSeenWithin(inventory, normalized, now, ADDRESS_WINDOW_MS);
    }

    for (const record of Object.values(inventory.devices)) {
        if (!record.key.startsWith('mac:') || record.key === key) continue;
        const entry = record.ips.find(candidate => candidate.address === normalized);
        if (entry && entry.lastSeen >= lastSeen) return true;
    }
    return false;
}

export interface DeviceAddressView {
    /** Every address seen within the window, even one claimed by another record. */
    seen: string[];
    /** Addresses that may be blocked: seen within the window and owned. */
    blockable: string[];
    /** Addresses another record claims at the same time or later. */
    taken: string[];
}

/**
 * What may be done with the addresses of one device right now.
 *
 * - `seen` is used for self protection: the requester must never be cut off.
 * - `blockable` requires a recent observation AND ownership.
 * - `taken` lists addresses that belong to another record now; a block that
 *   still uses one of them must drop it, because it would hit the wrong device.
 */
export function deviceAddressView(
    inventory: DeviceInventoryFile,
    key: string,
    now: number,
    windowMs: number = ADDRESS_WINDOW_MS
): DeviceAddressView | null {
    const record = getDeviceRecord(inventory, key);
    if (!record) return null;

    const seen: string[] = [];
    const blockable: string[] = [];
    const taken: string[] = [];

    for (const entry of record.ips) {
        const takenByOther = isAddressTakenByOther(
            inventory,
            record.key,
            entry.address,
            entry.lastSeen,
            now
        );
        if (takenByOther) taken.push(entry.address);
        if (now - entry.lastSeen > windowMs) continue;
        seen.push(entry.address);
        if (!takenByOther) blockable.push(entry.address);
    }

    return { seen, blockable, taken };
}

// ==================== observations ====================

function observe(
    record: DeviceRecord,
    address: string,
    observation: { name: string; vendor: string; source: DeviceSource; seenAt: number },
    now: number
): DeviceRecord | null {
    let changed = false;

    let ips = record.ips;
    const index = ips.findIndex(entry => entry.address === address);
    if (index === -1) {
        ips = sortAddresses([...ips, { address, lastSeen: observation.seenAt }]).slice(
            0,
            MAX_IPS
        );
        changed = true;
    } else if (now - ips[index].lastSeen >= UPDATE_INTERVAL_MS) {
        // Two addresses used in parallel must not reorder the list every
        // minute: the per-address timestamp only moves in five-minute steps.
        const next = [...ips];
        next[index] = {
            ...ips[index],
            lastSeen: Math.max(ips[index].lastSeen, observation.seenAt),
        };
        ips = sortAddresses(next).slice(0, MAX_IPS);
        changed = true;
    }

    // Names from a lease or the ARP table beat a name derived from DNS.
    let observedName = record.observedName;
    if (observation.name) {
        const wins = observation.source !== 'dns' || !observedName;
        if (wins && observation.name !== observedName) {
            observedName = observation.name;
            changed = true;
        }
    }

    let vendor = record.vendor;
    if (!vendor && observation.vendor) {
        vendor = observation.vendor;
        changed = true;
    }

    let sources = record.sources;
    if (!sources.includes(observation.source)) {
        sources = [...sources, observation.source];
        changed = true;
    }

    const firstSeen = Math.min(record.firstSeen, observation.seenAt);
    if (firstSeen !== record.firstSeen) changed = true;

    // Only real activity counts; a lease says "assigned", not "used".
    let lastSeen = record.lastSeen;
    if (
        ACTIVITY_SOURCES.includes(observation.source) &&
        now - record.lastSeen >= UPDATE_INTERVAL_MS
    ) {
        const next = Math.max(record.lastSeen, observation.seenAt);
        if (next !== record.lastSeen) {
            lastSeen = next;
            changed = true;
        }
    }

    if (!changed) return null;
    return { ...record, ips, observedName, vendor, sources, firstSeen, lastSeen };
}

function mergeDeviceRecords(mac: DeviceRecord, ip: DeviceRecord): DeviceRecord {
    const merged = new Map<string, DeviceAddress>();
    for (const entry of [...mac.ips, ...ip.ips]) {
        const current = merged.get(entry.address);
        if (!current || entry.lastSeen > current.lastSeen) {
            merged.set(entry.address, { ...entry });
        }
    }
    // The address that triggered the merge already carries the newest claim.
    const ips = sortAddresses([...merged.values()]).slice(0, MAX_IPS);

    const sources = [...mac.sources];
    for (const source of ip.sources) {
        if (!sources.includes(source)) sources.push(source);
    }

    return {
        ...mac,
        key: mac.key,
        customName: mac.customName || ip.customName,
        observedName: mac.observedName || ip.observedName,
        ips,
        vendor: mac.vendor || ip.vendor,
        randomMac: mac.randomMac,
        type: mac.type ?? ip.type,
        owner: mac.owner || ip.owner,
        notes: mac.notes || ip.notes,
        // Approval only follows the IP record while nobody looked at the MAC.
        approval: mac.approval === 'new' ? ip.approval : mac.approval,
        baseline: mac.baseline || ip.baseline,
        firstSeen: Math.min(mac.firstSeen, ip.firstSeen),
        lastSeen: Math.max(mac.lastSeen, ip.lastSeen),
        sources,
    };
}

function hasUserData(record: DeviceRecord): boolean {
    return !!(record.customName || record.owner || record.notes || record.type);
}

/** Drops the oldest unapproved devices without user data first. */
function capDevices(devices: Map<string, DeviceRecord>): boolean {
    if (devices.size <= MAX_DEVICES) return false;

    const rank = (record: DeviceRecord): number => {
        if (record.approval !== 'new') return 2;
        return hasUserData(record) ? 1 : 0;
    };

    const ordered = [...devices.values()].sort((a, b) => {
        const diff = rank(a) - rank(b);
        if (diff !== 0) return diff;
        if (a.lastSeen !== b.lastSeen) return a.lastSeen - b.lastSeen;
        return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
    });

    let remove = devices.size - MAX_DEVICES;
    for (const record of ordered) {
        if (remove <= 0) break;
        devices.delete(record.key);
        remove--;
    }
    return true;
}

/**
 * Creates and updates inventory records from one collection run.
 *
 * The first successful run defines the baseline. Nothing else is changed
 * implicitly: approval always starts as 'new' and nothing is ever blocked.
 * Returns the very same object when no device changed, so the caller can skip
 * the disk write.
 */
export function applyObservations(params: {
    inventory: DeviceInventoryFile;
    observations: DeviceObservation[];
    now: number;
}): DeviceInventoryFile {
    const { inventory, observations, now } = params;
    const firstRun = inventory.createdAt === null;

    const overrides = new Map<string, DeviceRecord>();
    const read = (key: string): DeviceRecord | undefined =>
        overrides.get(key) ?? getDeviceRecord(inventory, key) ?? undefined;

    const applyOne = (
        key: string,
        address: string,
        clean: {
            name: string;
            vendor: string;
            source: DeviceSource;
            seenAt: number;
        }
    ): void => {
        const existing = read(key);
        if (!existing) {
            overrides.set(key, {
                key,
                customName: '',
                observedName: clean.name,
                ips: [{ address, lastSeen: clean.seenAt }],
                vendor: clean.vendor,
                randomMac: key.startsWith('mac:') ? isRandomMac(key.slice(4)) : false,
                type: null,
                owner: '',
                notes: '',
                approval: 'new',
                baseline: firstRun,
                firstSeen: clean.seenAt,
                lastSeen: clean.seenAt,
                sources: [clean.source],
            });
            return;
        }

        const next = observe(existing, address, clean, now);
        if (next) overrides.set(key, next);
    };

    // Resolve every observation first, then apply MACs before IP placeholders.
    // Sorting makes the result independent of the order of the input list.
    const macObservations: Array<{
        key: string;
        address: string;
        clean: { name: string; vendor: string; source: DeviceSource; seenAt: number };
    }> = [];
    const ipObservations: typeof macObservations = [];

    for (const observation of observations) {
        const key =
            normalizeDeviceKey(observation.key) ?? normalizeDeviceKey(`ip:${observation.ip}`);
        if (!key) continue;

        const address = normalizeAddress(observation.ip);
        if (!address || !isUsableAddress(address)) continue;

        const item = {
            key,
            address,
            clean: {
                name: cleanText(observation.name, MAX_NAME_LENGTH),
                vendor: cleanText(observation.vendor, MAX_NAME_LENGTH),
                source: isDeviceSource(observation.source) ? observation.source : 'dns',
                seenAt: normalizeSeenAt(observation.seenAt, now),
            },
        };

        if (key.startsWith('mac:')) macObservations.push(item);
        else ipObservations.push(item);
    }

    const order = (
        a: (typeof macObservations)[number],
        b: (typeof macObservations)[number]
    ): number =>
        a.clean.seenAt - b.clean.seenAt ||
        a.address.localeCompare(b.address) ||
        a.key.localeCompare(b.key) ||
        a.clean.source.localeCompare(b.clean.source) ||
        a.clean.name.localeCompare(b.clean.name) ||
        a.clean.vendor.localeCompare(b.clean.vendor);

    macObservations.sort(order);
    ipObservations.sort(order);

    for (const item of macObservations) applyOne(item.key, item.address, item.clean);

    const claimsBeforeIp = computeMacClaims([
        ...Object.values(inventory.devices),
        ...overrides.values(),
    ]);

    for (const item of ipObservations) {
        const claim = claimsBeforeIp.get(item.address);
        // Two MAC records with the same timestamp: drop the placeholder instead
        // of inventing a third device.
        if (claim?.tie) continue;

        // A recent MAC record absorbs the observation directly; no ip: record
        // is created. An older MAC claim is handled by the merge below.
        if (claim && now - claim.lastSeen <= ADDRESS_WINDOW_MS) {
            applyOne(claim.key, item.address, item.clean);
            continue;
        }
        applyOne(item.key, item.address, item.clean);
    }

    const merged = new Map<string, DeviceRecord>();
    for (const [key, record] of Object.entries(inventory.devices)) {
        merged.set(key, record);
    }
    for (const [key, record] of overrides) merged.set(key, record);

    let changed = overrides.size > 0;

    // An address-only record becomes the MAC record once a MAC owns that
    // address (seen within 24 h), however new the placeholder is. User data and approval follow the
    // existing merge rules.
    const claims = computeMacClaims(merged.values());
    for (const [key] of [...merged]) {
        if (!key.startsWith('ip:')) continue;
        const address = key.slice(3);

        const claim = claims.get(address);
        if (!claim || claim.tie) continue;
        if (!claim.key.startsWith('mac:') || claim.key === key) continue;
        // A MAC not seen here for 24 h may have left: this can be a new device.
        if (now - claim.lastSeen > ADDRESS_WINDOW_MS) continue;

        const macRecord = merged.get(claim.key);
        const ipRecord = merged.get(key);
        if (!macRecord || !ipRecord) continue;

        merged.set(claim.key, mergeDeviceRecords(macRecord, ipRecord));
        merged.delete(key);
        changed = true;
    }

    if (capDevices(merged)) changed = true;
    if (!changed && !firstRun) return inventory;

    const devices: Record<string, DeviceRecord> = {};
    for (const [key, record] of merged) setOwn(devices, key, record);

    return {
        version: 1,
        createdAt: firstRun ? now : inventory.createdAt,
        devices,
    };
}

// ==================== user edits ====================

export type DeviceUpdateError =
    | 'unknown_device'
    | 'invalid_custom_name'
    | 'invalid_owner'
    | 'invalid_notes'
    | 'invalid_type'
    | 'invalid_approval';

export type DeviceUpdateResult =
    | { inventory: DeviceInventoryFile }
    | { error: DeviceUpdateError };

function readBoundedText(
    value: unknown,
    max: number,
    error: DeviceUpdateError
): { value: string } | { error: DeviceUpdateError } {
    if (typeof value !== 'string') return { error };
    const cleaned = cleanText(value, max + 1);
    if (cleaned.length > max) return { error };
    return { value: cleaned };
}

/**
 * Applies a user edit. Unknown fields are ignored, every provided field is
 * validated; nothing is truncated silently. Approval never changes network
 * access. Returns the same inventory when the patch changes nothing.
 */
export function updateDevice(
    inventory: DeviceInventoryFile,
    key: unknown,
    patch: unknown
): DeviceUpdateResult {
    const record = getDeviceRecord(inventory, key);
    if (!record) return { error: 'unknown_device' };

    const data = asRecord(patch);
    if (!data) return { inventory };

    let customName = record.customName;
    if ('customName' in data) {
        const parsed = readBoundedText(
            data.customName,
            MAX_CUSTOM_NAME_LENGTH,
            'invalid_custom_name'
        );
        if ('error' in parsed) return { error: parsed.error };
        customName = parsed.value;
    }

    let owner = record.owner;
    if ('owner' in data) {
        const parsed = readBoundedText(data.owner, MAX_OWNER_LENGTH, 'invalid_owner');
        if ('error' in parsed) return { error: parsed.error };
        owner = parsed.value;
    }

    let notes = record.notes;
    if ('notes' in data) {
        if (typeof data.notes !== 'string') return { error: 'invalid_notes' };
        const cleaned = cleanNotes(data.notes, MAX_NOTES_LENGTH + 1);
        if (cleaned.length > MAX_NOTES_LENGTH) return { error: 'invalid_notes' };
        notes = cleaned;
    }

    let type = record.type;
    if ('type' in data) {
        if (data.type !== null && !isDeviceType(data.type)) return { error: 'invalid_type' };
        type = isDeviceType(data.type) ? data.type : null;
    }

    let approval = record.approval;
    if ('approval' in data) {
        if (!isApproval(data.approval)) return { error: 'invalid_approval' };
        approval = data.approval;
    }

    if (
        customName === record.customName &&
        owner === record.owner &&
        notes === record.notes &&
        type === record.type &&
        approval === record.approval
    ) {
        return { inventory };
    }

    const devices: Record<string, DeviceRecord> = { ...inventory.devices };
    setOwn(devices, record.key, { ...record, customName, owner, notes, type, approval });
    return { inventory: { ...inventory, devices } };
}

export function deleteDevice(
    inventory: DeviceInventoryFile,
    key: unknown
): DeviceInventoryFile | null {
    const record = getDeviceRecord(inventory, key);
    if (!record) return null;

    const devices: Record<string, DeviceRecord> = {};
    for (const [deviceKey, value] of Object.entries(inventory.devices)) {
        if (deviceKey === record.key) continue;
        setOwn(devices, deviceKey, value);
    }
    return { ...inventory, devices };
}

/** Marks every never-looked-at device as approved. Never grants access. */
export function approveAllDevices(inventory: DeviceInventoryFile): DeviceInventoryFile {
    const devices: Record<string, DeviceRecord> = {};
    let changed = false;

    for (const [key, record] of Object.entries(inventory.devices)) {
        if (record.approval === 'new') {
            setOwn(devices, key, { ...record, approval: 'approved' });
            changed = true;
        } else {
            setOwn(devices, key, record);
        }
    }

    return changed ? { ...inventory, devices } : inventory;
}

// ==================== file storage ====================

export function getDeviceInventoryPath(): string {
    if (typeof window !== 'undefined') {
        throw new Error('Device inventory can only be accessed server-side');
    }
    if (existsSync('/app/data_mount')) {
        return DOCKER_DATA_FILE;
    }
    return path.resolve(process.cwd(), '..', 'data', 'device-inventory.json');
}

type LockMap = Map<string, Promise<void>>;

function getLocks(): LockMap {
    const scoped = globalThis as typeof globalThis & {
        __deviceInventoryLocks?: LockMap;
    };
    if (!scoped.__deviceInventoryLocks) {
        scoped.__deviceInventoryLocks = new Map();
    }
    return scoped.__deviceInventoryLocks;
}

async function withLock<T>(key: string, task: () => Promise<T>): Promise<T> {
    const locks = getLocks();
    const previous = locks.get(key) ?? Promise.resolve();

    const run = previous.then(task, task);
    const settled = run.then(
        () => undefined,
        () => undefined
    );
    locks.set(key, settled);

    try {
        return await run;
    } finally {
        if (locks.get(key) === settled) locks.delete(key);
    }
}

async function archiveCorrupt(filePath: string): Promise<void> {
    try {
        await fs.rename(filePath, `${filePath}.corrupt`);
        console.error(`[Devices] Corrupt inventory moved to ${filePath}.corrupt`);
    } catch {
        console.error('[Devices] Failed to archive the corrupt inventory');
    }
}

/**
 * Reads the inventory. A missing file is an empty inventory, a corrupt file is
 * archived and replaced, any other read error is thrown.
 */
export async function loadDeviceInventory(
    filePath: string = getDeviceInventoryPath()
): Promise<DeviceInventoryFile> {
    let raw: string;
    try {
        raw = await fs.readFile(filePath, 'utf-8');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            return createEmptyDeviceInventory();
        }
        throw error;
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        // Never log the parser error: it carries a snippet of the file.
        console.error('[Devices] Failed to parse the inventory, archiving it');
        await archiveCorrupt(filePath);
        return createEmptyDeviceInventory();
    }

    return restoreDeviceInventory(parsed);
}

async function writeDeviceInventory(
    filePath: string,
    inventory: DeviceInventoryFile
): Promise<void> {
    await fs.mkdir(path.dirname(filePath), { recursive: true });

    const tempPath = `${filePath}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
    await fs.writeFile(tempPath, JSON.stringify(inventory), {
        encoding: 'utf-8',
        mode: 0o600,
    });
    await fs.chmod(tempPath, 0o600).catch(() => undefined);
    await fs.rename(tempPath, filePath);
    await fs.chmod(filePath, 0o600).catch(() => undefined);
}

/**
 * Read-modify-write under a global promise-chain lock. Returning null from
 * `fn` skips the write, so an unchanged inventory is never rewritten.
 */
export async function updateDeviceInventory(
    fn: (
        inventory: DeviceInventoryFile
    ) => DeviceInventoryFile | null | Promise<DeviceInventoryFile | null>,
    filePath: string = getDeviceInventoryPath()
): Promise<DeviceInventoryFile | null> {
    return withLock(filePath, async () => {
        const current = await loadDeviceInventory(filePath);
        const next = await fn(current);
        if (next === null) return null;
        await writeDeviceInventory(filePath, next);
        return next;
    });
}
