import test from 'node:test';
import assert from 'node:assert/strict';

import {
    buildWeeklyReport,
    countAutomationResults,
    fitWeeklyReport,
    mergeWeeklyReportConfig,
    restoreWeeklyReportState,
    runWeeklyReportRound,
    weeklyReportDue,
    weeklyReportLimitForChannels,
    getDefaultWeeklyReportConfig,
} from '../lib/weekly-report.ts';

const baseInput = {
    weekKey: '2026-01-05',
    incidentsRead: true,
    newIncidents: { high: 0, medium: 0, low: 0 },
    openIncidents: 0,
    wazuhRead: true,
    newDevices: 0,
    newPorts: 0,
    newUsers: 0,
    blocksRead: true,
    activeBlocks: 0,
    automationRead: true,
    automation: { applied: 0, limit: 0, unknown: 0 },
    vulnerabilitiesRead: true,
    vulnerabilitiesSolved: 0,
    vulnerabilitiesNew: 0,
    vulnerabilitiesOpen: 0,
    vulnerabilitiesOpenWithFix: 0,
    vulnerabilitiesCriticalOpen: 0,
    healthRead: true,
    healthProblems: [],
    diskUsedPercent: 50,
    daysUntilFull: null,
    missing: [],
};

test('default is off, Monday 08:00', () => {
    assert.deepEqual(getDefaultWeeklyReportConfig(), { enabled: false, weekday: 1, hour: 8 });
});

test('merge refuses bad weekday/hour and keeps stored values', () => {
    const stored = { enabled: true, weekday: 1, hour: 8 };
    assert.deepEqual(mergeWeeklyReportConfig(stored, { weekday: 7 }), { error: 'invalid_weekday' });
    assert.deepEqual(mergeWeeklyReportConfig(stored, { hour: 24 }), { error: 'invalid_hour' });
    assert.deepEqual(mergeWeeklyReportConfig(stored, { enabled: false }), {
        config: { enabled: false, weekday: 1, hour: 8 },
    });
});

test('due on Monday 08:00 Europe/Berlin, not before', () => {
    // 2026-01-05 is a Monday; 08:00 Berlin = 07:00 UTC (winter).
    const before = weeklyReportDue({
        now: Date.parse('2026-01-05T06:59:00Z'),
        weekday: 1, hour: 8, lastSentWeek: null, lastSkippedWeek: null,
    });
    assert.equal(before.status, 'none');
    const at = weeklyReportDue({
        now: Date.parse('2026-01-05T07:00:00Z'),
        weekday: 1, hour: 8, lastSentWeek: null, lastSkippedWeek: null,
    });
    assert.equal(at.status, 'due');
    // Sent already -> none.
    assert.equal(
        weeklyReportDue({
            now: Date.parse('2026-01-05T08:00:00Z'),
            weekday: 1, hour: 8, lastSentWeek: at.weekKey, lastSkippedWeek: null,
        }).status,
        'none'
    );
});

test('DST: summer 08:00 Berlin is 06:00 UTC', () => {
    // 2026-07-06 is a Monday.
    assert.equal(
        weeklyReportDue({
            now: Date.parse('2026-07-06T05:59:00Z'),
            weekday: 1, hour: 8, lastSentWeek: null, lastSkippedWeek: null,
        }).status,
        'none'
    );
    assert.equal(
        weeklyReportDue({
            now: Date.parse('2026-07-06T06:00:00Z'),
            weekday: 1, hour: 8, lastSentWeek: null, lastSkippedWeek: null,
        }).status,
        'due'
    );
});

test('missed by <=24h is due late, older is skipped', () => {
    assert.equal(
        weeklyReportDue({
            now: Date.parse('2026-01-06T07:00:00Z'), // exactly 24h after
            weekday: 1, hour: 8, lastSentWeek: null, lastSkippedWeek: null,
        }).status,
        'due'
    );
    const skipped = weeklyReportDue({
        now: Date.parse('2026-01-06T07:01:00Z'),
        weekday: 1, hour: 8, lastSentWeek: null, lastSkippedWeek: null,
    });
    assert.equal(skipped.status, 'skip');
    assert.equal(
        weeklyReportDue({
            now: Date.parse('2026-01-06T08:00:00Z'),
            weekday: 1, hour: 8, lastSentWeek: null, lastSkippedWeek: skipped.weekKey,
        }).status,
        'none'
    );
});

