// Cloudflare DNS API Client
// Docs: https://developers.cloudflare.com/api/
//
// Every exported function takes the credentials explicitly - there is no
// module-global state, so concurrent requests and the DynDNS background job
// can never overwrite each other's credentials.

import type { CloudflareCredentials } from './cloudflare-config';

const CLOUDFLARE_API_URL = 'https://api.cloudflare.com/client/v4';

export interface CloudflareZone {
    id: string;
    name: string;
    status?: string;
    name_servers?: string[];
    plan?: { name?: string };
    created_on?: string;
    modified_on?: string;
}

export interface CloudflareRecord {
    id: string;
    zone_id?: string;
    zone_name?: string;
    name: string;
    type: string;
    content?: string;
    ttl?: number;
    proxied?: boolean;
    priority?: number;
    data?: Record<string, unknown>;
    comment?: string | null;
    created_on?: string;
    modified_on?: string;
}

export interface CloudflareRecordInput {
    type?: string;
    name?: string;
    content?: string;
    ttl?: number;
    proxied?: boolean;
    priority?: number;
    data?: Record<string, unknown>;
    comment?: string;
}

interface CloudflareErrorEntry {
    code?: number;
    message?: string;
}

interface CloudflareEnvelope<T> {
    success?: boolean;
    errors?: CloudflareErrorEntry[];
    result?: T;
    result_info?: {
        page?: number;
        per_page?: number;
        count?: number;
        total_count?: number;
        total_pages?: number;
    };
}

const PROXYABLE_TYPES = new Set(['A', 'AAAA', 'CNAME']);

function buildAuthHeaders(creds: CloudflareCredentials): Record<string, string> {
    if (!creds) {
        throw new Error('Cloudflare credentials are missing');
    }
    if (creds.authType === 'key') {
        if (!creds.apiKey || !creds.email) {
            throw new Error('Cloudflare Global API Key and account email are required');
        }
        return {
            'X-Auth-Email': creds.email,
            'X-Auth-Key': creds.apiKey,
        };
    }
    if (!creds.apiToken) {
        throw new Error('Cloudflare API token is required');
    }
    return {
        Authorization: `Bearer ${creds.apiToken}`,
    };
}

function formatCloudflareErrors(errors: CloudflareErrorEntry[] | undefined): string | null {
    if (!Array.isArray(errors) || errors.length === 0) return null;
    return errors
        .map(err => {
            const message = err.message || 'Unknown Cloudflare error';
            return err.code !== undefined ? `${message} (code ${err.code})` : message;
        })
        .join('; ');
}

async function cloudflareRequest<T>(
    creds: CloudflareCredentials,
    endpoint: string,
    options: RequestInit = {}
): Promise<CloudflareEnvelope<T>> {
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(options.headers as Record<string, string> | undefined),
        ...buildAuthHeaders(creds),
    };

    const response = await fetch(`${CLOUDFLARE_API_URL}${endpoint}`, {
        ...options,
        headers,
        cache: 'no-store',
    });

    const text = await response.text();
    let data: CloudflareEnvelope<T> | null = null;
    if (text) {
        try {
            data = JSON.parse(text) as CloudflareEnvelope<T>;
        } catch {
            data = null;
        }
    }

    if (!data) {
        const snippet = text.trim().slice(0, 200);
        throw new Error(
            `Cloudflare API error: HTTP ${response.status}${snippet ? ` – ${snippet}` : ''}`
        );
    }

    if (!response.ok || data.success === false) {
        const detail = formatCloudflareErrors(data.errors);
        throw new Error(
            `Cloudflare API error: ${detail || `HTTP ${response.status}`}`
        );
    }

    return data;
}

async function cloudflareFetch<T>(
    creds: CloudflareCredentials,
    endpoint: string,
    options: RequestInit = {}
): Promise<T | undefined> {
    const envelope = await cloudflareRequest<T>(creds, endpoint, options);
    return envelope.result;
}

