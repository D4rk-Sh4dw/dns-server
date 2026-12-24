// Weekly report: config, state, scheduling and content.
//
// The report is off by default, sent once a week in Europe/Berlin and only
// through the existing notification channels. Scheduling uses Intl zone
// parts, so DST is handled by the conversion instead of fixed 24 h offsets.
// A missed slot is sent late when it is at most 24 h old, otherwise skipped.
// All renderers are pure; the runner (weekly-report-runner.ts) gathers data.

import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';

import {
    isoWeekKey,
    zonedParts,
    zonedTimeToUtc,
} from './sensors-report.ts';
import { asRecord, cleanText, isFiniteNumber } from './wazuh-shared.ts';

export const WEEKLY_REPORT_TIME_ZONE = 'Europe/Berlin';
export const WEEKLY_REPORT_CATCH_UP_MS = 24 * 60 * 60 * 1000;
const RETRY_AFTER_ERROR_MS = 5 * 60 * 1000;

export interface WeeklyReportConfig {
    enabled: boolean;
    /** 0 = Sunday … 6 = Saturday, in Europe/Berlin. */
    weekday: number;
    hour: number;
}

export interface WeeklyReportState {
    version: 1;
    lastSentWeek: string | null;
    lastSkippedWeek: string | null;
    lastAttemptAt: number | null;
    lastError: string | null;
}

export type WeeklyReportErrorCode = 'invalid_weekday' | 'invalid_hour' | 'invalid_report';

export function getDefaultWeeklyReportConfig(): WeeklyReportConfig {
    return { enabled: false, weekday: 1, hour: 8 };
}

export function emptyWeeklyReportState(): WeeklyReportState {
    return { version: 1, lastSentWeek: null, lastSkippedWeek: null, lastAttemptAt: null, lastError: null };
}

function readBoolean(value: unknown, fallback: boolean): boolean {
    return typeof value === 'boolean' ? value : fallback;
}

function readWeekday(value: unknown, fallback: number): number | null {
    if (value === undefined || value === null) return fallback;
    const parsed = typeof value === 'number' ? value : Number(value);
    return Number.isInteger(parsed) && parsed >= 0 && parsed <= 6 ? parsed : null;
}

function readHour(value: unknown, fallback: number): number | null {
    if (value === undefined || value === null) return fallback;
    const parsed = typeof value === 'number' ? value : Number(value);
    return Number.isInteger(parsed) && parsed >= 0 && parsed <= 23 ? parsed : null;
}

export function mergeWeeklyReportConfig(
    stored: WeeklyReportConfig,
    input: unknown
): { config: WeeklyReportConfig } | { error: WeeklyReportErrorCode } {
    const data = asRecord(input);
    if (input !== undefined && input !== null && !data) return { error: 'invalid_report' };
    const weekday = readWeekday(data?.weekday, stored.weekday);
    if (weekday === null) return { error: 'invalid_weekday' };
    const hour = readHour(data?.hour, stored.hour);
    if (hour === null) return { error: 'invalid_hour' };
    return {
        config: {
            enabled: readBoolean(data?.enabled, stored.enabled),
            weekday,
            hour,
        },
    };
}

export function restoreWeeklyReportState(raw: unknown): WeeklyReportState {
    const data = asRecord(raw);
    if (!data || data.version !== 1) return emptyWeeklyReportState();
    return {
        version: 1,
        lastSentWeek: typeof data.lastSentWeek === 'string' && data.lastSentWeek ? data.lastSentWeek : null,
        lastSkippedWeek:
            typeof data.lastSkippedWeek === 'string' && data.lastSkippedWeek ? data.lastSkippedWeek : null,
        lastAttemptAt:
            isFiniteNumber(data.lastAttemptAt) && data.lastAttemptAt > 0 ? data.lastAttemptAt : null,
        lastError: typeof data.lastError === 'string' && data.lastError ? data.lastError.slice(0, 60) : null,
    };
}

// ==================== scheduling ====================

/** ISO week key of `now` in Europe/Berlin. */
export function isoWeekKeyFor(now: number): string {
    return isoWeekKey(zonedParts(now, WEEKLY_REPORT_TIME_ZONE));
}

export type WeeklyReportDue =
    | { status: 'due'; weekKey: string; occurrence: number }
    | { status: 'skip'; weekKey: string; occurrence: number }
    | { status: 'none' };

