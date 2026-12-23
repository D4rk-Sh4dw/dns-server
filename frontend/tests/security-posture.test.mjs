import test from 'node:test';
import assert from 'node:assert/strict';

import { evaluatePosture } from '../lib/security-posture.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const THREAT_URL = 'https://adguardteam.github.io/HostlistsRegistry/assets/filter_11.txt';

const CHECK_IDS = [
    'defaultPassword',
    'weakPassword',
    'authSecret',
    'authDisabled',
    'protection',
    'safeBrowsing',
    'threatList',
    'filterAge',
    'queryLog',
    'dnssec',
    'opnsenseTls',
];

const GOOD_ENV = {
    adminPassword: 'a-very-long-admin-password',
    adguardPassword: 'a-very-long-adguard-password',
    technitiumPassword: 'a-very-long-technitium-password',
    authSecret: 's'.repeat(40),
    authDisabled: false,
};

function baseInput(overrides = {}) {
    const { env: envOverrides, ...rest } = overrides;
    return {
        env: { ...GOOD_ENV, ...(envOverrides ?? {}) },
        now: T0,
        protection: { enabled: true },
        safeBrowsing: { enabled: true },
        filters: [{ enabled: true, url: THREAT_URL, lastUpdated: T0 - DAY }],
        threatListUrls: [THREAT_URL],
        queryLog: { enabled: true, anonymizeClientIp: false },
        dns: { dnssecEnabled: true },
        opnsense: { configured: false, skipSslVerify: false },
        ...rest,
    };
}

function byId(input) {
    return Object.fromEntries(evaluatePosture(input).map(check => [check.id, check]));
}

test('every documented check is present in order', () => {
    assert.deepEqual(evaluatePosture(baseInput()).map(check => check.id), CHECK_IDS);
});

test('a hardened installation is ok everywhere', () => {
    const checks = byId(baseInput());
    for (const id of CHECK_IDS) {
        assert.equal(checks[id].status, 'ok', `${id} should be ok`);
    }
});

test('defaultPassword is critical for empty or shipped passwords and names only the variable', () => {
    const variables = [
        ['ADMIN_PASSWORD', 'adminPassword'],
        ['ADGUARD_PASS', 'adguardPassword'],
        ['TECHNITIUM_PASSWORD', 'technitiumPassword'],
    ];

    for (const [variable, field] of variables) {
        for (const value of ['', 'admin', 'admin123', undefined]) {
            const check = byId(baseInput({ env: { [field]: value } })).defaultPassword;
            assert.equal(check.status, 'critical', `${variable}=${String(value)}`);
            assert.deepEqual(check.detail, { variable });
        }
    }

    assert.equal(byId(baseInput()).defaultPassword.detail, undefined);
});

test('weakPassword warns below twelve characters', () => {
    assert.equal(byId(baseInput({ env: { adminPassword: 'a'.repeat(11) } })).weakPassword.status, 'warning');
    assert.equal(byId(baseInput({ env: { adminPassword: 'a'.repeat(12) } })).weakPassword.status, 'ok');
    assert.equal(byId(baseInput()).weakPassword.status, 'ok');
});

test('authSecret rejects missing, short and published secrets', () => {
    const critical = [
        undefined,
        '',
        'short',
        'x'.repeat(31),
        'this_is_a_very_secret_key_for_nextauth',
        'change_me_to_a_random_string',
    ];
    for (const value of critical) {
        const check = byId(baseInput({ env: { authSecret: value } })).authSecret;
        assert.equal(check.status, 'critical', `secret ${String(value)}`);
        assert.equal(check.detail, undefined);
    }

    assert.equal(byId(baseInput({ env: { authSecret: 'x'.repeat(32) } })).authSecret.status, 'ok');
});

test('authDisabled and protection', () => {
    assert.equal(byId(baseInput({ env: { authDisabled: true } })).authDisabled.status, 'warning');
    assert.equal(byId(baseInput({ env: { authDisabled: false } })).authDisabled.status, 'ok');

    assert.equal(byId(baseInput({ protection: { enabled: false } })).protection.status, 'critical');
    assert.equal(byId(baseInput({ protection: { enabled: true } })).protection.status, 'ok');
    assert.equal(byId(baseInput({ protection: null })).protection.status, 'unknown');
    assert.equal(byId(baseInput({ protection: undefined })).protection.status, 'unknown');
});

test('safeBrowsing', () => {
    assert.equal(byId(baseInput({ safeBrowsing: { enabled: false } })).safeBrowsing.status, 'warning');
    assert.equal(byId(baseInput({ safeBrowsing: { enabled: true } })).safeBrowsing.status, 'ok');
    assert.equal(byId(baseInput({ safeBrowsing: null })).safeBrowsing.status, 'unknown');
});

