import { NextResponse } from 'next/server';

import { audited } from '@/lib/audited';
import { loadNotificationConfig } from '@/lib/notification-config';
import {
    WEEKLY_REPORT_TIME_ZONE,
    loadWeeklyReportConfig,
    loadWeeklyReportState,
    mergeWeeklyReportConfig,
    saveWeeklyReportConfig,
} from '@/lib/weekly-report';

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const [config, state, notifications] = await Promise.all([
            loadWeeklyReportConfig(),
            loadWeeklyReportState(),
            loadNotificationConfig().catch(() => null),
        ]);
        return NextResponse.json({
            config,
            state: {
                lastSentWeek: state.lastSentWeek,
                lastSkippedWeek: state.lastSkippedWeek,
                lastAttemptAt: state.lastAttemptAt,
                lastError: state.lastError,
            },
            timeZone: WEEKLY_REPORT_TIME_ZONE,
            channelsActive: !!notifications?.enabled && (
                notifications.ntfy.enabled || notifications.telegram.enabled || notifications.webhook.enabled
            ),
        });
    } catch {
        console.error('[API] Failed to read weekly report settings');
        return NextResponse.json({ error: 'invalid_response' }, { status: 500 });
    }
}

export const POST = audited('system.weekly_report', async function (request: Request) {
    try {
        const body = await request.json().catch(() => ({}));
        const stored = await loadWeeklyReportConfig();
        const merged = mergeWeeklyReportConfig(stored, body);
        if ('error' in merged) {
            return NextResponse.json({ error: merged.error }, { status: 400 });
        }
        await saveWeeklyReportConfig(merged.config);
        return NextResponse.json({ success: true, config: merged.config });
    } catch {
        console.error('[API] Failed to save weekly report settings');
        return NextResponse.json({ error: 'invalid_response' }, { status: 500 });
    }
});
