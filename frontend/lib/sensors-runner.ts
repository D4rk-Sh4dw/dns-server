// Orchestration of the sensor page ("Fallen & Protokolle").
//
// Each part is independent: one failing backend never stops another part. The
// findings are written to the security state BEFORE the sensor state, so a
// crash repeats the part instead of losing a finding; the merge key of
// applyFindings prevents a doubled incident.
//
// This module only observes. It never imports response-actions and never
// changes a device, AdGuard, OPNsense or a DNS record.

import { randomUUID } from 'node:crypto';

import { isBuildPhase } from './build-phase.ts';
import { loadDeviceInventory } from './device-inventory';
import { deviceFor } from './device-for.ts';
import type { DeviceInventoryFile } from './device-types';
import { loadExposureConfig } from './exposure-config';
import { loadExposureState } from './exposure-state';
import { getExposurePartFinishedAt, isExposurePartRunning } from './exposure-runner';
import type { ExposurePart } from './exposure-types';
import { loadNotificationConfig } from './notification-config';
import { enqueueWeeklyReport } from './notification-monitor';
import { fetchFlowSourceTotals } from './opnsense';
import { loadOpnsenseConfig } from './opnsense-config';
import type { OPNsenseConfig } from './opnsense';
import { readActiveBlockCount } from './sensors-blocks.ts';
import { loadSensorsConfig } from './sensors-config';
import {
    HONEYPOT_SERVICE_DEFS,
    type HoneypotService,
    type HoneypotSourceState,
    type SensorPartStatus,
    type SensorsConfig,
    type SensorsStateFile,
} from './sensors-types';
import { loadSensorsState, updateSensorsState } from './sensors-state.ts';
import { getHoneypotManager } from './sensors-honeypot.ts';
import type { HoneypotEntry } from './sensors-honeypot.ts';
import { getSyslogReceiver } from './sensors-syslog.ts';
import type { SyslogLoginEvent } from './sensors-syslog.ts';
import {
    DAY_MS,
    dayKeyToMs,
    formatBytesDe,
    ingestUploadDay,
    loadInventoryForUploads,
    startOfUtcDay,
    uploadsDueDays,
    utcDayKey,
} from './sensors-uploads.ts';
import {
    buildWeeklyReport,
    buildWazuhReportLine,
    isExpiringCertificate,
    isNewPort,
    isNewPortForward,
    isUnapprovedDevice,
    isoWeekKey,
    processTimeZone,
    runWeeklyReportRound,
    zonedParts,
    type RenderedWeeklyReport,
    type ReportLanguage,
    type WazuhReportLine,
} from './sensors-report.ts';
import { loadWazuhConfig } from './wazuh-config';
import { loadWazuhOverview } from './wazuh-client';
import { loadWazuhInsightsState } from './wazuh-insights-state.ts';
import { applyFindings, loadSecurityState, updateSecurityState } from './security-store';
import { restoreDetectorState } from './security-rules';
import { loadSecurityConfig } from './security-config';
import type { Finding, Incident, Severity } from './security-types';

const UPLOAD_RETRY_MS = 5 * 60 * 1000;
const PART_STATUS_INTERVAL_MS = 60 * 1000;
const MAX_HONEYPOT_SOURCES = 1000;
const MAX_SYSLOG_SENDERS = 500;
const EXPIRING_CERTIFICATE_MS = 30 * DAY_MS;
/** A slow Wazuh must never hold the weekly report. */
const WAZUH_REPORT_TIMEOUT_MS = 20 * 1000;

type RunGuard = { running: boolean };

function getGuard(): RunGuard {
    const scoped = globalThis as typeof globalThis & { __dnsSensorsGuard?: RunGuard };
    if (!scoped.__dnsSensorsGuard) scoped.__dnsSensorsGuard = { running: false };
    return scoped.__dnsSensorsGuard;
}

