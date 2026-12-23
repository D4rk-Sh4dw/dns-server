import test from 'node:test';
import assert from 'node:assert/strict';

import {
    analyze,
    createEmptyDetectorState,
    createTunnelMemory,
    hashDomain,
    restoreDetectorState,
} from '../lib/security-rules.ts';
import { classifyBypassHost, registrableDomain } from '../lib/security-hosts.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const DETECTOR_NAMES = [
    'malware',
    'bypass',
    'tunneling',
    'anomaly',
    'newDomains',
    'opnsenseIds',
    'opnsenseFirewall',
];

function makeConfig(overrides = {}) {
    const base = {
        enabled: true,
        detectors: Object.fromEntries(DETECTOR_NAMES.map(name => [name, true])),
        learningDays: 7,
        quietDeviceMaxDomains: 30,
        burstThreshold: 40,
        retentionDays: 30,
        notifyMinSeverity: 'medium',
        ignoredIps: [],
    };
    return {
        ...base,
        ...overrides,
        detectors: { ...base.detectors, ...(overrides.detectors ?? {}) },
        ignoredIps: overrides.ignoredIps ?? [...base.ignoredIps],
    };
}

function only(name, overrides = {}) {
    const detectors = Object.fromEntries(DETECTOR_NAMES.map(key => [key, key === name]));
    return makeConfig({
        ...overrides,
        detectors: { ...detectors, ...(overrides.detectors ?? {}) },
    });
}

function query(overrides = {}) {
    return {
        timeMs: T0,
        deviceKey: 'mac:001122334455',
        deviceName: 'laptop',
        ip: '192.168.1.20',
        domain: 'example.com',
        qtype: 'A',
        rcode: 'NOERROR',
        reason: '',
        filterListIds: [],
        ...overrides,
    };
}

function run({
    state = createEmptyDetectorState(),
    memory = createTunnelMemory(),
    queries,
    now = T0,
    config = makeConfig(),
    threatListIds = new Set(),
} = {}) {
    return analyze({
        state,
        memory,
        queries,
        config,
        threatListIds,
        now,
        classifyBypassHost,
        registrableDomain,
    });
}

function deepFreeze(value) {
    if (value && typeof value === 'object') {
        for (const child of Object.values(value)) deepFreeze(child);
        Object.freeze(value);
    }
    return value;
}

function tunnelLabel(index) {
    return `${index.toString(16).padStart(8, '0')}a1b2c3d4e5f60718293a4b5c6d7e8f90`;
}

function tunnelQueries(count, { qtype = 'A', start = T0 } = {}) {
    return Array.from({ length: count }, (_, index) =>
        query({
            timeMs: start + index,
            domain: `${tunnelLabel(index)}.tunnel.example.com`,
            qtype,
        })
    );
}

function deviceProfile(overrides = {}) {
    return {
        since: T0,
        name: 'laptop',
        lastSeen: T0,
        hourStart: T0,
        queries: 0,
        nxdomain: 0,
        history: Array.from({ length: 48 }, () => [100, 10]),
        quietDomains: [],
        newInHour: 0,
        ...overrides,
    };
}

function stateWithDevice(profile) {
    const state = createEmptyDetectorState();
    state.devices['mac:001122334455'] = profile;
    return state;
}

// ---------------------------------------------------------------------------
// Host matching + registrable domain
// ---------------------------------------------------------------------------

test('classifyBypassHost prefers the most specific list entry', () => {
    assert.deepEqual(classifyBypassHost('dns.mullvad.net'), {
        category: 'doh',
        host: 'dns.mullvad.net',
    });
    assert.deepEqual(classifyBypassHost('x.dns.mullvad.net'), {
        category: 'doh',
        host: 'dns.mullvad.net',
    });
    assert.deepEqual(classifyBypassHost('mullvad.net'), {
        category: 'vpn',
        host: 'mullvad.net',
    });
    assert.deepEqual(classifyBypassHost('mask.icloud.com'), {
        category: 'relay',
        host: 'mask.icloud.com',
    });
    assert.equal(classifyBypassHost('example.com'), null);
});

