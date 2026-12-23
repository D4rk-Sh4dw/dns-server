import { NextResponse } from 'next/server';

import { loadWazuhConfig } from '@/lib/wazuh-config';
import { loadWazuhOverview } from '@/lib/wazuh-client';

export const dynamic = 'force-dynamic';

/** Overview with per-device lights. Cached 60 s; concurrent calls share one fetch. */
export async function GET() {
    try {
        const config = await loadWazuhConfig();
        if (!config) return NextResponse.json({ configured: false });

        const overview = await loadWazuhOverview(config);
        return NextResponse.json({ configured: true, ...overview });
    } catch {
        console.error('[API] Wazuh overview failed');
        return NextResponse.json({ error: 'invalid_response' }, { status: 502 });
    }
}