// Cloudflare zone and record IDs are 32 hex characters. Validate them before they
// are put into a URL path, so client input can never reach other API endpoints.
function cfId(value: string, kind: string): string {
    if (!/^[a-f0-9]{32}$/i.test(value)) {
        throw new Error(`Invalid Cloudflare ${kind} id`);
    }
    return value;
}

// Zone Management
export async function listZones(creds: CloudflareCredentials): Promise<CloudflareZone[]> {
    const perPage = 50;
    const zones: CloudflareZone[] = [];

    for (let page = 1; page <= 1000; page++) {
        const envelope = await cloudflareRequest<CloudflareZone[]>(
            creds,
            `/zones?per_page=${perPage}&page=${page}`
        );
        const batch = Array.isArray(envelope.result) ? envelope.result : [];
        zones.push(...batch);

        const totalPages = envelope.result_info?.total_pages;
        if (batch.length === 0) break;
        if (!totalPages || page >= totalPages) break;
    }

    return zones;
}

export async function createZone(creds: CloudflareCredentials, domain: string): Promise<CloudflareZone> {
    const zone = await cloudflareFetch<CloudflareZone>(creds, '/zones', {
        method: 'POST',
        body: JSON.stringify({
            name: domain,
            type: 'full', // Full DNS zone
        }),
    });
    if (!zone) throw new Error('Cloudflare did not return the created zone');
    return zone;
}

export async function deleteZone(creds: CloudflareCredentials, zoneId: string): Promise<void> {
    await cloudflareFetch<{ id?: string }>(creds, `/zones/${cfId(zoneId, 'zone')}`, {
        method: 'DELETE',
    });
}

export async function getZoneByName(creds: CloudflareCredentials, name: string): Promise<CloudflareZone | null> {
    const wanted = name.replace(/\.$/, '').trim().toLowerCase();
    if (!wanted) return null;

    const envelope = await cloudflareRequest<CloudflareZone[]>(
        creds,
        `/zones?name=${encodeURIComponent(name)}&per_page=50`
    );
    const zones = Array.isArray(envelope.result) ? envelope.result : [];
    return zones.find(zone => zone.name.replace(/\.$/, '').toLowerCase() === wanted) ?? null;
}

export async function getZoneId(creds: CloudflareCredentials, domain: string): Promise<string | null> {
    const zone = await getZoneByName(creds, domain);
    return zone?.id ?? null;
}

// DNS Records
export async function listRecords(creds: CloudflareCredentials, zoneId: string): Promise<CloudflareRecord[]> {
    const perPage = 100;
    const records: CloudflareRecord[] = [];

    for (let page = 1; page <= 1000; page++) {
        const envelope = await cloudflareRequest<CloudflareRecord[]>(
            creds,
            `/zones/${cfId(zoneId, 'zone')}/dns_records?per_page=${perPage}&page=${page}`
        );
        const batch = Array.isArray(envelope.result) ? envelope.result : [];
        records.push(...batch);

        const totalPages = envelope.result_info?.total_pages;
        if (batch.length === 0) break;
        if (!totalPages || page >= totalPages) break;
    }

    return records;
}

function normalizeSrvData(input: CloudflareRecordInput): Record<string, unknown> | null {
    const raw = input.data;
    if (raw) {
        return {
            priority: Number(raw.priority ?? input.priority ?? 0) || 0,
            weight: Number(raw.weight ?? 0) || 0,
            port: Number(raw.port ?? 0) || 0,
            target: String(raw.target ?? input.content ?? ''),
        };
    }

    // Accept the textual form "priority weight port target" as a convenience.
    if (input.content) {
        const parts = input.content.trim().split(/\s+/);
        if (parts.length === 4) {
            const [priority, weight, port, target] = parts;
            return {
                priority: Number(priority) || 0,
                weight: Number(weight) || 0,
                port: Number(port) || 0,
                target,
            };
        }
    }

    return null;
}

