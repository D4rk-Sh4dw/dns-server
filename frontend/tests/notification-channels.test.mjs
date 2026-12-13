import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';

import { sendToChannel } from '../lib/notification-channels.ts';

const PAYLOAD = {
    id: 'payload-1',
    kind: 'backendDown',
    status: 'alert',
    title: 'AdGuard Home is unreachable',
    message: 'AdGuard Home has been unreachable for 3 minutes.',
    priority: 'high',
    tags: ['warning'],
    timestamp: 1767225600000,
};

function config(overrides = {}) {
    return {
        enabled: true,
        language: 'en',
        events: {
            newDevice: true,
            backendDown: true,
            upstreamDown: true,
            dyndnsError: true,
            protectionPaused: true,
        },
        protectionPausedHours: 2,
        ntfy: { enabled: true, serverUrl: 'https://ntfy.sh', topic: 'my-topic', token: 'ntfy-token' },
        telegram: { enabled: true, botToken: '123456789:abcdefghijklmnopqrst', chatId: '42' },
        webhook: { enabled: true, url: 'https://hooks.example.com/notify', secret: 'hook-secret' },
        ...overrides,
    };
}

function capture(response = { ok: true, status: 200 }) {
    const calls = [];
    const fetchImpl = async (url, init) => {
        calls.push({ url, init });
        if (response instanceof Error) throw response;
        return response;
    };
    return { calls, fetchImpl };
}

test('ntfy posts JSON to the server URL with the bearer token', async () => {
    const { calls, fetchImpl } = capture();
    await sendToChannel('ntfy', config(), PAYLOAD, fetchImpl);

    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://ntfy.sh');
    assert.equal(calls[0].init.method, 'POST');
    assert.equal(calls[0].init.redirect, 'error');
    assert.ok(calls[0].init.signal);
    assert.equal(calls[0].init.headers.Authorization, 'Bearer ntfy-token');
    assert.equal(calls[0].init.headers['Content-Type'], 'application/json');

    assert.deepEqual(JSON.parse(calls[0].init.body), {
        topic: 'my-topic',
        title: PAYLOAD.title,
        message: PAYLOAD.message,
        priority: 4,
        tags: ['warning'],
    });
});

test('ntfy keeps a path prefix and maps default priority to 3', async () => {
    const { calls, fetchImpl } = capture();
    const cfg = config({
        ntfy: { enabled: true, serverUrl: 'https://ntfy.example.com/prefix/', topic: 't' },
    });

    await sendToChannel('ntfy', cfg, { ...PAYLOAD, priority: 'default' }, fetchImpl);

    assert.equal(calls[0].url, 'https://ntfy.example.com/prefix');
    assert.equal(calls[0].init.headers.Authorization, undefined);
    assert.equal(JSON.parse(calls[0].init.body).priority, 3);
});

test('telegram posts the plain-text message without parse_mode', async () => {
    const { calls, fetchImpl } = capture();
    await sendToChannel('telegram', config(), PAYLOAD, fetchImpl);

    assert.equal(calls[0].url, 'https://api.telegram.org/bot123456789:abcdefghijklmnopqrst/sendMessage');
    assert.equal(calls[0].init.redirect, 'error');

    const body = JSON.parse(calls[0].init.body);
    assert.equal(body.chat_id, '42');
    assert.equal(body.text, `${PAYLOAD.title}\n\n${PAYLOAD.message}`);
    assert.equal(body.disable_web_page_preview, true);
    assert.equal(body.parse_mode, undefined);
    assert.equal(calls[0].init.headers.Authorization, undefined);
});

test('webhook signs the exact raw body with HMAC-SHA256', async () => {
    const { calls, fetchImpl } = capture();
    await sendToChannel('webhook', config(), PAYLOAD, fetchImpl);

    assert.equal(calls[0].url, 'https://hooks.example.com/notify');
    assert.deepEqual(JSON.parse(calls[0].init.body), PAYLOAD);

    const expected =
        'sha256=' +
        createHmac('sha256', 'hook-secret').update(calls[0].init.body, 'utf8').digest('hex');
    assert.equal(calls[0].init.headers['X-Signature-256'], expected);
});

test('webhook omits the signature header without a secret', async () => {
    const { calls, fetchImpl } = capture();
    await sendToChannel(
        'webhook',
        config({ webhook: { enabled: true, url: 'https://hooks.example.com/notify' } }),
        PAYLOAD,
        fetchImpl
    );

    assert.equal(calls[0].init.headers['X-Signature-256'], undefined);
});

test('turns non-2xx responses into a safe HTTP error', async () => {
    const { fetchImpl } = capture({ ok: false, status: 401 });

    await assert.rejects(
        () => sendToChannel('ntfy', config(), PAYLOAD, fetchImpl),
        error => {
            assert.equal(error.message, 'HTTP 401');
            assert.ok(!error.message.includes('ntfy-token'));
            assert.ok(!error.message.includes('ntfy.sh'));
            return true;
        }
    );
});

test('turns fetch failures into a safe error without the token', async () => {
    const { fetchImpl } = capture(
        new TypeError('fetch failed https://ntfy.sh/ntfy-token topic my-topic')
    );

    await assert.rejects(
        () => sendToChannel('ntfy', config(), PAYLOAD, fetchImpl),
        error => {
            assert.equal(error.message, 'connection failed');
            assert.ok(!error.message.includes('ntfy-token'));
            assert.ok(!error.message.includes('ntfy.sh'));
            return true;
        }
    );
});

test('reports timeouts as "timeout"', async () => {
    const timeout = new Error('The operation was aborted due to timeout');
    timeout.name = 'TimeoutError';
    const { fetchImpl } = capture(timeout);

    await assert.rejects(
        () => sendToChannel('telegram', config(), PAYLOAD, fetchImpl),
        error => error.message === 'timeout'
    );
});

test('discards the response body after reading the status', async () => {
    let cancelled = false;
    const { fetchImpl } = capture({
        ok: true,
        status: 200,
        body: {
            cancel: async () => {
                cancelled = true;
            },
        },
    });

    await sendToChannel('ntfy', config(), PAYLOAD, fetchImpl);
    assert.equal(cancelled, true);
});

test('rejects incomplete channel configurations', async () => {
    await assert.rejects(
        () =>
            sendToChannel(
                'telegram',
                config({ telegram: { enabled: true, chatId: '' } }),
                PAYLOAD,
                async () => ({ ok: true, status: 200 })
            ),
        error => error.message === 'not configured'
    );
});
