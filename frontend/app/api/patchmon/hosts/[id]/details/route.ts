import { NextResponse } from 'next/server';

import { NO_STORE_HEADERS, hasSession } from '@/lib/api-session';
import { loadPatchmonConfig } from '@/lib/patchmon-config';
import { fetchPatchmonHostDetails, PatchmonError } from '@/lib/patchmon-client';

export const dynamic = 'force-dynamic';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function statusForCode(code: string): number {
    if (code === 'not_found') return 404;
    if (code === 'not_configured' || code === 'update_not_configured') return 503;
    return 502;
}

export async function GET(
    _request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    if (!(await hasSession())) {
        return NextResponse.json(
            { error: 'unauthorized' },
            { status: 401, headers: NO_STORE_HEADERS }
        );
    }
    const { id } = await params;
    if (!UUID_PATTERN.test(id)) {
        return NextResponse.json(
            { error: 'invalid_id' },
            { status: 400, headers: NO_STORE_HEADERS }
        );
    }
    try {
        const config = await loadPatchmonConfig();
        if (!config) {
            return NextResponse.json(
                { error: 'not_configured' },
                { status: 503, headers: NO_STORE_HEADERS }
            );
        }
        const result = await fetchPatchmonHostDetails(config, id);
        return NextResponse.json(result, { headers: NO_STORE_HEADERS });
    } catch (error) {
        if (error instanceof PatchmonError) {
            return NextResponse.json(
                { error: error.code },
                { status: statusForCode(error.code), headers: NO_STORE_HEADERS }
            );
        }
        console.error('[API] Failed to load PatchMon host details');
        return NextResponse.json(
            { error: 'invalid_response' },
            { status: 500, headers: NO_STORE_HEADERS }
        );
    }
}
