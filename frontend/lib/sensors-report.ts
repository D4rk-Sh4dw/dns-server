// Weekly report: content and the exactly-once schedule.
//
// The report only uses counters and device names. It never contains secrets,
// never contains queried domains and never claims that everything is safe.
// Scheduling works from local date parts, so daylight saving time is handled by
// the zone conversion instead of adding fixed 24-hour offsets.

import type { Severity } from './security-types';
import type { ReportState } from './sensors-types';

const DAY_MS = 24 * 60 * 60 * 1000;
const CATCH_UP_MS = 24 * 60 * 60 * 1000;
const RETRY_AFTER_ERROR_MS = 5 * 60 * 1000;

export interface ReportPartInput {
    label: string;
    enabled: boolean;
    lastError: string | null;
}

/** Counters of the Wazuh part; `read:false` means it could not be read. */
export interface WazuhReportLine {
    read: boolean;
    devices: number;
    silent: number;
    importantGroups: number;
    vulnerablePrograms: number;
}

export interface WeeklyReportData {
    weekKey: string;
    incidentsRead: boolean;
    devicesRead: boolean;
    blocksRead: boolean;
    exposureRead: boolean;
    uploadsRead: boolean;
    newIncidents: Record<Severity, number>;
    openIncidents: number;
    newDevices: number;
    activeBlocks: number;
    newOpenPorts: number;
    newPortForwards: number;
    expiringCertificates: number;
    uploads: Array<{ name: string; bytes: number }>;
    /** null = Wazuh is not configured; then there is no line at all. */
    wazuh: WazuhReportLine | null;
    /** Parts that are disabled or not working; the report lists them plainly. */
    notChecked: string[];
}

export interface RenderedWeeklyReport {
    title: string;
    message: string;
}

/** The parts of the overview the report line counts. */
export interface WazuhReportCounters {
    agents: ReadonlyArray<{ status: string; lastSeen: number | null }>;
    groups: ReadonlyArray<{ level: string }>;
    vulnerablePackages: ReadonlyArray<unknown>;
}

/**
 * Counters of one readable Wazuh answer: only critical/high groups are
 * "important", and the programs are counted once (the per-severity counts
 * overlap).
 */
export function buildWazuhReportLine(
    counters: WazuhReportCounters,
    now: number
): WazuhReportLine {
    const silent = counters.agents.filter(
        agent =>
            agent.status === 'disconnected' &&
            agent.lastSeen !== null &&
            now - agent.lastSeen > 24 * 60 * 60 * 1000
    ).length;
    return {
        read: true,
        devices: counters.agents.length,
        silent,
        importantGroups: counters.groups.filter(
            group => group.level === 'critical' || group.level === 'high'
        ).length,
        vulnerablePrograms: counters.vulnerablePackages.length,
    };
}

export type ReportLanguage = 'de' | 'en';

function formatBytes(bytes: number, lang: ReportLanguage): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    const units = [
        { size: 1024 ** 4, label: 'TB' },
        { size: 1024 ** 3, label: 'GB' },
        { size: 1024 ** 2, label: 'MB' },
        { size: 1024, label: 'KB' },
    ];
    for (const unit of units) {
        if (bytes < unit.size) continue;
        const value = bytes / unit.size;
        const text = value >= 100 ? String(Math.round(value)) : value.toFixed(1);
        return `${lang === 'de' ? text.replace('.', ',').replace(/,0$/, '') : text.replace(/\.0$/, '')} ${unit.label}`;
    }
    return `${Math.round(bytes)} B`;
}

