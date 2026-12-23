import { NextResponse } from 'next/server';

import { NO_STORE_HEADERS, hasSession } from '@/lib/api-session';
import { getSensorsOverview } from '@/lib/sensors-runner';

export const dynamic = 'force-dynamic';

export async function GET() {
    if (!(await hasSession())) {
        return NextResponse.json(
            { error: 'unauthorized' },
            { status: 401, headers: NO_STORE_HEADERS }
        );
    }
    try {
        return NextResponse.json(await getSensorsOverview(), { headers: NO_STORE_HEADERS });
    } catch (error) {
        // Never log addresses, log lines or backend texts.
        console.error(
            '[API] Failed to read sensors overview:',
            error instanceof Error ? error.name : 'error'
        );
        return NextResponse.json(
            { error: 'sensors_unavailable' },
            { status: 500, headers: NO_STORE_HEADERS }
        );
    }
}
