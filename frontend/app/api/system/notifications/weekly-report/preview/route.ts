import { NextResponse } from 'next/server';

import { buildWeeklyReportPreview } from '@/lib/weekly-report-runner';

export const dynamic = 'force-dynamic';

/** Renders the report, sends nothing. */
export async function GET() {
    try {
        return NextResponse.json(await buildWeeklyReportPreview());
    } catch {
        console.error('[API] Weekly report preview failed');
        return NextResponse.json({ error: 'invalid_response' }, { status: 502 });
    }
}