/** Short German/English text. Pure: all values are passed in. */
export function buildWeeklyReport(
    data: WeeklyReportData,
    lang: ReportLanguage
): RenderedWeeklyReport {
    const de = lang === 'de';
    const title = de ? `Wochenbericht ${data.weekKey}` : `Weekly report ${data.weekKey}`;
    const lines: string[] = [];

    const notReadable = de ? 'nicht lesbar' : 'not readable';
    const unread = (label: string) => `${label}: ${notReadable}`;

    const newTotal =
        data.newIncidents.high + data.newIncidents.medium + data.newIncidents.low;

    if (!data.incidentsRead) {
        lines.push(unread(de ? 'Neue Vorfälle' : 'New incidents'));
        lines.push(unread(de ? 'Offene Vorfälle' : 'Open incidents'));
    } else if (newTotal === 0 && data.openIncidents === 0) {
        lines.push(de ? 'Keine Auffälligkeiten gemeldet.' : 'No findings reported.');
    } else {
        lines.push(
            de
                ? `Neue Vorfälle: ${data.newIncidents.high} hoch, ${data.newIncidents.medium} mittel, ${data.newIncidents.low} niedrig`
                : `New incidents: ${data.newIncidents.high} high, ${data.newIncidents.medium} medium, ${data.newIncidents.low} low`
        );
        lines.push(
            de
                ? `Offene Vorfälle: ${data.openIncidents}`
                : `Open incidents: ${data.openIncidents}`
        );
    }

    lines.push(
        data.devicesRead
            ? de
                ? `Neue Geräte ohne Freigabe: ${data.newDevices}`
                : `New devices not approved: ${data.newDevices}`
            : unread(de ? 'Neue Geräte ohne Freigabe' : 'New devices not approved')
    );
    lines.push(
        data.blocksRead
            ? de
                ? `Aktive manuelle Sperren: ${data.activeBlocks}`
                : `Active manual blocks: ${data.activeBlocks}`
            : unread(de ? 'Aktive manuelle Sperren' : 'Active manual blocks')
    );
    lines.push(
        data.exposureRead
            ? de
                ? `Neue offene Ports: ${data.newOpenPorts} · Neue Portweiterleitungen: ${data.newPortForwards}`
                : `New open ports: ${data.newOpenPorts} · New port forwards: ${data.newPortForwards}`
            : unread(de ? 'Neue offene Ports und Portweiterleitungen' : 'New open ports and port forwards')
    );
    lines.push(
        data.exposureRead
            ? de
                ? `Zertifikate, die in 30 Tagen ablaufen: ${data.expiringCertificates}`
                : `Certificates expiring within 30 days: ${data.expiringCertificates}`
            : unread(
                  de
                      ? 'Zertifikate, die in 30 Tagen ablaufen'
                      : 'Certificates expiring within 30 days'
              )
    );

    if (!data.uploadsRead) {
        lines.push(
            unread(de ? 'Gesendete Daten (über die Firewall)' : 'Data sent (through the firewall)')
        );
    } else if (data.uploads.length > 0) {
        lines.push(
            de
                ? 'Gesendete Daten (über die Firewall), Top 3:'
                : 'Data sent (through the firewall), top 3:'
        );
        for (const entry of data.uploads.slice(0, 3)) {
            lines.push(`- ${entry.name}: ${formatBytes(entry.bytes, lang)}`);
        }
    } else {
        lines.push(
            de
                ? 'Gesendete Daten (über die Firewall): keine Messwerte'
                : 'Data sent (through the firewall): no measurements'
        );
    }

    if (data.wazuh) {
        if (!data.wazuh.read) {
            lines.push(unread('Wazuh'));
        } else {
            lines.push(
                de
                    ? `Wazuh: ${data.wazuh.devices} Geräte, ${data.wazuh.silent} ohne Verbindung, ${data.wazuh.importantGroups} wichtige Funde, ${data.wazuh.vulnerablePrograms} Programme mit Sicherheitslücken`
                    : `Wazuh: ${data.wazuh.devices} devices, ${data.wazuh.silent} without connection, ${data.wazuh.importantGroups} important findings, ${data.wazuh.vulnerablePrograms} programs with security holes`
            );
        }
    }

    if (data.notChecked.length > 0) {
        lines.push(
            (de ? 'Nicht geprüft: ' : 'Not checked: ') + data.notChecked.join(', ')
        );
    }

    return { title, message: lines.join('\n') };
}

// ==================== report change rules ====================

/** A certificate that was never read has validTo 0 and must not warn. */
export function isExpiringCertificate(
    validTo: number,
    now: number,
    horizonMs: number = 30 * DAY_MS
): boolean {
    return Number.isFinite(validTo) && validTo > 0 && validTo <= now + horizonMs;
}

/** A port from the first scan (the baseline) is not a new port. */
export function isNewPort(
    firstSeen: number,
    baselineAt: number | null,
    cutoff: number
): boolean {
    return baselineAt !== null && firstSeen >= cutoff && firstSeen !== baselineAt;
}

/** A port forward from the baseline is not new either. */
export function isNewPortForward(
    firstSeen: number,
    baselineAt: number | null,
    cutoff: number
): boolean {
    return isNewPort(firstSeen, baselineAt, cutoff);
}

/** Same rule as the devices page: a new, unapproved device. */
export function isUnapprovedDevice(approval: string, baseline: boolean): boolean {
    return approval === 'new' && !baseline;
}

// ==================== time zone helpers ====================

export interface ZonedParts {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
    weekday: number;
}

export function processTimeZone(): string {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
        return 'UTC';
    }
}

export function zonedParts(ms: number, timeZone: string): ZonedParts {
    const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    });
    const values: Record<string, number> = {};
    for (const part of formatter.formatToParts(new Date(ms))) {
        if (part.type === 'literal') continue;
        const value = Number(part.value);
        if (Number.isFinite(value)) values[part.type] = value;
    }
    const year = values.year ?? 1970;
    const month = values.month ?? 1;
    const day = values.day ?? 1;
    return {
        year,
        month,
        day,
        hour: values.hour ?? 0,
        minute: values.minute ?? 0,
        weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay(),
    };
}

/**
 * Converts local wall-clock parts in a zone to a UTC instant. Two correction
 * rounds are enough for every real offset, including DST changes.
 */
