import test from 'node:test';
import assert from 'node:assert/strict';

import { buildWeeklyReport, buildWazuhReportLine } from '../lib/sensors-report.ts';

function reportData(overrides = {}) {
    return {
        weekKey: '2026-W02',
        incidentsRead: true,
        devicesRead: true,
        blocksRead: true,
        exposureRead: true,
        uploadsRead: true,
        newIncidents: { high: 0, medium: 0, low: 0 },
        openIncidents: 0,
        newDevices: 0,
        activeBlocks: 0,
        newOpenPorts: 0,
        newPortForwards: 0,
        expiringCertificates: 0,
        uploads: [],
        wazuh: null,
        notChecked: [],
        ...overrides,
    };
}

const WAZUH = {
    read: true,
    devices: 6,
    silent: 1,
    importantGroups: 4,
    vulnerablePrograms: 12,
};

test('the German report has the Wazuh line with all four counters', () => {
    const rendered = buildWeeklyReport(reportData({ wazuh: WAZUH }), 'de');
    assert.match(
        rendered.message,
        /^Wazuh: 6 Geräte, 1 ohne Verbindung, 4 wichtige Funde, 12 Programme mit Sicherheitslücken$/m
    );
});

test('the English report has the same line in English', () => {
    const rendered = buildWeeklyReport(reportData({ wazuh: WAZUH }), 'en');
    assert.match(
        rendered.message,
        /^Wazuh: 6 devices, 1 without connection, 4 important findings, 12 programs with security holes$/m
    );
});

test('not configured means no Wazuh line and nothing in notChecked', () => {
    for (const lang of ['de', 'en']) {
        const rendered = buildWeeklyReport(reportData({ wazuh: null }), lang);
        assert.ok(!rendered.message.includes('Wazuh'), lang);
        assert.ok(!rendered.message.includes('Nicht geprüft'), lang);
        assert.ok(!rendered.message.includes('Not checked'), lang);
    }
});

test('an unreadable Wazuh part uses the existing "not readable" wording', () => {
    const unread = { read: false, devices: 0, silent: 0, importantGroups: 0, vulnerablePrograms: 0 };
    assert.match(
        buildWeeklyReport(reportData({ wazuh: unread }), 'de').message,
        /^Wazuh: nicht lesbar$/m
    );
    assert.match(
        buildWeeklyReport(reportData({ wazuh: unread }), 'en').message,
        /^Wazuh: not readable$/m
    );
});

test('the rest of the report is unaffected by the Wazuh line', () => {
    const rendered = buildWeeklyReport(
        reportData({ wazuh: WAZUH, notChecked: ['Honeypot (aus)'] }),
        'de'
    );
    assert.match(rendered.message, /Nicht geprüft: Honeypot \(aus\)/);
    assert.match(rendered.message, /Keine Auffälligkeiten gemeldet\./);
});

test('the Wazuh counters count only important groups and programs once', () => {
    const now = Date.parse('2026-01-10T12:00:00Z');
    const day = 24 * 60 * 60 * 1000;
    const line = buildWazuhReportLine(
        {
            agents: [
                { status: 'active', lastSeen: now },
                { status: 'disconnected', lastSeen: now - 2 * day },
                { status: 'disconnected', lastSeen: now - 1000 },
            ],
            groups: [
                { level: 'critical' },
                { level: 'high' },
                { level: 'medium' },
                { level: 'medium' },
            ],
            vulnerablePackages: [{ packageName: 'openssl' }, { packageName: 'zlib' }],
        },
        now
    );

    assert.deepEqual(line, {
        read: true,
        devices: 3,
        silent: 1,
        importantGroups: 2,
        vulnerablePrograms: 2,
    });
});
