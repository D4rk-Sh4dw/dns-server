import { NextResponse } from 'next/server';

import { NO_STORE_HEADERS, hasSession } from '@/lib/api-session';
import {
    isPatchmonUpdateConfigured,
    loadPatchmonConfig,
    toPublicPatchmonConfig,
} from '@/lib/patchmon-config';
import { fetchPatchmonHosts, toPatchmonCode } from '@/lib/patchmon-client';

export const dynamic = 'force-dynamic';

export async function GET() {
    if (!(await hasSession())) {
        return NextResponse.json(
            { error: 'unauthorized' },
            { status: 401, headers: NO_STORE_HEADERS }
        );
    }
    try {
        const config = await loadPatchmonConfig();
        if (!config) {
            return NextResponse.json(
                { configured: false, canUpdate: false, config: toPublicPatchmonConfig(null), hosts: [], total: 0 },
                { headers: NO_STORE_HEADERS }
            );
        }
        const canUpdate = isPatchmonUpdateConfigured(config);
        try {
            const hosts = await fetchPatchmonHosts(config);
            hosts.sort(
                (a, b) =>
                    b.securityUpdatesCount - a.securityUpdatesCount ||
                    b.updatesCount - a.updatesCount
            );
            return NextResponse.json(
                { configured: true, canUpdate, config: toPublicPatchmonConfig(config), hosts, total: hosts.length },
                { headers: NO_STORE_HEADERS }
            );
        } catch (error) {
            const code = toPatchmonCode(error);
            return NextResponse.json(
                {
                    configured: true,
                    canUpdate,
                    config: toPublicPatchmonConfig(config),
                    hosts: [],
                    total: 0,
                    error: code,
                },
                { status: 502, headers: NO_STORE_HEADERS }
            );
        }
    } catch {
        console.error('[API] Failed to load PatchMon overview');
        return NextResponse.json(
            { error: 'invalid_response' },
            { status: 500, headers: NO_STORE_HEADERS }
        );
    }
}
