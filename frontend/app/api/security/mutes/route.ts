import { NextResponse } from 'next/server';

import { restoreDetectorState } from '@/lib/security-rules';
import { removeMute, updateSecurityState } from '@/lib/security-store';
import { audited } from '@/lib/audited';

// Force dynamic to prevent caching
export const dynamic = 'force-dynamic';

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

export const DELETE = audited('security.mutes', async function (request: Request) {
    const body = await request.json().catch(() => null);
    const id = asRecord(body)?.id;
    if (typeof id !== 'string' || !id) {
        return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
    }

    try {
        const next = await updateSecurityState(restoreDetectorState, state =>
            removeMute(state, id)
        );
        if (next === null) {
            return NextResponse.json({ error: 'not_found' }, { status: 404 });
        }
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('[API] Failed to remove security mute:', error);
        return NextResponse.json({ error: 'Failed to remove mute' }, { status: 500 });
    }
});
