// Delivery to the supported notification channels.
//
// This module must stay importable by `node --test` through Node's type
// stripping: it only imports `node:crypto` and type-only local modules.
// `fetchImpl` is always injected so tests never hit the network.
//
// Errors thrown here are safe to show and log: they only contain values like
// "HTTP 401", "timeout" or "connection failed" - never a URL, token, topic or
// response body.

import { createHmac } from 'node:crypto';

import type { NotificationConfig } from './notification-config';

export type NotificationChannel = 'ntfy' | 'telegram' | 'webhook';

export const NOTIFICATION_CHANNELS: NotificationChannel[] = ['ntfy', 'telegram', 'webhook'];

export interface NotificationPayload {
    id: string;
    kind: string;
    status: 'alert' | 'resolved';
    title: string;
    message: string;
    priority: 'high' | 'default';
    tags: string[];
    timestamp: number;
}

const TIMEOUT_MS = 10_000;

function isTimeoutError(error: unknown): boolean {
    if (!(error instanceof Error)) return false;
    return (
        error.name === 'AbortError' ||
        error.name === 'TimeoutError' ||
        error.message === 'The operation was aborted due to timeout'
    );
}

async function postJson(
    url: string,
    headers: Record<string, string>,
    body: string,
    fetchImpl: typeof fetch
): Promise<void> {
    let response: Response;
    try {
        response = await fetchImpl(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...headers,
            },
            body,
            // Tokens must never follow a redirect to another host.
            redirect: 'error',
            signal: AbortSignal.timeout(TIMEOUT_MS),
        });
    } catch (error) {
        throw new Error(isTimeoutError(error) ? 'timeout' : 'connection failed');
    }

    const status = typeof response.status === 'number' ? response.status : 0;

    // Discard the response body so the connection can be reused/closed; the
    // body is never used (and never logged). Fake responses may lack a body.
    try {
        await response.body?.cancel();
    } catch {
        // Ignore: a body that cannot be cancelled must not fail the send.
    }

    if (!response.ok) {
        throw new Error(`HTTP ${status}`);
    }
}

export function signWebhookBody(body: string, secret: string): string {
    return `sha256=${createHmac('sha256', secret).update(body, 'utf8').digest('hex')}`;
}

export async function sendToChannel(
    channel: NotificationChannel,
    config: NotificationConfig,
    payload: NotificationPayload,
    fetchImpl: typeof fetch = fetch
): Promise<void> {
    if (channel === 'ntfy') {
        const serverUrl = (config.ntfy.serverUrl || '').replace(/\/+$/, '');
        const topic = config.ntfy.topic;
        if (!serverUrl || !topic) throw new Error('not configured');

        const headers: Record<string, string> = {};
        if (config.ntfy.token) {
            headers.Authorization = `Bearer ${config.ntfy.token}`;
        }

        const body = JSON.stringify({
            topic,
            title: payload.title,
            message: payload.message,
            priority: payload.priority === 'high' ? 4 : 3,
            tags: payload.tags,
        });
        await postJson(serverUrl, headers, body, fetchImpl);
        return;
    }

    if (channel === 'telegram') {
        const token = config.telegram.botToken;
        const chatId = config.telegram.chatId;
        if (!token || !chatId) throw new Error('not configured');

        const url = `https://api.telegram.org/bot${token}/sendMessage`;
        const body = JSON.stringify({
            chat_id: chatId,
            text: `${payload.title}\n\n${payload.message}`,
            disable_web_page_preview: true,
        });
        // No parse_mode on purpose: message texts stay plain text.
        await postJson(url, {}, body, fetchImpl);
        return;
    }

    if (channel === 'webhook') {
        const url = config.webhook.url;
        if (!url) throw new Error('not configured');

        const body = JSON.stringify(payload);
        const headers: Record<string, string> = {};
        if (config.webhook.secret) {
            headers['X-Signature-256'] = signWebhookBody(body, config.webhook.secret);
        }
        await postJson(url, headers, body, fetchImpl);
        return;
    }

    throw new Error('unsupported channel');
}
