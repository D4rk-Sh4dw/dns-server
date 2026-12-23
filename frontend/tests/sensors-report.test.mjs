import test from 'node:test';
import assert from 'node:assert/strict';

import {
    buildWeeklyReport,
    isExpiringCertificate,
    isNewPort,
    isNewPortForward,
    isUnapprovedDevice,
    isoWeekKey,
    runWeeklyReportRound,
    weeklyReportDue,
    zonedTimeToUtc,
} from '../lib/sensors-report.ts';
import { renderMessage } from '../lib/notification-messages.ts';

const BERLIN = 'Europe/Berlin';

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
        notChecked: ['Honeypot (aus)'],
        ...overrides,
    };
}

function state(overrides = {}) {
    return {
        lastSentWeek: null,
        lastSkippedWeek: null,
        lastAttemptAt: null,
        lastError: null,
        ...overrides,
    };
}

test('a week without incidents says so and lists what is not checked', () => {
    const rendered = buildWeeklyReport(reportData(), 'de');
    assert.match(rendered.message, /Keine Auffälligkeiten gemeldet\./);
    assert.match(rendered.message, /Nicht geprüft: Honeypot \(aus\)/);
    assert.ok(!/alles sicher/i.test(rendered.message));
});

test('the report contains counts, the upload top 3 and German sizes', () => {
    const rendered = buildWeeklyReport(
        reportData({
            newIncidents: { high: 2, medium: 1, low: 0 },
            openIncidents: 3,
            newDevices: 1,
            activeBlocks: 2,
            newOpenPorts: 4,
            newPortForwards: 1,
            expiringCertificates: 2,
            uploads: [
                { name: 'Laptop', bytes: 3 * 1024 ** 3 },
                { name: 'NAS', bytes: 2 * 1024 ** 3 },
                { name: 'Handy', bytes: 1024 ** 3 },
            ],
        }),
        'de'
    );
    assert.match(rendered.message, /Neue Vorfälle: 2 hoch, 1 mittel, 0 niedrig/);
    assert.match(rendered.message, /Offene Vorfälle: 3/);
    assert.match(rendered.message, /Neue Geräte ohne Freigabe: 1/);
    assert.match(rendered.message, /Aktive manuelle Sperren: 2/);
    assert.match(rendered.message, /Zertifikate, die in 30 Tagen ablaufen: 2/);
    assert.match(rendered.message, /Laptop: 3 GB/);
    assert.match(rendered.message, /NAS: 2 GB/);
    assert.ok(!rendered.message.includes('evil.example.com'));
});

test('the English report never claims everything is safe either', () => {
    const rendered = buildWeeklyReport(reportData({ notChecked: ['Logs (off)'] }), 'en');
    assert.match(rendered.message, /No findings reported\./);
    assert.match(rendered.message, /Not checked: Logs \(off\)/);
    assert.ok(!/everything is safe/i.test(rendered.message));
});

test('ISO week keys are correct at the turn of the year', () => {
    assert.equal(isoWeekKey({ year: 2025, month: 12, day: 29 }), '2026-W01');
    assert.equal(isoWeekKey({ year: 2026, month: 1, day: 5 }), '2026-W02');
});

test('the schedule follows local time across daylight saving changes', () => {
    const before = weeklyReportDue({
        now: Date.parse('2026-03-23T07:00:00Z'),
        weekday: 1,
        hour: 8,
        lastSentWeek: null,
        lastSkippedWeek: null,
        timeZone: BERLIN,
    });
    assert.equal(before.status, 'due');
    assert.equal(before.occurrence, Date.parse('2026-03-23T07:00:00Z'));

    const after = weeklyReportDue({
        now: Date.parse('2026-03-30T06:00:00Z'),
        weekday: 1,
        hour: 8,
        lastSentWeek: null,
        lastSkippedWeek: null,
        timeZone: BERLIN,
    });
    assert.equal(after.status, 'due');
    assert.equal(after.occurrence, Date.parse('2026-03-30T06:00:00Z'));

    const winter = zonedTimeToUtc(
        { year: 2026, month: 10, day: 26, hour: 8, minute: 0 },
        BERLIN
    );
    assert.equal(winter, Date.parse('2026-10-26T07:00:00Z'));
});

test('a missed time is sent within 24 hours and skipped afterwards', () => {
    const nextDay = weeklyReportDue({
        now: Date.parse('2026-01-06T08:00:00Z'),
        weekday: 1,
        hour: 8,
        lastSentWeek: null,
        lastSkippedWeek: null,
        timeZone: 'UTC',
    });
    assert.equal(nextDay.status, 'due');

    const tooLate = weeklyReportDue({
        now: Date.parse('2026-01-06T09:00:00Z'),
        weekday: 1,
        hour: 8,
        lastSentWeek: null,
        lastSkippedWeek: null,
        timeZone: 'UTC',
    });
    assert.equal(tooLate.status, 'skip');
    assert.equal(tooLate.weekKey, '2026-W02');

    const skipped = weeklyReportDue({
        now: Date.parse('2026-01-06T09:00:00Z'),
        weekday: 1,
        hour: 8,
        lastSentWeek: null,
        lastSkippedWeek: '2026-W02',
        timeZone: 'UTC',
    });
    assert.equal(skipped.status, 'none');
});

