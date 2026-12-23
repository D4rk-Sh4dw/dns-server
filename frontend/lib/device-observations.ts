// Pure builders for lease and ARP observations.
//
// No runtime import of another local module, so `node --test` can load this
// module through type stripping. A source that did not answer in the current
// refresh is passed as null and contributes nothing: replaying a cached lease
// list would fake fresh addresses.

import { isIP } from 'node:net';

import type { DeviceObservation, DeviceSource } from './device-types';
import type { RuleLease } from './notification-rules';
import type { ArpEntry } from './opnsense';

const MAX_NAME_LENGTH = 64;

export interface LeaseGroups {
    adguard: RuleLease[] | null;
    technitium: RuleLease[] | null;
    opnsense: RuleLease[] | null;
}

function cleanName(value: unknown): string {
    if (typeof value !== 'string') return '';
    return value
        .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, MAX_NAME_LENGTH);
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

function normalizeMac(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!/^[0-9a-f]{2}([:-]?[0-9a-f]{2}){5}$/i.test(trimmed)) return null;

    const hex = trimmed.toLowerCase().replace(/[:-]/g, '');
    if (hex.length !== 12) return null;
    if (hex === '000000000000' || hex === 'ffffffffffff') return null;
    return hex;
}

function deviceKey(mac: string | null, address: string): string {
    return mac ? `mac:${mac}` : `ip:${address}`;
}

/** One observation per lease. A lease without MAC stays address-only. */
export function buildLeaseObservations(groups: LeaseGroups, now: number): DeviceObservation[] {
    const observations: DeviceObservation[] = [];

    const add = (source: DeviceSource, leases: RuleLease[] | null): void => {
        for (const lease of leases ?? []) {
            const address = normalizeAddress(lease.ip);
            if (!address) continue;
            observations.push({
                key: deviceKey(normalizeMac(lease.mac), address),
                ip: address,
                name: cleanName(lease.hostname),
                vendor: '',
                source,
                seenAt: now,
            });
        }
    };

    add('adguard', groups.adguard);
    add('technitium', groups.technitium);
    add('opnsense', groups.opnsense);

    return observations;
}

export function buildArpObservations(entries: ArpEntry[], now: number): DeviceObservation[] {
    const observations: DeviceObservation[] = [];

    for (const entry of entries) {
        const address = normalizeAddress(entry.ip);
        if (!address) continue;
        observations.push({
            key: deviceKey(normalizeMac(entry.mac), address),
            ip: address,
            name: cleanName(entry.hostname),
            vendor: cleanName(entry.manufacturer),
            source: 'arp',
            seenAt: now,
        });
    }

    return observations;
}
