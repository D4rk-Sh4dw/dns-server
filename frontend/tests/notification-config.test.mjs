import test from 'node:test';
import assert from 'node:assert/strict';

import {
    getDefaultNotificationConfig,
    mergeNotificationConfig,
    toPublicNotificationConfig,
} from '../lib/notification-config.ts';

function stored(overrides = {}) {
    const base = getDefaultNotificationConfig();
    return {
        ...base,
        ...overrides,
        events: { ...base.events, ...(overrides.events ?? {}) },
        ntfy: { ...base.ntfy, ...(overrides.ntfy ?? {}) },
        telegram: { ...base.telegram, ...(overrides.telegram ?? {}) },
        webhook: { ...base.webhook, ...(overrides.webhook ?? {}) },
    };
}

function mergeOk(base, input) {
    const result = mergeNotificationConfig(base, input);
    assert.ok(!('error' in result), `unexpected error: ${result.error}`);
    return result.config;
}

test('defaults are off except all events and English', () => {
    const config = getDefaultNotificationConfig();
    assert.equal(config.enabled, false);
    assert.equal(config.language, 'en');
    assert.equal(config.protectionPausedHours, 2);
    assert.deepEqual(config.events, {
        newDevice: true,
        backendDown: true,
        upstreamDown: true,
        dyndnsError: true,
        protectionPaused: true,
        securityIncident: true,
    });
    assert.equal(config.ntfy.serverUrl, 'https://ntfy.sh');
    assert.equal(config.ntfy.enabled, false);
    assert.equal(config.telegram.enabled, false);
    assert.equal(config.webhook.enabled, false);
});

test('keeps stored secrets when the input omits them', () => {
    const base = stored({
        ntfy: { token: 'ntfy-secret' },
        telegram: { botToken: '123456789:abcdefghijklmnopqrst' },
        webhook: { url: 'https://hooks.example.com/path', secret: 'hook-secret' },
    });

    const config = mergeOk(base, { enabled: false, language: 'de' });
    assert.equal(config.ntfy.token, 'ntfy-secret');
    assert.equal(config.telegram.botToken, '123456789:abcdefghijklmnopqrst');
    assert.equal(config.webhook.url, 'https://hooks.example.com/path');
    assert.equal(config.webhook.secret, 'hook-secret');
});

test('an explicit null deletes a stored secret', () => {
    const base = stored({
        ntfy: { enabled: true, topic: 'topic', token: 'ntfy-secret' },
        telegram: { enabled: true, chatId: '12345', botToken: '123456789:abcdefghijklmnopqrst' },
        webhook: { enabled: true, url: 'https://hooks.example.com/path', secret: 'hook-secret' },
        enabled: true,
    });

    const config = mergeOk(base, {
        enabled: false,
        ntfy: { token: null },
        telegram: { enabled: false, botToken: null },
        webhook: { enabled: false, url: null, secret: null },
    });

    assert.equal(config.ntfy.token, undefined);
    assert.equal(config.telegram.botToken, undefined);
    assert.equal(config.webhook.url, undefined);
    assert.equal(config.webhook.secret, undefined);
});

test('changing the ntfy origin drops the stored token', () => {
    const base = stored({ ntfy: { enabled: true, topic: 'topic', token: 'ntfy-secret' } });

    const config = mergeOk(base, { ntfy: { serverUrl: 'https://ntfy.example.com' } });
    assert.equal(config.ntfy.token, undefined);

    const withNewToken = mergeOk(base, {
        ntfy: { serverUrl: 'https://ntfy.example.com', token: 'new-secret' },
    });
    assert.equal(withNewToken.ntfy.token, 'new-secret');
});

test('a path change on the same origin keeps the ntfy token', () => {
    const base = stored({ ntfy: { enabled: true, topic: 'topic', token: 'ntfy-secret' } });
    const config = mergeOk(base, { ntfy: { serverUrl: 'https://ntfy.sh/prefix' } });

    assert.equal(config.ntfy.serverUrl, 'https://ntfy.sh/prefix');
    assert.equal(config.ntfy.token, 'ntfy-secret');
});

test('changing the webhook origin drops the stored secret', () => {
    const base = stored({
        webhook: { enabled: true, url: 'https://hooks.example.com/a', secret: 'hook-secret' },
    });

    const config = mergeOk(base, { webhook: { url: 'https://other.example.com/a' } });
    assert.equal(config.webhook.secret, undefined);
});

test('keeps a trailing slash in the webhook URL', () => {
    const config = mergeOk(stored(), {
        webhook: { enabled: true, url: 'https://hooks.example.com/notify/' },
    });

    assert.equal(config.webhook.url, 'https://hooks.example.com/notify/');
});

