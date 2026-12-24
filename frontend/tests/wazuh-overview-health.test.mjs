import test from 'node:test';
import assert from 'node:assert/strict';

import { buildOverviewStatusInput, evaluateOverviewStatus } from '../lib/overview-status.ts';

function base() {
    return {
        adguard: { status: 200, data: { status: { protection_enabled: true } } },
        technitium: { status: 200, data: { status: {} } },
        security: { status: 200, data: { counts: { openHigh: 0, openMedium: 0 } } },
        devices: { status: 200, data: { devices: [] } },
        wazuhConfig: {
            status: 200,
            data: { apiUrl: 'https://localhost:1', hasApiPassword: true, agentAddress: 'localhost' },
        },
        wazuhOverview: {
            status: 200,
            data: { manager: { ok: true }, indexer: { ok: true, configured: false }, agents: [] },
        },
    };
}

test('a health problem shows as a problem on the overview status card', () => {
    const results = base();
    results.wazuhHealth = { status: 200, data: { problems: ['disk'] } };
    const input = buildOverviewStatusInput(results);
    assert.equal(input.wazuhHealthProblem, true);
    const status = evaluateOverviewStatus(input);
    assert.ok(status.issues.some(issue => issue.id === 'wazuhHealth' && issue.kind === 'problem'));
});

test('healthy Wazuh and an unchecked health stay ok / unknown', () => {
    const healthy = base();
    healthy.wazuhHealth = { status: 200, data: { problems: [] } };
    assert.equal(buildOverviewStatusInput(healthy).wazuhHealthProblem, false);

    const unchecked = base();
    unchecked.wazuhHealth = { status: null, data: null };
    const input = buildOverviewStatusInput(unchecked);
    assert.equal(input.wazuhHealthProblem, null);
    assert.ok(
        evaluateOverviewStatus(input).checks.some(
            check => check.id === 'wazuhHealth' && check.state === 'unknown'
        )
    );
});
