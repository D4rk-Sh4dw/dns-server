import test from 'node:test';
import assert from 'node:assert/strict';

import {
    addAliasAddress,
    fetchArpTable,
    listAliasAddresses,
    removeAliasAddress,
} from '../lib/opnsense.ts';

const CONFIG = {
    url: 'https://opnsense.local',
    key: 'key',
    secret: 'secret',
    backend: 'kea',
};

function installFetch(payload) {
    const original = globalThis.fetch;
    const calls = [];
    globalThis.fetch = async (url, init) => {
        calls.push({ url: String(url), init });
        const body = JSON.stringify(payload);
        return {
            ok: true,
            status: 200,
            statusText: 'OK',
            headers: {
                get: name => (name.toLowerCase() === 'content-type' ? 'application/json' : null),
            },
            json: async () => payload,
            text: async () => body,
        };
    };
    return {
        calls,
        restore: () => {
            globalThis.fetch = original;
        },
    };
}

test('15: addAliasAddress requires status done', async () => {
    for (const [payload, succeeds] of [
        [{ status: 'done' }, true],
        [{ status: 'failed' }, false],
        [{}, false],
        ['done', false],
    ]) {
        const fetchMock = installFetch(payload);
        try {
            const call = addAliasAddress(CONFIG, 'DASHBOARD_BLOCKED', '192.168.1.50');
            if (succeeds) {
                await call;
                assert.equal(
                    fetchMock.calls[0].url,
                    'https://opnsense.local/api/firewall/alias_util/add/DASHBOARD_BLOCKED'
                );
                assert.deepEqual(JSON.parse(fetchMock.calls[0].init.body), {
                    address: '192.168.1.50',
                });
            } else {
                await assert.rejects(() => call);
            }
        } finally {
            fetchMock.restore();
        }
    }
});

test('15: removeAliasAddress requires status done', async () => {
    for (const [payload, succeeds] of [
        [{ status: 'done' }, true],
        [{ status: 'failed' }, false],
        [{}, false],
    ]) {
        const fetchMock = installFetch(payload);
        try {
            const call = removeAliasAddress(CONFIG, 'DASHBOARD_BLOCKED', '192.168.1.50');
            if (succeeds) {
                await call;
                assert.equal(
                    fetchMock.calls[0].url,
                    'https://opnsense.local/api/firewall/alias_util/delete/DASHBOARD_BLOCKED'
                );
                assert.deepEqual(JSON.parse(fetchMock.calls[0].init.body), {
                    address: '192.168.1.50',
                });
            } else {
                await assert.rejects(() => call);
            }
        } finally {
            fetchMock.restore();
        }
    }
});

test('15: listAliasAddresses rejects a paged answer', async () => {
    const paged = installFetch({
        rows: [{ ip: '192.168.1.50' }],
        total: 2,
    });
    try {
        await assert.rejects(() => listAliasAddresses(CONFIG, 'DASHBOARD_BLOCKED'));
    } finally {
        paged.restore();
    }

    const complete = installFetch({
        rows: [{ ip: '192.168.1.50' }, { ip: 'fd00::50' }],
        total: 2,
    });
    try {
        assert.deepEqual(await listAliasAddresses(CONFIG, 'DASHBOARD_BLOCKED'), [
            '192.168.1.50',
            'fd00::50',
        ]);
    } finally {
        complete.restore();
    }

    const withoutTotal = installFetch({ rows: [{ ip: '192.168.1.50' }] });
    try {
        assert.deepEqual(await listAliasAddresses(CONFIG, 'DASHBOARD_BLOCKED'), [
            '192.168.1.50',
        ]);
    } finally {
        withoutTotal.restore();
    }
});

test('the ARP table parser skips expired, permanent and incomplete rows', async () => {
    const fetchMock = installFetch([
        {
            mac: 'aa:bb:cc:dd:ee:ff',
            ip: '192.168.1.50',
            intf: 'lan',
            intf_description: 'LAN',
            expired: false,
            permanent: false,
            manufacturer: 'Acme',
            hostname: 'tv',
        },
        { mac: 'aa:bb:cc:dd:ee:01', ip: '192.168.1.51', expired: true },
        { mac: 'aa:bb:cc:dd:ee:02', ip: '192.168.1.52', permanent: true },
        { mac: '', ip: '192.168.1.53' },
        { mac: 'aa:bb:cc:dd:ee:04', ip: 'not-an-ip' },
        'garbage',
    ]);
    try {
        const entries = await fetchArpTable(CONFIG);
        assert.deepEqual(entries, [
            {
                mac: 'aa:bb:cc:dd:ee:ff',
                ip: '192.168.1.50',
                intf: 'lan',
                intf_description: 'LAN',
                expired: false,
                permanent: false,
                manufacturer: 'Acme',
                hostname: 'tv',
            },
        ]);
        assert.equal(
            fetchMock.calls[0].url,
            'https://opnsense.local/api/diagnostics/interface/get_arp'
        );
    } finally {
        fetchMock.restore();
    }
});

test('a non-array ARP answer is an error', async () => {
    const fetchMock = installFetch({ rows: [] });
    try {
        await assert.rejects(() => fetchArpTable(CONFIG));
    } finally {
        fetchMock.restore();
    }
});
