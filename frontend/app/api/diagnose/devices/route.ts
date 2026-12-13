import { NextResponse } from 'next/server';
import { isIP } from 'node:net';
import * as adguard from '@/lib/adguard';
import * as technitium from '@/lib/technitium';

interface Device {
    address: string;
    name: string;
    detail: string;
}

interface Lease {
    address: string;
    name: string;
    mac?: string;
}

type JsonObject = Record<string, unknown>;

function toObject(value: unknown): JsonObject | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as JsonObject)
        : null;
}

function toStringValue(value: unknown): string | null {
    return typeof value === 'string' ? value : null;
}

function toArray(value: unknown): unknown[] {
    return Array.isArray(value) ? value : [];
}

function normalizeMac(value: string): string {
    return value.trim().toLowerCase().replace(/[:-]/g, '');
}

function looksLikeMac(value: string): boolean {
    return (
        /^([0-9a-f]{2}[:-]){5}[0-9a-f]{2}$/i.test(value) ||
        /^[0-9a-f]{12}$/i.test(value)
    );
}

function parseLeases(adguardDhcp: unknown, technitiumLeases: unknown): Lease[] {
    const leases: Lease[] = [];
    const dhcp = toObject(adguardDhcp);

    for (const key of ['leases', 'static_leases']) {
        for (const item of toArray(dhcp?.[key])) {
            const lease = toObject(item);
            if (!lease) continue;
            const address = toStringValue(lease.ip);
            if (!address) continue;
            leases.push({
                address,
                name: toStringValue(lease.hostname) ?? address,
                mac: toStringValue(lease.mac) ?? undefined,
            });
        }
    }

    for (const item of toArray(technitiumLeases)) {
        const lease = toObject(item);
        if (!lease) continue;
        const address = toStringValue(lease.ipAddress ?? lease.ip_address);
        if (!address) continue;
        leases.push({
            address,
            name: toStringValue(lease.hostname) ?? address,
            mac:
                toStringValue(lease.hardwareAddress ?? lease.hardware_address) ??
                undefined,
        });
    }

    return leases;
}

export async function GET() {
    const [clientsData, dhcp, technitiumLeases] = await Promise.all([
        adguard.getClients().catch(() => null),
        adguard.getDhcpStatus().catch(() => null),
        technitium.listDHCPLeases().catch(() => null),
    ]);

    if (!clientsData && !dhcp && !technitiumLeases) {
        return NextResponse.json(
            { error: 'Failed to load devices' },
            { status: 502 }
        );
    }

    const leases = parseLeases(dhcp, technitiumLeases);
    const macToIp = new Map<string, string>();
    for (const lease of leases) {
        if (lease.mac) macToIp.set(normalizeMac(lease.mac), lease.address);
    }

    const devices = new Map<string, Device>();

    for (const lease of leases) {
        const existing = devices.get(lease.address);
        if (!existing) {
            devices.set(lease.address, {
                address: lease.address,
                name: lease.name,
                detail: 'dhcp',
            });
        } else if (existing.name === existing.address) {
            existing.name = lease.name;
        }
    }

    const clientsObject = toObject(clientsData);
    for (const item of toArray(clientsObject?.auto_clients)) {
        const client = toObject(item);
        if (!client) continue;
        const address = toStringValue(client.ip);
        if (!address) continue;
        const name = toStringValue(client.name) ?? address;
        const existing = devices.get(address);
        if (existing) {
            if (existing.name === existing.address) existing.name = name;
        } else {
            devices.set(address, { address, name, detail: 'auto' });
        }
    }

    for (const item of toArray(clientsObject?.clients)) {
        const client = toObject(item);
        if (!client) continue;
        const name = toStringValue(client.name);
        if (!name) continue;

        for (const id of toArray(client.ids)) {
            if (typeof id !== 'string') continue;
            const identifier = id.trim();
            if (!identifier) continue;

            if (identifier.includes('/')) continue; // CIDR ranges are not devices.

            const addresses: string[] = [];
            if (isIP(identifier) !== 0) {
                addresses.push(identifier);
            } else if (looksLikeMac(identifier)) {
                const ip = macToIp.get(normalizeMac(identifier));
                if (ip) addresses.push(ip);
            } else {
                // AdGuard ClientID.
                addresses.push(identifier);
            }

            for (const address of addresses) {
                const existing = devices.get(address);
                const detail = isIP(address) !== 0 ? 'client' : 'client_id';
                if (existing) {
                    existing.name = name;
                    existing.detail = detail;
                } else {
                    devices.set(address, { address, name, detail });
                }
            }
        }
    }

    const sorted = Array.from(devices.values()).sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    );

    return NextResponse.json({ devices: sorted });
}
