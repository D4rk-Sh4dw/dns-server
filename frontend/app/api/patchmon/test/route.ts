import { NextResponse } from 'next/server';

import { NO_STORE_HEADERS, hasSession } from '@/lib/api-session';
import { loadPatchmonConfig, mergePatchmonConfig } from '@/lib/patchmon-config';
import { testPatchmonLogin, testPatchmonRead } from '@/lib/patchmon-client';

export const dynamic = 'force-dynamic';

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Tests the read access (API key) and, when a user is configured, the login
 * separately. The form values are merged with the stored config by the same
 * function the save route uses. Nothing is saved. Like the Wazuh test route,
 * this is not audited.
 */
export async function POST(request: Request) {
    if (!(await hasSession())) {
        return NextResponse.json(
            { error: 'unauthorized' },
            { status: 401, headers: NO_STORE_HEADERS }
        );
    }
    try {
        const body: unknown = await request.json().catch(() => ({}));
        if (!isRecord(body)) {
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

        const [read, login] = await Promise.all([
            testPatchmonRead(merged.config),
            testPatchmonLogin(merged.config),
        ]);
        return NextResponse.json({ read, login }, { headers: NO_STORE_HEADERS });
    } catch {
        console.error('[API] PatchMon connection test failed');
        return NextResponse.json(
            { error: 'invalid_response' },
            { status: 502, headers: NO_STORE_HEADERS }
        );
    }
}