export function weeklyReportDue(params: {
    now: number;
    weekday: number;
    hour: number;
    lastSentWeek: string | null;
    lastSkippedWeek: string | null;
}): WeeklyReportDue {
    const local = zonedParts(params.now, WEEKLY_REPORT_TIME_ZONE);
    // Only occurrences within the last two days matter: an older slot has
    // already been skipped (or is still in the future for this week).
    for (let offset = 0; offset < 3; offset++) {
        const dayMs = Date.UTC(local.year, local.month - 1, local.day) - offset * 24 * 60 * 60 * 1000;
        const date = new Date(dayMs);
        if (date.getUTCDay() !== params.weekday) continue;
        const parts = {
            year: date.getUTCFullYear(),
            month: date.getUTCMonth() + 1,
            day: date.getUTCDate(),
            hour: params.hour,
            minute: 0,
        };
        const occurrence = zonedTimeToUtc(parts, WEEKLY_REPORT_TIME_ZONE);
        if (occurrence > params.now) continue;
        const weekKey = isoWeekKey(parts);
        if (weekKey === params.lastSentWeek) return { status: 'none' };
        if (params.now - occurrence > WEEKLY_REPORT_CATCH_UP_MS) {
            if (weekKey === params.lastSkippedWeek) return { status: 'none' };
            return { status: 'skip', weekKey, occurrence };
        }
        return { status: 'due', weekKey, occurrence };
    }
    return { status: 'none' };
}

export interface WeeklyReportRoundResult {
    state: WeeklyReportState;
    outcome: 'sent' | 'skipped' | 'none' | 'unavailable' | 'error';
}