const SAFE_ERROR_CODES: ReadonlySet<string> = new Set([
    'address_in_use',
    'invalid_allowed_sources',
    'invalid_response',
    'inventory_unavailable',
    'listener_error',
    'missing_permission',
    'monitor_disabled',
    'no_data',
    'not_configured',
    'notifications_off',
    'receiver_error',
    'sensors_state_corrupt',
    'timeout',
    'unreachable',
]);

function errorCode(error: unknown): string {
    if (error instanceof Error && SAFE_ERROR_CODES.has(error.message)) return error.message;
    return 'error';
}

/** Writes findings to the security state, but only while the monitor is on. */
async function persistFindings(findings: Finding[], now: number): Promise<void> {
    if (findings.length === 0) return;
    const security = await loadSecurityConfig();
    if (!security.enabled) return;

    await updateSecurityState(restoreDetectorState, state =>
        applyFindings({
            state,
            findings,
            newDomains: [],
            retentionDays: security.retentionDays,
            now,
            createId: () => randomUUID(),
        })
    );
}

function honeypotFindings(
    entries: HoneypotEntry[],
    inventory: DeviceInventoryFile,
    now: number
): Finding[] {
    return entries.map(entry => {
        const device = deviceFor(inventory, entry.source, now);
        const definition = HONEYPOT_SERVICE_DEFS[entry.service];
        const details: Record<string, string | number | boolean> = {
            service: entry.service,
            port: definition.targetPort,
            hits: entry.count,
        };
        if (entry.masked) {
            details.sourceMasked = true;
            details.source = 'Absender nicht erkennbar (über den Docker-Host)';
        }
        return {
            type: 'honeypotHit',
            severity: 'high',
            deviceKey: device.key,
            deviceName: device.name,
            ip: device.ip,
            subject: entry.service,
            details,
            timeMs: entry.lastSeen,
            count: entry.count,
        };
    });
}

function syslogFindings(
    events: SyslogLoginEvent[],
    inventory: DeviceInventoryFile,
    now: number
): Finding[] {
    return events.map(event => {
        const device = deviceFor(inventory, event.sender, now);
        return {
            type: 'syslogLogin',
            severity: event.severity,
            deviceKey: device.key,
            deviceName: device.name,
            ip: device.ip,
            subject: event.attacker,
            details: {
                sender: event.sender,
                failures: event.failures,
                success: event.success,
            },
            timeMs: event.timeMs,
            count: 1,
        };
    });
}

async function loadInventorySafe(): Promise<DeviceInventoryFile> {
    try {
        return await loadDeviceInventory();
    } catch {
        return { version: 1, createdAt: null, devices: {} };
    }
}

function partStatusDue(previous: SensorPartStatus, now: number): boolean {
    return previous.lastRunAt === null || now - previous.lastRunAt >= PART_STATUS_INTERVAL_MS;
}

function partStatus(
    previous: SensorPartStatus,
    now: number,
    options: { enabled: boolean; monitorEnabled: boolean; error: string | null }
): SensorPartStatus {
    if (!options.monitorEnabled) {
        return { ...previous, lastRunAt: now, lastError: 'monitor_disabled' };
    }
    if (!options.enabled) {
        return { ...previous, lastRunAt: now, lastError: null };
    }
    return {
        lastRunAt: now,
        lastSuccessAt: options.error ? previous.lastSuccessAt : now,
        lastError: options.error,
    };
}

function pruneHoneypotSources(
    sources: Record<string, HoneypotSourceState>
): Record<string, HoneypotSourceState> {
    const entries = Object.entries(sources);
    if (entries.length <= MAX_HONEYPOT_SOURCES) return sources;
    entries.sort((a, b) => b[1].lastSeen - a[1].lastSeen);
    const result: Record<string, HoneypotSourceState> = {};
    for (const [key, value] of entries.slice(0, MAX_HONEYPOT_SOURCES)) {
        Object.defineProperty(result, key, {
            value,
            enumerable: true,
            configurable: true,
            writable: true,
        });
    }
    return result;
}

