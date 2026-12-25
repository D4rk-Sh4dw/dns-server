import test from 'node:test';
import assert from 'node:assert/strict';

import {
    MITRE_TECHNIQUES,
    WAZUH_ERROR_CODES,
    WAZUH_LIGHTS,
    explainTechnique,
    findingExplanationKeys,
    isOldAgentVersion,
    isVulnerabilityFinding,
    noiseKindKey,
    parentTechnique,
    todoHowKey,
    todoTitleKey,
    wazuhAgentSentence,
    wazuhErrorKey,
    wazuhLight,
} from '../lib/wazuh-explain.ts';
import { WAZUH_NOISE_KINDS, WAZUH_TODO_KINDS } from '../lib/wazuh-types.ts';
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

test('the new technique ids have their own text, never a generic one', () => {
    for (const technique of [
        'T1686',
        'T1565',
        'T1036',
        'T1485',
        'T1040',
        'T1222',
        'T1014',
    ]) {
        const explanation = explainTechnique(technique, 'high');
        assert.equal(explanation.known, true, technique);
        assert.equal(explanation.technique, technique);
        assert.equal(explanation.title, `wazuh.technique.${technique}.title`);
        assert.equal(explanation.action, `wazuh.technique.${technique}.action`);
        assert.ok(MITRE_TECHNIQUES.includes(technique), technique);
    }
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
    for (const level of ['critical', 'high', 'medium', 'low', 'info', 'informational']) {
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
        'wazuh.sentence.old_agent',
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


test('an old 4.x agent gets its own sentence, the light stays grey', () => {
    const sentence = wazuhAgentSentence({
        status: 'active',
        lastSeen: NOW,
        now: NOW,
        hasIndexerData: false,
        indexerConfigured: true,
        version: 'v4.9.2',
        criticalFindings: 0,
        highFindings: 0,
        criticalVulnerabilities: 0,
        highVulnerabilities: 0,
    });
    assert.equal(sentence.key, 'wazuh.sentence.old_agent');
    assert.equal(
        translations.de['wazuh.sentence.old_agent'],
        'Meldungen kommen an, aber kein Inventar: Der Agent ist noch Version 4.'
    );
    assert.ok(translations.en['wazuh.sentence.old_agent'].length > 0);

    // A 5.x agent still gets the generic missing-data sentence.
    assert.equal(
        wazuhAgentSentence({
            status: 'active',
            lastSeen: NOW,
            now: NOW,
            hasIndexerData: false,
            indexerConfigured: true,
            version: '5.0.0',
            criticalFindings: 0,
            highFindings: 0,
            criticalVulnerabilities: 0,
            highVulnerabilities: 0,
        }).key,
        'wazuh.sentence.no_data'
    );

    // Without a configured indexer the old-agent hint would be wrong.
    assert.equal(
        wazuhAgentSentence({
            status: 'active',
            lastSeen: NOW,
            now: NOW,
            hasIndexerData: false,
            indexerConfigured: false,
            version: 'v4.9.2',
            criticalFindings: 0,
            highFindings: 0,
            criticalVulnerabilities: 0,
            highVulnerabilities: 0,
        }).key,
        'wazuh.sentence.no_indexer_data'
    );

    assert.equal(isOldAgentVersion('v4.9.2'), true);
    assert.equal(isOldAgentVersion('4.9.2'), true);
    assert.equal(isOldAgentVersion('5.0.0'), false);
    assert.equal(isOldAgentVersion(undefined), false);

    assert.equal(
        wazuhLight({
            status: 'active',
            lastSeen: NOW,
            now: NOW,
            hasIndexerData: false,
            indexerConfigured: true,
            version: 'v4.9.2',
            criticalFindings: 0,
            highFindings: 0,
            criticalVulnerabilities: 0,
            highVulnerabilities: 0,
        }),
        'grey'
    );
});

test('every to-do kind and noise kind has its plain texts in both languages', () => {
    assert.deepEqual([...WAZUH_TODO_KINDS].sort(), [
        'agent_offline',
        'check_finding',
        'config_checks',
        'silent_monitoring',
        'update_agent',
        'update_kernel',
        'update_packages',
    ]);

    for (const kind of WAZUH_TODO_KINDS) {
        const title = todoTitleKey(kind);
        assert.equal(typeof translations.en[title], 'string', `en ${title}`);
        assert.equal(typeof translations.de[title], 'string', `de ${title}`);
        assert.notEqual(translations.en[title], translations.de[title], title);

        const how = todoHowKey(kind);
        if (how) {
            assert.equal(typeof translations.en[how], 'string', `en ${how}`);
            assert.equal(typeof translations.de[how], 'string', `de ${how}`);
        }
    }
    // Only the kinds with a "how" line have one.
    assert.equal(todoHowKey('update_kernel'), 'wazuh.todo.update_kernel_how');
    assert.equal(todoHowKey('config_checks'), 'wazuh.todo.config_checks_how');
    assert.equal(todoHowKey('update_agent'), 'wazuh.todo.update_agent_how');
    assert.equal(todoHowKey('silent_monitoring'), 'wazuh.todo.silent_monitoring_how');
    assert.equal(todoHowKey('update_packages'), null);
    assert.equal(todoHowKey('agent_offline'), null);
    assert.equal(todoHowKey('check_finding'), null);

    for (const kind of WAZUH_NOISE_KINDS) {
        const key = noiseKindKey(kind);
        assert.equal(typeof translations.en[key], 'string', `en ${key}`);
        assert.equal(typeof translations.de[key], 'string', `de ${key}`);
        assert.notEqual(translations.en[key], translations.de[key], key);
    }

    for (const key of [
        'wazuh.todos.title',
        'wazuh.todos.empty_ok',
        'wazuh.todos.empty_missing',
        'wazuh.todo.agent_offline_one',
        'wazuh.todo.at_least',
        'wazuh.groups.title',
        'wazuh.groups.is_normal',
        'wazuh.groups.truncated',
        'wazuh.mute.title',
        'wazuh.mute.critical_note',
        'wazuh.mute.scope_folder',
        'wazuh.mute.scope_below',
        'wazuh.noise.intro',
        'wazuh.noise.file_tip',
        'wazuh.mutes.title',
        'wazuh.mutes.show_again',
    ]) {
        assert.equal(typeof translations.en[key], 'string', `en ${key}`);
        assert.equal(typeof translations.de[key], 'string', `de ${key}`);
    }
});

test('a deleted file is explained as deleted before the log-removal text', () => {
    const keys = findingExplanationKeys(['T1070', 'T1485'], 'medium');
    assert.equal(keys[0].technique, 'T1485');
    assert.equal(keys[1].technique, 'T1070');
});

test('a vulnerability finding gets its own explanation, not the attack text', () => {
    const source = { integration: 'wazuh-vd', title: 'High severity vulnerability detected - CVE-2013-7445' };
    assert.equal(isVulnerabilityFinding(source), true);
    assert.equal(isVulnerabilityFinding({ integration: '  Wazuh-VD ', title: 'VULNERABILITY DETECTED - CVE-1' }), true);
    assert.equal(isVulnerabilityFinding({ integration: 'wazuh-vd', title: 'Vulnerability solved - CVE-2013-7445' }), false);
    assert.equal(isVulnerabilityFinding({ integration: 'auditd', title: 'High severity vulnerability detected - CVE-2013-7445' }), false);
    assert.equal(isVulnerabilityFinding({}), false);
    assert.equal(isVulnerabilityFinding({ integration: null, title: null }), false);

    assert.deepEqual(findingExplanationKeys(['T1068', 'T1190'], 'high', source), [
        {
            title: 'wazuh.vulnerability_finding.title',
            action: 'wazuh.vulnerability_finding.action',
            technique: null,
            known: false,
        },
    ]);
    // Regardless of techniques and level.
    assert.equal(findingExplanationKeys([], 'critical', source).length, 1);

    for (const key of ['wazuh.vulnerability_finding.title', 'wazuh.vulnerability_finding.action']) {
        assert.equal(typeof translations.en[key], 'string', `en ${key}`);
        assert.equal(typeof translations.de[key], 'string', `de ${key}`);
        assert.notEqual(translations.en[key], translations.de[key], key);
    }
    assert.equal(
        translations.en['wazuh.vulnerability_finding.title'],
        'An installed package has a known vulnerability. This is not a sign of an attack.'
    );
    assert.equal(
        translations.de['wazuh.vulnerability_finding.title'],
        'Ein installiertes Paket hat eine bekannte Schwachstelle. Das ist kein Hinweis auf einen Angriff.'
    );
});

test('same techniques without a vulnerability source keep the old behaviour', () => {
    const expected = findingExplanationKeys(['T1068', 'T1190'], 'high');
    assert.equal(expected.length, 2);
    assert.equal(expected[1].title, 'wazuh.technique.T1190.title');

    assert.deepEqual(
        findingExplanationKeys(['T1068', 'T1190'], 'high', { integration: 'auditd', title: 'High severity vulnerability detected - CVE-2013-7445' }),
        expected
    );
    assert.deepEqual(
        findingExplanationKeys(['T1068', 'T1190'], 'high', { integration: 'wazuh-vd', title: 'Vulnerability solved - CVE-2013-7445' }),
        expected
    );
});
