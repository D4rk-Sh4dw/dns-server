import { NextResponse } from 'next/server';
import * as cloudflare from '@/lib/cloudflare';
import type { CloudflareRecordInput } from '@/lib/cloudflare';
import { loadCloudflareConfig } from '@/lib/cloudflare-config';
import { audited } from '@/lib/audited';

const NOT_CONFIGURED = { error: 'Cloudflare is not configured' };

function errorMessage(error: unknown, fallback = 'Cloudflare request failed'): string {
    if (error instanceof Error && error.message) return error.message;
    if (typeof error === 'string' && error) return error;
    return fallback;
}

function str(value: unknown): string | undefined {
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function normalizeName(name: string | undefined): string {
    return (name ?? '').replace(/\.$/, '').trim().toLowerCase();
}

function sameName(a: string | undefined, b: string | undefined): boolean {
    return normalizeName(a) === normalizeName(b);
}

function absoluteName(name: string, zoneName: string): string {
    const zone = zoneName.replace(/\.$/, '');
    const raw = (name ?? '').replace(/\.$/, '').trim();
    if (!raw || raw === '@') return zone;
    const lower = raw.toLowerCase();
    const lowerZone = zone.toLowerCase();
    if (lower === lowerZone) return zone;
    if (lower.endsWith(`.${lowerZone}`)) return raw;
    return `${raw}.${zone}`;
}

function recordInputFrom(source: unknown): CloudflareRecordInput {
    const src = (source && typeof source === 'object' ? source : {}) as Record<string, unknown>;
    const input: CloudflareRecordInput = {
        type: str(src.type)?.toUpperCase() ?? '',
        name: str(src.name) ?? '',
    };

    if (typeof src.content === 'string') input.content = src.content;
    if (src.ttl !== undefined && src.ttl !== null && !Number.isNaN(Number(src.ttl))) {
        input.ttl = Number(src.ttl);
    }
    if (typeof src.proxied === 'boolean') input.proxied = src.proxied;
    if (src.priority !== undefined && src.priority !== null && !Number.isNaN(Number(src.priority))) {
        input.priority = Number(src.priority);
    }
    if (src.data && typeof src.data === 'object') {
        input.data = src.data as Record<string, unknown>;
    }
    if (typeof src.comment === 'string') input.comment = src.comment;

    return input;
}

export async function GET(request: Request) {
    const creds = await loadCloudflareConfig();
    if (!creds) {
        return NextResponse.json(NOT_CONFIGURED, { status: 400 });
    }

    const { searchParams } = new URL(request.url);
    const zoneIdParam = str(searchParams.get('zoneId'));
    const zoneNameParam = str(searchParams.get('zoneName'));

    if (!zoneIdParam && !zoneNameParam) {
        return NextResponse.json({ error: 'zoneId or zoneName is required' }, { status: 400 });
    }

    try {
        let zoneId = zoneIdParam;
        if (!zoneId && zoneNameParam) {
            const zone = await cloudflare.getZoneByName(creds, zoneNameParam);
            if (!zone) {
                // The zone is simply not managed by Cloudflare - no records to show.
                return NextResponse.json([]);
            }
            zoneId = zone.id;
        }

        const records = await cloudflare.listRecords(creds, zoneId as string);
        return NextResponse.json(records);
    } catch (error) {
        console.error('Cloudflare records fetch error:', error);
        return NextResponse.json({ error: errorMessage(error, 'Failed to fetch records') }, { status: 502 });
    }
}

export const POST = audited('cloudflare.record', async function (request: Request) {
    let body: Record<string, unknown>;
    try {
        body = (await request.json()) as Record<string, unknown>;
    } catch {
        return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const creds = await loadCloudflareConfig();
    if (!creds) {
        return NextResponse.json(NOT_CONFIGURED, { status: 400 });
    }

    const action = str(body.action);

    try {
        switch (action) {
            case 'create': {
                const zoneId = str(body.zoneId);
                if (!zoneId) {
                    return NextResponse.json({ error: 'Missing zoneId' }, { status: 400 });
                }
                const input = recordInputFrom(body.record ?? body);
                if (!input.type || !input.name) {
                    return NextResponse.json({ error: 'Missing record type or name' }, { status: 400 });
                }
                const record = await cloudflare.createRecord(creds, zoneId, input);
                return NextResponse.json(record);
            }
            case 'update': {
                const zoneId = str(body.zoneId);
                const recordId = str(body.recordId);
                if (!zoneId || !recordId) {
                    return NextResponse.json({ error: 'Missing zoneId or recordId' }, { status: 400 });
                }
                const input = recordInputFrom(body.record ?? body);
                const record = await cloudflare.updateRecord(creds, zoneId, recordId, input);
                return NextResponse.json(record);
            }
            case 'delete': {
                const zoneId = str(body.zoneId);
                const recordId = str(body.recordId);
                if (!zoneId || !recordId) {
                    return NextResponse.json({ error: 'Missing zoneId or recordId' }, { status: 400 });
                }
                await cloudflare.deleteRecord(creds, zoneId, recordId);
                return NextResponse.json({ success: true });
            }
            case 'upsert': {
                const zoneName = str(body.zoneName);
                if (!zoneName) {
                    return NextResponse.json({ error: 'Missing zoneName' }, { status: 400 });
                }
                const input = recordInputFrom(body.record);
                if (!input.type || !input.name) {
                    return NextResponse.json({ error: 'Missing record type or name' }, { status: 400 });
                }

                const zone = await cloudflare.getZoneByName(creds, zoneName);
                if (!zone) {
                    return NextResponse.json({ error: `Zone ${zoneName} not found in Cloudflare` }, { status: 404 });
                }

                input.name = absoluteName(input.name, zone.name);

                const match = (body.match && typeof body.match === 'object'
                    ? body.match
                    : {}) as Record<string, unknown>;
                const matchType = str(match.type) ?? input.type;
                const matchName = absoluteName(str(match.name) ?? input.name, zone.name);
                const matchContent = str(match.content);

                const records = await cloudflare.listRecords(creds, zone.id);
                const existing = records.find(rec => {
                    if (rec.type !== matchType) return false;
                    if (!sameName(rec.name, matchName)) return false;
                    if (matchContent !== undefined && (rec.content ?? '').trim() !== matchContent.trim()) {
                        return false;
                    }
                    return true;
                });

                if (existing) {
                    const record = await cloudflare.updateRecord(creds, zone.id, existing.id, input);
                    return NextResponse.json({ action: 'updated', record });
                }

                const record = await cloudflare.createRecord(creds, zone.id, input);
                return NextResponse.json({ action: 'created', record });
            }
            case 'deleteByName': {
                const zoneName = str(body.zoneName);
                const type = str(body.type)?.toUpperCase();
                const name = str(body.name);
                if (!zoneName || !type || !name) {
                    return NextResponse.json(
                        { error: 'Missing zoneName, type or name' },
                        { status: 400 }
                    );
                }
                const content = str(body.content);

                const zone = await cloudflare.getZoneByName(creds, zoneName);
                if (!zone) {
                    // Nothing can match in a zone Cloudflare does not know - 0 is not an error.
                    return NextResponse.json({ deleted: 0 });
                }

                const fullName = absoluteName(name, zone.name);
                const records = await cloudflare.listRecords(creds, zone.id);
                const matches = records.filter(rec => {
                    if (rec.type !== type) return false;
                    if (!sameName(rec.name, fullName)) return false;
                    if (content !== undefined && (rec.content ?? '').trim() !== content.trim()) {
                        return false;
                    }
                    return true;
                });

                for (const rec of matches) {
                    await cloudflare.deleteRecord(creds, zone.id, rec.id);
                }
                return NextResponse.json({ deleted: matches.length });
            }
            default:
                return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
        }
    } catch (error) {
        console.error('Cloudflare record action error:', error);
        return NextResponse.json({ error: errorMessage(error) }, { status: 502 });
    }
});