// ==================== honeypot ====================

async function runHoneypotStep(
    config: SensorsConfig,
    monitorEnabled: boolean,
    now: number
): Promise<void> {
    const manager = getHoneypotManager();
    const before = await loadSensorsState();

    const baseline: Partial<Record<HoneypotService, number>> = {};
    for (const [service, state] of Object.entries(before.honeypot.services)) {
        baseline[service as HoneypotService] = state.hits;
    }
    manager.seedHits(baseline);
    manager.configurePortCheck(
        () => isExposurePartRunning('portScan'),
        () => getExposurePartFinishedAt('portScan')
    );

    await manager.apply({
        enabled: monitorEnabled && config.honeypot.enabled,
        services: config.honeypot.services,
        ignoredSources: config.honeypot.ignoredSources,
    });

    const entries = manager.flush(now);
    const statuses = manager.getStatuses();
    const inventory = entries.length > 0 ? await loadInventorySafe() : null;
    const firstServiceError = config.honeypot.services
        .map(service => statuses[service].lastError)
        .find(error => error !== null) ?? null;

    try {
        if (inventory) await persistFindings(honeypotFindings(entries, inventory, now), now);

        await updateSensorsState(state => {
        const services = {} as typeof state.honeypot.services;
        for (const service of Object.keys(state.honeypot.services) as HoneypotService[]) {
            services[service] = {
                ...statuses[service],
                // The manager starts empty after a restart; keep the stored time.
                lastHitAt: statuses[service].lastHitAt ?? state.honeypot.services[service].lastHitAt,
            };
        }

        const sources = { ...state.honeypot.sources };
        for (const entry of entries) {
            const key = `${entry.service}|${entry.source}`;
            const previous = sources[key];
            Object.defineProperty(sources, key, {
                value: previous
                    ? {
                          service: entry.service,
                          source: entry.source,
                          count: previous.count + entry.count,
                          firstSeen: Math.min(previous.firstSeen, entry.firstSeen),
                          lastSeen: Math.max(previous.lastSeen, entry.lastSeen),
                      }
                    : {
                          service: entry.service,
                          source: entry.source,
                          count: entry.count,
                          firstSeen: entry.firstSeen,
                          lastSeen: entry.lastSeen,
                      },
                enumerable: true,
                configurable: true,
                writable: true,
            });
        }

        const honeypot = { services, sources: pruneHoneypotSources(sources) };
        // A hit counts in memory and is written at most once per minute. The
        // status timestamp follows the same rhythm, so a quiet honeypot does
        // not rewrite the file every ten seconds.
        const part =
            partStatusDue(state.parts.honeypot, now) ||
            state.parts.honeypot.lastError !== firstServiceError
                ? partStatus(state.parts.honeypot, now, {
                      enabled: config.honeypot.enabled,
                      monitorEnabled,
                      error: firstServiceError,
                  })
                : state.parts.honeypot;
        const changed =
            entries.length > 0 ||
            JSON.stringify(honeypot) !== JSON.stringify(state.honeypot) ||
            JSON.stringify(part) !== JSON.stringify(state.parts.honeypot);
        if (!changed) return null;
        return { ...state, honeypot, parts: { ...state.parts, honeypot: part } };
        });
    } catch (error) {
        // A failed finding/state write must not lose the observed hits.
        if (entries.length > 0) manager.restoreEntries(entries);
        throw error;
    }
}

// ==================== syslog ====================

