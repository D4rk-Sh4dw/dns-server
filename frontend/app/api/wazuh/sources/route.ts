import { NextResponse } from 'next/server';

import { audited } from '@/lib/audited';
import { loadWazuhConfig } from '@/lib/wazuh-config';
import { fetchWazuhIntegrations, setWazuhIntegrationEnabled, toWazuhCode } from '@/lib/wazuh-client';
import { parseSourceToggleInput, WAZUH_SUGGESTED_SOURCES } from '@/lib/wazuh-sources';

export const dynamic = 'force-dynamic';

/** Suggested sources first; the rest only behind a search query. */
export async function GET(request: Request) {
    try {
        const config = await loadWazuhConfig();
        if (!config) return NextResponse.json({ error: 'not_configured' }, { status: 400 });
        const query = new URL(request.url).searchParams.get('q') ?? '';
        const integrations = await fetchWazuhIntegrations(config, query);
        return NextResponse.json({
            integrations,
            suggested: [...WAZUH_SUGGESTED_SOURCES],
            query,
        });
    } catch (error) {
        return NextResponse.json({ error: toWazuhCode(error) }, { status: 502 });
    }
}

export const POST = audited('wazuh.sources', async function (request: Request) {
    try {
        const config = await loadWazuhConfig();
        if (!config) return NextResponse.json({ error: 'not_configured' }, { status: 400 });
        const input = parseSourceToggleInput(await request.json().catch(() => null));
        if (!input) return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
        const result = await setWazuhIntegrationEnabled(config, input.id, input.enabled, {
            confirmProtected: input.confirmProtected,
        });
        if (result === 'pending') {
            // The PUT landed, but verification did not catch up within the
            // 20 s poll budget. Do not block the request any longer.
            return NextResponse.json(
                { pending: true, ok: true, id: input.id, enabled: input.enabled },
                { status: 202 }
            );
        }
        return NextResponse.json({ ok: true, id: input.id, enabled: input.enabled });
    } catch (error) {
        const code = toWazuhCode(error);
        console.error('[API] Wazuh source toggle failed');
        return NextResponse.json(
            { error: code },
            { status: code === 'not_supported' ? 422 : code === 'locked_source' || code === 'protected_integration' ? 409 : 502 }
        );
    }
});
