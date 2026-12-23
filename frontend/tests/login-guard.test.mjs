import test from 'node:test';
import assert from 'node:assert/strict';

import {
    ENTRY_TTL_MS,
    LOCK_BASE_MS,
    LOCK_MAX_MS,
    MAX_KEYS,
    WINDOW_MS,
    checkLogin,
    clientIpFromHeaders,
    createLoginGuardState,
    getLoginGuardState,
    guardKey,
    recordFailure,
    recordSuccess,
    verifyCredentials,
} from '../lib/login-guard.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const KEY = '203.0.113.7';

function failTimes(state, key, count, start, step = SECOND) {
    let result;
    for (let index = 0; index < count; index++) {
        result = recordFailure(state, key, start + index * step);
    }
    return result;
}

test('five failures within the window lock the key for one minute', () => {
    const state = createLoginGuardState();

    for (let index = 0; index < 4; index++) {
        assert.deepEqual(recordFailure(state, KEY, T0 + index * SECOND), {
            failures: index + 1,
            locked: false,
        });
    }

    assert.deepEqual(recordFailure(state, KEY, T0 + 4 * SECOND), {
        failures: 5,
        locked: true,
    });

    const lockedAt = T0 + 4 * SECOND;
    assert.deepEqual(checkLogin(state, KEY, lockedAt + 30 * SECOND), {
        allowed: false,
        retryAfterMs: 30 * SECOND,
    });
    assert.deepEqual(checkLogin(state, KEY, lockedAt + LOCK_BASE_MS - 1), {
        allowed: false,
        retryAfterMs: 1,
    });
    assert.deepEqual(checkLogin(state, KEY, lockedAt + LOCK_BASE_MS), {
        allowed: true,
        retryAfterMs: 0,
    });
});

test('attempts during a lock are rejected and never extend it', () => {
    const state = createLoginGuardState();
    failTimes(state, KEY, 5, T0);
    const lockedUntil = T0 + 4 * SECOND + LOCK_BASE_MS;

    const during = recordFailure(state, KEY, T0 + 10 * SECOND);
    assert.deepEqual(during, { failures: 5, locked: true });
    // The lock still ends at the original instant.
    assert.equal(checkLogin(state, KEY, lockedUntil).allowed, true);
});

test('every further failure after a lock doubles it up to fifteen minutes', () => {
    const state = createLoginGuardState();

    let now = T0 + 4 * SECOND;
    failTimes(state, KEY, 5, T0);
    const durations = [LOCK_BASE_MS, 2 * MINUTE, 4 * MINUTE, 8 * MINUTE, LOCK_MAX_MS, LOCK_MAX_MS];

    for (let index = 0; index < durations.length; index++) {
        const lockMs = durations[index];
        assert.equal(checkLogin(state, KEY, now).retryAfterMs, lockMs);
        assert.equal(checkLogin(state, KEY, now + lockMs - 1).allowed, false);

        // Wait the lock out, then fail again.
        now += lockMs;
        assert.equal(checkLogin(state, KEY, now).allowed, true);
        recordFailure(state, KEY, now);

        if (index + 1 < durations.length) {
            assert.equal(checkLogin(state, KEY, now + 1).retryAfterMs, durations[index + 1] - 1);
        }
    }

    // The last failures are capped, not doubled past fifteen minutes.
    assert.equal(checkLogin(state, KEY, now + 1).retryAfterMs, LOCK_MAX_MS - 1);
});

test('the window only starts the first lock and otherwise resets old failures', () => {
    const state = createLoginGuardState();
    failTimes(state, KEY, 4, T0);

    const late = T0 + WINDOW_MS + 1;
    assert.deepEqual(recordFailure(state, KEY, late), { failures: 1, locked: false });
});

test('entries expire thirty minutes after the last failure', () => {
    const state = createLoginGuardState();
    failTimes(state, KEY, 5, T0);

    const expired = T0 + 4 * SECOND + ENTRY_TTL_MS + 1;
    assert.deepEqual(checkLogin(state, KEY, expired), { allowed: true, retryAfterMs: 0 });
    assert.deepEqual(recordFailure(state, KEY, expired), { failures: 1, locked: false });
});

test('the key table is capped at 10,000 entries and drops the oldest', () => {
    const state = createLoginGuardState();
    const keyFor = index => `10.${(index >> 16) & 255}.${(index >> 8) & 255}.${index & 255}`;

    for (let index = 0; index < MAX_KEYS; index++) {
        recordFailure(state, keyFor(index), T0);
    }
    assert.equal(state.entries.size, MAX_KEYS);
    assert.ok(state.entries.has(keyFor(0)));

    recordFailure(state, '198.51.100.1', T0 + SECOND);
    assert.equal(state.entries.size, MAX_KEYS);
    assert.ok(!state.entries.has(keyFor(0)), 'oldest entry was not dropped');
    assert.ok(state.entries.has(keyFor(1)));
    assert.ok(state.entries.has('198.51.100.1'));
});

