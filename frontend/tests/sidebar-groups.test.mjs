import test from 'node:test';
import assert from 'node:assert/strict';

import { SIDEBAR_NAV_GROUPS, SIDEBAR_ROUTES, isNavActive, isNavActiveExclusive } from '../lib/sidebar-nav.ts';

const EXPECTED_ROUTES = [
    '/',
    '/security', '/devices', '/wazuh', '/wazuh/search', '/patchmon', '/exposure', '/sensors',
    '/logs', '/stream', '/filtering', '/services', '/clients', '/forwarding', '/zones', '/cloudflare',
    '/dhcp', '/topology', '/cache', '/diagnose',
    '/advanced', '/settings',
];

test('sidebar groups contain every page route exactly once', () => {
    assert.deepEqual([...SIDEBAR_ROUTES].sort(), [...EXPECTED_ROUTES].sort());
    assert.equal(new Set(SIDEBAR_ROUTES).size, SIDEBAR_ROUTES.length);
    assert.equal(SIDEBAR_ROUTES.length, EXPECTED_ROUTES.length);
});

test('every sidebar item has a label key and a group has a label key', () => {
    for (const group of SIDEBAR_NAV_GROUPS) {
        assert.ok(group.labelKey, group.id);
        assert.ok(group.items.length > 0, group.id);
        for (const item of group.items) {
            assert.ok(item.href.startsWith('/'));
            assert.ok(item.labelKey.startsWith('nav.'), item.href);
        }
    }
});

test('only the longest matching entry is active', () => {
    assert.equal(isNavActiveExclusive('/wazuh/search', '/wazuh/search'), true);
    assert.equal(isNavActiveExclusive('/wazuh/search', '/wazuh'), false);
    assert.equal(isNavActiveExclusive('/wazuh/device/1', '/wazuh'), true);
    assert.equal(isNavActiveExclusive('/wazuh', '/wazuh'), true);
});

test('isNavActive matches sub-pages but not string prefixes', () => {
    assert.equal(isNavActive('/zones/example', '/zones'), true);
    assert.equal(isNavActive('/zones', '/zones'), true);
    assert.equal(isNavActive('/zonesfoo', '/zones'), false);
    assert.equal(isNavActive('/wazuh/device/1', '/wazuh'), true);
    assert.equal(isNavActive('/wazuh', '/'), false);
    assert.equal(isNavActive('/', '/'), true);
    assert.equal(isNavActive('/settings', '/'), false);
});
