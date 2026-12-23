import { NextResponse } from 'next/server';

import { getExposureOverview } from '@/lib/exposure-runner';

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        return NextResponse.json(await getExposureOverview());
    } catch (error) {
        // Never log addresses, certificate data or backend texts.
        console.error(
            '[API] Failed to read exposure overview:',
            error instanceof Error ? error.name : 'error'
        );
        return NextResponse.json({ error: 'exposure_unavailable' }, { status: 500 });
    }
}
