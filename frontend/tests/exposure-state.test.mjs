import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
    ExposureStateError,
    loadExposureState,
    updateExposureState,
} from '../lib/exposure-state.ts';
import { applyFindings, loadSecurityState, updateSecurityState } from '../lib/security-store.ts';
import { restoreDetectorState } from '../lib/security-rules.ts';
import {
    createEmptyExposureState,
    EXPOSURE_PARTS,
    EXPOSURE_PORTS,
    exposureRunDecision,
} from '../lib/exposure-types.ts';
import { INCIDENT_TYPES } from '../lib/security-types.ts';
import { translations } from '../lib/translations.ts';

const T0 = Date.parse('2026-01-01T00:00:00Z');

async function tempDir() {
    return fs.mkdtemp(path.join(os.tmpdir(), 'exposure-state-'));
}

function finding(overrides = {}) {
    return {
        type: 'newOpenPort',
        severity: 'medium',
        deviceKey: 'mac:001122334455',
        deviceName: 'Laptop',
        ip: '192.168.1.20',
        subject: 'tcp/445',
        details: { port: 445 },
        timeMs: T0,
        count: 1,
        ...overrides,
    };
}

test('new incident types are part of the model and survive restore', () => {
    for (const type of [
        'newOpenPort',
        'certificateExpiring',
        'newPortForward',
        'danglingDns',
        'newCertificate',
    ]) {
        assert.ok(INCIDENT_TYPES.includes(type), type);
    }

    const fromExposure = applyFindings({
        state: {
            version: 1,
            incidents: [],
            mutes: [],
            newDomains: [],
            detector: { version: 1, learningSince: null, knownDomains: {}, devices: {} },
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
        findings: [finding()],
        newDomains: [],
        retentionDays: 30,
        now: T0,
        createId: () => 'incident-1',
    });

    assert.equal(fromExposure.incidents[0].type, 'newOpenPort');
});

test('a missing exposure state is empty', async () => {
    const dir = await tempDir();
    assert.deepEqual(
        await loadExposureState(path.join(dir, 'exposure-state.json')),
        createEmptyExposureState()
    );
});

test('a corrupt exposure state is an error and is never overwritten', async () => {
    const dir = await tempDir();
    const filePath = path.join(dir, 'exposure-state.json');
    await fs.writeFile(filePath, 'not json', 'utf-8');

    await assert.rejects(() => loadExposureState(filePath), ExposureStateError);
    await assert.rejects(() => updateExposureState(state => state, filePath));
    assert.equal(await fs.readFile(filePath, 'utf-8'), 'not json');
});

test('the exposure state is written 0600 and concurrent updates do not get lost', async () => {
    const dir = await tempDir();
    const filePath = path.join(dir, 'exposure-state.json');

    await Promise.all(
        Array.from({ length: 8 }, (_, index) =>
            updateExposureState(state => ({
                ...state,
                devices: {
                    ...state.devices,
                    [`mac:${index}`]: {
                        deviceKey: `mac:${index}`,
                        deviceName: `device-${index}`,
                        address: `192.168.1.${index + 10}`,
                        baselineAt: T0,
                        lastScanAt: T0,
                        lastResult: 'ok',
                        ports: [],
                    },
                },
            }), filePath)
        )
    );

    const state = await loadExposureState(filePath);
    assert.equal(Object.keys(state.devices).length, 8);
    assert.equal((await fs.stat(filePath)).mode & 0o777, 0o600);
});

test('new incident types have a label and a hint in both languages', () => {
    for (const type of [
        'newOpenPort',
        'certificateExpiring',
        'newPortForward',
        'danglingDns',
        'newCertificate',
    ]) {
        for (const language of ['en', 'de']) {
            assert.equal(
                typeof translations[language][`security.incident_type.${type}`],
                'string'
            );
            assert.equal(
                typeof translations[language][`security.incident_type.${type}_hint`],
                'string'
            );
        }
    }
});

test('a crash between the two writes repeats the finding but never doubles it', async () => {
    const dir = await tempDir();
    const securityPath = path.join(dir, 'security-state.json');
    const exposurePath = path.join(dir, 'exposure-state.json');

    const writeFinding = () =>
        updateSecurityState(
            restoreDetectorState,
            state =>
                applyFindings({
                    state,
                    findings: [finding()],
                    newDomains: [],
                    retentionDays: 30,
                    now: T0,
                    createId: () => `id-${Math.random()}`,
                }),
            securityPath
        );

    // First run: the security write succeeds, then the process "crashes"
    // before the exposure state is written.
    await writeFinding();
    assert.equal(await fs.stat(exposurePath).then(() => true, () => false), false);

    // The next run repeats the same finding; the merge key keeps one incident.
    await writeFinding();
    const state = await loadSecurityState(restoreDetectorState, securityPath);
    assert.equal(state.incidents.length, 1);
    assert.equal(state.incidents[0].type, 'newOpenPort');
});

test('the fixed port list is complete, unique and has a translation key', () => {
    const expected = [
        21, 22, 23, 25, 53, 80, 81, 110, 111, 135, 139, 143, 389, 443, 445, 515, 548,
        554, 587, 631, 993, 995, 1433, 1521, 1723, 1883, 2049, 2375, 2376, 3000, 3306,
        3389, 5000, 5432, 5555, 5900, 5985, 6379, 8000, 8006, 8080, 8123, 8443, 8883,
        9000, 9090, 9100, 9200, 10000, 11211, 27017, 32400,
    ];
    assert.deepEqual(EXPOSURE_PORTS.map(entry => entry.port), expected);
    assert.equal(new Set(expected).size, expected.length);
    for (const entry of EXPOSURE_PORTS) {
        assert.equal(typeof entry.key, 'string');
        assert.ok(entry.key.startsWith('exposure.port.'));
        assert.equal(typeof translations.en[entry.key], 'string', entry.key);
        assert.equal(typeof translations.de[entry.key], 'string', entry.key);
    }
    assert.deepEqual([...EXPOSURE_PARTS], [
        'portScan',
        'certificates',
        'portForwards',
        'danglingDns',
        'transparency',
    ]);
});

test('no exposure module imports response-actions', async () => {
    const modules = [
        '../lib/exposure-types.ts',
        '../lib/exposure-config.ts',
        '../lib/exposure-state.ts',
        '../lib/exposure-scan.ts',
        '../lib/exposure-certs.ts',
        '../lib/exposure-outside.ts',
        '../lib/exposure-probe.ts',
        '../lib/exposure-runner.ts',
    ];
    for (const modulePath of modules) {
        const source = await fs.readFile(new URL(modulePath, import.meta.url), 'utf-8');
        assert.ok(
            !/from\s+['"][^'"]*response-actions/.test(source),
            `${modulePath} imports response-actions`
        );
    }
});

test('no exposure part runs while the security monitor is off', () => {
    assert.equal(exposureRunDecision(false, true), 'monitor_disabled');
    assert.equal(exposureRunDecision(false, false), 'monitor_disabled');
    assert.equal(exposureRunDecision(true, false), 'skipped');
    assert.equal(exposureRunDecision(true, true), 'run');
});

test('the page shows the monitor-off notice with a link to /security', async () => {
    const page = await fs.readFile(new URL('../app/exposure/page.tsx', import.meta.url), 'utf-8');
    assert.match(
        page,
        /Die Überwachung ist aus\. Schalte sie ein, damit die Netzprüfung läuft\./
    );
    assert.match(page, /href="\/security"/);
});