async function runSyslogStep(
    config: SensorsConfig,
    monitorEnabled: boolean,
    now: number
): Promise<void> {
    const receiver = getSyslogReceiver();

    await receiver.apply({
        enabled: monitorEnabled && config.syslog.enabled,
        allowedSources: config.syslog.allowedSources,
        now,
    });
    const status = receiver.getStatus();
    const flushed = receiver.flush(now);
    const inventory = flushed.events.length > 0 ? await loadInventorySafe() : null;

    try {
        if (inventory) await persistFindings(syslogFindings(flushed.events, inventory, now), now);

        await updateSensorsState(state => {
        const senders = { ...state.syslog.senders };
        for (const delta of flushed.senders) {
            const previous = senders[delta.sender];
            Object.defineProperty(senders, delta.sender, {
                value: {
                    lastSeen: Math.max(previous?.lastSeen ?? 0, delta.lastSeen),
                    messages: (previous?.messages ?? 0) + delta.messages,
                    failedLogins: (previous?.failedLogins ?? 0) + delta.failedLogins,
                },
                enumerable: true,
                configurable: true,
                writable: true,
            });
        }
        let pruned = senders;
        if (Object.keys(senders).length > MAX_SYSLOG_SENDERS) {
            const entries = Object.entries(senders).sort((a, b) => b[1].lastSeen - a[1].lastSeen);
            pruned = {};
            for (const [key, value] of entries.slice(0, MAX_SYSLOG_SENDERS)) {
                Object.defineProperty(pruned, key, {
                    value,
                    enumerable: true,
                    configurable: true,
                    writable: true,
                });
            }
        }

        const dropped = {
            disallowed: state.syslog.dropped.disallowed + flushed.dropped.disallowed,
            oversize: state.syslog.dropped.oversize + flushed.dropped.oversize,
            rateLimited: state.syslog.dropped.rateLimited + flushed.dropped.rateLimited,
        };
        const syslog = {
            senders: pruned,
            lastMessageAt: status.lastMessageAt ?? state.syslog.lastMessageAt,
            dropped,
        };
        const part =
            partStatusDue(state.parts.syslog, now) ||
            state.parts.syslog.lastError !== status.lastError
                ? partStatus(state.parts.syslog, now, {
                      enabled: config.syslog.enabled,
                      monitorEnabled,
                      error: status.lastError,
                  })
                : state.parts.syslog;
        const changed =
            flushed.senders.length > 0 ||
            flushed.dropped.disallowed + flushed.dropped.oversize + flushed.dropped.rateLimited > 0 ||
            JSON.stringify(syslog) !== JSON.stringify(state.syslog) ||
            JSON.stringify(part) !== JSON.stringify(state.parts.syslog);
        if (!changed) return null;
        return { ...state, syslog, parts: { ...state.parts, syslog: part } };
        });
    } catch (error) {
        // A failed finding/state write must not lose the flushed batch.
        receiver.restoreFlushed(flushed);
        throw error;
    }
}

// ==================== uploads ====================

function uploadErrorCode(error: unknown): string {
    if (error instanceof Error && 'status' in error) {
        const status = (error as { status?: unknown }).status;
        if (status === 401 || status === 403) return 'missing_permission';
        if (status === 404) return 'not_supported';
    }
    if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
        return 'timeout';
    }
    return 'unreachable';
}

async function recordUploadPart(now: number, error: string | null): Promise<void> {
    await updateSensorsState(state => {
        const part = partStatus(state.parts.uploads, now, {
            enabled: true,
            monitorEnabled: true,
            error,
        });
        if (JSON.stringify(part) === JSON.stringify(state.parts.uploads)) return null;
        return { ...state, parts: { ...state.parts, uploads: part } };
    });
}