test('registrableDomain handles suffixes, IPs and local names', () => {
    assert.equal(registrableDomain('www.example.co.uk'), 'example.co.uk');
    assert.equal(registrableDomain('a.b.example.com'), 'example.com');
    assert.equal(registrableDomain('example.com'), 'example.com');
    assert.equal(registrableDomain('localhost'), null);
    assert.equal(registrableDomain('192.168.1.1'), null);
    assert.equal(registrableDomain('2001:db8::1'), null);
    assert.equal(registrableDomain('printer.fritz.box'), null);
    assert.equal(registrableDomain('a..example.com'), null);
    assert.equal(registrableDomain('co.uk'), null);
});

// ---------------------------------------------------------------------------
// Malware
// ---------------------------------------------------------------------------

test('malware detector reports Safe Browsing hits', () => {
    const result = run({
        queries: [query({ reason: 'FilteredSafeBrowsing' })],
        config: only('malware'),
    });

    assert.equal(result.findings.length, 1);
    const finding = result.findings[0];
    assert.equal(finding.type, 'malware');
    assert.equal(finding.severity, 'high');
    assert.equal(finding.subject, 'example.com');
    assert.deepEqual(finding.details, { source: 'safebrowsing' });
});

test('malware detector only trusts configured threat-list ids', () => {
    const config = only('malware');

    const blocked = run({
        queries: [
            query({
                reason: 'FilteredBlackList',
                filterListIds: [5, 9],
            }),
        ],
        config,
        threatListIds: new Set([9]),
    });
    assert.equal(blocked.findings.length, 1);
    assert.deepEqual(blocked.findings[0].details, { source: 'threatlist' });

    const notThreatList = run({
        queries: [
            query({
                reason: 'FilteredBlackList',
                filterListIds: [3],
            }),
        ],
        config,
        threatListIds: new Set([9]),
    });
    assert.equal(notThreatList.findings.length, 0, 'a plain ad-list hit is not malware');
});

test('malware detector ignores unrelated reasons', () => {
    const result = run({
        queries: [query({ reason: 'FilteredAds' })],
        config: only('malware'),
    });
    assert.equal(result.findings.length, 0);
});

// ---------------------------------------------------------------------------
// Bypass
// ---------------------------------------------------------------------------

test('bypass detector classifies DoH, relay and blocked hits', () => {
    const result = run({
        queries: [
            query({ domain: 'dns.mullvad.net', timeMs: T0 }),
            query({ domain: 'mask.icloud.com', timeMs: T0 + 1 }),
            query({
                domain: 'dns.google',
                reason: 'FilteredSafeBrowsing',
                timeMs: T0 + 2,
            }),
        ],
        config: only('bypass'),
    });

    assert.equal(result.findings.length, 3);
    const doh = result.findings.find(item => item.subject === 'dns.mullvad.net');
    assert.equal(doh.severity, 'medium');
    assert.deepEqual(doh.details, { category: 'doh', blocked: false });

    const relay = result.findings.find(item => item.subject === 'mask.icloud.com');
    assert.equal(relay.severity, 'low');
    assert.deepEqual(relay.details, { category: 'relay', blocked: false });

    const blocked = result.findings.find(item => item.subject === 'dns.google');
    assert.equal(blocked.severity, 'low');
    assert.deepEqual(blocked.details, { category: 'doh', blocked: true });
});

test('bypass detector ignores ordinary domains', () => {
    const result = run({
        queries: [query({ domain: 'example.com' })],
        config: only('bypass'),
    });
    assert.equal(result.findings.length, 0);
});

// ---------------------------------------------------------------------------
// Tunneling
// ---------------------------------------------------------------------------

test('tunneling detector raises at 50 distinct suspicious subdomains', () => {
    const queries = tunnelQueries(50).map((item, index) => ({
        ...item,
        qtype: index < 25 ? 'TXT' : 'A',
    }));

    const result = run({
        queries,
        now: T0 + 1000,
        config: only('tunneling'),
    });

    assert.equal(result.findings.length, 1);
    const finding = result.findings[0];
    assert.equal(finding.type, 'tunneling');
    assert.equal(finding.severity, 'high');
    assert.equal(finding.subject, 'example.com');
    assert.equal(finding.details.uniqueSubdomains, 50);
    assert.equal(finding.details.txtShare, 50);
});

