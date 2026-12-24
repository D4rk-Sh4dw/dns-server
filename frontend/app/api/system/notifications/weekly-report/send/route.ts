import { NextResponse } from 'next/server';

import { audited } from '@/lib/audited';
import { sendWeeklyReportNow } from '@/lib/weekly-report-runner';

export const dynamic = 'force-dynamic';

/** Sends the current report now through the existing channels. */
export const POST = audited('system.weekly_report_send', async function () {
    try {
        const result = await sendWeeklyReportNow();
        if (result.outcome === 'sent') return NextResponse.json({ success: true });
        if (result.outcome === 'notifications_off') {
            return NextResponse.json({ error: 'notifications_off' }, { status: 400 });
        }
        return NextResponse.json({ error: 'enqueue_failed' }, { status: 502 });
    } catch {
        console.error('[API] Weekly report send failed');
        return NextResponse.json({ error: 'invalid_response' }, { status: 502 });
    }
});