async function runUploadsStep(
    config: SensorsConfig,
    monitorEnabled: boolean,
    now: number
): Promise<void> {
    if (!monitorEnabled || !config.uploads.enabled) return;

    const state = await loadSensorsState();
    if (
        state.parts.uploads.lastRunAt !== null &&
        now - state.parts.uploads.lastRunAt < UPLOAD_RETRY_MS
    ) {
        return;
    }

    let opnsense: OPNsenseConfig | null;
    try {
        opnsense = await loadOpnsenseConfig();
    } catch {
        await recordUploadPart(now, 'not_configured');
        return;
    }
    if (!opnsense) {
        await recordUploadPart(now, 'not_configured');
        return;
    }

    let due: string[];
    try {
        due = uploadsDueDays({ now, lastProcessedDay: state.uploads.lastProcessedDay });
    } catch {
        await recordUploadPart(now, 'error');
        return;
    }
    if (due.length === 0) return;

    const inventoryLoad = await loadInventoryForUploads(() => loadDeviceInventory());
    if (!inventoryLoad.ok) {
        await recordUploadPart(now, inventoryLoad.code);
        return;
    }
    const inventory = inventoryLoad.inventory;

    for (const day of due) {
        const dayStart = dayKeyToMs(day);
        if (dayStart === null) continue;
        let raw: unknown;
        try {
            raw = await fetchFlowSourceTotals(
                opnsense,
                Math.floor(dayStart / 1000),
                Math.floor((dayStart + DAY_MS) / 1000)
            );
        } catch (error) {
            await recordUploadPart(now, uploadErrorCode(error));
            return;
        }

        const ingested = ingestUploadDay({
            existing: (await loadSensorsState()).uploads.days,
            day,
            raw,
            inventory,
            now,
        });

        if (ingested.status === 'no_data') {
            // NetFlow is probably off. Keep every stored day untouched.
            await updateSensorsState(current => ({
                ...current,
                uploads: { ...current.uploads, lastProcessedDay: day },
                parts: {
                    ...current.parts,
                    uploads: partStatus(current.parts.uploads, now, {
                        enabled: true,
                        monitorEnabled: true,
                        error: 'no_data',
                    }),
                },
            }));
            return;
        }
        if (ingested.status === 'invalid_response') {
            await recordUploadPart(now, 'invalid_response');
            return;
        }

        await persistFindings(ingested.findings, now);
        await updateSensorsState(current => ({
            ...current,
            uploads: { days: ingested.days, lastProcessedDay: day },
            parts: {
                ...current.parts,
                uploads: partStatus(current.parts.uploads, now, {
                    enabled: true,
                    monitorEnabled: true,
                    error: null,
                }),
            },
        }));
    }
}

// ==================== weekly report ====================

interface ReportGather {
    data: Parameters<typeof buildWeeklyReport>[0];
    channelsActive: boolean;
}

function localized(
    lang: ReportLanguage,
    de: string,
    en: string
): string {
    return lang === 'de' ? de : en;
}

/**
 * The Wazuh counters for the report. null when Wazuh is not configured (then
 * the report has no line), `read:false` when the answer took too long.
 */
async function loadWazuhReportLine(now: number): Promise<WazuhReportLine | null> {
    const config = await loadWazuhConfig().catch(() => null);
    if (!config) return null;

    let timer: NodeJS.Timeout | null = null;
    try {
        const mutes = await loadWazuhInsightsState()
            .then(state => state.mutes)
            .catch(() => []);
        const overview = await Promise.race([
            loadWazuhOverview(config, now, { mutes }),
            new Promise<never>((_, reject) => {
                timer = setTimeout(
                    () => reject(new Error('timeout')),
                    WAZUH_REPORT_TIMEOUT_MS
                );
            }),
        ]);
        return buildWazuhReportLine(overview, now);
    } catch {
        return {
            read: false,
            devices: 0,
            silent: 0,
            importantGroups: 0,
            vulnerablePrograms: 0,
        };
    } finally {
        if (timer) clearTimeout(timer);
    }
}

