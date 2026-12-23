import { NextResponse } from 'next/server';
import * as cloudflare from '@/lib/cloudflare';
import {
    loadCloudflareConfig,
    readStoredCloudflareConfig,
    type CloudflareCredentials,
} from '@/lib/cloudflare-config';
import { audited } from '@/lib/audited';

function errorMessage(error: unknown, fallback = 'Cloudflare request failed'): string {
    if (error instanceof Error && error.message) return error.message;
    if (typeof error === 'string' && error) return error;
    return fallback;
}

function str(value: unknown): string | undefined {
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

const NOT_CONFIGURED = { error: 'Cloudflare is not configured' };

export async function GET() {
    const creds = await loadCloudflareConfig();
    if (!creds) {
        return NextResponse.json(NOT_CONFIGURED, { status: 400 });
    }

    try {
        const zones = await cloudflare.listZones(creds);
        return NextResponse.json(zones);
    } catch (error) {
        console.error('Cloudflare zones error:', error);
        return NextResponse.json({ error: errorMessage(error, 'Failed to fetch Cloudflare zones') }, { status: 502 });
    }
}

export const POST = audited('cloudflare.zone', async function (request: Request) {
    let body: Record<string, unknown>;
    try {
        body = (await request.json()) as Record<string, unknown>;
    } catch {
        return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const action = str(body.action);

    // The settings page may test credentials that are not saved yet.
    if (action === 'test') {
        const stored = await readStoredCloudflareConfig();
        const authType: CloudflareCredentials['authType'] =
            body.authType === 'key' ? 'key' : body.authType === 'token' ? 'token' : stored.authType;
        const candidate: CloudflareCredentials = {
            authType,
            email: str(body.email) ?? stored.email,
            apiToken: str(body.apiToken) ?? stored.apiToken,
            apiKey: str(body.apiKey) ?? stored.apiKey,
        };

        const result = await cloudflare.testConnection(candidate);
        return NextResponse.json({ connected: result.ok, error: result.error });
    }

    const creds = await loadCloudflareConfig();
    if (!creds) {
        return NextResponse.json(NOT_CONFIGURED, { status: 400 });
    }

    try {
        switch (action) {
            case 'create': {
                const zone = str(body.zone);
                if (!zone) {
                    return NextResponse.json({ error: 'Zone name is required' }, { status: 400 });
                }
                const result = await cloudflare.createZoneWithRecords(
                    creds,
                    zone,
                    str(body.publicIpv4),
                    str(body.publicIpv6)
                );
                return NextResponse.json(result);
            }
            case 'delete': {
                const zone = str(body.zone);
                if (!zone) {
                    return NextResponse.json({ error: 'Zone name is required' }, { status: 400 });
                }
                const existing = await cloudflare.getZoneByName(creds, zone);
                if (!existing) {
                    return NextResponse.json({ error: 'Zone not found in Cloudflare' }, { status: 404 });
                }
                await cloudflare.deleteZone(creds, existing.id);
                return NextResponse.json({ success: true });
            }
            default:
                return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
        }
    } catch (error) {
        console.error('Cloudflare zone action error:', error);
        return NextResponse.json({ error: errorMessage(error) }, { status: 502 });
    }
});
