import test from 'node:test';
import assert from 'node:assert/strict';

import { getAccessList, setAccessList } from '../lib/adguard.ts';

const ENV_KEYS = ['ADGUARD_URL', 'ADGUARD_USER', 'ADGUARD_PASS'];
const saved = new Map(ENV_KEYS.map(key => [key, process.env[key]]));

function installEnv() {
    process.env.ADGUARD_URL = 'http://adguard.local:3000';
    process.env.ADGUARD_USER = 'admin';
    process.env.ADGUARD_PASS = 'test-password';
}

function restoreEnv() {
    for (const [key, value] of saved) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
    }
}

function installFetch(payload, status = 200) {
    const original = globalThis.fetch;
    const calls = [];
    globalThis.fetch = async (url, init) => {
        calls.push({ url: String(url), init });
        return {
            ok: status >= 200 && status < 300,
            status,
            statusText: 'status',
            headers: {
                get: name => (name.toLowerCase() === 'content-type' ? 'application/json' : null),
            },
            json: async () => payload,
            text: async () => JSON.stringify(payload),
        };
    };
    return {
        calls,
        restore: () => {
            globalThis.fetch = original;
        },
    };
}

test.beforeEach(() => {
    installEnv();
});

test.afterEach(() => {
    restoreEnv();
});

test('1: setAccessList sends exactly the three AdGuard lists', async () => {
    const fetchMock = installFetch({});
    try {
        await setAccessList({
            allowed_clients: ['allowed.lan'],
            disallowed_clients: ['192.168.1.50'],
            blocked_hosts: ['blocked.example'],
        });

        assert.equal(fetchMock.calls.length, 1);
        assert.equal(fetchMock.calls[0].url, 'http://adguard.local:3000/control/access/set');

        const body = JSON.parse(fetchMock.calls[0].init.body);
        assert.deepEqual(Object.keys(body).sort(), [
            'allowed_clients',
            'blocked_hosts',
            'disallowed_clients',
        ]);
        assert.deepEqual(body, {
            allowed_clients: ['allowed.lan'],
            disallowed_clients: ['192.168.1.50'],
            blocked_hosts: ['blocked.example'],
        });
        assert.ok(!('disallowed_services' in body));
    } finally {
        fetchMock.restore();
    }
});

test('1: getAccessList reads the three AdGuard lists', async () => {
    const fetchMock = installFetch({
        allowed_clients: ['allowed.lan'],
        disallowed_clients: ['192.168.1.50'],
        blocked_hosts: ['blocked.example'],
    });
    try {
        const list = await getAccessList();
        assert.deepEqual(list, {
            allowed_clients: ['allowed.lan'],
            disallowed_clients: ['192.168.1.50'],
            blocked_hosts: ['blocked.example'],
        });
        assert.equal(fetchMock.calls[0].url, 'http://adguard.local:3000/control/access/list');
    } finally {
        fetchMock.restore();
    }
});

test('1: an incomplete access list throws instead of being written back', async () => {
    const payloads = [
        // blocked_hosts missing (the old, wrong shape)
        {
            allowed_clients: [],
            disallowed_clients: [],
            disallowed_services: [],
        },
        {
            allowed_clients: [],
            disallowed_clients: [],
            blocked_hosts: 'not-a-list',
        },
        {
            allowed_clients: [],
            disallowed_clients: [42],
            blocked_hosts: [],
        },
    ];

    for (const payload of payloads) {
        const fetchMock = installFetch(payload);
        try {
            await assert.rejects(() => getAccessList());
        } finally {
            fetchMock.restore();
        }
    }
});

test('1: a failing request throws', async () => {
    const fetchMock = installFetch({ error: 'denied' }, 403);
    try {
        await assert.rejects(() => getAccessList(), /AdGuard API error/);
    } finally {
        fetchMock.restore();
    }
});