test('reports every documented error code', () => {
    const base = stored();

    assert.equal(
        mergeNotificationConfig(base, { ntfy: { serverUrl: 'ftp://ntfy.sh' } }).error,
        'invalid_ntfy_url'
    );
    assert.equal(
        mergeNotificationConfig(base, {
            ntfy: { serverUrl: 'https://user:pass@ntfy.sh' },
        }).error,
        'invalid_ntfy_url'
    );
    assert.equal(
        mergeNotificationConfig(base, { ntfy: { topic: 'bad topic!' } }).error,
        'invalid_ntfy_topic'
    );
    assert.equal(
        mergeNotificationConfig(base, {
            ntfy: { enabled: true, serverUrl: 'https://ntfy.sh', topic: '' },
        }).error,
        'invalid_ntfy_topic'
    );
    assert.equal(
        mergeNotificationConfig(base, { telegram: { botToken: 'not-a-token' } }).error,
        'invalid_telegram_token'
    );
    assert.equal(
        mergeNotificationConfig(base, {
            telegram: { enabled: true, botToken: '123456789:abcdefghijklmnopqrst', chatId: '' },
        }).error,
        'invalid_telegram_chat'
    );
    assert.equal(
        mergeNotificationConfig(base, { telegram: { chatId: 'bad chat' } }).error,
        'invalid_telegram_chat'
    );
    assert.equal(
        mergeNotificationConfig(base, { webhook: { url: 'ftp://hooks.example.com' } }).error,
        'invalid_webhook_url'
    );
    assert.equal(
        mergeNotificationConfig(base, { webhook: { enabled: true, url: '' } }).error,
        'invalid_webhook_url'
    );
    assert.equal(
        mergeNotificationConfig(base, { protectionPausedHours: 0 }).error,
        'invalid_hours'
    );
    assert.equal(
        mergeNotificationConfig(base, { protectionPausedHours: '' }).error,
        'invalid_hours'
    );
    assert.equal(
        mergeNotificationConfig(base, { protectionPausedHours: 73 }).error,
        'invalid_hours'
    );
    assert.equal(
        mergeNotificationConfig(base, { protectionPausedHours: 1.5 }).error,
        'invalid_hours'
    );
    assert.equal(mergeNotificationConfig(base, { enabled: true }).error, 'no_channel');
});

test('validates telegram chat ids and bot tokens', () => {
    const base = stored();
    const valid = mergeOk(base, {
        telegram: {
            enabled: true,
            botToken: '123456789:abcdefghijklmnopqrst',
            chatId: '@my_channel',
        },
    });
    assert.equal(valid.telegram.chatId, '@my_channel');

    const numeric = mergeOk(base, {
        telegram: {
            enabled: true,
            botToken: '123456789:abcdefghijklmnopqrst',
            chatId: '-1001234567890',
        },
    });
    assert.equal(numeric.telegram.chatId, '-1001234567890');
});

test('accepts an enabled channel and merges events and language', () => {
    const config = mergeOk(stored(), {
        enabled: true,
        language: 'de',
        events: { backendDown: false },
        ntfy: { enabled: true, serverUrl: 'https://ntfy.sh', topic: 'my-topic' },
    });

    assert.equal(config.enabled, true);
    assert.equal(config.language, 'de');
    assert.equal(config.events.backendDown, false);
    assert.equal(config.events.newDevice, true);
    assert.equal(config.ntfy.enabled, true);
    assert.equal(config.ntfy.topic, 'my-topic');
});

test('a stored config without securityIncident defaults it to on', () => {
    const base = stored();
    delete base.events.securityIncident;

    const merged = mergeOk(base, { language: 'de' });
    assert.equal(merged.events.securityIncident, true);

    // An explicit choice still wins.
    const disabled = mergeOk(stored(), { events: { securityIncident: false } });
    assert.equal(disabled.events.securityIncident, false);
});

test('the public view never contains a secret value', () => {
    const config = stored({
        enabled: true,
        ntfy: { enabled: true, topic: 'topic', token: 'ntfy-secret-value' },
        telegram: { enabled: true, chatId: '12345', botToken: '123456789:abcdefghijklmnopqrst' },
        webhook: { enabled: true, url: 'https://hooks.example.com/secret-path', secret: 'hook-secret-value' },
    });

    const publicConfig = toPublicNotificationConfig(config);
    const serialized = JSON.stringify(publicConfig);

    assert.ok(!serialized.includes('ntfy-secret-value'));
    assert.ok(!serialized.includes('123456789:abcdefghijklmnopqrst'));
    assert.ok(!serialized.includes('secret-path'));
    assert.ok(!serialized.includes('hook-secret-value'));

    assert.equal(publicConfig.ntfy.hasToken, true);
    assert.equal(publicConfig.telegram.hasBotToken, true);
    assert.equal(publicConfig.webhook.hasUrl, true);
    assert.equal(publicConfig.webhook.hasSecret, true);
    assert.equal(publicConfig.webhook.webhookHost, 'hooks.example.com');
});

test('does not mutate the stored config', () => {
    const base = stored({ ntfy: { token: 'ntfy-secret' } });
    const before = JSON.stringify(base);

    mergeNotificationConfig(base, { ntfy: { token: null }, enabled: false });

    assert.equal(JSON.stringify(base), before);
});
