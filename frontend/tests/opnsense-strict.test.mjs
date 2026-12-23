import test from 'node:test';
import assert from 'node:assert/strict';

import { getDHCPLeases } from '../lib/opnsense.ts';

const CONFIG = {
    url: 'http://opnsense.local',
    key: 'key',
    secret: 'secret',
    backend: 'kea',
};

function jsonResponse(data) {
    return {
        ok: true,
        status: 200,
        json: async () => data,
        text: async () => JSON.stringify(data),
    };
}

function installFetch(handler) {
    const original = globalThis.fetch;
    const calls = [];
    globalThis.fetch = async (url, init) => {
        calls.push(String(url));
        return handler(String(url), init);
    };
    return {
        calls,
        restore: () => {
            globalThis.fetch = original;
        },
    };
}

test('strict mode requests and returns only dynamic leases', async () => {
    const fake = installFetch(url => {
        if (url.endsWith('/api/kea/leases4/search')) {
            return jsonResponse({
                rows: [
                    {
                        address: '192.168.1.10',
                        hwaddr: 'AA:BB:CC:DD:EE:01',
                        hostname: 'laptop',
                        state: 'active',
                        cltt: 'now',
                        expire: 'later',
                    },
                ],
            });
        }
        return jsonResponse({
            rows: [{ ip_address: '192.168.1.20', hwaddr: 'AA:BB:CC:DD:EE:02', hostname: 'nas' }],
        });
    });

    try {
        const leases = await getDHCPLeases(CONFIG, { strict: true });

        assert.deepEqual(fake.calls, ['http://opnsense.local/api/kea/leases4/search']);
        assert.equal(leases.length, 1);
        assert.equal(leases[0].type, 'dynamic');
        assert.equal(leases[0].address, '192.168.1.10');
        assert.equal(leases[0].hostname, 'laptop');
    } finally {
        fake.restore();
    }
});

test('non-strict mode still requests dynamic, static and legacy leases', async () => {
    const fake = installFetch(url => {
        if (url.endsWith('/api/kea/leases4/search')) {
            return jsonResponse({
                rows: [{ address: '192.168.1.10', hwaddr: 'AA:BB:CC:DD:EE:01', hostname: 'laptop' }],
            });
        }
        if (url.endsWith('/api/kea/dhcpv4/search_reservation')) {
            return jsonResponse({
                rows: [
                    {
                        ip_address: '192.168.1.20',
                        hw_address: '',
                        client_id: '01:AA:BB:CC:DD:EE:02',
                        hostname: 'nas',
                        description: 'reserved',
                    },
                ],
            });
        }
        return jsonResponse({
            rows: [
                {
                    ipaddr: '192.168.1.30',
                    mac: 'AA:BB:CC:DD:EE:03',
                    hostname: 'printer',
                    descr: 'legacy',
                },
            ],
        });
    });

    try {
        const leases = await getDHCPLeases(CONFIG);

        assert.equal(fake.calls.length, 3);
        assert.equal(leases.length, 3);
        assert.ok(leases.some(lease => lease.mac === 'AA:BB:CC:DD:EE:02'));
        assert.deepEqual(
            leases.map(lease => lease.type).sort(),
            ['dynamic', 'static', 'static']
        );
    } finally {
        fake.restore();
    }
});
