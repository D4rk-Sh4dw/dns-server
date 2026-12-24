import { NextResponse } from 'next/server';

import { loadWazuhConfig } from '@/lib/wazuh-config';
import { fetchWazuhAgents, fetchWazuhHealth, toWazuhCode } from '@/lib/wazuh-client';
import { loadWazuhOpsState } from '@/lib/wazuh-ops-state';

export const dynamic = 'force-dynamic';

/** Health report. One failing part shows as unknown, never as ok. */
export async function GET() {
    try {
        const config = await loadWazuhConfig();
        if (!config) return NextResponse.json({ error: 'not_configured' }, { status: 400 });
        const now = Date.now();
        const [agents, ops] = await Promise.all([
            fetchWazuhAgents(config).catch(() => []),
            loadWazuhOpsState().catch(() => null),
        ]);
        const report = await fetchWazuhHealth(config, now, agents, ops?.samples ?? []);
        return NextResponse.json(report);
    } catch (error) {
        return NextResponse.json({ error: toWazuhCode(error) }, { status: 502 });
    }
}
