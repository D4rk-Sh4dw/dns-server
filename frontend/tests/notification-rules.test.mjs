import test from 'node:test';
import assert from 'node:assert/strict';

import {
    createEmptyRuleState,
    evaluate,
    normalizeUpstreamResults,
    restoreState,
} from '../lib/notification-rules.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');
const MINUTE = 60 * 1000;

const MAC_A = 'AA-BB-CC-DD-EE-01';
const MAC_B = 'AA-BB-CC-DD-EE-02';
const MAC_C = 'AA-BB-CC-DD-EE-03';
const MAC_D = 'AA-BB-CC-DD-EE-04';

function lease(mac, ip = '192.168.1.20', hostname = 'device') {
    return { mac, ip, hostname };
}

function makeSnapshot({
    leases = {},
    backends = {},
    upstreams = null,
    protectionEnabled = true,
    dyndns = null,
} = {}) {
    return {
        leases: { adguard: null, technitium: null, opnsense: null, ...leases },
        backends: { adguard: true, technitium: true, ...backends },
        upstreams,
        protectionEnabled,
        dyndns,
    };
}

function makeConfig(events = {}) {
    return {
        events: {
            newDevice: true,
            backendDown: true,
            upstreamDown: true,
            dyndnsError: true,
            protectionPaused: true,
            ...events,
        },
        protectionPausedHours: 2,
    };
}

function run(state, snapshot, now, config = makeConfig()) {
    return evaluate({ state, snapshot, config, now });
}

function deepFreeze(value) {
    if (value && typeof value === 'object') {
        for (const child of Object.values(value)) deepFreeze(child);
        Object.freeze(value);
    }
    return value;
}

test('first round baselines a source silently', () => {
    const first = run(
        createEmptyRuleState(),
        makeSnapshot({ leases: { adguard: [lease(MAC_A)] } }),
        T0
    );

    assert.equal(first.events.length, 0);
    assert.ok(first.state.baselined.includes('adguard'));
    assert.ok(first.state.knownMacs.aabbccddee01);

    const second = run(
        first.state,
        makeSnapshot({ leases: { adguard: [lease(MAC_A)] } }),
        T0 + MINUTE
    );
    assert.equal(second.events.length, 0);

    const third = run(
        second.state,
        makeSnapshot({ leases: { adguard: [lease(MAC_A), lease(MAC_B, '192.168.1.21', 'phone')] } }),
        T0 + 2 * MINUTE
    );
    assert.equal(third.events.length, 1);
    assert.equal(third.events[0].kind, 'newDevice');
    assert.deepEqual(
        third.events[0].devices.map(device => device.mac),
        ['aabbccddee02']
    );
});

test('a source that appears later is baselined on its own', () => {
    const round1 = run(
        createEmptyRuleState(),
        makeSnapshot({ leases: { adguard: [lease(MAC_A)] } }),
        T0
    );

    const round2 = run(
        round1.state,
        makeSnapshot({
            leases: { adguard: [lease(MAC_A)], technitium: [lease(MAC_C)] },
        }),
        T0 + MINUTE
    );
    assert.equal(round2.events.length, 0);
    assert.ok(round2.state.baselined.includes('technitium'));

    const round3 = run(
        round2.state,
        makeSnapshot({
            leases: {
                adguard: [lease(MAC_A)],
                technitium: [lease(MAC_C), lease(MAC_D)],
            },
        }),
        T0 + 2 * MINUTE
    );
    assert.equal(round3.events.length, 1);
    assert.deepEqual(
        round3.events[0].devices.map(device => device.mac),
        ['aabbccddee04']
    );
});

test('all new devices of one round are grouped into a single event', () => {
    const baseline = run(
        createEmptyRuleState(),
        makeSnapshot({ leases: { adguard: [lease(MAC_A)] } }),
        T0
    );

    const result = run(
        baseline.state,
        makeSnapshot({ leases: { adguard: [lease(MAC_A), lease(MAC_B), lease(MAC_C)] } }),
        T0 + MINUTE
    );

    assert.equal(result.events.length, 1);
    assert.equal(result.events[0].kind, 'newDevice');
    assert.equal(result.events[0].devices.length, 2);
});

test('a MAC already known from another source is not new', () => {
    const round1 = run(
        createEmptyRuleState(),
        makeSnapshot({ leases: { adguard: [lease(MAC_A)] } }),
        T0
    );
    const round2 = run(
        round1.state,
        makeSnapshot({
            leases: { adguard: [lease(MAC_A)], technitium: [lease(MAC_C)] },
        }),
        T0 + MINUTE
    );
    const round3 = run(
        round2.state,
        makeSnapshot({
            leases: {
                adguard: [lease(MAC_A)],
                technitium: [lease(MAC_C), lease(MAC_A), lease(MAC_B)],
            },
        }),
        T0 + 2 * MINUTE
    );

    assert.equal(round3.events.length, 1);
    assert.deepEqual(
        round3.events[0].devices.map(device => device.mac),
        ['aabbccddee02']
    );
});

