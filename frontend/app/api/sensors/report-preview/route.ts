import { NextResponse } from 'next/server';

import { NO_STORE_HEADERS, hasSession } from '@/lib/api-session';
import { getReportPreview } from '@/lib/sensors-runner';

export const dynamic = 'force-dynamic';

/** Renders the current weekly report; sends and changes nothing. */
export async function GET() {
    if (!(await hasSession())) {
        return NextResponse.json(
            { error: 'unauthorized' },
            { status: 401, headers: NO_STORE_HEADERS }
        );
    }
    try {
        return NextResponse.json(await getReportPreview(), { headers: NO_STORE_HEADERS });
    } catch (error) {
        console.error(
            '[API] Failed to build the report preview:',
            error instanceof Error ? error.name : 'error'
        );
        return NextResponse.json(
            { error: 'report_preview_unavailable' },
            { status: 500, headers: NO_STORE_HEADERS }
        );
    }
}
