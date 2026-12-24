import { NextResponse } from 'next/server';

import { loadWazuhConfig } from '@/lib/wazuh-config';
import { toWazuhCode, wazuhIndexerSearch } from '@/lib/wazuh-client';
import { buildTopFoldersQuery, parseTopFolders } from '@/lib/wazuh-top-folders';

export const dynamic = 'force-dynamic';

// GET only and read-only: the top file folders of the last 24 hours,
// from a bounded sample instead of an aggregation.
export async function GET() {
    let config;
    try {
        config = await loadWazuhConfig();
    } catch {
        return NextResponse.json({ error: 'invalid_response' }, { status: 500 });
    }
    if (!config) return NextResponse.json({ error: 'not_configured' }, { status: 400 });
    if (!config.indexerUrl || !config.indexerUser || !config.indexerPassword) {
        return NextResponse.json({ error: 'not_configured' }, { status: 400 });
    }
    try {
        const raw = await wazuhIndexerSearch(config)('wazuh-findings-v5*', buildTopFoldersQuery(Date.now()));
        return NextResponse.json(parseTopFolders(raw));
    } catch (error) {
        return NextResponse.json({ error: toWazuhCode(error) }, { status: 502 });
    }
}
