import { NextResponse } from 'next/server';

import { loadWazuhConfig } from '@/lib/wazuh-config';
import { fetchWazuhNoiseContext, toWazuhCode, wazuhIndexerSearch } from '@/lib/wazuh-client';
import { loadWazuhInsightsState } from '@/lib/wazuh-insights-state';
import { fetchWazuhFindingContext, parseFindingContextBody } from '@/lib/wazuh-finding-context';

export const dynamic = 'force-dynamic';

// POST only and read-only: the group identity and the range travel in the
// JSON body. Loaded only when a finding group is opened.
export async function POST(request: Request) {
    const body = await request.json().catch(() => null);
    const parsed = parseFindingContextBody(body, Date.now());
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

    let config;
    try {
        config = await loadWazuhConfig();
    } catch {
        return NextResponse.json({ error: 'invalid_response' }, { status: 500 });
    }
    if (!config) return NextResponse.json({ error: 'not_configured' }, { status: 400 });

    try {
        // The same noise context and mutes as the group, so the numbers match.
        const [noise, mutes] = await Promise.all([
            fetchWazuhNoiseContext(config, parsed.request.sinceMs, parsed.request.untilMs),
            loadWazuhInsightsState()
                .then(state => state.mutes)
                .catch(() => []),
        ]);
        const context = await fetchWazuhFindingContext(wazuhIndexerSearch(config), parsed.request, {
            noise,
            mutes,
        });
        return NextResponse.json(context);
    } catch (error) {
        return NextResponse.json({ error: toWazuhCode(error) }, { status: 502 });
    }
}
