import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

import { isBuildPhase } from '../lib/build-phase.ts';
import { translations } from '../lib/translations.ts';
import { INCIDENT_TYPES } from '../lib/security-types.ts';
import { applyFindings, restoreSecurityState } from '../lib/security-store.ts';
import { restoreDetectorState } from '../lib/security-rules.ts';
import { renderMessage } from '../lib/notification-messages.ts';
import { getDefaultSensorsConfig } from '../lib/sensors-types.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');
const NEW_TYPES = ['honeypotHit', 'syslogLogin', 'uploadSpike'];

function finding(type) {
    return {
        type,
        severity: 'medium',
        deviceKey: 'ip:192.168.1.20',
        deviceName: 'Laptop',
        ip: '192.168.1.20',
        subject: 'subject',
        details: { source: 'test' },
        timeMs: T0,
        count: 1,
    };
}

test('the new incident types are part of the model and survive a restore', () => {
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

test('German and English translations exist for every new incident type', () => {
    for (const type of NEW_TYPES) {
        for (const language of ['de', 'en']) {
            const dictionary = translations[language];
            assert.equal(typeof dictionary[`security.incident_type.${type}`], 'string', `${language} ${type}`);
            assert.equal(
                typeof dictionary[`security.incident_type.${type}_hint`],
                'string',
                `${language} ${type}_hint`
            );
        }
    }
    assert.equal(translations.de['nav.sensors'], 'Fallen & Protokolle');
    assert.equal(translations.en['nav.sensors'], 'Honeypots & logs');
});

test('every new incident type has its own notification wording', () => {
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
        assert.notEqual(de.title, 'Sicherheitsvorfall', type);
        assert.match(de.message, /Laptop/);
    }
});

test('all sensor parts are off by default', () => {
    const config = getDefaultSensorsConfig();
    assert.equal(config.honeypot.enabled, false);
    assert.equal(config.syslog.enabled, false);
    assert.equal(config.uploads.enabled, false);
    assert.equal(config.report.enabled, false);
});

test('the sensors modules cannot import response-actions', async () => {
    const dir = path.resolve(import.meta.dirname, '..', 'lib');
    const files = (await fs.readdir(dir)).filter(
        name => name.startsWith('sensors-') && name.endsWith('.ts')
    );
    assert.ok(files.length >= 7);
    for (const file of files) {
        const source = await fs.readFile(path.join(dir, file), 'utf-8');
        assert.ok(!/from\s+['"][^'"]*response-actions/.test(source), file);
        assert.ok(!/import\(\s*['"][^'"]*response-actions/.test(source), file);
        assert.ok(!source.includes('createBlock('), file);
        assert.ok(!source.includes('addAliasAddress('), file);
    }
});

test('nothing starts during a Next.js build', () => {
    assert.equal(isBuildPhase({ NEXT_PHASE: 'phase-production-build' }), true);
    assert.equal(isBuildPhase({ NEXT_PHASE: 'phase-development-build' }), true);
    assert.equal(isBuildPhase({ npm_lifecycle_event: 'build' }), true);
    assert.equal(isBuildPhase({ NEXT_PHASE: 'phase-production-server' }), false);
    assert.equal(isBuildPhase({ npm_lifecycle_event: 'start' }), false);
    assert.equal(isBuildPhase({}), false);
});

test('the block count helper reads only, never imports the action module', async () => {
    const source = await fs.readFile(
        path.resolve(import.meta.dirname, '..', 'lib', 'sensors-blocks.ts'),
        'utf-8'
    );
    assert.ok(!/from\s+['"][^'"]*response-actions/.test(source));
    assert.ok(source.includes('readFile'));
    assert.ok(!source.includes('writeFile'));
    assert.ok(!source.includes('addAliasAddress('));
});

test('compose, env example and the page share the container time zone', async () => {
    const root = path.resolve(import.meta.dirname, '..', '..');
    const compose = await fs.readFile(path.join(root, 'docker-compose.yml'), 'utf-8');
    assert.ok(compose.includes('TZ=${TZ:-Europe/Berlin}'));
    assert.ok(compose.includes('192.168.1.10:514:5514/udp'));

    const envExample = await fs.readFile(path.join(root, '.env.example'), 'utf-8');
    assert.match(envExample, /TZ=Europe\/Berlin/);

    const page = await fs.readFile(
        path.resolve(import.meta.dirname, '..', 'app', 'sensors', 'page.tsx'),
        'utf-8'
    );
    assert.ok(page.includes('data.timeZone'));
});

test('the German docs name host port 514 and the manual start steps', async () => {
    const docs = path.resolve(import.meta.dirname, '..', '..', 'docs');
    const sensorsDoc = await fs.readFile(path.join(docs, 'fallen-und-protokolle.md'), 'utf-8');
    assert.ok(sensorsDoc.includes('Port **514**'));
    assert.ok(sensorsDoc.includes('docker compose up -d'));
    assert.ok(sensorsDoc.includes('eigenen Honeypot-Ports'));

    const opnsenseDoc = await fs.readFile(path.join(docs, 'opnsense.md'), 'utf-8');
    assert.ok(opnsenseDoc.includes('UDP-Port **514**'));
});

test('the exposure address hint allows LAN addresses and has an English version', async () => {
    const helpers = await fs.readFile(
        path.resolve(import.meta.dirname, '..', 'app', 'exposure', 'helpers.ts'),
        'utf-8'
    );
    assert.ok(helpers.includes('eigener Rechner oder Sonderadresse'));
    assert.ok(helpers.includes('Enter the normal address of the device or website'));
    assert.ok(!helpers.includes('Trage eine öffentliche Adresse ein'));
});

test('the NetFlow path is defined and used in one place only', async () => {
    const lib = path.resolve(import.meta.dirname, '..', 'lib');
    const opnsense = await fs.readFile(path.join(lib, 'opnsense.ts'), 'utf-8');
    const uploads = await fs.readFile(path.join(lib, 'sensors-uploads.ts'), 'utf-8');
    assert.ok(opnsense.includes('export function buildFlowSourceTotalsPath'));
    assert.ok(opnsense.includes('buildFlowSourceTotalsPath(fromSeconds'));
    assert.ok(!uploads.includes('FlowSourceAddrTotals'));
});

test('the weekly report uses the shared notification guard and logs no error text', async () => {
    const source = await fs.readFile(
        path.resolve(import.meta.dirname, '..', 'lib', 'notification-monitor.ts'),
        'utf-8'
    );
    const start = source.indexOf('export async function enqueueWeeklyReport');
    const end = source.indexOf('export async function runNotificationCheck');
    assert.ok(start !== -1 && end > start);
    const section = source.slice(start, end);
    assert.ok(section.includes('tryAcquireNotificationRound()'));
    assert.ok(section.includes('releaseNotificationRound()'));
    assert.ok(!section.includes('error.message'));
});
