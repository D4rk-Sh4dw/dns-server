import test from 'node:test';
import assert from 'node:assert/strict';

import { INCIDENT_TYPES } from '../lib/security-types.ts';
import { applyFindings, restoreSecurityState } from '../lib/security-store.ts';
import { restoreDetectorState } from '../lib/security-rules.ts';
import { renderMessage } from '../lib/notification-messages.ts';
import { translations } from '../lib/translations.ts';
import { isAllowedCombination } from '../lib/response-rules.ts';
import { acknowledgeOpsIncidents, planContainerLoops, planDiskIncidents } from '../lib/wazuh-ops-checks.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');
const NEW_TYPES = ['containerLoop', 'diskSpace'];

function finding(type) {
    return {
        type,
        severity: 'medium',
        deviceKey: 'ip:192.168.1.20',
        deviceName: 'Laptop',
        ip: '192.168.1.20',
        subject: 'subject',
        details: { agentId: '001' },
        timeMs: T0,
        count: 1,
    };
}

test('both new incident types are modelled, survive a restore and merge by subject', () => {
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
            findings: [finding(type), { ...finding(type), details: { agentId: '001', perHour: 25 } }],
            newDomains: [],
            retentionDays: 30,
            now: T0,
            createId: () => `id-${type}`,
        });
        assert.equal(state.incidents.length, 1, type);
        const restored = restoreSecurityState(JSON.parse(JSON.stringify(state)), restoreDetectorState);
        assert.equal(restored.incidents[0].type, type);
        assert.equal(restored.incidents[0].details.perHour, 25);
    }
});

test('German and English labels, hints and notification titles exist', () => {
    const expected = {
        de: { containerLoop: 'Container startet ständig neu', diskSpace: 'Speicherplatz fast voll' },
        en: { containerLoop: 'Container keeps restarting', diskSpace: 'Disk space nearly full' },
    };
    const notificationTitles = {
        de: 'Container startet ständig neu',
        en: 'A container keeps restarting',
    };
    for (const lang of ['de', 'en']) {
        for (const type of NEW_TYPES) {
            assert.equal(translations[lang][`security.incident_type.${type}`], expected[lang][type]);
            assert.equal(typeof translations[lang][`security.incident_type.${type}_hint`], 'string');
        }
        const de = renderMessage(
            {
                kind: 'securityIncident',
                incidents: [{ type: 'containerLoop', severity: 'medium', deviceName: 'Laptop', ip: '192.168.1.20', subject: '001', count: 1 }],
            },
            lang
        );
        assert.equal(de.title, notificationTitles[lang]);
    }
    // The container hint never claims the dashboard restarts anything.
    assert.match(translations.de['security.incident_type.containerLoop_hint'], /startet oder stoppt keine Container/);
    assert.match(translations.de['security.incident_type.diskSpace_hint'], /unter 88 %/);
});

test('the new types can never trigger an automation block', () => {
    for (const type of NEW_TYPES) {
        for (const action of ['remoteIp', 'wazuhBlockIp', 'deviceInternet', 'deviceDns']) {
            for (const severity of ['low', 'medium', 'high']) {
                assert.equal(isAllowedCombination(action, [type], severity), false, `${action} ${type} ${severity}`);
            }
        }
    }
});

test('resolved ops entries acknowledge only matching open incidents', () => {
    const incidents = [
        { type: 'containerLoop', deviceKey: 'wazuh:001', subject: '001', status: 'open' },
        { type: 'containerLoop', deviceKey: 'wazuh:002', subject: '002', status: 'open' },
        { type: 'diskSpace', deviceKey: 'wazuh:001', subject: '/', status: 'acknowledged' },
    ];
    const next = acknowledgeOpsIncidents(incidents, [
        { type: 'containerLoop', deviceKey: 'wazuh:001', subject: '001' },
        { type: 'diskSpace', deviceKey: 'wazuh:001', subject: '/' },
    ]);
    assert.equal(next[0].status, 'acknowledged');
    assert.equal(next[1].status, 'open');
    assert.equal(next[2].status, 'acknowledged');
    assert.equal(acknowledgeOpsIncidents(incidents, []), incidents);
});

test('plans produce findings the store can merge (types and severities)', () => {
    const agent = {
        id: '001', name: 'Laptop', ip: '192.168.1.20', status: 'active', platform: 'linux',
        osName: '', version: 'v5.0.0', lastSeen: null, groups: ['default'],
    };
    const resolveDevice = a => ({ key: `wazuh:${a.id}`, name: a.name, ip: a.ip });
    const now = Date.UTC(2026, 0, 2, 12, 30);
    const hour = (offset, count) => ({ hourStart: now - (offset + 1) * 3600_000 - 30 * 60_000, count });
    const loops = planContainerLoops({
        previous: {},
        hoursByAgent: { '001': [hour(2, 25), hour(1, 22), hour(0, 30)] },
        agents: [agent],
        resolveDevice,
        now,
    });
    assert.equal(loops.findings[0].type, 'containerLoop');
    assert.equal(loops.findings[0].severity, 'medium');

    const disk = planDiskIncidents({
        previous: {},
        mounts: [{
            agentId: '001', device: '/dev/sdb', mount: '/', kind: 'local',
            totalBytes: 100, usedBytes: 96, freeBytes: 4, usedPercent: 96, at: now, daysUntilFull: null,
        }],
        samples: [],
        agents: [agent],
        resolveDevice,
        now,
    });
    assert.equal(disk.findings[0].type, 'diskSpace');
    assert.equal(disk.findings[0].severity, 'high');
});
