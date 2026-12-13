import { NextResponse } from 'next/server';

import { loadNotificationConfig, type NotificationConfig } from '@/lib/notification-config';
import { sendToChannel, type NotificationChannel, type NotificationPayload } from '@/lib/notification-channels';
import { renderTestMessage } from '@/lib/notification-messages';

export const dynamic = 'force-dynamic';

const CHANNELS: NotificationChannel[] = ['ntfy', 'telegram', 'webhook'];

function isChannel(value: unknown): value is NotificationChannel {
    return typeof value === 'string' && (CHANNELS as string[]).includes(value);
}

function isComplete(channel: NotificationChannel, config: NotificationConfig): boolean {
    if (channel === 'ntfy') {
        return !!(config.ntfy.serverUrl && config.ntfy.topic);
    }
    if (channel === 'telegram') {
        return !!(config.telegram.botToken && config.telegram.chatId);
    }
    return !!config.webhook.url;
}

/**
 * Sends a test message with the STORED config of one channel.
 * URLs and tokens are never accepted from the client here.
 */
export async function POST(request: Request) {
    const body = await request.json().catch(() => ({}));
    const channel = (body as { channel?: unknown }).channel;

    if (!isChannel(channel)) {
        return NextResponse.json({ error: 'invalid_channel' }, { status: 400 });
    }

    try {
        const config = await loadNotificationConfig();
        if (!isComplete(channel, config)) {
            return NextResponse.json({ error: 'not_configured' }, { status: 400 });
        }

        const rendered = renderTestMessage(config.language);
        const payload: NotificationPayload = {
            id: `test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            kind: 'test',
            status: 'alert',
            title: rendered.title,
            message: rendered.message,
            priority: rendered.priority,
            tags: rendered.tags,
            timestamp: Date.now(),
        };

        await sendToChannel(channel, config, payload);
        return NextResponse.json({ success: true });
    } catch (error) {
        const message =
            error instanceof Error && error.message ? error.message : 'connection failed';
        console.warn(`[API] Notification test for ${channel} failed:`, message);
        return NextResponse.json({ error: message }, { status: 502 });
    }
}
