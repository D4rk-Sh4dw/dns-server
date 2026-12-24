import { NextResponse } from 'next/server';

import { loadWazuhConfig } from '@/lib/wazuh-config';
import { loadWazuhOverview } from '@/lib/wazuh-client';
import { loadWazuhInsightsState } from '@/lib/wazuh-insights-state';
import { loadWazuhOpsState } from '@/lib/wazuh-ops-state';
import { diskWarningLines } from '@/lib/wazuh-ops-checks';

export const dynamic = 'force-dynamic';

/** Overview with per-device lights. Cached 60 s; concurrent calls share one fetch. */
export async function GET() {
    try {
        const config = await loadWazuhConfig();
        if (!config) return NextResponse.json({ configured: false });

        // The mutes are part of the cache key: a new mute returns fresh data.
        const mutes = await loadWazuhInsightsState()
            .then(state => state.mutes)
            .catch(() => []);

        const overview = await loadWazuhOverview(config, Date.now(), { mutes });
        // Operating warnings are a local-state extra; a failure hides only them.
        const opsWarnings: Array<Record<string, unknown>> = [];
        try {
            const ops = await loadWazuhOpsState();
            const nameOf = new Map(overview.agents.map(agent => [agent.id, agent.name || `#${agent.id}`]));
            for (const line of diskWarningLines(ops.diskLatest)) {
                opsWarnings.push({
                    kind: 'disk',
                    agentId: line.agentId,
                    agentName: nameOf.get(line.agentId) ?? line.agentId,
                    mount: line.mount,
                    usedPercent: line.usedPercent,
                });
            }
            for (const [agentId, state] of Object.entries(ops.containerLoops)) {
                if (state.active) {
                    opsWarnings.push({
                        kind: 'container',
                        agentId,
                        agentName: nameOf.get(agentId) ?? agentId,
                        perHour: state.peakPerHour,
                    });
                }
            }
            for (const [agentId, checks] of Object.entries(ops.silentChecks)) {
                const features = checks.filter(check => check.status === 'silent').map(check => check.feature);
                if (features.length > 0) {
                    opsWarnings.push({
                        kind: 'silent',
                        agentId,
                        agentName: nameOf.get(agentId) ?? agentId,
                        features,
                    });
                }
            }
        } catch {
            // Ops state unreadable: the overview itself stays intact.
        }
        return NextResponse.json({ configured: true, ...overview, opsWarnings });
    } catch {
        console.error('[API] Wazuh overview failed');
        return NextResponse.json({ error: 'invalid_response' }, { status: 502 });
    }
}
