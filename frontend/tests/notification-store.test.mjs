import test from 'node:test';
import assert from 'node:assert/strict';

import { deliverOutbox, enqueue, retryDelayMs } from '../lib/notification-store.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');
const MINUTE = 60 * 1000;

function makePayload(overrides = {}) {
    return {
        id: 'payload-1',
        kind: 'backendDown',
        status: 'alert',
        title: 'Title',
        message: 'Message',
        priority: 'default',
        tags: [],
        timestamp: T0,
        ...overrides,
    };
}

function makeEntry(overrides = {}) {
    return {
        id: 'entry-1',
        channel: 'ntfy',
        payload: makePayload(),
        createdAt: T0,
        attempts: 0,
        nextAttemptAt: T0,
        ...overrides,
    };
}

function emptyDelivery() {
    return { ntfy: {}, telegram: {}, webhook: {} };
}

test('enqueue creates one entry per event and channel', () => {
    let counter = 0;
    const outbox = enqueue({
        outbox: [],
        events: [
            { kind: 'backendDown', status: 'alert', label: 'AdGuard Home', durationMs: 1 },
            { kind: 'newDevice', devices: [] },
        ],
        channels: ['ntfy', 'telegram'],
        now: T0,
        render: event => makePayload({ id: event.kind }),
        createId: () => `id-${counter++}`,
    });

    assert.equal(outbox.length, 4);
    assert.deepEqual(
        outbox.map(item => item.channel),
        ['ntfy', 'telegram', 'ntfy', 'telegram']
    );
    assert.ok(outbox.every(item => item.createdAt === T0));
    assert.ok(outbox.every(item => item.attempts === 0));
    assert.ok(outbox.every(item => item.nextAttemptAt === T0));
    assert.equal(new Set(outbox.map(item => item.id)).size, 4);
});

test('enqueue drops entries of disabled channels', () => {
    const outbox = enqueue({
        outbox: [
            makeEntry({ id: 'ntfy-1' }),
            makeEntry({ id: 'webhook-1', channel: 'webhook' }),
        ],
        events: [],
        channels: ['ntfy'],
        now: T0,
        render: () => makePayload(),
    });

    assert.deepEqual(outbox.map(item => item.id), ['ntfy-1']);
});

test('enqueue caps the queue at 100 entries and drops the oldest', () => {
    const existing = Array.from({ length: 100 }, (_, index) =>
        makeEntry({ id: `old-${index}`, createdAt: T0 + index })
    );

    const outbox = enqueue({
        outbox: existing,
        events: Array.from({ length: 5 }, () => ({ kind: 'newDevice', devices: [] })),
        channels: ['ntfy'],
        now: T0 + 500,
        render: () => makePayload(),
        createId: (() => {
            let counter = 0;
            return () => `new-${counter++}`;
        })(),
    });

    assert.equal(outbox.length, 100);
    assert.ok(!outbox.some(item => item.id === 'old-0'));
    assert.ok(outbox.some(item => item.id === 'old-99'));
    assert.ok(outbox.some(item => item.id === 'new-4'));
});

test('deliverOutbox sends and removes a due entry', async () => {
    const sent = [];
    const delivery = emptyDelivery();
    delivery.ntfy = { lastError: 'HTTP 500', lastErrorAt: T0 - MINUTE };

    const result = await deliverOutbox({
        outbox: [makeEntry()],
        delivery,
        send: async (channel, payload) => {
            sent.push({ channel, payload });
        },
        now: T0,
        language: 'en',
    });

    assert.equal(sent.length, 1);
    assert.equal(sent[0].channel, 'ntfy');
    assert.equal(result.outbox.length, 0);
    assert.equal(result.delivery.ntfy.lastSuccessAt, T0);
    // A successful send clears the previous error.
    assert.equal(result.delivery.ntfy.lastError, undefined);
    assert.equal(result.delivery.ntfy.lastErrorAt, undefined);
});

test('retries with the documented backoff', async () => {
    let outbox = [makeEntry()];
    let delivery = emptyDelivery();
    let now = T0;
    const delays = [];

    for (let attempt = 0; attempt < 6; attempt++) {
        const result = await deliverOutbox({
            outbox,
            delivery,
            send: async () => {
                throw new Error('HTTP 500');
            },
            now,
            language: 'en',
        });

        outbox = result.outbox;
        delivery = result.delivery;
        assert.equal(outbox.length, 1);
        delays.push(outbox[0].nextAttemptAt - now);
        assert.equal(delivery.ntfy.lastError, 'HTTP 500');
        now = outbox[0].nextAttemptAt;
    }

    assert.deepEqual(delays, [
        1 * MINUTE,
        2 * MINUTE,
        5 * MINUTE,
        15 * MINUTE,
        30 * MINUTE,
        30 * MINUTE,
    ]);
    assert.equal(retryDelayMs(1), 1 * MINUTE);
    assert.equal(retryDelayMs(9), 30 * MINUTE);
});

