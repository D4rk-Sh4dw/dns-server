import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
    acknowledge,
    addMute,
    applyFindings,
    createEmptySecurityState,
    loadSecurityState,
    markNotified,
    pendingNotifications,
    removeMute,
    reopen,
    restoreSecurityState,
    updateSecurityState,
} from '../lib/security-store.ts';
import { restoreDetectorState } from '../lib/security-rules.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function makeIncident(overrides = {}) {
    return {
        id: 'incident-1',
        type: 'malware',
        severity: 'medium',
        deviceKey: 'mac:001122334455',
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

function makeFinding(overrides = {}) {
    return {
        type: 'malware',
        severity: 'medium',
        deviceKey: 'mac:001122334455',
        deviceName: 'laptop',
        ip: '192.168.1.20',
        subject: 'evil.example.com',
        details: { source: 'safebrowsing' },
        timeMs: T0,
        count: 1,
        ...overrides,
    };
}

function makeState({ incidents = [], mutes = [], newDomains = [] } = {}) {
    const state = createEmptySecurityState();
    state.incidents = incidents;
    state.mutes = mutes;
    state.newDomains = newDomains;
    return state;
}

function makeIdFactory(prefix = 'id') {
    let counter = 0;
    return () => `${prefix}-${counter++}`;
}

function apply(state, findings, options = {}) {
    return applyFindings({
        state,
        findings,
        newDomains: options.newDomains ?? [],
        retentionDays: options.retentionDays ?? 30,
        now: options.now ?? T0,
        createId: options.createId ?? makeIdFactory(),
    });
}

// ---------------------------------------------------------------------------
// applyFindings: create + merge
// ---------------------------------------------------------------------------

test('applyFindings creates a new open incident with notifiedAt null', () => {
    const result = apply(makeState(), [makeFinding()]);

    assert.equal(result.incidents.length, 1);
    const incident = result.incidents[0];
    assert.equal(incident.id, 'id-0');
    assert.equal(incident.status, 'open');
    assert.equal(incident.notifiedAt, null);
    assert.equal(incident.count, 1);
    assert.equal(incident.firstSeen, T0);
    assert.equal(incident.lastSeen, T0);
});

test('applyFindings merges within 24 hours and keeps the higher severity', () => {
    const state = makeState({
        incidents: [
            makeIncident({
                count: 2,
                severity: 'low',
                lastSeen: T0,
                details: { source: 'safebrowsing' },
            }),
        ],
    });

    const result = apply(state, [
        makeFinding({
            timeMs: T0 + 23 * HOUR,
            severity: 'medium',
            count: 3,
            details: { source: 'threatlist' },
            ip: '192.168.1.99',
            deviceName: 'renamed',
        }),
    ]);

    assert.equal(result.incidents.length, 1);
    const incident = result.incidents[0];
    assert.equal(incident.count, 5);
    assert.equal(incident.lastSeen, T0 + 23 * HOUR);
    assert.equal(incident.severity, 'medium');
    assert.deepEqual(incident.details, { source: 'threatlist' });
    assert.equal(incident.ip, '192.168.1.99');
    assert.equal(incident.deviceName, 'renamed');
});

test('the 24 hour merge window is inclusive and a later finding starts a new incident', () => {
    const state = makeState({ incidents: [makeIncident()] });

    const atBoundary = apply(state, [makeFinding({ timeMs: T0 + DAY })]);
    assert.equal(atBoundary.incidents.length, 1);
    assert.equal(atBoundary.incidents[0].count, 2);

    const afterBoundary = apply(state, [makeFinding({ timeMs: T0 + DAY + 1 })]);
    assert.equal(afterBoundary.incidents.length, 2);
    assert.equal(afterBoundary.incidents[1].count, 1);
});

test('an acknowledged incident reopens when severity rises', () => {
    const acknowledged = makeIncident({
        status: 'acknowledged',
        severity: 'medium',
        notifiedAt: T0 + MINUTE,
        lastSeen: T0,
    });

    const rising = apply(makeState({ incidents: [acknowledged] }), [
        makeFinding({ timeMs: T0 + HOUR, severity: 'high' }),
    ]);
    assert.equal(rising.incidents[0].status, 'open');
    assert.equal(rising.incidents[0].notifiedAt, null);
    assert.equal(rising.incidents[0].severity, 'high');

    const sameSeverity = apply(makeState({ incidents: [acknowledged] }), [
        makeFinding({ timeMs: T0 + HOUR, severity: 'medium' }),
    ]);
    assert.equal(sameSeverity.incidents[0].status, 'acknowledged');
    assert.equal(sameSeverity.incidents[0].notifiedAt, T0 + MINUTE);
});

// ---------------------------------------------------------------------------
// mutes
// ---------------------------------------------------------------------------

test('mutes suppress matching findings before they become incidents', () => {
    const target = makeIncident();
    const state = makeState({ incidents: [target] });

    const deviceMute = addMute({
        state,
        id: target.id,
        scope: 'device',
        now: T0 + MINUTE,
        createId: makeIdFactory('mute'),
    });
    assert.ok(deviceMute);
    assert.deepEqual(deviceMute.mutes[0], {
        id: 'mute-0',
        type: 'malware',
        deviceKey: target.deviceKey,
        deviceName: target.deviceName,
        subject: target.subject,
        createdAt: T0 + MINUTE,
    });

    const suppressed = apply(deviceMute, [makeFinding({ timeMs: T0 + HOUR })]);
    assert.equal(suppressed.incidents.length, 1);

    const otherDevice = apply(deviceMute, [
        makeFinding({ timeMs: T0 + HOUR, deviceKey: 'mac:ffffffffffff' }),
    ]);
    assert.equal(otherDevice.incidents.length, 2, 'device mute is device-specific');

    const otherSubject = apply(deviceMute, [
        makeFinding({ timeMs: T0 + HOUR, subject: 'other.example.com' }),
    ]);
    assert.equal(otherSubject.incidents.length, 2);
});

test('an everywhere mute matches every device but keeps the subject', () => {
    const target = makeIncident();
    const state = makeState({ incidents: [target] });

    const muted = addMute({
        state,
        id: target.id,
        scope: 'everywhere',
        now: T0 + MINUTE,
        createId: makeIdFactory('mute'),
    });
    assert.ok(muted);
    assert.equal(muted.mutes[0].deviceKey, null);
    assert.equal(muted.mutes[0].subject, target.subject);

    const suppressed = apply(muted, [
        makeFinding({ timeMs: T0 + HOUR, deviceKey: 'mac:ffffffffffff' }),
    ]);
    assert.equal(suppressed.incidents.length, 1);

    const otherSubject = apply(muted, [
        makeFinding({ timeMs: T0 + HOUR, subject: 'other.example.com' }),
    ]);
    assert.equal(otherSubject.incidents.length, 2);
});

test('an empty-string subject mute only matches an empty subject', () => {
    const burst = makeIncident({ subject: '', type: 'newDomainBurst' });
    const muted = addMute({
        state: makeState({ incidents: [burst] }),
        id: burst.id,
        scope: 'everywhere',
        now: T0,
        createId: makeIdFactory('mute'),
    });
    assert.ok(muted);
    assert.equal(muted.mutes[0].subject, '');

    assert.equal(
        apply(muted, [makeFinding({ type: 'newDomainBurst', subject: '' })]).incidents.length,
        1
    );
    assert.equal(
        apply(muted, [
            makeFinding({ type: 'newDomainBurst', subject: 'example.com' }),
        ]).incidents.length,
        2
    );
});

test('addMute acknowledges the target and every open incident matched by the mute', () => {
    const target = makeIncident({ id: 'target' });
    const sibling = makeIncident({ id: 'sibling' });
    const elsewhere = makeIncident({
        id: 'elsewhere',
        deviceKey: 'mac:ffffffffffff',
    });
    const state = makeState({ incidents: [target, sibling, elsewhere] });

    const muted = addMute({
        state,
        id: 'target',
        scope: 'device',
        now: T0,
        createId: makeIdFactory('mute'),
    });
    assert.ok(muted);
    assert.equal(muted.incidents.find(item => item.id === 'target').status, 'acknowledged');
    assert.equal(muted.incidents.find(item => item.id === 'sibling').status, 'acknowledged');
    assert.equal(muted.incidents.find(item => item.id === 'elsewhere').status, 'open');
});

test('acknowledge, reopen and mutes return null for unknown ids', () => {
    const state = makeState({ incidents: [makeIncident()] });
    assert.equal(acknowledge(state, 'missing'), null);
    assert.equal(reopen(state, 'missing'), null);
    assert.equal(
        addMute({ state, id: 'missing', scope: 'device', now: T0, createId: makeIdFactory() }),
        null
    );
    assert.equal(removeMute(state, 'missing'), null);
});

test('acknowledge and reopen update status without mutating the input', () => {
    const state = makeState({
        incidents: [makeIncident({ severity: 'high', notifiedAt: T0 + MINUTE })],
    });
    const before = JSON.stringify(state);

    const acked = acknowledge(state, 'incident-1');
    assert.ok(acked);
    assert.equal(acked.incidents[0].status, 'acknowledged');
    assert.equal(state.incidents[0].status, 'open');
    assert.equal(JSON.stringify(state), before);

    const reopened = reopen(acked, 'incident-1');
    assert.ok(reopened);
    assert.equal(reopened.incidents[0].status, 'open');
    assert.equal(reopened.incidents[0].notifiedAt, null);
});

test('removeMute deletes only the requested mute', () => {
    const state = makeState({
        mutes: [
            {
                id: 'm1',
                type: 'malware',
                deviceKey: null,
                deviceName: 'laptop',
                subject: null,
                createdAt: T0,
            },
            {
                id: 'm2',
                type: 'bypass',
                deviceKey: null,
                deviceName: 'laptop',
                subject: null,
                createdAt: T0,
            },
        ],
    });

    const result = removeMute(state, 'm1');
    assert.ok(result);
    assert.deepEqual(result.mutes.map(mute => mute.id), ['m2']);
    assert.equal(state.mutes.length, 2);
});

// ---------------------------------------------------------------------------
// retention + caps
// ---------------------------------------------------------------------------

test('retention prunes incidents by lastSeen and new domains by firstSeen', () => {
    const state = makeState({
        incidents: [
            makeIncident({ id: 'old', lastSeen: T0 - 31 * DAY }),
            makeIncident({ id: 'edge', lastSeen: T0 - 30 * DAY }),
        ],
        newDomains: [
            {
                domain: 'old.example.com',
                deviceKey: 'mac:1',
                deviceName: 'laptop',
                firstSeen: T0 - 31 * DAY,
            },
            {
                domain: 'edge.example.com',
                deviceKey: 'mac:1',
                deviceName: 'laptop',
                firstSeen: T0 - 30 * DAY,
            },
        ],
    });

    const result = apply(state, [], { retentionDays: 30, now: T0 });
    assert.deepEqual(result.incidents.map(item => item.id), ['edge']);
    assert.deepEqual(result.newDomains.map(item => item.domain), ['edge.example.com']);
});

test('the incident cap drops the oldest acknowledged incident first', () => {
    const incidents = Array.from({ length: 1000 }, (_, index) =>
        makeIncident({
            id: `incident-${index}`,
            firstSeen: T0 + index,
            lastSeen: T0 + index,
            status: index === 10 ? 'acknowledged' : 'open',
        })
    );

    const result = apply(makeState({ incidents }), [
        makeFinding({ timeMs: T0 + 2000, subject: 'brand-new.example.com' }),
    ], {
        retentionDays: 365,
        now: T0 + 2000,
    });

    assert.equal(result.incidents.length, 1000);
    assert.ok(!result.incidents.some(item => item.id === 'incident-10'));
    assert.ok(result.incidents.some(item => item.id === 'id-0'));
});

test('the incident cap falls back to the oldest incident when none is acknowledged', () => {
    const incidents = Array.from({ length: 1000 }, (_, index) =>
        makeIncident({
            id: `incident-${index}`,
            firstSeen: T0 + index,
            lastSeen: T0 + index,
        })
    );

    const result = apply(makeState({ incidents }), [
        makeFinding({ timeMs: T0 + 2000, subject: 'brand-new.example.com' }),
    ], {
        retentionDays: 365,
        now: T0 + 2000,
    });

    assert.equal(result.incidents.length, 1000);
    assert.ok(!result.incidents.some(item => item.id === 'incident-0'));
});

test('the new-domain cap keeps the newest entries', () => {
    const newDomains = Array.from({ length: 1000 }, (_, index) => ({
        domain: `d${index}.example.com`,
        deviceKey: 'mac:1',
        deviceName: 'laptop',
        firstSeen: T0 + index,
    }));

    const result = apply(makeState({ newDomains }), [], {
        retentionDays: 365,
        now: T0 + 5000,
        newDomains: [
            {
                domain: 'newest.example.com',
                deviceKey: 'mac:1',
                deviceName: 'laptop',
                firstSeen: T0 + 4000,
            },
        ],
    });

    assert.equal(result.newDomains.length, 1000);
    assert.ok(!result.newDomains.some(item => item.domain === 'd0.example.com'));
    assert.ok(result.newDomains.some(item => item.domain === 'newest.example.com'));
});

// ---------------------------------------------------------------------------
// notifications
// ---------------------------------------------------------------------------

test('pendingNotifications filters status, severity and age', () => {
    const state = makeState({
        incidents: [
            makeIncident({ id: 'medium-edge', severity: 'medium', lastSeen: T0 - HOUR }),
            makeIncident({ id: 'medium-too-old', severity: 'medium', lastSeen: T0 - HOUR - 1 }),
            makeIncident({ id: 'low', severity: 'low', lastSeen: T0 - MINUTE }),
            makeIncident({ id: 'high', severity: 'high', lastSeen: T0 - 30 * MINUTE }),
            makeIncident({ id: 'acked', severity: 'high', status: 'acknowledged' }),
            makeIncident({ id: 'notified', severity: 'high', notifiedAt: T0 - MINUTE }),
        ],
    });

    assert.deepEqual(
        pendingNotifications(state, 'medium', T0).map(item => item.id),
        ['medium-edge', 'high']
    );
    assert.deepEqual(
        pendingNotifications(state, 'high', T0).map(item => item.id),
        ['high']
    );
});

test('markNotified stamps pending incidents only', () => {
    const state = makeState({
        incidents: [
            makeIncident({ id: 'a' }),
            makeIncident({ id: 'b', notifiedAt: T0 - HOUR }),
        ],
    });

    const marked = markNotified(state, ['a', 'b', 'missing'], T0);
    assert.equal(marked.incidents.find(item => item.id === 'a').notifiedAt, T0);
    assert.equal(marked.incidents.find(item => item.id === 'b').notifiedAt, T0 - HOUR);
    assert.equal(state.incidents.find(item => item.id === 'a').notifiedAt, null);

    assert.deepEqual(pendingNotifications(marked, 'low', T0), []);
});

// ---------------------------------------------------------------------------
// restore
// ---------------------------------------------------------------------------

test('restoreSecurityState returns a fresh state for garbage', () => {
    assert.deepEqual(
        restoreSecurityState(null, restoreDetectorState),
        createEmptySecurityState()
    );
    assert.deepEqual(
        restoreSecurityState({ version: 2 }, restoreDetectorState),
        createEmptySecurityState()
    );
    assert.deepEqual(
        restoreSecurityState('broken', restoreDetectorState),
        createEmptySecurityState()
    );
});

test('restoreSecurityState drops invalid entries and keeps valid ones', () => {
    const restored = restoreSecurityState(
        {
            version: 1,
            incidents: [
                makeIncident({ id: 'valid' }),
                makeIncident({ id: 'bad-type', type: 'unknown' }),
                makeIncident({ id: 'bad-details', details: null }),
                { id: 'missing-fields' },
            ],
            mutes: [
                {
                    id: 'mute-valid',
                    type: 'malware',
                    deviceKey: null,
                    deviceName: 'laptop',
                    subject: null,
                    createdAt: T0,
                },
                { id: 'mute-bad', type: 'unknown' },
            ],
            newDomains: [
                {
                    domain: 'example.com',
                    deviceKey: 'mac:1',
                    deviceName: 'laptop',
                    firstSeen: T0,
                },
                { domain: 42 },
            ],
            detector: {
                version: 1,
                learningSince: T0,
                knownDomains: { abc: 1 },
                devices: {},
            },
            status: {
                lastRunAt: T0,
                opnsenseIds: 'nonsense',
                truncated: 'yes',
            },
        },
        restoreDetectorState
    );

    assert.deepEqual(restored.incidents.map(item => item.id), ['valid']);
    assert.deepEqual(restored.mutes.map(item => item.id), ['mute-valid']);
    assert.deepEqual(restored.newDomains.map(item => item.domain), ['example.com']);
    assert.equal(restored.detector.learningSince, T0);
    assert.equal(restored.status.lastRunAt, T0);
    assert.equal(restored.status.opnsenseIds, 'unconfigured');
    assert.equal(restored.status.truncated, false);
});

test('restoreSecurityState does not let prototype keys escape details', () => {
    const raw = JSON.parse(
        '{"version":1,"incidents":[{"id":"x","type":"malware","severity":"high",' +
            '"deviceKey":"mac:1","deviceName":"laptop","ip":"1.2.3.4",' +
            '"subject":"example.com","details":{"__proto__":{"polluted":true},' +
            '"source":"safebrowsing"},"count":1,"firstSeen":1,"lastSeen":2,' +
            '"status":"open","notifiedAt":null}]}'
    );

    const restored = restoreSecurityState(raw, restoreDetectorState);
    assert.equal(restored.incidents.length, 1);
    assert.equal(Object.getPrototypeOf(restored.incidents[0].details), Object.prototype);
    assert.equal({}.polluted, undefined);
});

// ---------------------------------------------------------------------------
// file storage
// ---------------------------------------------------------------------------

async function makeTempDir() {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'security-store-'));
    return { dir, filePath: path.join(dir, 'security-state.json') };
}

