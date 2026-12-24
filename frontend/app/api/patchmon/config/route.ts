import { NextResponse } from 'next/server';

import { NO_STORE_HEADERS, hasSession } from '@/lib/api-session';
import { audited } from '@/lib/audited';
import {
    loadPatchmonConfig,
    mergePatchmonConfig,
    savePatchmonConfig,
    toPublicPatchmonConfig,
} from '@/lib/patchmon-config';

export const dynamic = 'force-dynamic';

/** Browser-safe view only: no apiSecret, no password, no CA text. */
export async function GET() {
    if (!(await hasSession())) {
        return NextResponse.json(
            { error: 'unauthorized' },
            { status: 401, headers: NO_STORE_HEADERS }
        );
    }
    try {
        return NextResponse.json(
            { config: toPublicPatchmonConfig(await loadPatchmonConfig()) },
            { headers: NO_STORE_HEADERS }
        );
    } catch {
        console.error('[API] Failed to read PatchMon config');
        return NextResponse.json(
            { error: 'invalid_response' },
            { status: 500, headers: NO_STORE_HEADERS }
        );
    }
}

async function saveHandler(request: Request) {
    if (!(await hasSession())) {
        return NextResponse.json(
            { error: 'unauthorized' },
            { status: 401, headers: NO_STORE_HEADERS }
        );
    }
    try {
        const body = await request.json().catch(() => null);
        if (body === null) {
            return NextResponse.json(
                { error: 'invalid_input' },
                { status: 400, headers: NO_STORE_HEADERS }
            );
        }
        const stored = await loadPatchmonConfig();
        const merged = mergePatchmonConfig(stored, body);
        if ('error' in merged) {
            return NextResponse.json(
                { error: merged.error },
                { status: 400, headers: NO_STORE_HEADERS }
            );
        }
        await savePatchmonConfig(merged.config);
        return NextResponse.json(
            { config: toPublicPatchmonConfig(merged.config) },
            { headers: NO_STORE_HEADERS }
        );
    } catch {
        console.error('[API] Failed to save PatchMon config');
        return NextResponse.json(
            { error: 'invalid_response' },
            { status: 500, headers: NO_STORE_HEADERS }
        );
    }
}

export const PUT = audited('patchmon.config', saveHandler);
export const POST = audited('patchmon.config', saveHandler);
