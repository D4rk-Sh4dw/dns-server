import test from 'node:test';
import assert from 'node:assert/strict';

import {
    buildArpObservations,
    buildLeaseObservations,
} from '../lib/device-observations.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');

test('14: a lease source that did not answer contributes nothing', () => {
    // Exactly what refreshLeases hands over after a failed source.
    assert.deepEqual(
        buildLeaseObservations({ adguard: null, technitium: null, opnsense: null }, T0),
        []
    );
});

test('14: only the refreshed sources become observations', () => {
    const observations = buildLeaseObservations(
        {
            adguard: null,
            technitium: [
                { mac: 'aa:bb:cc:dd:ee:ff', ip: '192.168.1.50', hostname: 'tv' },
            ],
            opnsense: [],
        },
        T0
    );

    assert.deepEqual(observations, [
        {
            key: 'mac:aabbccddeeff',
            ip: '192.168.1.50',
            name: 'tv',
            vendor: '',
            source: 'technitium',
            seenAt: T0,
        },
    ]);
});

test('14: a lease without a MAC stays an address-only observation', () => {
    const [observation] = buildLeaseObservations(
        {
            adguard: [{ mac: '', ip: '192.168.1.51', hostname: 'printer' }],
            technitium: null,
            opnsense: null,
        },
        T0
    );

    assert.equal(observation.key, 'ip:192.168.1.51');
    assert.equal(observation.source, 'adguard');
});

test('the ARP table becomes ARP observations with the vendor', () => {
    const observations = buildArpObservations(
        [
            {
                mac: 'aa-bb-cc-dd-ee-ff',
                ip: 'fd00::50',
                intf: 'lan',
                intf_description: 'LAN',
                expired: false,
                permanent: false,
                manufacturer: 'Acme',
                hostname: 'tv',
            },
        ],
        T0
    );

    assert.deepEqual(observations, [
        {
            key: 'mac:aabbccddeeff',
            ip: 'fd00::50',
            name: 'tv',
            vendor: 'Acme',
            source: 'arp',
            seenAt: T0,
        },
    ]);
});
