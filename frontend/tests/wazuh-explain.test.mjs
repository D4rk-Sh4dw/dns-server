import test from 'node:test';
import assert from 'node:assert/strict';

import {
    MITRE_TECHNIQUES,
    WAZUH_ERROR_CODES,
    WAZUH_LIGHTS,
    explainTechnique,
    findingExplanationKeys,
    parentTechnique,
    wazuhAgentSentence,
    wazuhErrorKey,
    wazuhLight,
} from '../lib/wazuh-explain.ts';
import { translations } from '../lib/translations.ts';

const NOW = Date.parse('2026-01-10T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;

function light(overrides = {}) {
    return wazuhLight({
        status: 'active',
        lastSeen: NOW,
        now: NOW,
        hasIndexerData: true,
        criticalFindings: 0,
        highFindings: 0,
        criticalVulnerabilities: 0,
        highVulnerabilities: 0,
        ...overrides,
    });
}

test('red for a critical finding or a critical vulnerability', () => {
    assert.equal(light({ criticalFindings: 1 }), 'red');
    assert.equal(light({ criticalVulnerabilities: 2 }), 'red');
    // Red wins even when the agent is offline.
    assert.equal(
        light({ status: 'disconnected', lastSeen: NOW - 3 * DAY, criticalFindings: 1 }),
        'red'
    );
});

test('yellow for high findings, high vulnerabilities or a long outage', () => {
    assert.equal(light({ highFindings: 1 }), 'yellow');
    assert.equal(light({ highVulnerabilities: 1 }), 'yellow');
    assert.equal(light({ status: 'disconnected', lastSeen: NOW - 2 * DAY }), 'yellow');
    assert.equal(light({ status: 'disconnected', lastSeen: NOW - 1000 }), 'yellow');
});

test('green only for an active agent with data and no problem', () => {
    assert.equal(light(), 'green');
});

test('known critical evidence stays red even when other data is missing', () => {
    assert.equal(light({ hasIndexerData: false, criticalFindings: 1 }), 'red');
    assert.equal(light({ hasIndexerData: false, highFindings: 1 }), 'yellow');
    assert.equal(
        light({ hasIndexerData: false, status: 'disconnected', lastSeen: NOW - 3 * DAY }),
        'yellow'
    );
});

test('missing data is never green', () => {
    assert.equal(light({ hasIndexerData: false }), 'grey');
    assert.equal(light({ status: 'never_connected', lastSeen: null }), 'grey');
    assert.equal(light({ status: 'pending', lastSeen: null }), 'grey');
    // An active agent without indexer data stays grey, not green.
    assert.equal(light({ status: 'active', hasIndexerData: false }), 'grey');
});

test('the device sentence matches the light', () => {
    assert.deepEqual(
        wazuhAgentSentence({
            status: 'active',
            lastSeen: NOW,
            now: NOW,
            hasIndexerData: true,
            criticalFindings: 3,
            highFindings: 0,
            criticalVulnerabilities: 0,
            highVulnerabilities: 0,
        }),
        { key: 'wazuh.sentence.critical_findings', count: 3 }
    );

    assert.equal(
        wazuhAgentSentence({
            status: 'active',
            lastSeen: NOW,
            now: NOW,
            hasIndexerData: true,
            criticalFindings: 0,
            highFindings: 0,
            criticalVulnerabilities: 0,
            highVulnerabilities: 2,
        }).key,
        'wazuh.sentence.high_vulnerabilities'
    );

    assert.equal(
        wazuhAgentSentence({
            status: 'active',
            lastSeen: NOW,
            now: NOW,
            hasIndexerData: false,
            criticalFindings: 0,
            highFindings: 0,
            criticalVulnerabilities: 0,
            highVulnerabilities: 0,
        }).key,
        'wazuh.sentence.no_indexer_data'
    );

    assert.equal(
        wazuhAgentSentence({
            status: 'never_connected',
            lastSeen: null,
            now: NOW,
            hasIndexerData: true,
            criticalFindings: 0,
            highFindings: 0,
            criticalVulnerabilities: 0,
            highVulnerabilities: 0,
        }).key,
        'wazuh.sentence.never_connected'
    );

    assert.equal(
        wazuhAgentSentence({
            status: 'active',
            lastSeen: NOW,
            now: NOW,
            hasIndexerData: true,
            criticalFindings: 0,
            highFindings: 0,
            criticalVulnerabilities: 0,
            highVulnerabilities: 0,
        }).key,
        'wazuh.sentence.green'
    );
});

test('a configured indexer without data uses the missing-data sentence', () => {
    const sentence = wazuhAgentSentence({
        status: 'active',
        lastSeen: NOW,
        now: NOW,
        hasIndexerData: false,
        indexerConfigured: true,
        criticalFindings: 0,
        highFindings: 0,
        criticalVulnerabilities: 0,
        highVulnerabilities: 0,
    });
    assert.equal(sentence.key, 'wazuh.sentence.no_data');
    assert.equal(
        translations.de['wazuh.sentence.no_data'],
        'Wazuh hat für dieses Gerät noch keine Daten geliefert.'
    );

    assert.equal(
        wazuhAgentSentence({
            status: 'active',
            lastSeen: NOW,
            now: NOW,
            hasIndexerData: false,
            indexerConfigured: false,
            criticalFindings: 0,
            highFindings: 0,
            criticalVulnerabilities: 0,
            highVulnerabilities: 0,
        }).key,
        'wazuh.sentence.no_indexer_data'
    );
});

test('a subtechnique uses its parent, an unknown one a generic text', () => {
    const sub = explainTechnique('T1110.001', 'high');
    assert.equal(sub.technique, 'T1110');
    assert.equal(sub.known, true);
    assert.equal(sub.title, 'wazuh.technique.T1110.title');

    assert.equal(parentTechnique('T1543.003'), 'T1543');
    assert.equal(parentTechnique('nope'), null);

    const unknown = explainTechnique('T9999', 'critical');
    assert.equal(unknown.known, false);
    assert.equal(unknown.title, 'wazuh.generic.critical.title');
    assert.equal(unknown.action, 'wazuh.generic.critical.action');

    const missing = explainTechnique(null, 'medium');
    assert.equal(missing.title, 'wazuh.generic.medium.title');
});

test('each finding gets at least one explanation', () => {
    assert.equal(findingExplanationKeys([], 'high').length, 1);
    const two = findingExplanationKeys(['T1110', 'T1110.001', 'T1486'], 'high');
    // T1110 and T1110.001 share the same text, T1486 is different.
    assert.equal(two.length, 2);
});

test('every error code has both translations', () => {
    for (const code of WAZUH_ERROR_CODES) {
        assert.equal(typeof translations.en[`wazuh.error.${code}`], 'string', code);
        assert.equal(typeof translations.de[`wazuh.error.${code}`], 'string', code);
        assert.equal(wazuhErrorKey(code), `wazuh.error.${code}`);
    }
});

test('every technique has a title and an action in both languages', () => {
    for (const technique of MITRE_TECHNIQUES) {
        for (const part of ['title', 'action']) {
            const key = `wazuh.technique.${technique}.${part}`;
            assert.equal(typeof translations.en[key], 'string', `en ${key}`);
            assert.equal(typeof translations.de[key], 'string', `de ${key}`);
        }
    }
    // English and German texts differ: nothing was left as a copy of the key.
    for (const technique of MITRE_TECHNIQUES) {
        const key = `wazuh.technique.${technique}.title`;
        assert.notEqual(translations.en[key], translations.de[key], key);
    }
});

test('every light, level and generic text has both translations', () => {
    for (const lightValue of WAZUH_LIGHTS) {
        assert.equal(typeof translations.en[`wazuh.light.${lightValue}`], 'string');
        assert.equal(typeof translations.de[`wazuh.light.${lightValue}`], 'string');
    }
    for (const level of ['critical', 'high', 'medium', 'low', 'info']) {
        for (const part of ['title', 'action']) {
            const key = `wazuh.generic.${level}.${part}`;
            assert.equal(typeof translations.en[key], 'string', key);
            assert.equal(typeof translations.de[key], 'string', key);
        }
        assert.equal(typeof translations.en[`wazuh.level.${level}`], 'string');
        assert.equal(typeof translations.de[`wazuh.level.${level}`], 'string');
    }
    for (const key of [
        'wazuh.sentence.never_connected',
        'wazuh.sentence.no_indexer_data',
        'wazuh.sentence.no_data',
        'wazuh.sentence.critical_findings',
        'wazuh.sentence.critical_vulnerabilities',
        'wazuh.sentence.high_findings',
        'wazuh.sentence.high_vulnerabilities',
        'wazuh.sentence.disconnected',
        'wazuh.sentence.not_active',
        'wazuh.sentence.green',
    ]) {
        assert.equal(typeof translations.en[key], 'string', key);
        assert.equal(typeof translations.de[key], 'string', key);
    }
});