async function gatherReport(
    now: number,
    weekKey: string,
    lang: ReportLanguage
): Promise<ReportGather> {
    const cutoff = now - 7 * DAY_MS;

    const [securityConfig, securityState, exposureConfig, exposureState, inventory, sensorsState, notificationConfig, sensorConfig] =
        await Promise.all([
            loadSecurityConfig().catch(() => null),
            loadSecurityState(restoreDetectorState).catch(() => null),
            loadExposureConfig().catch(() => null),
            loadExposureState().catch(() => null),
            loadDeviceInventory().catch(() => null),
            loadSensorsState().catch(() => null),
            loadNotificationConfig().catch(() => null),
            loadSensorsConfig().catch(() => null),
        ]);

    let activeBlocks = 0;
    let blocksRead = true;
    try {
        activeBlocks = await readActiveBlockCount();
    } catch {
        blocksRead = false;
    }

    const incidentsRead = securityState !== null;
    const devicesRead = inventory !== null;
    const exposureRead = exposureConfig !== null && exposureState !== null;
    const uploadsRead = sensorsState !== null;

    const incidents: Incident[] = securityState?.incidents ?? [];
    const newIncidents: Record<Severity, number> = { low: 0, medium: 0, high: 0 };
    for (const incident of incidents) {
        if (incident.firstSeen < cutoff) continue;
        newIncidents[incident.severity] += 1;
    }
    const openIncidents = incidents.filter(incident => incident.status === 'open').length;

    let newDevices = 0;
    for (const device of Object.values(inventory?.devices ?? {})) {
        if (isUnapprovedDevice(device.approval, device.baseline)) newDevices += 1;
    }

    const notChecked: string[] = [];
    const off = (label: string) => notChecked.push(`${label} (${localized(lang, 'aus', 'off')})`);
    const failed = (label: string) => notChecked.push(`${label} (${localized(lang, 'Fehler', 'error')})`);

    if (!incidentsRead) {
        failed(localized(lang, 'Sicherheitsvorfälle', 'Security incidents'));
    }
    if (!securityConfig) {
        failed(localized(lang, 'Sicherheitsmonitor', 'Security monitor'));
    } else if (!securityConfig.enabled) {
        off(localized(lang, 'Sicherheitsmonitor', 'Security monitor'));
    }

    if (!devicesRead) failed(localized(lang, 'Geräteliste', 'Device inventory'));

    if (!sensorConfig) {
        failed(localized(lang, 'Fallen & Protokolle', 'Honeypots & logs'));
    } else {
        if (!sensorConfig.honeypot.enabled) off('Honeypot');
        else if (sensorsState?.parts.honeypot.lastError) failed('Honeypot');

        if (!sensorConfig.syslog.enabled || sensorConfig.syslog.allowedSources.length === 0) {
            off(localized(lang, 'Protokolle', 'Logs'));
        } else if (sensorsState?.parts.syslog.lastError) {
            failed(localized(lang, 'Protokolle', 'Logs'));
        }

        if (!sensorConfig.uploads.enabled) off(localized(lang, 'Datenmengen', 'Uploads'));
        else if (!uploadsRead || sensorsState?.parts.uploads.lastError) {
            failed(localized(lang, 'Datenmengen', 'Uploads'));
        }
    }

    const exposureLabels: Record<ExposurePart, [string, string]> = {
        portScan: ['Offene Dienste', 'Open services'],
        certificates: ['Zertifikate', 'Certificates'],
        portForwards: ['Portweiterleitungen', 'Port forwards'],
        danglingDns: ['Verwaiste DNS-Einträge', 'Dangling DNS'],
        transparency: ['Zertifikats-Transparenz', 'Certificate transparency'],
    };
    if (exposureConfig && exposureState) {
        for (const part of Object.keys(exposureLabels) as ExposurePart[]) {
            const enabled =
                part === 'portScan'
                    ? exposureConfig.portScan.enabled
                    : part === 'certificates'
                      ? exposureConfig.certificates.enabled
                      : part === 'portForwards'
                        ? exposureConfig.portForwards.enabled
                        : part === 'danglingDns'
                          ? exposureConfig.danglingDns.enabled
                          : exposureConfig.transparency.enabled;
            const label = localized(lang, exposureLabels[part][0], exposureLabels[part][1]);
            if (!enabled) off(label);
            else if (exposureState.parts[part]?.lastError) failed(label);
        }
    } else {
        failed(localized(lang, 'Netzprüfung', 'Exposure check'));
    }

    if (!blocksRead) failed(localized(lang, 'Manuelle Sperren', 'Manual blocks'));

    let newOpenPorts = 0;
    for (const device of Object.values(exposureState?.devices ?? {})) {
        for (const port of device.ports) {
            if (isNewPort(port.firstSeen, device.baselineAt, cutoff)) newOpenPorts += 1;
        }
    }
    let newPortForwards = 0;
    const forwardBaseline = exposureState?.portForwards.baselineAt ?? null;
    for (const forward of exposureState?.portForwards.entries ?? []) {
        if (isNewPortForward(forward.firstSeen, forwardBaseline, cutoff)) newPortForwards += 1;
    }

    let expiringCertificates = 0;
    for (const certificate of exposureState?.certificates ?? []) {
        if (isExpiringCertificate(certificate.validTo, now, EXPIRING_CERTIFICATE_MS)) {
            expiringCertificates += 1;
        }
    }

    const weekAgo = utcDayKey(now - 7 * DAY_MS);
    const totals = new Map<string, number>();
    for (const entry of sensorsState?.uploads.days ?? []) {
        if (entry.day < weekAgo) continue;
        totals.set(entry.deviceKey, (totals.get(entry.deviceKey) ?? 0) + entry.bytes);
    }
    const uploads = [...totals.entries()]
        .map(([deviceKey, bytes]) => {
            const device = inventory?.devices[deviceKey];
            return {
                name: device?.customName || device?.observedName || deviceKey,
                bytes,
            };
        })
        .filter(entry => entry.bytes > 0)
        .sort((a, b) => b.bytes - a.bytes)
        .slice(0, 3);

    const channelsActive =
        notificationConfig !== null &&
        notificationConfig.enabled &&
        (notificationConfig.ntfy.enabled ||
            notificationConfig.telegram.enabled ||
            notificationConfig.webhook.enabled);

    const wazuh = await loadWazuhReportLine(now);

    return {
        data: {
            weekKey,
            incidentsRead,
            devicesRead,
            blocksRead,
            exposureRead,
            uploadsRead,
            newIncidents,
            openIncidents,
            newDevices,
            activeBlocks,
            newOpenPorts,
            newPortForwards,
            expiringCertificates,
            uploads,
            wazuh,
            notChecked,
        },
        channelsActive,
    };
}

