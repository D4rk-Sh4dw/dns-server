import { randomUUID } from 'node:crypto';

import { NextResponse } from 'next/server';

import { restoreDetectorState } from '@/lib/security-rules';
import {
    acknowledge,
    addMute,
    reopen,
    updateSecurityState,
} from '@/lib/security-store';
import { audited } from '@/lib/audited';

// Force dynamic to prevent caching
export const dynamic = 'force-dynamic';

type IncidentAction = 'acknowledge' | 'reopen' | 'mute' | 'acknowledgeAll';

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

export const POST = audited('security.incidents', async function (request: Request) {
    const body = await request.json().catch(() => null);
    const data = asRecord(body);
    if (!data) {
        return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
    }

    const action = data.action as IncidentAction | undefined;
    if (
        action !== 'acknowledge' &&
        action !== 'reopen' &&
        action !== 'mute' &&
        action !== 'acknowledgeAll'
    ) {
        return NextResponse.json({ error: 'invalid_action' }, { status: 400 });
    }

    try {
        if (action === 'acknowledgeAll') {
            await updateSecurityState(restoreDetectorState, state => {
                let changed = false;
                const incidents = state.incidents.map(incident => {
                    if (incident.status !== 'open') return incident;
                    changed = true;
                    return { ...incident, status: 'acknowledged' as const };
                });
                return changed ? { ...state, incidents } : null;
            });
            return NextResponse.json({ success: true });
        }

        const id = data.id;
        if (typeof id !== 'string' || !id) {
            return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
        }

        let scope: 'device' | 'everywhere' = 'device';
        if (action === 'mute' && data.scope !== undefined) {
            if (data.scope !== 'device' && data.scope !== 'everywhere') {
                return NextResponse.json({ error: 'invalid_scope' }, { status: 400 });
            }
            scope = data.scope;
        }

        const next = await updateSecurityState(restoreDetectorState, state => {
            if (action === 'acknowledge') return acknowledge(state, id);
            if (action === 'reopen') return reopen(state, id);
            return addMute({
                state,
                id,
                scope,
                now: Date.now(),
                createId: () => randomUUID(),
            });
        });

        if (next === null) {
            return NextResponse.json({ error: 'not_found' }, { status: 404 });
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('[API] Failed to update security incidents:', error);
        return NextResponse.json(
            { error: 'Failed to update incidents' },
            { status: 500 }
        );
    }
});
