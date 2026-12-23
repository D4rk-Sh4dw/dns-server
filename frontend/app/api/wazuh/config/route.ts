import { NextResponse } from 'next/server';

import { audited } from '@/lib/audited';
import {
    loadWazuhConfig,
    mergeWazuhConfig,
    saveWazuhConfig,
    toPublicWazuhConfig,
} from '@/lib/wazuh-config';

export const dynamic = 'force-dynamic';

/** Browser-safe view only: no passwords, no CA text. */
export async function GET() {
    try {
        const config = await loadWazuhConfig();
        return NextResponse.json(toPublicWazuhConfig(config));
    } catch {
        console.error('[API] Failed to read Wazuh config');
        return NextResponse.json({ error: 'invalid_response' }, { status: 500 });
    }
}

export const POST = audited('wazuh.config', async function (request: Request) {
    try {
        const body = await request.json().catch(() => ({}));
        const stored = await loadWazuhConfig();
        const merged = mergeWazuhConfig(stored, body);

        if ('error' in merged) {
            return NextResponse.json({ error: merged.error }, { status: 400 });
        }

        await saveWazuhConfig(merged.config);
        return NextResponse.json(toPublicWazuhConfig(merged.config));
    } catch {
        console.error('[API] Failed to save Wazuh config');
        return NextResponse.json({ error: 'invalid_response' }, { status: 500 });
    }
});
