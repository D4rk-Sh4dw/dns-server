import test from 'node:test';
import assert from 'node:assert/strict';

import { runRound } from '../lib/notification-round.ts';
import { evaluate, restoreState } from '../lib/notification-rules.ts';
import { renderMessage } from '../lib/notification-messages.ts';
import {
    createEmptyNotificationState,
    deliverOutbox,
    enqueue,
} from '../lib/notification-store.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');
const MINUTE = 60 * 1000;

const CONFIG = {
    events: {
        newDevice: true,
        backendDown: true,
        upstreamDown: true,
        dyndnsError: true,
        protectionPaused: true,
    },
    protectionPausedHours: 2,
    language: 'en',
    channels: ['ntfy'],
};

function snapshot({ adguardDown = true } = {}) {
    return {
        leases: { adguard: null, technitium: null, opnsense: null },
        backends: { adguard: !adguardDown, technitium: true },
        upstreams: null,
        protectionEnabled: true,
        dyndns: null,
    };
}

/**
 * Simulates the persisted state file: everything the round saves is
 * JSON-serialized and parsed again on the next run, exactly like the file.
 */
function createHarness() {
    let stored = JSON.stringify(createEmptyNotificationState());
    const sent = [];
    const ops = [];
    const saves = [];

    const runAt = async (now, { firstRun = false, currentSnapshot = snapshot() } = {}) => {
        const result = await runRound({
            evaluate,
            restoreState,
            enqueue,
            deliverOutbox,
            loadState: async () => JSON.parse(stored),
            saveState: async state => {
                stored = JSON.stringify(state);
                saves.push(JSON.parse(stored));
                ops.push('save');
            },
            collectSnapshot: async () => currentSnapshot,
            send: async (_channel, payload) => {
                sent.push(payload);
                ops.push('send');
            },
            render: renderMessage,
            config: CONFIG,
            now,
            firstRun,
        });
        return result;
    };

    return {
        runAt,
        sent,
        ops,
        saves,
        getState: () => JSON.parse(stored),
        setState: value => {
            stored = JSON.stringify(value);
        },
    };
}

test('backend alert: silent for 3 minutes, one alert, then one resolved', async () => {
    const harness = createHarness();

    await harness.runAt(T0, { firstRun: true });
    await harness.runAt(T0 + 1 * MINUTE);
    await harness.runAt(T0 + 2 * MINUTE);
    assert.equal(harness.sent.length, 0);

    await harness.runAt(T0 + 3 * MINUTE);
    assert.equal(harness.sent.length, 1);
    assert.equal(harness.sent[0].kind, 'backendDown');
    assert.equal(harness.sent[0].status, 'alert');

    await harness.runAt(T0 + 4 * MINUTE);
    await harness.runAt(T0 + 5 * MINUTE);
    assert.equal(harness.sent.length, 1);

    await harness.runAt(T0 + 6 * MINUTE, {
        currentSnapshot: snapshot({ adguardDown: false }),
    });
    assert.equal(harness.sent.length, 2);
    assert.equal(harness.sent[1].kind, 'backendDown');
    assert.equal(harness.sent[1].status, 'resolved');
});

test('the outbox is persisted before the first send', async () => {
    const harness = createHarness();
    const state = createEmptyNotificationState();
    state.rules.activeEvents = [
        'newDevice',
        'backendDown',
        'upstreamDown',
        'dyndnsError',
        'protectionPaused',
    ];
    state.rules.conditions['backend:adguard'] = {
        since: T0 - 3 * MINUTE,
        alerted: false,
        label: 'AdGuard Home',
    };
    harness.setState(state);

    await harness.runAt(T0);

    assert.equal(harness.ops[0], 'save');
    assert.equal(harness.ops[1], 'send');
    assert.equal(harness.sent.length, 1);
});

test('a restart (firstRun) drops the unalerted condition and restarts the hold time', async () => {
    const harness = createHarness();

    await harness.runAt(T0, { firstRun: true });
    assert.equal(harness.getState().rules.conditions['backend:adguard'].since, T0);
    assert.equal(harness.sent.length, 0);

    // Process restart: the old, never-alerted "since" must not fire now.
    await harness.runAt(T0 + 1 * MINUTE, { firstRun: true });
    assert.equal(harness.sent.length, 0);
    assert.equal(harness.getState().rules.conditions['backend:adguard'].since, T0 + 1 * MINUTE);

    await harness.runAt(T0 + 2 * MINUTE);
    await harness.runAt(T0 + 3 * MINUTE);
    assert.equal(harness.sent.length, 0);

    await harness.runAt(T0 + 4 * MINUTE);
    assert.equal(harness.sent.length, 1);
    assert.equal(harness.sent[0].kind, 'backendDown');
    assert.equal(harness.sent[0].status, 'alert');
});

test('later runs do not restore again, so the hold time survives', async () => {
    const harness = createHarness();

    await harness.runAt(T0, { firstRun: true });
    await harness.runAt(T0 + 1 * MINUTE);
    await harness.runAt(T0 + 2 * MINUTE);

    const condition = harness.getState().rules.conditions['backend:adguard'];
    assert.equal(condition.since, T0);
    assert.equal(condition.alerted, false);

    await harness.runAt(T0 + 3 * MINUTE);
    assert.equal(harness.sent.length, 1);
});
