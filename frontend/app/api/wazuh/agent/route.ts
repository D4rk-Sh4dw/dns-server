import { NextResponse } from 'next/server';

import { loadWazuhConfig } from '@/lib/wazuh-config';
import { loadWazuhAgentDetail, toWazuhCode } from '@/lib/wazuh-client';
import { loadWazuhInsightsState } from '@/lib/wazuh-insights-state';

export const dynamic = 'force-dynamic';

/** Details of one agent. The browser may only choose the numeric agent id. */
export async function GET(request: Request) {
    const id = new URL(request.url).searchParams.get('id') ?? '';
    if (!/^\d{1,8}$/.test(id)) {
        return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
    }

    let config;
    try {
        config = await loadWazuhConfig();
    } catch {
        return NextResponse.json({ error: 'invalid_response' }, { status: 500 });
    }
    if (!config) return NextResponse.json({ error: 'not_configured' }, { status: 400 });

    try {
        const mutes = await loadWazuhInsightsState()
            .then(state => state.mutes)
            .catch(() => []);
        const detail = await loadWazuhAgentDetail(config, id, Date.now(), { mutes });
        if (!detail) return NextResponse.json({ error: 'unknown_agent' }, { status: 404 });
        return NextResponse.json(detail);
    } catch (error) {
        return NextResponse.json({ error: toWazuhCode(error) }, { status: 502 });
    }
}
