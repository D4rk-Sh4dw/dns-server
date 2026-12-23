import { NextResponse } from 'next/server';

import { audited } from '@/lib/audited';
import { loadExposureConfig, mergeExposureConfig, saveExposureConfig } from '@/lib/exposure-config';

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        return NextResponse.json({ config: await loadExposureConfig() });
    } catch {
        console.error('[API] Failed to read exposure config');
        return NextResponse.json({ error: 'exposure_config_unreadable' }, { status: 500 });
    }
}

export const PUT = audited('exposure.config', async function (request: Request) {
    try {
        const body = await request.json().catch(() => null);
        if (body === null) {
            return NextResponse.json({ error: 'invalid_config' }, { status: 400 });
        }

        const stored = await loadExposureConfig();
        const merged = mergeExposureConfig(stored, body);
        if ('error' in merged) {
            return NextResponse.json({ error: merged.error }, { status: 400 });
        }

        await saveExposureConfig(merged.config);
        return NextResponse.json({ success: true, config: merged.config });
    } catch {
        console.error('[API] Failed to save exposure config');
        return NextResponse.json({ error: 'exposure_config_unwritable' }, { status: 500 });
    }
});
