import test from 'node:test';
import assert from 'node:assert/strict';

import { evaluateOverviewStatus, buildOverviewStatusInput, countNewDevices } from '../lib/overview-status.ts';

const ALL_OK = {
    adguardReachable: true,
    protectionEnabled: true,
    technitiumReachable: true,
    openHighIncidents: 0,
    openMediumIncidents: 0,
    newDevices: 0,
    wazuhConfigured: false,
    wazuhReachable: null,
    wazuhRedDevices: null,
};

const ok = (data = {}) => ({ status: 200, data });

function baseResults(overrides = {}) {
    return {
        adguard: ok({ status: { protection_enabled: true } }),
        technitium: ok({ summary: { version: 'test' } }),
        security: ok({ counts: { openHigh: 0, openMedium: 0 } }),
        devices: ok({ devices: [] }),
        wazuhConfig: ok({ apiUrl: '', hasApiPassword: false, agentAddress: '' }),
        ...overrides,
    };
}

test('all sources ok', () => {
    const result = evaluateOverviewStatus(ALL_OK);
    assert.equal(result.state, 'ok');
    assert.deepEqual(result.issues, []);
});

test('mapping: all sources ok', () => {
    const input = buildOverviewStatusInput(baseResults());
    assert.equal(input.adguardReachable, true);
    assert.equal(input.protectionEnabled, true);
    assert.equal(input.technitiumReachable, true);
    assert.equal(input.openHighIncidents, 0);
    assert.equal(input.openMediumIncidents, 0);
    assert.equal(evaluateOverviewStatus(input).state, 'ok');
});

test('a) AdGuard 500 is a problem, not unknown, and protection is not listed again', () => {
    const input = buildOverviewStatusInput(baseResults({ adguard: { status: 500, data: null } }));
    assert.equal(input.adguardReachable, false);
    const result = evaluateOverviewStatus(input);
    assert.equal(result.state, 'problems');
    assert.deepEqual(result.issues.map(i => i.id), ['adguard']);
    assert.equal(result.issues[0].kind, 'problem');
});

test('a) rejected fetch and 401/403 are unknown', () => {
    for (const status of [null, 401, 403]) {
        const input = buildOverviewStatusInput(baseResults({ adguard: { status, data: null } }));
        assert.equal(input.adguardReachable, null, `status ${status}`);
        assert.equal(evaluateOverviewStatus(input).state, 'unknown');
    }
    const tech = buildOverviewStatusInput(baseResults({ technitium: { status: 500, data: null } }));
    assert.equal(tech.technitiumReachable, false);
    assert.deepEqual(evaluateOverviewStatus(tech).issues.map(i => i.id), ['technitium']);
});

test('protection off is a problem only when AdGuard answered', () => {
    const result = evaluateOverviewStatus({ ...ALL_OK, protectionEnabled: false });
    assert.deepEqual(result.issues, [{ id: 'protection', kind: 'problem', href: '/filtering' }]);
});

test('open high incidents', () => {
    assert.equal(evaluateOverviewStatus({ ...ALL_OK, openHighIncidents: 3 }).issues[0].count, 3);
    assert.equal(evaluateOverviewStatus({ ...ALL_OK, openHighIncidents: null }).state, 'unknown');
});

test('new devices', () => {
    assert.equal(evaluateOverviewStatus({ ...ALL_OK, newDevices: 2 }).issues[0].id, 'devices');
    assert.equal(evaluateOverviewStatus({ ...ALL_OK, newDevices: null }).state, 'unknown');
});

test('b) Wazuh config failure shows Wazuh as unknown, not omitted', () => {
    const input = buildOverviewStatusInput(baseResults({ wazuhConfig: { status: 500, data: null } }));
    assert.equal(input.wazuhConfigured, true);
    assert.equal(input.wazuhReachable, null);
    assert.deepEqual(evaluateOverviewStatus(input).issues, [{ id: 'wazuh', kind: 'unknown', href: '/wazuh' }]);
});

test('b) Wazuh overview 200 with failing manager is a problem', () => {
    const input = buildOverviewStatusInput(baseResults({
        wazuhConfig: ok({ apiUrl: 'https://example.invalid', hasApiPassword: true, agentAddress: 'example.invalid' }),
        wazuhOverview: ok({ manager: { ok: false }, indexer: { ok: true, configured: false }, agents: [] }),
    }));
    assert.equal(input.wazuhReachable, false);
    assert.deepEqual(evaluateOverviewStatus(input).issues, [{ id: 'wazuh', kind: 'problem', href: '/wazuh' }]);
});

test('b) indexer only counts when configured', () => {
    const configured = buildOverviewStatusInput(baseResults({
        wazuhConfig: ok({ apiUrl: 'https://example.invalid', hasApiPassword: true, agentAddress: 'example.invalid', indexerUrl: 'https://example.invalid', indexerUser: 'u', hasIndexerPassword: true }),
        wazuhOverview: ok({ manager: { ok: true }, indexer: { ok: false, configured: true }, agents: [] }),
    }));
    assert.equal(configured.wazuhReachable, false);
    const notConfigured = buildOverviewStatusInput(baseResults({
        wazuhConfig: ok({ apiUrl: 'https://example.invalid', hasApiPassword: true, agentAddress: 'example.invalid' }),
        wazuhOverview: ok({ manager: { ok: true }, indexer: { ok: false, configured: false }, agents: [] }),
    }));
    assert.equal(notConfigured.wazuhReachable, true);
    assert.equal(evaluateOverviewStatus(notConfigured).state, 'ok');
});

test('c) red Wazuh devices are a problem', () => {
    const input = buildOverviewStatusInput(baseResults({
        wazuhConfig: ok({ apiUrl: 'https://example.invalid', hasApiPassword: true, agentAddress: 'example.invalid' }),
        wazuhOverview: ok({ manager: { ok: true }, indexer: { ok: true, configured: false }, agents: [{ light: 'red' }, { light: 'green' }, { light: 'red' }] }),
    }));
    assert.equal(input.wazuhRedDevices, 2);
    const result = evaluateOverviewStatus(input);
    assert.equal(result.state, 'problems');
    assert.deepEqual(result.issues, [{ id: 'wazuhDevices', kind: 'problem', href: '/wazuh', count: 2 }]);
});

test('d) open medium incidents from counts.openMedium are a notice, never all ok', () => {
    const input = buildOverviewStatusInput(baseResults({
        security: ok({ counts: { openHigh: 0, openMedium: 2 } }),
    }));
    assert.equal(input.openMediumIncidents, 2);
    const result = evaluateOverviewStatus(input);
    assert.equal(result.state, 'notice');
    assert.deepEqual(result.issues, [{ id: 'mediumIncidents', kind: 'notice', href: '/security', count: 2 }]);
    // Below problems: a high incident still wins the headline state.
    assert.equal(evaluateOverviewStatus({ ...input, openHighIncidents: 1 }).state, 'problems');
});

test('problems are listed before notices and unknowns', () => {
    const result = evaluateOverviewStatus({
        ...ALL_OK,
        technitiumReachable: null,
        protectionEnabled: false,
        openMediumIncidents: 1,
    });
    assert.deepEqual(result.issues.map(i => i.id), ['protection', 'mediumIncidents', 'technitium']);
});

test('countNewDevices counts only new non-baseline devices', () => {
    assert.equal(countNewDevices({ devices: [{ approval: 'new', baseline: false }, { approval: 'new', baseline: true }, { approval: 'approved' }] }), 1);
    assert.equal(countNewDevices(null), 0);
    assert.equal(countNewDevices({}), 0);
});