test('tunneling detector stays silent at 49 and fires on the 50th', () => {
    const config = only('tunneling');
    const first = run({ queries: tunnelQueries(49), now: T0 + 100, config });
    assert.equal(first.findings.length, 0);

    const second = run({
        state: first.state,
        memory: first.memory,
        queries: [
            query({
                timeMs: T0 + 200,
                domain: `${tunnelLabel(49)}.tunnel.example.com`,
            }),
        ],
        now: T0 + 200,
        config,
    });
    assert.equal(second.findings.length, 1);
    assert.equal(second.findings[0].details.uniqueSubdomains, 50);
});

test('tunneling detector ignores short and low-entropy parts and known vendors', () => {
    const short = Array.from({ length: 50 }, (_, index) =>
        query({
            timeMs: T0 + index,
            domain: `short${index}.tunnel.example.com`,
        })
    );
    assert.equal(
        run({ queries: short, now: T0 + 100, config: only('tunneling') }).findings.length,
        0
    );

    const lowEntropy = Array.from({ length: 50 }, (_, index) =>
        query({
            timeMs: T0 + index,
            domain: `${'a'.repeat(32)}${index.toString(16).padStart(8, '0')}.tunnel.example.com`,
        })
    );
    assert.equal(
        run({ queries: lowEntropy, now: T0 + 100, config: only('tunneling') }).findings.length,
        0
    );

    const vendor = Array.from({ length: 50 }, (_, index) =>
        query({
            timeMs: T0 + index,
            domain: `${tunnelLabel(index)}.sophosxl.net`,
        })
    );
    assert.equal(
        run({ queries: vendor, now: T0 + 100, config: only('tunneling') }).findings.length,
        0
    );
});

// ---------------------------------------------------------------------------
// Anomaly
// ---------------------------------------------------------------------------

test('query anomaly fires exactly at the higher of 1000 and 3x p95', () => {
    const config = only('anomaly');
    const state = stateWithDevice(deviceProfile());

    const below = run({
        state,
        queries: Array.from({ length: 999 }, (_, index) =>
            query({ timeMs: T0 + index })
        ),
        now: T0 + 999,
        config,
    });
    assert.equal(below.findings.length, 0);

    const atThreshold = run({
        state: below.state,
        memory: below.memory,
        queries: [query({ timeMs: T0 + 1000 })],
        now: T0 + 1000,
        config,
    });
    assert.equal(atThreshold.findings.length, 1);
    assert.equal(atThreshold.findings[0].type, 'queryAnomaly');
    assert.deepEqual(atThreshold.findings[0].details, { current: 1000, usual: 100 });

    const later = run({
        state: atThreshold.state,
        memory: atThreshold.memory,
        queries: [query({ timeMs: T0 + 1001 })],
        now: T0 + 1001,
        config,
    });
    assert.equal(later.findings.length, 0, 'reported only once per device and hour');
});

test('NXDOMAIN anomaly needs 200 hits and a 30 % share', () => {
    const config = only('anomaly');
    const state = stateWithDevice(deviceProfile());

    const below = run({
        state,
        queries: Array.from({ length: 199 }, (_, index) =>
            query({ timeMs: T0 + index, rcode: 'NXDOMAIN' })
        ),
        now: T0 + 199,
        config,
    });
    assert.equal(below.findings.length, 0);

    const atThreshold = run({
        state: below.state,
        memory: below.memory,
        queries: [query({ timeMs: T0 + 200, rcode: 'NXDOMAIN' })],
        now: T0 + 200,
        config,
    });
    assert.equal(atThreshold.findings.length, 1);
    assert.equal(atThreshold.findings[0].type, 'nxdomainAnomaly');
    assert.deepEqual(atThreshold.findings[0].details, { current: 200, usual: 10 });

    // The same absolute count with too many successful queries stays quiet.
    const highTraffic = stateWithDevice(
        deviceProfile({ history: Array.from({ length: 48 }, () => [100, 10]) })
    );
    const noisy = run({
        state: highTraffic,
        queries: [
            ...Array.from({ length: 500 }, (_, index) =>
                query({ timeMs: T0 + index })
            ),
            ...Array.from({ length: 200 }, (_, index) =>
                query({ timeMs: T0 + 500 + index, rcode: 'NXDOMAIN' })
            ),
        ],
        now: T0 + 700,
        config,
    });
    assert.equal(
        noisy.findings.filter(item => item.type === 'nxdomainAnomaly').length,
        0
    );
});