function currentWeekKey(now: number): string {
    return isoWeekKey(zonedParts(now, processTimeZone()));
}

async function runReportStep(
    config: SensorsConfig,
    monitorEnabled: boolean,
    now: number
): Promise<void> {
    if (!monitorEnabled || !config.report.enabled) return;

    const state = await loadSensorsState();
    const language: ReportLanguage = (await loadNotificationConfig().catch(() => null))?.language === 'de'
        ? 'de'
        : 'en';

    const result = await runWeeklyReportRound({
        now,
        weekday: config.report.weekday,
        hour: config.report.hour,
        timeZone: processTimeZone(),
        state: state.report,
        build: async weekKey => {
            const gathered = await gatherReport(now, weekKey, language);
            return buildWeeklyReport(gathered.data, language);
        },
        enqueue: async (report: RenderedWeeklyReport) => enqueueWeeklyReport(report, now),
    });

    if (result.outcome === 'none') return;

    await updateSensorsState(current => ({
        ...current,
        report: result.state,
        parts: {
            ...current.parts,
            report: partStatus(current.parts.report, now, {
                enabled: true,
                monitorEnabled: true,
                error:
                    result.outcome === 'sent' || result.outcome === 'skipped'
                        ? null
                        : result.state.lastError ?? 'error',
            }),
        },
    }));
}

// ==================== public entry points ====================

/**
 * The ten-second background job: applies the config to both listeners, flushes
 * their counters and runs the daily jobs when due. Returns the parts it ran.
 */
