import { NextResponse } from 'next/server';

import { parseIdsRuleFacts } from '@/lib/ids-explain';
import { classifyBackendError, extractIdsSid, type IdsRuleErrorCode } from '@/lib/ids-rules';
import { fetchIdsRuleRow } from '@/lib/opnsense';
import { loadOpnsenseConfig } from '@/lib/opnsense-config';
import { restoreDetectorState } from '@/lib/security-rules';
import { loadSecurityState } from '@/lib/security-store';

export const dynamic = 'force-dynamic';

function errorStatus(code: IdsRuleErrorCode): number {
    switch (code) {
        case 'not_configured':
        case 'invalid_input':
            return 400;
        case 'not_found':
            return 404;
        case 'forbidden':
            return 403;
        case 'unreachable':
            return 502;
        default:
            return 502;
    }
}

// Read-only: no audited(). The sid comes only from the stored incident,
// never from the browser, and backend errors are mapped to codes only.
export async function GET(request: Request) {
    const incidentId = new URL(request.url).searchParams.get('incidentId')?.trim() ?? '';
    if (!incidentId) {
        return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
    }

    let config;
    try {
        config = await loadOpnsenseConfig();
    } catch {
        console.error('[API] Failed to read OPNsense config');
        return NextResponse.json({ error: 'unreachable' }, { status: 502 });
    }
    if (!config) {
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
    const sid = extractIdsSid(incident);
    if (!sid) {
        return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
    }

    try {
        const row = await fetchIdsRuleRow(config, sid);
        if (!row) {
            return NextResponse.json({ error: 'not_found' }, { status: 404 });
        }
        return NextResponse.json({ facts: parseIdsRuleFacts(row) });
    } catch (error) {
        const code = classifyBackendError(error);
        console.error('[API] IDS rule facts request failed');
        return NextResponse.json({ error: code }, { status: errorStatus(code) });
    }
}