test('hour rollover pushes counters and resets the running hour', () => {
    const config = makeConfig({
        detectors: Object.fromEntries(DETECTOR_NAMES.map(name => [name, false])),
    });
    const state = stateWithDevice(
        deviceProfile({ queries: 7, nxdomain: 2, newInHour: 5 })
    );

    const result = run({
        state,
        queries: [query({ timeMs: T0 + HOUR, rcode: 'NXDOMAIN' })],
        now: T0 + HOUR,
        config,
    });

    const device = result.state.devices['mac:001122334455'];
    assert.equal(device.history.length, 49);
    assert.deepEqual(device.history[48], [7, 2]);
    assert.equal(device.queries, 1);
    assert.equal(device.nxdomain, 1);
    assert.equal(device.newInHour, 0);
    assert.equal(device.hourStart, T0 + HOUR);
});

// ---------------------------------------------------------------------------
// Ignored IPs + immutability
// ---------------------------------------------------------------------------

test('ignored IPs are not analyzed at all', () => {
    const result = run({
        queries: [
            query({
                deviceKey: 'ip:10.0.0.1',
                ip: '10.0.0.1',
                reason: 'FilteredSafeBrowsing',
            }),
            query({
                deviceKey: 'ip:10.0.0.2',
                ip: '10.0.0.2',
                timeMs: T0 + 1,
                reason: 'FilteredSafeBrowsing',
            }),
        ],
        config: only('malware', { ignoredIps: ['10.0.0.1'] }),
    });

    assert.equal(result.findings.length, 1);
    assert.equal(result.findings[0].ip, '10.0.0.2');
    assert.equal(result.state.devices['ip:10.0.0.1'], undefined);
    assert.ok(result.state.devices['ip:10.0.0.2']);
});

test('does not mutate state, memory, queries or config', () => {
    const state = stateWithDevice(deviceProfile({ quietDomains: [] }));
    state.learningSince = T0;
    state.knownDomains[hashDomain('seed.example.net')] = Math.floor(T0 / DAY);
    const memory = createTunnelMemory();
    const queries = [
        ...tunnelQueries(60),
        query({ timeMs: T0 + 100, reason: 'FilteredSafeBrowsing' }),
        query({ timeMs: T0 + 101, domain: 'new.example.net' }),
    ];
    const config = makeConfig({ learningDays: 1, burstThreshold: 10 });
    const stateBefore = JSON.stringify(state);
    const queriesBefore = JSON.stringify(queries);
    const configBefore = JSON.stringify(config);

    deepFreeze(state);
    deepFreeze(memory);
    deepFreeze(queries);
    deepFreeze(config);

    const result = run({ state, memory, queries, now: T0 + 200, config });
    assert.ok(result.findings.length > 0);

    assert.equal(JSON.stringify(state), stateBefore);
    assert.equal(JSON.stringify(queries), queriesBefore);
    assert.equal(JSON.stringify(config), configBefore);
});

// ---------------------------------------------------------------------------
// New domains + quiet devices
// ---------------------------------------------------------------------------

test('new domains are silent during learning and reported afterwards', () => {
    const config = only('newDomains', { learningDays: 7, burstThreshold: 500 });

    const learning = run({
        queries: [query({ domain: 'one.example.com' })],
        now: T0,
        config,
    });
    assert.equal(learning.state.learningSince, T0);
    assert.equal(learning.newDomains.length, 0);
    assert.equal(Object.keys(learning.state.knownDomains).length, 1);

    const stillLearning = run({
        state: learning.state,
        memory: learning.memory,
        queries: [query({ domain: 'two.example.net', timeMs: T0 + DAY })],
        now: T0 + DAY,
        config,
    });
    assert.equal(stillLearning.newDomains.length, 0);
    assert.equal(Object.keys(stillLearning.state.knownDomains).length, 2);

    const after = run({
        state: stillLearning.state,
        memory: stillLearning.memory,
        queries: [
            query({ domain: 'three.example.org', timeMs: T0 + 8 * DAY }),
        ],
        now: T0 + 8 * DAY,
        config,
    });
    assert.equal(after.newDomains.length, 1);
    assert.equal(after.newDomains[0].domain, 'example.org');
});