export async function runSensorsReconcile(
    now: number = Date.now()
): Promise<Array<'honeypot' | 'syslog' | 'uploads' | 'report'>> {
    if (isBuildPhase()) return [];
    const guard = getGuard();
    if (guard.running) return [];
    guard.running = true;

    const ran: Array<'honeypot' | 'syslog' | 'uploads' | 'report'> = [];
    try {
        const [config, security] = await Promise.all([loadSensorsConfig(), loadSecurityConfig()]);
        const monitorEnabled = security.enabled;

        try {
            await runHoneypotStep(config, monitorEnabled, now);
            ran.push('honeypot');
        } catch (error) {
            console.warn('[Sensors] Honeypot step failed:', errorCode(error));
        }
        try {
            await runSyslogStep(config, monitorEnabled, now);
            ran.push('syslog');
        } catch (error) {
            console.warn('[Sensors] Syslog step failed:', errorCode(error));
        }
        try {
            await runUploadsStep(config, monitorEnabled, now);
            ran.push('uploads');
        } catch (error) {
            console.warn('[Sensors] Uploads step failed:', errorCode(error));
        }
        try {
            await runReportStep(config, monitorEnabled, now);
            ran.push('report');
        } catch (error) {
            console.warn('[Sensors] Report step failed:', errorCode(error));
        }
    } catch {
        console.warn('[Sensors] State or config unreadable, skipping this round');
    } finally {
        guard.running = false;
    }
    return ran;
}

/** Closes the honeypot and syslog listeners (stopBackgroundJobs). */
export async function stopSensors(): Promise<void> {
    const { stopHoneypot } = await import('./sensors-honeypot.ts');
    const { stopSyslog } = await import('./sensors-syslog.ts');
    await Promise.all([stopHoneypot(), stopSyslog()]);
}

export interface SensorsOverview {
    config: SensorsConfig;
    state: SensorsStateFile;
    monitorEnabled: boolean;
    notifications: {
        enabled: boolean;
        channelsActive: boolean;
        language: ReportLanguage;
    };
    /** Process time zone of the container; the report uses it. */
    timeZone: string;
    devices: Array<{ key: string; name: string; address: string }>;
    generatedAt: number;
}

/** Browser-safe answer of GET /api/sensors. Never contains raw log lines. */
export async function getSensorsOverview(): Promise<SensorsOverview> {
    const [config, state, security, notification, inventory] = await Promise.all([
        loadSensorsConfig(),
        loadSensorsState(),
        loadSecurityConfig(),
        loadNotificationConfig().catch(() => null),
        loadInventorySafe(),
    ]);

    const channelsActive =
        notification !== null &&
        notification.enabled &&
        (notification.ntfy.enabled || notification.telegram.enabled || notification.webhook.enabled);

    const devices = Object.values(inventory.devices)
        .sort((a, b) => a.key.localeCompare(b.key))
        .map(device => ({
            key: device.key,
            name: device.customName || device.observedName || device.key,
            address: device.ips[0]?.address ?? '',
        }));

    return {
        config,
        state,
        monitorEnabled: security.enabled,
        notifications: {
            enabled: notification?.enabled ?? false,
            channelsActive,
            language: notification?.language === 'de' ? 'de' : 'en',
        },
        timeZone: processTimeZone(),
        devices,
        generatedAt: Date.now(),
    };
}

export interface ReportPreview {
    title: string;
    message: string;
    weekKey: string;
    channelsActive: boolean;
    language: ReportLanguage;
}

/** GET /api/sensors/report-preview: renders the text, sends nothing. */
export async function getReportPreview(now: number = Date.now()): Promise<ReportPreview> {
    const notification = await loadNotificationConfig().catch(() => null);
    const language: ReportLanguage = notification?.language === 'de' ? 'de' : 'en';
    const weekKey = currentWeekKey(now);
    const gathered = await gatherReport(now, weekKey, language);
    const rendered = buildWeeklyReport(gathered.data, language);
    return {
        ...rendered,
        weekKey,
        channelsActive: gathered.channelsActive,
        language,
    };
}

/** Exposes the German size formatter to the page through one place. */
export { formatBytesDe, startOfUtcDay };