export function zonedTimeToUtc(
    parts: { year: number; month: number; day: number; hour: number; minute: number },
    timeZone: string
): number {
    const desired = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, 0);
    let guess = desired;
    for (let round = 0; round < 3; round++) {
        const actual = zonedParts(guess, timeZone);
        const actualAsUtc = Date.UTC(
            actual.year,
            actual.month - 1,
            actual.day,
            actual.hour,
            actual.minute,
            0
        );
        const difference = desired - actualAsUtc;
        if (difference === 0) break;
        guess += difference;
    }
    return guess;
}

export function isoWeekKey(parts: { year: number; month: number; day: number }): string {
    const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
    const dayNumber = (date.getUTCDay() + 6) % 7;
    date.setUTCDate(date.getUTCDate() - dayNumber + 3);
    const firstThursday = new Date(Date.UTC(date.getUTCFullYear(), 0, 4));
    const firstDayNumber = (firstThursday.getUTCDay() + 6) % 7;
    firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayNumber + 3);
    const week = 1 + Math.round((date.getTime() - firstThursday.getTime()) / (7 * DAY_MS));
    return `${date.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export type ReportDue =
    | { status: 'due'; weekKey: string; occurrence: number }
    | { status: 'skip'; weekKey: string; occurrence: number }
    | { status: 'none' };

/**
 * Finds the most recent scheduled occurrence. Missing it by more than 24 hours
 * is a skip, so a container that was off for a week does not send stale news.
 */
export function weeklyReportDue(params: {
    now: number;
    weekday: number;
    hour: number;
    lastSentWeek: string | null;
    lastSkippedWeek: string | null;
    timeZone?: string;
}): ReportDue {
    const timeZone = params.timeZone ?? processTimeZone();
    const local = zonedParts(params.now, timeZone);

    for (let offset = 0; offset < 8; offset++) {
        const dayMs = Date.UTC(local.year, local.month - 1, local.day) - offset * DAY_MS;
        const date = new Date(dayMs);
        if (date.getUTCDay() !== params.weekday) continue;

        const parts = {
            year: date.getUTCFullYear(),
            month: date.getUTCMonth() + 1,
            day: date.getUTCDate(),
            hour: params.hour,
            minute: 0,
        };
        const occurrence = zonedTimeToUtc(parts, timeZone);
        if (occurrence > params.now) continue;

        const weekKey = isoWeekKey(parts);
        if (weekKey === params.lastSentWeek) return { status: 'none' };
        if (params.now - occurrence > CATCH_UP_MS) {
            if (weekKey === params.lastSkippedWeek) return { status: 'none' };
            return { status: 'skip', weekKey, occurrence };
        }
        return { status: 'due', weekKey, occurrence };
    }

    return { status: 'none' };
}

export interface WeeklyReportRoundResult {
    state: ReportState;
    outcome: 'sent' | 'skipped' | 'none' | 'unavailable' | 'error';
}

/**
 * One report round. `enqueue` persists the message in the notification outbox
 * and returns whether that enqueue succeeded. Only then is the ISO week
 * persisted as sent, so a failed enqueue is retried on the next round.
 */
export async function runWeeklyReportRound(params: {
    now: number;
    weekday: number;
    hour: number;
    timeZone?: string;
    state: ReportState;
    build: (weekKey: string) => Promise<RenderedWeeklyReport> | RenderedWeeklyReport;
    enqueue: (report: RenderedWeeklyReport, now: number) => Promise<'sent' | 'notifications_off' | 'error'>;
}): Promise<WeeklyReportRoundResult> {
    const state: ReportState = { ...params.state };
    const due = weeklyReportDue({
        now: params.now,
        weekday: params.weekday,
        hour: params.hour,
        lastSentWeek: state.lastSentWeek,
        lastSkippedWeek: state.lastSkippedWeek,
        timeZone: params.timeZone,
    });

    if (due.status === 'none') return { state, outcome: 'none' };
    if (due.status === 'skip') {
        return {
            state: {
                ...state,
                lastSkippedWeek: due.weekKey,
                lastAttemptAt: params.now,
                lastError: null,
            },
            outcome: 'skipped',
        };
    }

    // After a failed attempt, wait a few minutes instead of writing every round.
    if (
        state.lastError !== null &&
        state.lastAttemptAt !== null &&
        params.now - state.lastAttemptAt < RETRY_AFTER_ERROR_MS
    ) {
        return { state, outcome: 'none' };
    }

    const report = await params.build(due.weekKey);
    const outcome = await params.enqueue(report, params.now);
    if (outcome === 'sent') {
        return {
            state: {
                ...state,
                lastSentWeek: due.weekKey,
                lastAttemptAt: params.now,
                lastError: null,
            },
            outcome: 'sent',
        };
    }
    return {
        state: {
            ...state,
            lastAttemptAt: params.now,
            lastError: outcome === 'notifications_off' ? 'notifications_off' : 'enqueue_failed',
        },
        outcome: outcome === 'notifications_off' ? 'unavailable' : 'error',
    };
}
