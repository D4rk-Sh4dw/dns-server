import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

import { INCIDENT_TYPES } from '../lib/security-types.ts';
import { applyFindings, restoreSecurityState } from '../lib/security-store.ts';
import { restoreDetectorState } from '../lib/security-rules.ts';
import { renderMessage } from '../lib/notification-messages.ts';
import { translations } from '../lib/translations.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');
const NEW_TYPES = ['wazuhFinding', 'wazuhOffline'];

function finding(type) {
    return {
        type,
        severity: 'medium',
        deviceKey: 'ip:192.168.1.20',
        deviceName: 'Laptop',
        ip: '192.168.1.20',
        subject: 'subject',
        details: { agent: 'Laptop', agentId: '1' },
        timeMs: T0,
        count: 1,
    };
}

test('both Wazuh incident types are modelled and survive a restore', () => {
    for (const type of NEW_TYPES) {
        assert.ok(INCIDENT_TYPES.includes(type), type);

        const state = applyFindings({
            state: {
                version: 1,
                incidents: [],
                mutes: [],
                newDomains: [],
                detector: restoreDetectorState(null),
                status: {
                    lastRunAt: null,
                    lastSuccessAt: null,
                    lastError: null,
                    cursorMs: null,
                    truncated: false,
                    opnsenseIds: 'unconfigured',
                    opnsenseFirewall: 'unconfigured',
                    firewallDigest: null,
                    idsCursorMs: null,
                },
            },
            findings: [finding(type)],
            newDomains: [],
            retentionDays: 30,
            now: T0,
            createId: () => `id-${type}`,
        });
        const restored = restoreSecurityState(
            JSON.parse(JSON.stringify(state)),
            restoreDetectorState
        );
        assert.equal(restored.incidents[0].type, type);
    }
});

test('German and English texts exist and never claim a proven attack', () => {
    const expected = {
        de: {
            wazuhFinding: 'Wazuh: wichtiger Fund',
            wazuhOffline: 'Wazuh: Gerät meldet sich nicht mehr',
        },
        en: {
            wazuhFinding: 'Wazuh: important finding',
            wazuhOffline: 'Wazuh: agent silent',
        },
    };

    for (const lang of ['de', 'en']) {
        const dictionary = translations[lang];
        for (const type of NEW_TYPES) {
            assert.equal(
                dictionary[`security.incident_type.${type}`],
                expected[lang][type],
                `${lang} ${type}`
            );
            assert.equal(
                typeof dictionary[`security.incident_type.${type}_hint`],
                'string',
                `${lang} ${type}_hint`
            );
        }
        const hints = NEW_TYPES.map(type => dictionary[`security.incident_type.${type}_hint`]);
        for (const hint of hints) {
            assert.ok(!/beweis|proven|nachgewiesen/i.test(hint), hint);
        }
        assert.match(dictionary['security.incident_type.wazuhFinding_hint'], /nicht bewiesen|not proof/i);
    }

    // The wording names the Wazuh titles, not the generic fallback.
    for (const type of NEW_TYPES) {
        const de = renderMessage(
            {
                kind: 'securityIncident',
                incidents: [
                    {
                        type,
                        severity: 'medium',
                        deviceName: 'Laptop',
                        ip: '192.168.1.20',
                        subject: 'subject',
                        count: 1,
                    },
                ],
            },
            'de'
        );
        assert.equal(de.title, expected.de[type]);
    }
});

test('the mutes route validates, audits and maps both failures', async () => {
    const source = await fs.readFile(
        path.resolve(import.meta.dirname, '..', 'app', 'api', 'wazuh', 'mutes', 'route.ts'),
        'utf-8'
    );

    assert.ok(source.includes("audited('wazuh.mute'"));
    assert.ok(source.includes("audited('wazuh.unmute'"));
    assert.ok(source.includes("parseWazuhMuteInput(body)"));
    assert.ok(source.includes("'critical_not_mutable'"));
    // A leftover bucket stands for the whole rule and is never mutable.
    assert.ok(source.includes("'not_mutable'"));
    assert.ok(source.includes('group.mutable'));
    assert.ok(source.includes("'unknown_group'"));
    assert.ok(source.includes("'unknown_mute'"));
    assert.ok(source.includes('status: 409'));
    assert.ok(source.includes('status: 404'));
    // The title comes from the group, never from the request body.
    assert.ok(source.includes('group.title'));
    assert.ok(!/body\.title|input\.title|data\.title/.test(source));
    // The route must never write to Wazuh.
    assert.ok(!source.includes('putWazuhAgentConf'));
});