test('the report is enqueued exactly once per ISO week', async () => {
    let calls = 0;
    const deps = {
        now: Date.parse('2026-01-05T08:00:00Z'),
        weekday: 1,
        hour: 8,
        timeZone: 'UTC',
        state: state(),
        build: () => ({ title: 'Wochenbericht', message: 'Inhalt' }),
        enqueue: async () => {
            calls += 1;
            return 'sent';
        },
    };
    const first = await runWeeklyReportRound(deps);
    assert.equal(first.outcome, 'sent');
    assert.equal(first.state.lastSentWeek, '2026-W02');
    assert.equal(calls, 1);

    const second = await runWeeklyReportRound({ ...deps, state: first.state });
    assert.equal(second.outcome, 'none');
    assert.equal(calls, 1);
});

test('a failed enqueue does not mark the week as sent', async () => {
    const result = await runWeeklyReportRound({
        now: Date.parse('2026-01-05T08:00:00Z'),
        weekday: 1,
        hour: 8,
        timeZone: 'UTC',
        state: state(),
        build: () => ({ title: 'Wochenbericht', message: 'Inhalt' }),
        enqueue: async () => 'error',
    });
    assert.equal(result.outcome, 'error');
    assert.equal(result.state.lastSentWeek, null);
    assert.equal(result.state.lastError, 'enqueue_failed');
});

test('without a channel the report is not marked as sent', async () => {
    const result = await runWeeklyReportRound({
        now: Date.parse('2026-01-05T08:00:00Z'),
        weekday: 1,
        hour: 8,
        timeZone: 'UTC',
        state: state(),
        build: () => ({ title: 'Wochenbericht', message: 'Inhalt' }),
        enqueue: async () => 'notifications_off',
    });
    assert.equal(result.outcome, 'unavailable');
    assert.equal(result.state.lastSentWeek, null);
    assert.equal(result.state.lastError, 'notifications_off');
});

test('a missed week is persisted as skipped, not as sent', async () => {
    const result = await runWeeklyReportRound({
        now: Date.parse('2026-01-06T09:00:00Z'),
        weekday: 1,
        hour: 8,
        timeZone: 'UTC',
        state: state(),
        build: () => {
            throw new Error('must not build a skipped report');
        },
        enqueue: async () => 'sent',
    });
    assert.equal(result.outcome, 'skipped');
    assert.equal(result.state.lastSkippedWeek, '2026-W02');
    assert.equal(result.state.lastSentWeek, null);
});

test('an unreadable security state is not "no findings"', () => {
    const rendered = buildWeeklyReport(
        reportData({ incidentsRead: false, notChecked: ['Sicherheitsvorfälle (Fehler)'] }),
        'de'
    );
    assert.ok(!rendered.message.includes('Keine Auffälligkeiten gemeldet.'));
    assert.match(rendered.message, /Neue Vorfälle: nicht lesbar/);
    assert.match(rendered.message, /Offene Vorfälle: nicht lesbar/);
});

test('every unreadable source is marked as not readable instead of zero', () => {
    const rendered = buildWeeklyReport(
        reportData({
            incidentsRead: false,
            devicesRead: false,
            blocksRead: false,
            exposureRead: false,
            uploadsRead: false,
        }),
        'de'
    );
    assert.match(rendered.message, /Neue Geräte ohne Freigabe: nicht lesbar/);
    assert.match(rendered.message, /Aktive manuelle Sperren: nicht lesbar/);
    assert.match(rendered.message, /Neue offene Ports und Portweiterleitungen: nicht lesbar/);
    assert.match(rendered.message, /Zertifikate, die in 30 Tagen ablaufen: nicht lesbar/);
    assert.match(rendered.message, /Gesendete Daten \(über die Firewall\): nicht lesbar/);
});

test('never-read certificates, baseline ports and baselined devices are not new', () => {
    const now = Date.parse('2026-01-10T00:00:00Z');
    const cutoff = now - 7 * 24 * 60 * 60 * 1000;

    assert.equal(isExpiringCertificate(0, now), false);
    assert.equal(isExpiringCertificate(now + 5 * 24 * 60 * 60 * 1000, now), true);
    assert.equal(isExpiringCertificate(now + 40 * 24 * 60 * 60 * 1000, now), false);

    assert.equal(isNewPort(cutoff, cutoff, cutoff), false);
    assert.equal(isNewPort(cutoff + 1000, cutoff - 1000, cutoff), true);
    assert.equal(isNewPort(cutoff - 1000, cutoff - 2000, cutoff), false);
    assert.equal(isNewPortForward(cutoff, cutoff, cutoff), false);
    assert.equal(isNewPortForward(cutoff + 1000, cutoff - 1, cutoff), true);

    assert.equal(isUnapprovedDevice('new', false), true);
    assert.equal(isUnapprovedDevice('new', true), false);
    assert.equal(isUnapprovedDevice('approved', false), false);
});

test('a weekly report notification is rendered without touching its lines', () => {
    const rendered = renderMessage(
        {
            kind: 'weeklyReport',
            report: {
                title: 'Wochenbericht 2026-W02',
                message: 'Zeile 1\nZeile 2',
            },
        },
        'de'
    );
    assert.equal(rendered.title, 'Wochenbericht 2026-W02');
    assert.equal(rendered.message, 'Zeile 1\nZeile 2');
    assert.equal(rendered.priority, 'default');
});
