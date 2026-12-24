import { NextResponse } from 'next/server';

import { audited, sessionUser } from '@/lib/audited';
import { getIdsRuleStore, isIdsRuleFileError, type IdsRuleErrorCode } from '@/lib/ids-rules';
import { loadOpnsenseConfig } from '@/lib/opnsense-config';
import { restoreDetectorState } from '@/lib/security-rules';
import { loadSecurityState } from '@/lib/security-store';

export const dynamic = 'force-dynamic';

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function errorStatus(code: IdsRuleErrorCode): number {
    switch (code) {
        case 'not_configured':
        case 'invalid_input':
            return 400;
        case 'not_found':
            return 404;
        case 'already_disabled':
        case 'not_applied':
            return 409;
        case 'forbidden':
            return 403;
        case 'unreachable':
            return 502;
        case 'invalid_state_file':
            return 500;
        default:
            return 409;
    }
}

async function configured(): Promise<boolean> {
    try {
        return (await loadOpnsenseConfig()) !== null;
    } catch {
        return false;
    }
}

function mapError(error: unknown): NextResponse {
    if (isIdsRuleFileError(error)) {
        console.error('[API] The IDS rule file is unreadable');
        return NextResponse.json({ error: 'invalid_state_file' }, { status: 500 });
    }
    console.error('[API] IDS rule request failed');
    return NextResponse.json({ error: 'unreachable' }, { status: 502 });
}

export async function GET() {
    if (!(await configured())) {
        return NextResponse.json({ error: 'not_configured' }, { status: 400 });
    }
    try {
        const store = await getIdsRuleStore();
        const [mode, rules] = await Promise.all([store.getMode(), store.listCurrent()]);
        return NextResponse.json({ mode, rules });
    } catch (error) {
        return mapError(error);
    }
}

export const POST = audited('security.ids_rule', async function (request: Request) {
    const body = await request.json().catch(() => null);
    const data = asRecord(body);
    if (!data) {
        return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
    }

    if (data.action === 'reload') {
        if (!(await configured())) {
            return NextResponse.json({ error: 'not_configured' }, { status: 400 });
        }
        try {
            const result = await (await getIdsRuleStore()).reload();
            if ('error' in result) {
                return NextResponse.json({ error: result.error }, { status: errorStatus(result.error) });
            }
            return NextResponse.json({ success: true, reloaded: result.reloaded });
        } catch (error) {
            return mapError(error);
        }
    }

    const incidentId = typeof data.incidentId === 'string' ? data.incidentId.trim() : '';
    if (!incidentId) {
        return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
    }
    if (!(await configured())) {
        return NextResponse.json({ error: 'not_configured' }, { status: 400 });
    }

    let state;
    try {
        state = await loadSecurityState(restoreDetectorState);
    } catch {
        console.error('[API] Failed to read security state');
        return NextResponse.json({ error: 'unreachable' }, { status: 502 });
    }
    const incident = state.incidents.find(candidate => candidate.id === incidentId);
    if (!incident) {
        return NextResponse.json({ error: 'not_found' }, { status: 404 });
    }
    if (incident.type !== 'ids') {
        return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
    }

    // The sid comes only from the stored incident, never from the browser.
    try {
        const result = await (await getIdsRuleStore()).disableByIncident(
            incident,
            await sessionUser()
        );
        if ('error' in result) {
            return NextResponse.json(
                { error: result.error },
                { status: errorStatus(result.error) }
            );
        }
        return NextResponse.json({
            success: true,
            entry: result.entry,
            reloaded: result.reloaded,
        });
    } catch (error) {
        return mapError(error);
    }
});

export const DELETE = audited('security.ids_rule_enable', async function (request: Request) {
    const sid = new URL(request.url).searchParams.get('sid') ?? '';
    if (!sid) {
        return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
    }
    if (!(await configured())) {
        return NextResponse.json({ error: 'not_configured' }, { status: 400 });
    }
    try {
        const result = await (await getIdsRuleStore()).enable(sid);
        if ('error' in result) {
            return NextResponse.json({ error: result.error }, { status: errorStatus(result.error) });
        }
        return NextResponse.json({ success: true, sid: result.sid, reloaded: result.reloaded });
    } catch (error) {
        return mapError(error);
    }
});