export async function runWeeklyReportRound(params: {
    now: number;
    weekday: number;
    hour: number;
    state: WeeklyReportState;
    build: (weekKey: string) => Promise<RenderedWeeklyReport> | RenderedWeeklyReport;
    enqueue: (
        report: RenderedWeeklyReport,
        now: number
    ) => Promise<'sent' | 'notifications_off' | 'error'>;
}): Promise<WeeklyReportRoundResult> {
    const state: WeeklyReportState = { ...params.state };
    const due = weeklyReportDue({
        now: params.now,
        weekday: params.weekday,
        hour: params.hour,
        lastSentWeek: state.lastSentWeek,
        lastSkippedWeek: state.lastSkippedWeek,
    });
    if (due.status === 'none') return { state, outcome: 'none' };
    if (due.status === 'skip') {
        return {
            state: { ...state, lastSkippedWeek: due.weekKey, lastAttemptAt: params.now, lastError: null },
            outcome: 'skipped',
        };
    }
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
            state: { ...state, lastSentWeek: due.weekKey, lastAttemptAt: params.now, lastError: null },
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

// ==================== content ====================

export type WeeklyReportLanguage = 'de' | 'en';

export interface WeeklyReportInput {
    weekKey: string;
    incidentsRead: boolean;
    newIncidents: { high: number; medium: number; low: number };
    openIncidents: number;
    wazuhRead: boolean;
    newDevices: number;
    newPorts: number;
    newUsers: number;
    blocksRead: boolean;
    activeBlocks: number;
    automationRead: boolean;
    automation: { applied: number; limit: number; unknown: number };
    vulnerabilitiesRead: boolean;
    vulnerabilitiesSolved: number;
    vulnerabilitiesNew: number;
    vulnerabilitiesOpen: number;
    vulnerabilitiesOpenWithFix: number;
    vulnerabilitiesCriticalOpen: number;
    healthRead: boolean;
    healthProblems: string[];
    diskUsedPercent: number | null;
    daysUntilFull: number | null;
    /** Operating checks (container loops, device disks, silent monitoring). */
    ops?: {
        read: boolean;
        containerLoops: number;
        diskWarnings: number;
        silentAgents: number;
    };
    /** Names of data sources that failed, shown as missing. */
    missing: string[];
}

export interface RenderedWeeklyReport {
    title: string;
    message: string;
}

export interface AutomationResultEntry {
    status: string;
    startedAt: number;
    finishedAt: number | null;
}

/** Counts automation outcomes in [cutoff, now]; unknown includes errors. */
export function countAutomationResults(
    entries: readonly AutomationResultEntry[],
    cutoff: number,
    now: number
): { applied: number; limit: number; unknown: number } {
    const result = { applied: 0, limit: 0, unknown: 0 };
    for (const entry of entries) {
        const at = entry.finishedAt ?? entry.startedAt;
        if (!Number.isFinite(at) || at < cutoff || at > now) continue;
        if (entry.status === 'applied') result.applied += 1;
        else if (entry.status === 'limit') result.limit += 1;
        else if (entry.status === 'unknown' || entry.status === 'error') result.unknown += 1;
    }
    return result;
}

function verdictOf(input: WeeklyReportInput): 'ok' | 'attention' | 'problem' | 'unknown' {
    if (!input.incidentsRead || !input.wazuhRead || !input.healthRead) return 'unknown';
    if (input.ops && !input.ops.read) return 'unknown';
    if (
        input.healthProblems.length > 0 ||
        input.newIncidents.high > 0 ||
        input.vulnerabilitiesCriticalOpen > 0
    ) {
        return 'problem';
    }
    if (
        input.newIncidents.medium + input.newIncidents.low > 0 ||
        input.newDevices > 0 ||
        input.newPorts > 0 ||
        input.newUsers > 0 ||
        input.vulnerabilitiesNew > 0 ||
        input.vulnerabilitiesOpenWithFix > 0 ||
        (input.daysUntilFull !== null && input.daysUntilFull <= 30)
    ) {
        return 'attention';
    }
    return 'ok';
}

function suggestionsFor(input: WeeklyReportInput, de: boolean): string[] {
    const suggestions: string[] = [];
    if (input.vulnerabilitiesCriticalOpen > 0) {
        suggestions.push(
            de
                ? 'Schau dir zuerst die kritischen Schwachstellen an: Es gibt eine Aktualisierung.'
                : 'Look at the critical security holes first: an update is available.'
        );
    }
    if (input.healthProblems.length > 0) {
        suggestions.push(de ? 'Prüfe den Zustand von Wazuh (siehe oben).' : 'Check the Wazuh health (see above).');
    }
    if (input.daysUntilFull !== null && input.daysUntilFull <= 30) {
        suggestions.push(
            de
                ? `Die Platte ist in etwa ${input.daysUntilFull} Tagen voll. Räume alte Daten auf.`
                : `The disk will be full in about ${input.daysUntilFull} days. Clean up old data.`
        );
    }
    if (input.newUsers > 0) {
        suggestions.push(de ? 'Prüfe die neuen Benutzerkonten.' : 'Check the new user accounts.');
    }
    if (input.newPorts > 0) {
        suggestions.push(de ? 'Prüfe die neuen offenen Ports.' : 'Check the new open ports.');
    }
    return suggestions.slice(0, 3);
}

/**
 * Plain German or English text, verdict first, at most three suggestions.
 * Only counts and cleaned names; never secrets, commands or raw logs.
 */
export function buildWeeklyReport(
    input: WeeklyReportInput,
    lang: WeeklyReportLanguage
): RenderedWeeklyReport {
    const de = lang === 'de';
    const title = de ? `Wochenbericht ${input.weekKey}` : `Weekly report ${input.weekKey}`;
    const verdict = verdictOf(input);
    const verdictLine =
        verdict === 'ok'
            ? de
                ? 'Alles in Ordnung.'
                : 'All good.'
            : verdict === 'attention'
              ? de
                  ? 'Achte auf ein paar Dinge.'
                  : 'A few things need attention.'
              : verdict === 'problem'
                ? de
                    ? 'Es gibt etwas Wichtiges zu tun.'
                    : 'Something important needs doing.'
                : de
                  ? 'Nicht alles konnte geprüft werden (siehe unten).'
                  : 'Not everything could be checked (see below).';
    const lines: string[] = [verdictLine];

    lines.push(
        input.incidentsRead
            ? de
                ? `Neue Vorfälle: ${input.newIncidents.high} hoch, ${input.newIncidents.medium} mittel, ${input.newIncidents.low} niedrig. Offene Vorfälle: ${input.openIncidents}.`
                : `New incidents: ${input.newIncidents.high} high, ${input.newIncidents.medium} medium, ${input.newIncidents.low} low. Open incidents: ${input.openIncidents}.`
            : de
              ? 'Neue Vorfälle: nicht verfügbar.'
              : 'New incidents: not available.'
    );

    lines.push(
        input.wazuhRead
            ? de
                ? `Neue Geräte: ${input.newDevices}. Neue offene Ports: ${input.newPorts}. Neue Benutzer: ${input.newUsers}.`
                : `New devices: ${input.newDevices}. New open ports: ${input.newPorts}. New users: ${input.newUsers}.`
            : de
              ? 'Neue Geräte, Ports und Benutzer: nicht verfügbar.'
              : 'New devices, ports and users: not available.'
    );

    lines.push(
        input.blocksRead
            ? de
                ? `Aktive Sperren: ${input.activeBlocks}.`
                : `Active blocks: ${input.activeBlocks}.`
            : de
              ? 'Aktive Sperren: nicht verfügbar.'
              : 'Active blocks: not available.'
    );
    lines.push(
        input.automationRead
            ? de
                ? `Automatik: ${input.automation.applied} ausgeführt, ${input.automation.limit} am Limit, ${input.automation.unknown} unklar.`
                : `Automation: ${input.automation.applied} applied, ${input.automation.limit} at the limit, ${input.automation.unknown} unclear.`
            : de
              ? 'Automatik: nicht verfügbar.'
              : 'Automation: not available.'
    );

    lines.push(
        input.vulnerabilitiesRead
            ? de
                ? `Schwachstellen: ${input.vulnerabilitiesSolved} erledigt, ${input.vulnerabilitiesNew} neu, ${input.vulnerabilitiesOpen} offen, davon ${input.vulnerabilitiesOpenWithFix} mit Aktualisierung.`
                : `Security holes: ${input.vulnerabilitiesSolved} done, ${input.vulnerabilitiesNew} new, ${input.vulnerabilitiesOpen} open, ${input.vulnerabilitiesOpenWithFix} of them with an update.`
            : de
              ? 'Schwachstellen: nicht verfügbar.'
              : 'Security holes: not available.'
    );

    const problemNames: Record<string, { de: string; en: string }> = {
        manager: { de: 'Manager', en: 'manager' },
        indexer: { de: 'Indexer', en: 'indexer' },
        disk: { de: 'Platte', en: 'disk' },
        rules: { de: 'Regel-Updates', en: 'rules' },
        unreachable: { de: 'Verbindung', en: 'connection' },
    };
    if (input.healthRead) {
        const disk =
            input.diskUsedPercent !== null
                ? de
                    ? `Platte: ${Math.round(input.diskUsedPercent)} % belegt.`
                    : `Disk: ${Math.round(input.diskUsedPercent)}% used.`
                : de
                  ? 'Platte: nicht bekannt.'
                  : 'Disk: unknown.';
        const forecast =
            input.daysUntilFull !== null
                ? de
                    ? `Voll in etwa in ${input.daysUntilFull} Tagen.`
                    : `Full in about ${input.daysUntilFull} days.`
                : de
                  ? 'Vollmeldung: noch zu wenig Daten.'
                  : 'Full forecast: not enough data yet.';
        lines.push(
            input.healthProblems.length > 0
                ? `${disk} ${forecast} ${de ? 'Problem: ' : 'Problem: '}${cleanText(
                      input.healthProblems
                          .map(id => problemNames[id]?.[de ? 'de' : 'en'] ?? id)
                          .join(', '),
                      120
                  )}.`
                : `${disk} ${forecast}`
        );
    } else {
        lines.push(de ? 'Zustand und Speicher: nicht verfügbar.' : 'Health and storage: not available.');
    }

    if (input.ops) {
        if (!input.ops.read) {
            lines.push(de ? 'Betriebsprüfungen: nicht verfügbar.' : 'Operating checks: not available.');
        } else if (input.ops.containerLoops + input.ops.diskWarnings + input.ops.silentAgents > 0) {
            lines.push(
                de
                    ? `Betrieb: ${input.ops.containerLoops} Container-Schleifen, ${input.ops.diskWarnings} Speicherwarnungen, ${input.ops.silentAgents} Geräte mit stiller Überwachung.`
                    : `Operations: ${input.ops.containerLoops} container loops, ${input.ops.diskWarnings} storage warnings, ${input.ops.silentAgents} devices with silent monitoring.`
            );
        }
    }

    for (const name of input.missing.slice(0, 6)) {
        lines.push(`${cleanText(name, 80)}: ${de ? 'nicht verfügbar' : 'not available'}.`);
    }

    const suggestions = suggestionsFor(input, de);
    if (suggestions.length > 0) {
        lines.push(de ? 'Vorschläge:' : 'Suggestions:');
        for (const suggestion of suggestions) lines.push(`- ${suggestion}`);
    }
    return { title, message: lines.join('\n') };
}

// ==================== channel length limits ====================

export const CHANNEL_TEXT_LIMITS: Record<string, number> = {
    telegram: 4096,
    ntfy: 4000,
    webhook: 4000,
};

/** Smallest text limit of the enabled channels (4000 when unknown). */
export function weeklyReportLimitForChannels(channels: readonly string[]): number {
    let limit = 4000;
    for (const channel of channels) {
        const value = CHANNEL_TEXT_LIMITS[channel];
        if (typeof value === 'number') limit = Math.min(limit, value);
    }
    return limit;
}

/** Shortens at the end of a line, never in the middle of a word. */
export function fitWeeklyReport(report: RenderedWeeklyReport, maxLength: number): RenderedWeeklyReport {
    if (report.message.length <= maxLength) return report;
    const lines = report.message.split('\n');
    let message = '';
    for (const line of lines) {
        const next = message ? `${message}\n${line}` : line;
        if (next.length > maxLength) break;
        message = next;
    }
    return { title: report.title.slice(0, 120), message: message || report.title.slice(0, maxLength) };
}

// ==================== file storage ====================

function configPathFor(): string {
    if (typeof window !== 'undefined') {
        throw new Error('Weekly report config can only be accessed server-side');
    }
    if (existsSync('/app/data_mount')) return '/app/data_mount/weekly-report-config.json';
    return path.resolve(process.cwd(), '..', 'data', 'weekly-report-config.json');
}

function statePathFor(): string {
    if (typeof window !== 'undefined') {
        throw new Error('Weekly report state can only be accessed server-side');
    }
    if (existsSync('/app/data_mount')) return '/app/data_mount/weekly-report-state.json';
    return path.resolve(process.cwd(), '..', 'data', 'weekly-report-state.json');
}

export function getWeeklyReportConfigPath(): string {
    return configPathFor();
}

export function getWeeklyReportStatePath(): string {
    return statePathFor();
}

async function writeJsonFile(filePath: string, value: unknown): Promise<void> {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const tempPath = `${filePath}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
    await fs.writeFile(tempPath, JSON.stringify(value, null, 2), { encoding: 'utf-8', mode: 0o600 });
    await fs.chmod(tempPath, 0o600).catch(() => undefined);
    await fs.rename(tempPath, filePath);
    await fs.chmod(filePath, 0o600).catch(() => undefined);
}

export async function loadWeeklyReportConfig(
    filePath: string = configPathFor()
): Promise<WeeklyReportConfig> {
    let raw: string;
    try {
        raw = await fs.readFile(filePath, 'utf-8');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return getDefaultWeeklyReportConfig();
        throw error;
    }
    // Damaged JSON raises; never overwrite with defaults.
    const merged = mergeWeeklyReportConfig(getDefaultWeeklyReportConfig(), JSON.parse(raw));
    return 'error' in merged ? getDefaultWeeklyReportConfig() : merged.config;
}

export async function saveWeeklyReportConfig(
    config: WeeklyReportConfig,
    filePath: string = configPathFor()
): Promise<void> {
    await writeJsonFile(filePath, config);
}

export async function loadWeeklyReportState(
    filePath: string = statePathFor()
): Promise<WeeklyReportState> {
    let raw: string;
    try {
        raw = await fs.readFile(filePath, 'utf-8');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return emptyWeeklyReportState();
        throw error;
    }
    return restoreWeeklyReportState(JSON.parse(raw));
}

type LockMap = Map<string, Promise<void>>;

function getLocks(): LockMap {
    const scoped = globalThis as typeof globalThis & { __weeklyReportLocks?: LockMap };
    if (!scoped.__weeklyReportLocks) scoped.__weeklyReportLocks = new Map();
    return scoped.__weeklyReportLocks;
}

async function withLock<T>(key: string, task: () => Promise<T>): Promise<T> {
    const locks = getLocks();
    const previous = locks.get(key) ?? Promise.resolve();
    const run = previous.then(task, task);
    const settled = run.then(
        () => undefined,
        () => undefined
    );
    locks.set(key, settled);
    try {
        return await run;
    } finally {
        if (locks.get(key) === settled) locks.delete(key);
    }
}

export async function updateWeeklyReportState(
    fn: (state: WeeklyReportState) => WeeklyReportState | null | Promise<WeeklyReportState | null>,
    filePath: string = statePathFor()
): Promise<WeeklyReportState | null> {
    return withLock(filePath, async () => {
        const current = await loadWeeklyReportState(filePath);
        const next = await fn(current);
        if (next === null) return null;
        const pruned = restoreWeeklyReportState(next);
        await writeJsonFile(filePath, pruned);
        return pruned;
    });
}