function buildRecordPayload(input: CloudflareRecordInput, forCreate: boolean): Record<string, unknown> {
    const type = (input.type || '').toUpperCase();
    if (!type && forCreate) throw new Error('Record type is required');

    const payload: Record<string, unknown> = {};
    if (type) payload.type = type;

    if (input.name) {
        payload.name = input.name;
    } else if (forCreate) {
        throw new Error('Record name is required');
    }

    if (input.ttl !== undefined && input.ttl !== null && !Number.isNaN(Number(input.ttl))) {
        payload.ttl = Number(input.ttl);
    } else if (forCreate) {
        payload.ttl = 1; // Auto
    }

    if (input.comment !== undefined) {
        payload.comment = input.comment;
    }

    if (type === 'SRV') {
        // SRV records carry their value in `data`, never in `content`.
        const data = normalizeSrvData(input);
        if (data) {
            payload.data = data;
        } else if (forCreate) {
            throw new Error('SRV records require priority, weight, port and target');
        }
    } else {
        if (input.content !== undefined) {
            payload.content = input.content;
        }
        if (type === 'MX') {
            if (input.priority !== undefined) {
                payload.priority = Number(input.priority);
            } else if (forCreate) {
                payload.priority = 10;
            }
        }
    }

    // On update the type may be omitted (e.g. a pure proxied toggle); Cloudflare
    // itself rejects proxied for unsupported types, so pass it through then.
    if (PROXYABLE_TYPES.has(type) || (!forCreate && !type)) {
        if (input.proxied !== undefined) {
            payload.proxied = input.proxied;
        } else if (forCreate) {
            payload.proxied = false;
        }
    }

    return payload;
}

export async function createRecord(
    creds: CloudflareCredentials,
    zoneId: string,
    input: CloudflareRecordInput
): Promise<CloudflareRecord> {
    const record = await cloudflareFetch<CloudflareRecord>(creds, `/zones/${cfId(zoneId, 'zone')}/dns_records`, {
        method: 'POST',
        body: JSON.stringify(buildRecordPayload(input, true)),
    });
    if (!record) throw new Error('Cloudflare did not return the created record');
    return record;
}

export async function updateRecord(
    creds: CloudflareCredentials,
    zoneId: string,
    recordId: string,
    input: CloudflareRecordInput
): Promise<CloudflareRecord> {
    // PATCH (not PUT) so that fields we do not send - e.g. `proxied` - are preserved.
    const record = await cloudflareFetch<CloudflareRecord>(
        creds,
        `/zones/${cfId(zoneId, 'zone')}/dns_records/${cfId(recordId, 'record')}`,
        {
            method: 'PATCH',
            body: JSON.stringify(buildRecordPayload(input, false)),
        }
    );
    if (!record) throw new Error('Cloudflare did not return the updated record');
    return record;
}

export async function deleteRecord(
    creds: CloudflareCredentials,
    zoneId: string,
    recordId: string
): Promise<void> {
    await cloudflareFetch<{ id?: string }>(creds, `/zones/${cfId(zoneId, 'zone')}/dns_records/${cfId(recordId, 'record')}`, {
        method: 'DELETE',
    });
}

// Convenience function: Create zone with A and AAAA records
export async function createZoneWithRecords(
    creds: CloudflareCredentials,
    domain: string,
    publicIpv4?: string,
    publicIpv6?: string
): Promise<{ zone: CloudflareZone; records: CloudflareRecord[] }> {
    const zone = await createZone(creds, domain);
    const zoneId = zone.id;
    const records: CloudflareRecord[] = [];

    if (publicIpv4) {
        records.push(
            await createRecord(creds, zoneId, {
                type: 'A',
                name: domain,
                content: publicIpv4,
                ttl: 1,
            })
        );
    }

    if (publicIpv6) {
        records.push(
            await createRecord(creds, zoneId, {
                type: 'AAAA',
                name: domain,
                content: publicIpv6,
                ttl: 1,
            })
        );
    }

    return { zone, records };
}

// Test connection
export async function testConnection(
    creds: CloudflareCredentials
): Promise<{ ok: boolean; error?: string }> {
    try {
        if (creds.authType === 'key') {
            await cloudflareFetch<Record<string, unknown>>(creds, '/user');
        } else {
            await cloudflareFetch<Record<string, unknown>>(creds, '/user/tokens/verify');
        }
        return { ok: true };
    } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
}