test('IPv6 keys use the /64 prefix, including compressed addresses', () => {
    assert.equal(guardKey('2001:db8:1:2::1'), '2001:db8:1:2/64');
    assert.equal(guardKey('2001:db8:1:2:abcd:ef01:2345:6789'), '2001:db8:1:2/64');
    assert.equal(guardKey('2001:db8:1:2::1'), guardKey('2001:DB8:1:2::FFFF'));
    assert.notEqual(guardKey('2001:db8:1:2::1'), guardKey('2001:db8:1:3::1'));
    assert.equal(guardKey('::1'), '0:0:0:0/64');
    assert.equal(guardKey('::1'), guardKey('0:0:0:0:1:2:3:4'));
    assert.equal(guardKey('fe80::1%eth0'), 'fe80:0:0:0/64');
    // IPv6 addresses sharing a /64 share one lockout key.
    const state = createLoginGuardState();
    failTimes(state, guardKey('2001:db8::1'), 5, T0);
    assert.equal(checkLogin(state, guardKey('2001:db8::dead:beef'), T0 + SECOND).allowed, false);
    // IPv4 stays untouched.
    assert.equal(guardKey('192.168.1.5'), '192.168.1.5');
});

test('only x-real-ip is trusted, a forged x-forwarded-for is ignored', () => {
    assert.equal(clientIpFromHeaders(undefined), 'unknown');
    assert.equal(clientIpFromHeaders({}), 'unknown');
    assert.equal(clientIpFromHeaders({ 'x-forwarded-for': '6.6.6.6' }), 'unknown');
    assert.equal(
        clientIpFromHeaders({ 'x-forwarded-for': '6.6.6.6', 'x-real-ip': '192.168.1.5' }),
        '192.168.1.5'
    );
    assert.equal(
        clientIpFromHeaders({ 'x-forwarded-for': '192.168.1.5, 6.6.6.6', 'x-real-ip': '2001:db8::1' }),
        '2001:db8::1'
    );
    assert.equal(clientIpFromHeaders({ 'x-real-ip': '  192.168.1.5  ' }), '192.168.1.5');
    assert.equal(clientIpFromHeaders({ 'x-real-ip': '::ffff:203.0.113.9' }), '203.0.113.9');
    assert.equal(clientIpFromHeaders({ 'x-real-ip': '::FFFF:203.0.113.9' }), '203.0.113.9');
    assert.equal(clientIpFromHeaders({ 'x-real-ip': 'not-an-ip' }), 'unknown');
    assert.equal(clientIpFromHeaders({ 'x-real-ip': '192.168.1.5, 10.0.0.1' }), 'unknown');
    assert.equal(clientIpFromHeaders({ 'x-real-ip': '' }), 'unknown');
    assert.equal(clientIpFromHeaders({ 'x-real-ip': 42 }), 'unknown');
    // A Headers instance works as well.
    assert.equal(clientIpFromHeaders(new Headers({ 'x-real-ip': '198.51.100.4' })), '198.51.100.4');
});

test('unset or empty expected credentials never log in', () => {
    assert.equal(verifyCredentials({ username: '', password: '' }, { user: '', password: '' }), false);
    assert.equal(
        verifyCredentials({ username: '', password: '' }, { user: undefined, password: undefined }),
        false
    );
    assert.equal(
        verifyCredentials(
            { username: 'admin', password: 'secret' },
            { user: 'admin', password: undefined }
        ),
        false
    );
    assert.equal(
        verifyCredentials({ username: 'admin', password: 'secret' }, { user: '', password: 'secret' }),
        false
    );
});

test('correct credentials are accepted, wrong ones rejected', () => {
    const expected = { user: 'admin', password: 'correct horse battery staple' };

    assert.equal(
        verifyCredentials({ username: 'admin', password: 'correct horse battery staple' }, expected),
        true
    );
    assert.equal(verifyCredentials({ username: 'admin', password: 'nope' }, expected), false);
    assert.equal(
        verifyCredentials({ username: 'root', password: 'correct horse battery staple' }, expected),
        false
    );
    assert.equal(verifyCredentials(undefined, expected), false);
    assert.equal(verifyCredentials({}, expected), false);
    assert.equal(verifyCredentials({ username: 'admin' }, expected), false);
    assert.equal(verifyCredentials({ username: 1, password: 2 }, expected), false);
    assert.equal(
        verifyCredentials({ username: 'admin', password: 'x'.repeat(1025) }, expected),
        false
    );
    assert.equal(
        verifyCredentials({ username: 'admin'.repeat(300), password: 'y' }, {
            user: 'admin'.repeat(300),
            password: 'y',
        }),
        false
    );
});

test('a successful login forgets the failures of its key', () => {
    const state = createLoginGuardState();
    failTimes(state, KEY, 5, T0);
    assert.equal(checkLogin(state, KEY, T0).allowed, false);

    recordSuccess(state, KEY);
    assert.equal(state.entries.has(KEY), false);
    assert.deepEqual(checkLogin(state, KEY, T0), { allowed: true, retryAfterMs: 0 });
    assert.deepEqual(recordFailure(state, KEY, T0), { failures: 1, locked: false });
});

test('the guard state is a process-wide singleton on globalThis', () => {
    const first = getLoginGuardState();
    const second = getLoginGuardState();
    assert.equal(first, second);
    assert.ok(first.entries instanceof Map);
});
