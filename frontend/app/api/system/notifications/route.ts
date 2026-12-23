import { NextResponse } from 'next/server';

import {
    loadNotificationConfig,
    mergeNotificationConfig,
    saveNotificationConfig,
    toPublicNotificationConfig,
} from '@/lib/notification-config';
import { clearActiveEvents, loadNotificationState } from '@/lib/notification-store';
import { audited } from '@/lib/audited';

// Force dynamic to prevent caching
export const dynamic = 'force-dynamic';

async function buildResponse() {
    const config = await loadNotificationConfig();
    const state = await loadNotificationState();
    return {
        config: toPublicNotificationConfig(config),
        delivery: state.delivery,
        pending: state.outbox.length,
    };
}

export async function GET() {
    try {
        return NextResponse.json(await buildResponse());
    } catch (error) {
        console.error('[API] Failed to read notification settings:', error);
        return NextResponse.json({ error: 'Failed to read settings' }, { status: 500 });
    }
}

export const POST = audited('system.notifications', async function (request: Request) {
    try {
        const body = await request.json().catch(() => ({}));
        const stored = await loadNotificationConfig();
        const merged = mergeNotificationConfig(stored, body);

        if ('error' in merged) {
            return NextResponse.json({ error: merged.error }, { status: 400 });
        }

        await saveNotificationConfig(merged.config);

        // Turning notifications off clears the active-event flags, so enabling
        // them again re-baselines known devices instead of flooding the user.
        if (!merged.config.enabled) {
            await clearActiveEvents();
        }

        return NextResponse.json({ success: true, ...(await buildResponse()) });
    } catch (error) {
        console.error('[API] Failed to save notification settings:', error);
        return NextResponse.json({ error: 'Failed to save settings' }, { status: 500 });
    }
});