test('new domain burst fires exactly at the configured threshold', () => {
    const config = only('newDomains', {
        learningDays: 7,
        burstThreshold: 10,
        quietDeviceMaxDomains: 1,
    });

    const learning = run({
        queries: [query({ domain: 'seed.example.com' })],
        now: T0,
        config,
    });

    const firstNine = Array.from({ length: 9 }, (_, index) =>
        query({
            timeMs: T0 + 8 * DAY + index,
            domain: `host${index}.burst${index}.com`,
        })
    );
    const below = run({
        state: learning.state,
        memory: learning.memory,
        queries: firstNine,
        now: T0 + 8 * DAY + 9,
        config,
    });
    assert.equal(
        below.findings.filter(item => item.type === 'newDomainBurst').length,
        0
    );
    assert.equal(below.newDomains.length, 9);

    const atThreshold = run({
        state: below.state,
        memory: below.memory,
        queries: [
            query({
                timeMs: T0 + 8 * DAY + 10,
                domain: 'host9.burst9.com',
            }),
        ],
        now: T0 + 8 * DAY + 10,
        config,
    });
    assert.equal(
        atThreshold.findings.filter(item => item.type === 'newDomainBurst').length,
        1
    );
    assert.deepEqual(atThreshold.findings[0].details, { domains: 10 });
    assert.equal(atThreshold.findings[0].subject, '');
});

test('disabling new domains deletes the learned data', () => {
    const enabled = only('newDomains');
    const learned = run({
        queries: [query({ domain: 'one.example.com' })],
        now: T0,
        config: enabled,
    });
    assert.equal(learned.state.learningSince, T0);
    assert.equal(Object.keys(learned.state.knownDomains).length, 1);

    const disabled = run({
        state: learned.state,
        memory: learned.memory,
        queries: [],
        now: T0 + HOUR,
        config: only('newDomains', { detectors: { newDomains: false } }),
    });

    assert.equal(disabled.state.learningSince, null);
    assert.deepEqual(disabled.state.knownDomains, {});
    for (const profile of Object.values(disabled.state.devices)) {
        assert.deepEqual(profile.quietDomains, []);
    }

    const reenabled = run({
        state: disabled.state,
        memory: disabled.memory,
        queries: [query({ domain: 'two.example.net', timeMs: T0 + 2 * HOUR })],
        now: T0 + 2 * HOUR,
        config: enabled,
    });
    assert.equal(reenabled.state.learningSince, T0 + 2 * HOUR);
    assert.equal(reenabled.newDomains.length, 0);
});

test('a quiet device becomes chatty, stores null and stops reporting', () => {
    const config = only('newDomains', {
        learningDays: 1,
        quietDeviceMaxDomains: 2,
        burstThreshold: 500,
    });

    const learning = run({
        queries: [query({ domain: 'one.example.com' })],
        now: T0,
        config,
    });

    const first = run({
        state: learning.state,
        memory: learning.memory,
        queries: [query({ timeMs: T0 + 2 * DAY, domain: 'one.example.com' })],
        now: T0 + 2 * DAY,
        config,
    });
    assert.equal(
        first.findings.filter(item => item.type === 'quietDeviceNewDomain').length,
        0
    );
    assert.equal(first.state.devices['mac:001122334455'].quietDomains.length, 1);

    const second = run({
        state: first.state,
        memory: first.memory,
        queries: [query({ timeMs: T0 + 2 * DAY + 1, domain: 'two.example.net' })],
        now: T0 + 2 * DAY + 1,
        config,
    });
    const alert = second.findings.find(item => item.type === 'quietDeviceNewDomain');
    assert.ok(alert);
    assert.equal(alert.subject, 'example.net');
    assert.deepEqual(alert.details, { knownDomains: 1 });

    const overflow = run({
        state: second.state,
        memory: second.memory,
        queries: [query({ timeMs: T0 + 2 * DAY + 2, domain: 'three.example.org' })],
        now: T0 + 2 * DAY + 2,
        config,
    });
    assert.equal(
        overflow.findings.filter(item => item.type === 'quietDeviceNewDomain').length,
        0
    );
    assert.equal(overflow.state.devices['mac:001122334455'].quietDomains, null);

    const stillNull = run({
        state: overflow.state,
        memory: overflow.memory,
        queries: [query({ timeMs: T0 + 2 * DAY + 3, domain: 'four.example.info' })],
        now: T0 + 2 * DAY + 3,
        config,
    });
    assert.equal(
        stillNull.findings.filter(item => item.type === 'quietDeviceNewDomain').length,
        0
    );
    assert.equal(stillNull.state.devices['mac:001122334455'].quietDomains, null);
});