test('turning newDevice off and on again re-baselines silently', () => {
    const round1 = run(
        createEmptyRuleState(),
        makeSnapshot({ leases: { adguard: [lease(MAC_A)] } }),
        T0
    );
    assert.ok(round1.state.activeEvents.includes('newDevice'));

    const off = run(
        round1.state,
        makeSnapshot({ leases: { adguard: [lease(MAC_A), lease(MAC_B)] } }),
        T0 + MINUTE,
        makeConfig({ newDevice: false })
    );
    assert.equal(off.events.length, 0);
    assert.ok(!off.state.activeEvents.includes('newDevice'));

    const on = run(
        off.state,
        makeSnapshot({ leases: { adguard: [lease(MAC_A), lease(MAC_B), lease(MAC_C)] } }),
        T0 + 2 * MINUTE
    );
    assert.equal(on.events.length, 0);
    assert.equal(on.state.baselined.includes('adguard'), true);

    const later = run(
        on.state,
        makeSnapshot({ leases: { adguard: [lease(MAC_A), lease(MAC_C), lease(MAC_D)] } }),
        T0 + 3 * MINUTE
    );
    assert.equal(later.events.length, 1);
    assert.deepEqual(
        later.events[0].devices.map(device => device.mac),
        ['aabbccddee04']
    );
});

test('a backend alert waits for the hold time and is emitted only once', () => {
    const down = makeSnapshot({ backends: { adguard: false } });

    const start = run(createEmptyRuleState(), down, T0);
    assert.equal(start.events.length, 0);
    assert.equal(start.state.conditions['backend:adguard'].since, T0);

    const tooEarly = run(start.state, down, T0 + 3 * MINUTE - 11_000);
    assert.equal(tooEarly.events.length, 0);

    // 10 s tolerance: the run interval may drift slightly.
    const withinTolerance = run(tooEarly.state, down, T0 + 3 * MINUTE - 10_000);
    assert.equal(withinTolerance.events.length, 1);
    assert.equal(withinTolerance.events[0].kind, 'backendDown');
    assert.equal(withinTolerance.events[0].status, 'alert');
    assert.equal(withinTolerance.events[0].durationMs, 3 * MINUTE - 10_000);

    const again = run(withinTolerance.state, down, T0 + 4 * MINUTE);
    assert.equal(again.events.length, 0);

    const resolved = run(again.state, makeSnapshot(), T0 + 5 * MINUTE);
    assert.equal(resolved.events.length, 1);
    assert.equal(resolved.events[0].status, 'resolved');
    assert.equal(resolved.events[0].durationMs, 5 * MINUTE);
    assert.equal(resolved.state.conditions['backend:adguard'], undefined);
});

test('a condition resolves only after it alerted', () => {
    const start = run(
        createEmptyRuleState(),
        makeSnapshot({ backends: { adguard: false } }),
        T0
    );
    const resolved = run(start.state, makeSnapshot(), T0 + MINUTE);

    assert.equal(resolved.events.length, 0);
    assert.equal(resolved.state.conditions['backend:adguard'], undefined);
});

test('null data leaves conditions untouched', () => {
    const upstreamDown = makeSnapshot({ upstreams: { '1.1.1.1': 'timeout' } });
    const start = run(createEmptyRuleState(), upstreamDown, T0);

    const unknown = run(
        start.state,
        makeSnapshot({ upstreams: null, protectionEnabled: null }),
        T0 + 30 * MINUTE
    );
    assert.equal(unknown.events.length, 0);
    assert.equal(unknown.state.conditions['upstream:1.1.1.1'].since, T0);
});

test('removed upstreams are dropped silently', () => {
    const start = run(
        createEmptyRuleState(),
        makeSnapshot({ upstreams: { '1.1.1.1': 'timeout' } }),
        T0
    );

    const removed = run(
        start.state,
        makeSnapshot({ upstreams: { '9.9.9.9': 'OK' } }),
        T0 + MINUTE
    );
    assert.equal(removed.events.length, 0);
    assert.equal(removed.state.conditions['upstream:1.1.1.1'], undefined);
});

