import { NextResponse } from 'next/server';

import { loadWazuhConfig } from '@/lib/wazuh-config';
import { toWazuhCode, wazuhIndexerSearch } from '@/lib/wazuh-client';
import { fetchWazuhSearchDetail, isValidSearchId, isValidSearchIndex } from '@/lib/wazuh-search';

export const dynamic = 'force-dynamic';

// POST only: the finding index/id travel in the JSON body.
export async function POST(request: Request) {
    const body = await request.json().catch(() => null);
    const input = body !== null && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
    const index = typeof input.index === 'string' ? input.index : '';
    const id = typeof input.id === 'string' ? input.id : '';
    if (!isValidSearchIndex(index) || !isValidSearchId(id)) {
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
        const hit = await fetchWazuhSearchDetail(wazuhIndexerSearch(config), index, id);
        if (!hit) return NextResponse.json({ error: 'unknown_finding' }, { status: 404 });
        return NextResponse.json({ hit });
    } catch (error) {
        return NextResponse.json({ error: toWazuhCode(error) }, { status: 502 });
    }
}