test('a failing entry blocks later entries of the same channel', async () => {
    const sent = [];
    const result = await deliverOutbox({
        outbox: [
            makeEntry({ id: 'a', createdAt: T0 }),
            makeEntry({ id: 'b', createdAt: T0 + 1 }),
        ],
        delivery: emptyDelivery(),
        send: async (_channel, payload) => {
            sent.push(payload.id);
            throw new Error('HTTP 500');
        },
        now: T0 + MINUTE,
        language: 'en',
    });

    assert.deepEqual(sent, ['payload-1']);
    assert.equal(result.outbox.length, 2);
    assert.equal(result.outbox[0].attempts, 1);
    assert.equal(result.outbox[1].attempts, 0);
});

test('one failing channel does not block the others', async () => {
    const sent = [];
    const result = await deliverOutbox({
        outbox: [
            makeEntry({ id: 'ntfy-1' }),
            makeEntry({ id: 'telegram-1', channel: 'telegram' }),
            makeEntry({ id: 'webhook-1', channel: 'webhook' }),
        ],
        delivery: emptyDelivery(),
        send: async channel => {
            if (channel === 'ntfy') throw new Error('HTTP 500');
            sent.push(channel);
        },
        now: T0,
        language: 'en',
    });

    assert.deepEqual(sent.sort(), ['telegram', 'webhook']);
    assert.deepEqual(result.outbox.map(item => item.id), ['ntfy-1']);
    assert.equal(result.delivery.telegram.lastSuccessAt, T0);
    assert.equal(result.delivery.webhook.lastSuccessAt, T0);
});

test('drops entries after 24 hours without sending them', async () => {
    let called = false;
    const result = await deliverOutbox({
        outbox: [makeEntry({ createdAt: T0 - 25 * 60 * MINUTE })],
        delivery: emptyDelivery(),
        send: async () => {
            called = true;
        },
        now: T0,
        language: 'en',
    });

    assert.equal(called, false);
    assert.equal(result.outbox.length, 0);
});

test('does not send entries before their next attempt', async () => {
    let called = false;
    const result = await deliverOutbox({
        outbox: [makeEntry({ nextAttemptAt: T0 + MINUTE })],
        delivery: emptyDelivery(),
        send: async () => {
            called = true;
        },
        now: T0,
        language: 'en',
    });

    assert.equal(called, false);
    assert.equal(result.outbox.length, 1);
});

test('appends the late suffix when delivery is more than five minutes late', async () => {
    const english = [];
    await deliverOutbox({
        outbox: [
            makeEntry({
                payload: makePayload({ timestamp: T0 - 10 * MINUTE }),
            }),
        ],
        delivery: emptyDelivery(),
        send: async (_channel, payload) => {
            english.push(payload);
        },
        now: T0,
        language: 'en',
    });

    assert.match(english[0].message, /\(reported 10 minutes ago\)$/);

    const german = [];
    await deliverOutbox({
        outbox: [
            makeEntry({
                payload: makePayload({ timestamp: T0 - 10 * MINUTE }),
            }),
        ],
        delivery: emptyDelivery(),
        send: async (_channel, payload) => {
            german.push(payload);
        },
        now: T0,
        language: 'de',
    });

    assert.match(german[0].message, /\(Meldung von vor 10 Minuten\)$/);
});

test('does not append the late suffix for fresh messages', async () => {
    const sent = [];
    await deliverOutbox({
        outbox: [makeEntry({ payload: makePayload({ timestamp: T0 - 2 * MINUTE }) })],
        delivery: emptyDelivery(),
        send: async (_channel, payload) => {
            sent.push(payload);
        },
        now: T0,
        language: 'en',
    });

    assert.equal(sent[0].message, 'Message');
});

test('uses hours for the late suffix from 120 minutes on', async () => {
    const english = [];
    await deliverOutbox({
        outbox: [
            makeEntry({
                payload: makePayload({ timestamp: T0 - 5 * 60 * MINUTE }),
            }),
        ],
        delivery: emptyDelivery(),
        send: async (_channel, payload) => {
            english.push(payload);
        },
        now: T0,
        language: 'en',
    });
    assert.match(english[0].message, /\(reported 5 hours ago\)$/);

    const german = [];
    await deliverOutbox({
        outbox: [
            makeEntry({
                payload: makePayload({ timestamp: T0 - 5 * 60 * MINUTE }),
            }),
        ],
        delivery: emptyDelivery(),
        send: async (_channel, payload) => {
            german.push(payload);
        },
        now: T0,
        language: 'de',
    });
    assert.match(german[0].message, /\(Meldung von vor 5 Stunden\)$/);
});

test('does not mutate the passed outbox or delivery', async () => {
    const outbox = [makeEntry()];
    const delivery = emptyDelivery();
    const outboxBefore = JSON.stringify(outbox);
    const deliveryBefore = JSON.stringify(delivery);

    await deliverOutbox({
        outbox,
        delivery,
        send: async () => {
            throw new Error('HTTP 500');
        },
        now: T0,
        language: 'en',
    });

    assert.equal(JSON.stringify(outbox), outboxBefore);
    assert.equal(JSON.stringify(delivery), deliveryBefore);
});