test('blocked and NXDOMAIN queries do not create new-domain entries', () => {
    const config = only('newDomains', { learningDays: 1, burstThreshold: 500 });
    const state = createEmptyDetectorState();
    state.learningSince = T0;

    const result = run({
        state,
        queries: [
            query({
                timeMs: T0 + 2 * DAY,
                domain: 'ads.example.com',
                reason: 'FilteredAds',
            }),
            query({
                timeMs: T0 + 2 * DAY + 1,
                domain: 'typo.example.com',
                rcode: 'NXDOMAIN',
            }),
        ],
        now: T0 + 2 * DAY + 2,
        config,
    });

    assert.equal(result.newDomains.length, 0);
    assert.deepEqual(result.state.knownDomains, {});
});

// ---------------------------------------------------------------------------
// Restore
// ---------------------------------------------------------------------------

test('restoreDetectorState rejects garbage and survives prototype keys', () => {
    const empty = createEmptyDetectorState();
    assert.deepEqual(restoreDetectorState(null), empty);
    assert.deepEqual(restoreDetectorState([]), empty);
    assert.deepEqual(restoreDetectorState({ version: 2 }), empty);
    assert.deepEqual(restoreDetectorState('nope'), empty);

    const restored = restoreDetectorState({
        version: 1,
        learningSince: T0,
        knownDomains: { abc: 12, bad: 'x' },
        devices: {
            'mac:001122334455': deviceProfile({ quietDomains: ['hash'] }),
            broken: { since: 'x' },
        },
    });
    assert.equal(restored.learningSince, T0);
    assert.deepEqual(restored.knownDomains, { abc: 12 });
    assert.ok(restored.devices['mac:001122334455']);
    assert.equal(restored.devices.broken, undefined);

    const polluted = JSON.parse(
        '{"version":1,"learningSince":null,"knownDomains":{"__proto__":3},"devices":{}}'
    );
    const safe = restoreDetectorState(polluted);
    assert.equal(Object.getPrototypeOf(safe.knownDomains), Object.prototype);
    assert.equal(Object.prototype.hasOwnProperty.call(safe.knownDomains, '__proto__'), true);
    assert.equal(safe.knownDomains['__proto__'], 3);
});

test('domains learned during the learning phase never alert afterwards', () => {
    const config = only('newDomains');
    const usual = ['a.com', 'b.com', 'c.com'];
    const learned = run({
        queries: usual.map((domain, index) => query({ domain, timeMs: T0 + index })),
        now: T0 + 10,
        config,
    });
    assert.equal(learned.state.devices['mac:001122334455'].quietDomains.length, 3);

    const later = T0 + 8 * DAY;
    const result = run({
        state: learned.state,
        queries: [...usual, 'new.com'].map(domain => query({ domain, timeMs: later })),
        now: later,
        config,
    });
    assert.deepEqual(
        result.findings.map(item => [item.type, item.subject]),
        [['quietDeviceNewDomain', 'new.com']]
    );
});

test('late log entries of the previous hour do not split the hour counter', () => {
    const state = stateWithDevice(deviceProfile({ hourStart: T0 + HOUR, queries: 5, history: [] }));
    const result = run({
        state,
        queries: [query({ timeMs: T0 + HOUR - 1000 }), query({ timeMs: T0 + HOUR + 1000 })],
        now: T0 + HOUR + 2000,
    });
    const device = result.state.devices['mac:001122334455'];
    assert.equal(device.history.length, 0);
    assert.equal(device.queries, 7);
    assert.equal(device.hourStart, T0 + HOUR);
});