test('threatList needs an enabled threat intelligence filter', () => {
    const enabledOther = [{ enabled: true, url: 'https://example.com/ads.txt', lastUpdated: T0 - DAY }];
    const disabledThreat = [{ enabled: false, url: THREAT_URL, lastUpdated: T0 - DAY }];

    assert.equal(byId(baseInput()).threatList.status, 'ok');
    assert.equal(byId(baseInput({ filters: enabledOther })).threatList.status, 'warning');
    assert.equal(byId(baseInput({ filters: disabledThreat })).threatList.status, 'warning');
    assert.equal(byId(baseInput({ filters: null })).threatList.status, 'unknown');
    assert.equal(byId(baseInput({ threatListUrls: null })).threatList.status, 'unknown');
});

test('filterAge warns about enabled filters older than seven days', () => {
    const fresh = [{ enabled: true, url: THREAT_URL, lastUpdated: T0 - DAY }];
    const stale = [{ enabled: true, url: THREAT_URL, lastUpdated: T0 - 8 * DAY }];
    const mixed = [
        { enabled: true, url: THREAT_URL, lastUpdated: T0 - 8 * DAY },
        { enabled: true, url: 'https://example.com/a.txt', lastUpdated: T0 - 30 * DAY },
        { enabled: false, url: 'https://example.com/b.txt', lastUpdated: T0 - 30 * DAY },
        { enabled: true, url: 'https://example.com/c.txt', lastUpdated: T0 - DAY },
    ];

    assert.deepEqual(byId(baseInput({ filters: fresh })).filterAge, {
        id: 'filterAge',
        status: 'ok',
        detail: { count: 0 },
    });
    assert.deepEqual(byId(baseInput({ filters: stale })).filterAge, {
        id: 'filterAge',
        status: 'warning',
        detail: { count: 1 },
    });
    assert.deepEqual(byId(baseInput({ filters: mixed })).filterAge.detail, { count: 2 });
    assert.equal(byId(baseInput({ filters: [] })).filterAge.status, 'ok');
    assert.equal(byId(baseInput({ filters: null })).filterAge.status, 'unknown');
    assert.equal(
        byId(baseInput({ filters: [{ enabled: true, url: THREAT_URL, lastUpdated: null }] })).filterAge
            .status,
        'unknown'
    );
});

test('queryLog warns when the log is off or client IPs are anonymized', () => {
    assert.equal(
        byId(baseInput({ queryLog: { enabled: false, anonymizeClientIp: false } })).queryLog.status,
        'warning'
    );
    assert.equal(
        byId(baseInput({ queryLog: { enabled: true, anonymizeClientIp: true } })).queryLog.status,
        'warning'
    );
    assert.equal(
        byId(baseInput({ queryLog: { enabled: true, anonymizeClientIp: false } })).queryLog.status,
        'ok'
    );
    assert.equal(byId(baseInput({ queryLog: null })).queryLog.status, 'unknown');
});

test('dnssec', () => {
    assert.equal(byId(baseInput({ dns: { dnssecEnabled: false } })).dnssec.status, 'warning');
    assert.equal(byId(baseInput({ dns: { dnssecEnabled: true } })).dnssec.status, 'ok');
    assert.equal(byId(baseInput({ dns: null })).dnssec.status, 'unknown');
});

test('opnsenseTls warns only for a configured backend that skips verification', () => {
    assert.equal(
        byId(baseInput({ opnsense: { configured: true, skipSslVerify: true } })).opnsenseTls.status,
        'warning'
    );
    assert.equal(
        byId(baseInput({ opnsense: { configured: true, skipSslVerify: false } })).opnsenseTls.status,
        'ok'
    );
    assert.equal(
        byId(baseInput({ opnsense: { configured: false, skipSslVerify: true } })).opnsenseTls.status,
        'ok'
    );
    assert.equal(byId(baseInput({ opnsense: null })).opnsenseTls.status, 'unknown');
});

test('no secret value or its length is ever part of the result', () => {
    const secret = 'ZZZ-super-secret-value-ZZZ';
    const checks = evaluatePosture(
        baseInput({
            env: {
                adminPassword: 'admin123',
                adguardPassword: secret,
                technitiumPassword: '',
                authSecret: 'this_is_a_very_secret_key_for_nextauth',
            },
        })
    );

    const text = JSON.stringify(checks);
    assert.ok(!text.includes(secret));
    assert.ok(!text.includes('admin123'));
    assert.ok(!text.includes('this_is_a_very_secret_key_for_nextauth'));
    assert.deepEqual(byId(baseInput({ env: { adguardPassword: secret } })).defaultPassword, {
        id: 'defaultPassword',
        status: 'ok',
    });
    for (const check of checks) {
        if (!check.detail) continue;
        for (const key of Object.keys(check.detail)) {
            assert.ok(key === 'variable' || key === 'count', `unexpected detail key ${key}`);
        }
    }
});