test('a missing state file loads as an empty state', async () => {
    const { filePath } = await makeTempDir();
    const state = await loadSecurityState(restoreDetectorState, filePath);
    assert.deepEqual(state, createEmptySecurityState());
});

test('updateSecurityState writes compact JSON with mode 0600', async () => {
    const { filePath } = await makeTempDir();

    const written = await updateSecurityState(
        restoreDetectorState,
        state => ({ ...state, incidents: [makeIncident()] }),
        filePath
    );
    assert.ok(written);
    assert.equal(written.incidents.length, 1);

    const raw = await fs.readFile(filePath, 'utf-8');
    assert.ok(!raw.includes('\n'));
    assert.equal(JSON.parse(raw).incidents.length, 1);
    assert.equal((await fs.stat(filePath)).mode & 0o777, 0o600);
});

test('updateSecurityState skips the write when fn returns null', async () => {
    const { filePath } = await makeTempDir();
    const result = await updateSecurityState(
        restoreDetectorState,
        () => null,
        filePath
    );

    assert.equal(result, null);
    await assert.rejects(() => fs.stat(filePath), { code: 'ENOENT' });
});

test('concurrent updateSecurityState calls do not lose updates', async () => {
    const { filePath } = await makeTempDir();

    await Promise.all(
        Array.from({ length: 10 }, (_, index) =>
            updateSecurityState(
                restoreDetectorState,
                state => ({
                    ...state,
                    incidents: [
                        ...state.incidents,
                        makeIncident({ id: `incident-${index}` }),
                    ],
                }),
                filePath
            )
        )
    );

    const state = await loadSecurityState(restoreDetectorState, filePath);
    assert.equal(state.incidents.length, 10);
    assert.equal(new Set(state.incidents.map(item => item.id)).size, 10);
});

test('a corrupt state file is renamed to .corrupt and replaced by an empty state', async () => {
    const { filePath } = await makeTempDir();
    await fs.writeFile(filePath, 'this is not json', 'utf-8');

    const state = await loadSecurityState(restoreDetectorState, filePath);
    assert.deepEqual(state, createEmptySecurityState());

    await assert.rejects(() => fs.stat(filePath), { code: 'ENOENT' });
    assert.equal(
        await fs.readFile(`${filePath}.corrupt`, 'utf-8'),
        'this is not json'
    );
});