test('round: sends once, skip records, error retries after delay', async () => {
    const state = { version: 1, lastSentWeek: null, lastSkippedWeek: null, lastAttemptAt: null, lastError: null };
    let sent = 0;
    const first = await runWeeklyReportRound({
        now: Date.parse('2026-01-05T07:00:00Z'), weekday: 1, hour: 8, state,
        build: () => ({ title: 't', message: 'm' }),
        enqueue: async () => { sent += 1; return 'sent'; },
    });
    assert.equal(first.outcome, 'sent');
    assert.equal(sent, 1);
    const second = await runWeeklyReportRound({
        now: Date.parse('2026-01-05T08:00:00Z'), weekday: 1, hour: 8, state: first.state,
        build: () => ({ title: 't', message: 'm' }),
        enqueue: async () => { sent += 1; return 'sent'; },
    });
    assert.equal(second.outcome, 'none');
    assert.equal(sent, 1);
    // Error within retry window -> none, after window -> retry.
    const failed = await runWeeklyReportRound({
        now: Date.parse('2026-01-12T07:00:00Z'), weekday: 1, hour: 8, state: first.state,
        build: () => ({ title: 't', message: 'm' }),
        enqueue: async () => 'error',
    });
    assert.equal(failed.outcome, 'error');
    const retrySoon = await runWeeklyReportRound({
        now: Date.parse('2026-01-12T07:01:00Z'), weekday: 1, hour: 8, state: failed.state,
        build: () => ({ title: 't', message: 'm' }),
        enqueue: async () => 'sent',
    });
    assert.equal(retrySoon.outcome, 'none');
});

test('render: verdict first, de/en, missing named, at most 3 suggestions', () => {
    const de = buildWeeklyReport({ ...baseInput, newIncidents: { high: 1, medium: 0, low: 0 }, newUsers: 2, newPorts: 1, healthProblems: ['disk'], daysUntilFull: 10, missing: ['Wazuh'] }, 'de');
    assert.match(de.message, /^Es gibt etwas Wichtiges/);
    assert.match(de.message, /Wazuh: nicht verfügbar/);
    assert.equal(de.message.split('\n').filter(line => line.startsWith('- ')).length <= 3, true);
    assert.doesNotMatch(de.message, /sudo|password|token/i);
    const en = buildWeeklyReport(baseInput, 'en');
    assert.match(en.message, /^All good\./);
    assert.equal(en.title, 'Weekly report 2026-01-05');
    assert.doesNotMatch(en.message, /nicht verfügbar/);
});

test('unknown data source never looks all good', () => {
    const report = buildWeeklyReport({ ...baseInput, incidentsRead: false }, 'en');
    assert.match(report.message, /^Not everything could be checked/);
});

test('countAutomationResults counts finished in window, unknown includes error', () => {
    const now = Date.parse('2026-01-10T00:00:00Z');
    const counts = countAutomationResults([
        { status: 'applied', startedAt: now - 1000, finishedAt: now - 1000 },
        { status: 'error', startedAt: now - 1000, finishedAt: now - 1000 },
        { status: 'limit', startedAt: now - 1000, finishedAt: null },
        { status: 'applied', startedAt: now - 8 * 24 * 3600 * 1000, finishedAt: now - 8 * 24 * 3600 * 1000 },
    ], now - 7 * 24 * 3600 * 1000, now);
    assert.deepEqual(counts, { applied: 1, limit: 1, unknown: 1 });
});

test('fit shortens at line ends and limit takes the smallest channel', () => {
    const report = { title: 't', message: 'line1\nline2\nline3' };
    assert.equal(fitWeeklyReport(report, 11).message, 'line1\nline2');
    assert.equal(weeklyReportLimitForChannels(['telegram', 'ntfy']), 4000);
    assert.equal(weeklyReportLimitForChannels([]), 4000);
});

test('ops summary adds one line and unreadable ops makes the verdict unknown', () => {
    const withOps = buildWeeklyReport(
        { ...baseInput, ops: { read: true, containerLoops: 1, diskWarnings: 2, silentAgents: 1 } },
        'de'
    );
    assert.match(withOps.message, /Betrieb: 1 Container-Schleifen, 2 Speicherwarnungen, 1 Geräte mit stiller Überwachung\./);
    const clean = buildWeeklyReport(
        { ...baseInput, ops: { read: true, containerLoops: 0, diskWarnings: 0, silentAgents: 0 } },
        'de'
    );
    assert.ok(!clean.message.includes('Betrieb:'));
    const unreadable = buildWeeklyReport(
        { ...baseInput, ops: { read: false, containerLoops: 0, diskWarnings: 0, silentAgents: 0 } },
        'en'
    );
    assert.match(unreadable.message, /Operating checks: not available\./);
    assert.match(unreadable.message, /Not everything could be checked/);
});

test('restoreWeeklyReportState tolerates missing fields', () => {
    assert.deepEqual(restoreWeeklyReportState(null), {
        version: 1, lastSentWeek: null, lastSkippedWeek: null, lastAttemptAt: null, lastError: null,
    });
    assert.equal(restoreWeeklyReportState({ version: 1, lastSentWeek: '2026-01-05' }).lastSentWeek, '2026-01-05');
});