test('removed upstreams do not emit a resolved event after an alert', () => {
    const start = run(
        createEmptyRuleState(),
        makeSnapshot({ upstreams: { '1.1.1.1': 'timeout' } }),
        T0
    );
    const alerted = run(
        start.state,
        makeSnapshot({ upstreams: { '1.1.1.1': 'timeout' } }),
        T0 + 5 * MINUTE
    );
    assert.equal(alerted.events.length, 1);
    assert.equal(alerted.events[0].status, 'alert');

    const removed = run(
        alerted.state,
        makeSnapshot({ upstreams: {} }),
        T0 + 6 * MINUTE
    );
    assert.equal(removed.events.length, 0);
    assert.equal(removed.state.conditions['upstream:1.1.1.1'], undefined);
});

test('restoreState keeps alerted and protection conditions only', () => {
    const known = 'aabbccddee01';
    const raw = {
        version: 1,
        activeEvents: ['newDevice', 'bogus'],
        baselined: ['adguard', 'bogus'],
        knownMacs: { [known]: '2026-01-01T00:00:00.000Z' },
        conditions: {
            'upstream:1.1.1.1': { since: 1, alerted: true, label: '1.1.1.1' },
            'upstream:2.2.2.2': { since: 2, alerted: false, label: '2.2.2.2' },
            protection: { since: 3, alerted: false, label: 'protection' },
            'bogus:key': { since: 4, alerted: true, label: 'x' },
        },
    };

    const state = restoreState(raw);
    assert.deepEqual(Object.keys(state.conditions).sort(), ['protection', 'upstream:1.1.1.1']);
    assert.deepEqual(state.activeEvents, ['newDevice']);
    assert.deepEqual(state.baselined, ['adguard']);
    assert.equal(state.knownMacs[known], '2026-01-01T00:00:00.000Z');
});

test('restoreState turns garbage into a fresh state', () => {
    assert.deepEqual(restoreState(null), createEmptyRuleState());
    assert.deepEqual(restoreState('nope'), createEmptyRuleState());
    assert.deepEqual(restoreState({ version: 2 }), createEmptyRuleState());
});

test('evaluate does not mutate its input', () => {
    const state = run(
        createEmptyRuleState(),
        makeSnapshot({ leases: { adguard: [lease(MAC_A)] }, upstreams: { '1.1.1.1': 'OK' } }),
        T0
    ).state;

    const snapshot = makeSnapshot({
        leases: { adguard: [lease(MAC_A), lease(MAC_B)] },
        backends: { adguard: false, technitium: false },
        upstreams: { '1.1.1.1': 'timeout' },
        dyndns: [{ id: 'one', label: 'home.example.com', error: 'boom' }],
    });
    const config = makeConfig();

    const stateBefore = JSON.stringify(state);
    const snapshotBefore = JSON.stringify(snapshot);
    const configBefore = JSON.stringify(config);

    deepFreeze(state);
    deepFreeze(snapshot);
    deepFreeze(config);

    evaluate({ state, snapshot, config, now: T0 + 10 * MINUTE });

    assert.equal(JSON.stringify(state), stateBefore);
    assert.equal(JSON.stringify(snapshot), snapshotBefore);
    assert.equal(JSON.stringify(config), configBefore);
});

test('ignores invalid, all-zero and broadcast MACs', () => {
    const result = run(
        createEmptyRuleState(),
        makeSnapshot({
            leases: {
                adguard: [
                    lease('nope'),
                    lease('00-00-00-00-00-00'),
                    lease('FF:FF:FF:FF:FF:FF'),
                    lease(MAC_A),
                ],
            },
        }),
        T0
    );

    assert.deepEqual(Object.keys(result.state.knownMacs), ['aabbccddee01']);
});

test('marks locally administered MACs as random', () => {
    const baseline = run(
        createEmptyRuleState(),
        makeSnapshot({ leases: { adguard: [lease(MAC_A)] } }),
        T0
    );
    const result = run(
        baseline.state,
        makeSnapshot({ leases: { adguard: [lease(MAC_A), lease('DA-AD-BE-EF-00-02')] } }),
        T0 + MINUTE
    );

    assert.equal(result.events.length, 1);
    assert.equal(result.events[0].devices[0].randomMac, true);
});

test('normalizeUpstreamResults keeps AdGuard key formats and only excuses wrong responses', () => {
    const raw = {
        '1.1.1.1:53': 'OK',
        'https://dns.quad9.net:443/dns-query': 'WARNING: i/o timeout',
        '172.25.0.101:53': 'WARNING: wrong response',
        'tls://9.9.9.9:853': 'connection refused',
    };

    assert.deepEqual(normalizeUpstreamResults(raw), { ...raw, '172.25.0.101:53': 'OK' });
    assert.deepEqual(normalizeUpstreamResults(null), {});
});
