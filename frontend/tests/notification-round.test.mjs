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
        securityIncident: true,
    },
    protectionPausedHours: 2,
    language: 'en',
    channels: ['ntfy'],
};

function securityIncident(overrides = {}) {
    return {
        id: 'incident-1',
        type: 'malware',
        severity: 'high',
        deviceKey: 'mac:aabbccddeeff',
        deviceName: 'laptop',
        ip: '192.168.1.20',
        subject: 'evil.example.com',
        details: { source: 'safebrowsing' },
        count: 1,
        firstSeen: T0,
        lastSeen: T0,
        status: 'open',
        notifiedAt: null,
        ...overrides,
    };
}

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
function createHarness(config = CONFIG) {
    let stored = JSON.stringify(createEmptyNotificationState());
    const sent = [];
    const ops = [];
    const saves = [];
    let marked = [];

    const runAt = async (
        now,
        {
            firstRun = false,
            currentSnapshot = snapshot(),
            securityIncidents = null,
            collectError = null,
            markError = null,
        } = {}
    ) => {
        const securityDeps = {};
        if (securityIncidents !== null || collectError) {
            securityDeps.collectSecurityIncidents = async () => {
                ops.push('collect');
                if (collectError) throw collectError;
                return securityIncidents ?? [];
            };
        }
        if ((securityIncidents !== null || markError) && config.events.securityIncident) {
            securityDeps.markSecurityNotified = async ids => {
                ops.push('mark');
                if (markError) throw markError;
                marked = ids;
            };
        }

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
            config,
            now,
            firstRun,
            ...securityDeps,
        });
        return result;
    };

    return {
        runAt,
        sent,
        ops,
        saves,
        markedIncidentIds: () => marked,
        getState: () => JSON.parse(stored),
        setState: value => {
            stored = JSON.stringify(value);
        },
    };
}

test('outbox entries queued after load survive the round via updateState', async () => {
    let stored = JSON.stringify(createEmptyNotificationState());
    const automationEntry = {
        id: 'automation-entry',
        channel: 'ntfy',
        payload: {
            id: 'automation-entry',
            kind: 'automationAction',
            status: 'alert',
            title: 'Automation',
            message: 'blocked',
            priority: 'default',
            tags: [],
            timestamp: T0,
        },
        createdAt: T0,
        attempts: 0,
        nextAttemptAt: T0,
    };
    await runRound({
        evaluate,
        restoreState,
        enqueue,
        deliverOutbox,
        loadState: async () => JSON.parse(stored),
        saveState: async state => {
            stored = JSON.stringify(state);
        },
        updateState: async fn => {
            const next = await fn(JSON.parse(stored));
            if (next === null) return null;
            stored = JSON.stringify(next);
            return next;
        },
        collectSnapshot: async () => {
            // Simulates the automation queueing an entry after the load.
            const current = JSON.parse(stored);
            stored = JSON.stringify({ ...current, outbox: [...current.outbox, automationEntry] });
            return snapshot();
        },
        send: async () => {},
        render: renderMessage,
        config: CONFIG,
        now: T0 + 3 * MINUTE,
        firstRun: false,
    });
    assert.ok(
        JSON.parse(stored).outbox.some(entry => entry.id === 'automation-entry'),
        'entry queued during the round must not be overwritten'
    );
});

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

test('security incidents are saved, then marked, then delivered', async () => {
    const harness = createHarness();
    const incident = securityIncident();

    await harness.runAt(T0, { securityIncidents: [incident] });

    const saveIndex = harness.ops.indexOf('save');
    const markIndex = harness.ops.indexOf('mark');
    const sendIndex = harness.ops.indexOf('send');

    assert.ok(saveIndex !== -1);
    assert.ok(markIndex > saveIndex, 'mark must run after the outbox was saved');
    assert.ok(sendIndex > markIndex, 'delivery must run after marking');

    assert.deepEqual(harness.markedIncidentIds(), ['incident-1']);
    assert.equal(harness.sent.length, 1);
    assert.equal(harness.sent[0].kind, 'securityIncident');
    assert.equal(harness.sent[0].status, 'alert');
    assert.equal(harness.sent[0].priority, 'high');
    assert.match(harness.sent[0].message, /evil\.example\.com/);
});

test('a failure while collecting security incidents does not break the round', async () => {
    const harness = createHarness();

    await harness.runAt(T0, { collectError: new Error('security store unavailable') });

    assert.equal(harness.sent.length, 0);
    assert.equal(harness.ops.includes('mark'), false);
    // The round still persisted its state.
    assert.equal(harness.ops.includes('save'), true);
});

test('a failure while marking security incidents does not break delivery', async () => {
    const harness = createHarness();

    await harness.runAt(T0, {
        securityIncidents: [securityIncident()],
        markError: new Error('state write failed'),
    });

    assert.equal(harness.sent.length, 1);
    assert.equal(harness.sent[0].kind, 'securityIncident');
});

test('security incidents are not collected when the event is off', async () => {
    const harness = createHarness({
        ...CONFIG,
        events: { ...CONFIG.events, securityIncident: false },
    });

    await harness.runAt(T0, { securityIncidents: [securityIncident()] });

    assert.equal(harness.ops.includes('collect'), false);
    assert.equal(harness.sent.length, 0);
});
