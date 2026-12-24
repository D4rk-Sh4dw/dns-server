// Gathers the weekly-report data and sends it through the existing
// notification outbox. Every source is fault-isolated: a failing source is
// named as missing and never breaks the other parts or looks like "all good".

import { isBuildPhase } from './build-phase.ts';
import { loadNotificationConfig } from './notification-config.ts';
import { enqueueWeeklyReport } from './notification-monitor.ts';
import { loadResponseRuleLog } from './response-automation-runner.ts';
import { readActiveBlockCount } from './sensors-blocks.ts';
import { restoreDetectorState } from './security-rules.ts';
import { loadSecurityConfig } from './security-config.ts';
import { loadSecurityState } from './security-store.ts';
import { loadWazuhConfig } from './wazuh-config.ts';
import {
    fetchVulnerabilityRecords,
    fetchWazuhAgents,
    fetchWazuhHealth,
} from './wazuh-client.ts';
import { loadWazuhDeviceState } from './wazuh-device-state.ts';
import { loadWazuhOpsState } from './wazuh-ops-state.ts';
import { loadWazuhVulnerabilityState } from './wazuh-vulnerability-state.ts';
import { buildVulnerabilityTasks } from './wazuh-vulnerabilities.ts';
import {
    buildWeeklyReport,
    countAutomationResults,
    fitWeeklyReport,
    isoWeekKeyFor,
    loadWeeklyReportConfig,
    loadWeeklyReportState,
    runWeeklyReportRound,
    updateWeeklyReportState,
    weeklyReportLimitForChannels,
    type WeeklyReportInput,
    type WeeklyReportLanguage,
    type RenderedWeeklyReport,
} from './weekly-report.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

function enabledChannels(config: {
    ntfy: { enabled: boolean };
    telegram: { enabled: boolean };
    webhook: { enabled: boolean };
}): string[] {
    return ['ntfy', 'telegram', 'webhook'].filter(channel => config[channel as 'ntfy'].enabled);
}

async function safely<T>(fn: () => Promise<T>): Promise<T | null> {
    try {
        return await fn();
    } catch {
        return null;
    }
}

export async function gatherWeeklyReportData(
    now: number,
    weekKey: string,
    lang: WeeklyReportLanguage
): Promise<WeeklyReportInput> {
    const cutoff = now - 7 * DAY_MS;
    const missing: string[] = [];
    const missingLabel = (de: string, en: string) => missing.push(lang === 'de' ? de : en);

    // Incidents.
    let incidentsRead = false;
    const newIncidents = { high: 0, medium: 0, low: 0 };
    let openIncidents = 0;
    const securityState = await safely(async () =>
        loadSecurityState(restoreDetectorState)
    );
    if (securityState) {
        incidentsRead = true;
        for (const incident of securityState.incidents) {
            if (incident.firstSeen >= cutoff) newIncidents[incident.severity] += 1;
            if (incident.status === 'open') openIncidents += 1;
        }
    } else {
        missingLabel('Sicherheitsvorfälle', 'Security incidents');
    }
    const securityConfig = await safely(() => loadSecurityConfig());
    if (!securityConfig?.enabled) missingLabel('Sicherheitsmonitor', 'Security monitor');

    // Blocks and automation.
    let blocksRead = false;
    let activeBlocks = 0;
    const blocks = await safely(async () => readActiveBlockCount());
    if (blocks !== null) {
        blocksRead = true;
        activeBlocks = blocks;
    } else {
        missingLabel('Aktive Sperren', 'Active blocks');
    }
    let automationRead = false;
    const automation = { applied: 0, limit: 0, unknown: 0 };
    const ruleLog = await safely(() => loadResponseRuleLog());
    if (ruleLog) {
        automationRead = true;
        Object.assign(automation, countAutomationResults(ruleLog.entries, cutoff, now));
    } else {
        missingLabel('Automatik', 'Automation');
    }

    // Wazuh: devices, ports, users, vulnerabilities, health.
    const wazuhConfig = await safely(() => loadWazuhConfig());
    let wazuhRead = false;
    let newDevices = 0;
    let newPorts = 0;
    let newUsers = 0;
    let vulnerabilitiesRead = false;
    let vulnerabilitiesSolved = 0;
    let vulnerabilitiesNew = 0;
    let vulnerabilitiesOpen = 0;
    let vulnerabilitiesOpenWithFix = 0;
    let vulnerabilitiesCriticalOpen = 0;
    let healthRead = false;
    let healthProblems: string[] = [];
    let diskUsedPercent: number | null = null;
    let daysUntilFull: number | null = null;
    let opsSummary:
        | { read: boolean; containerLoops: number; diskWarnings: number; silentAgents: number }
        | undefined;

    if (!wazuhConfig) {
        missingLabel('Wazuh', 'Wazuh');
    } else {
        const deviceState = await safely(() => loadWazuhDeviceState());
        if (deviceState) {
            wazuhRead = true;
            for (const agent of Object.values(deviceState.agents)) {
                if (agent.learningSince >= cutoff) newDevices += 1;
                for (const change of agent.changes) {
                    if (change.at < cutoff) continue;
                    if (change.kind === 'port_opened') newPorts += 1;
                    if (change.kind === 'user_added' || change.kind === 'user_became_admin') {
                        newUsers += 1;
                    }
                }
            }
        }
        const agents = await safely(() => fetchWazuhAgents(wazuhConfig));
        const records = await safely(() => fetchVulnerabilityRecords(wazuhConfig));
        const vulnerabilityState = await safely(() => loadWazuhVulnerabilityState());
        if (records) {
            vulnerabilitiesRead = true;
            const built = buildVulnerabilityTasks(records.records, {
                agents: agents ?? [],
                acceptedRisks: vulnerabilityState?.acceptedRisks ?? [],
                now,
            });
            vulnerabilitiesOpen = built.tasks.length;
            vulnerabilitiesOpenWithFix = built.tasks.filter(
                task => task.fix.status === 'fix_available'
            ).length;
            vulnerabilitiesCriticalOpen = built.tasks.filter(
                task => task.severity === 'critical'
            ).length;
            vulnerabilitiesSolved = (vulnerabilityState?.completed ?? []).filter(
                entry => entry.resolvedAt >= cutoff
            ).length;
            const newKeys = new Set(
                records.records
                    .filter(record => record.detectedAt !== null && record.detectedAt >= cutoff)
                    .map(record => `${record.agentId}:${record.packageName}`)
            );
            vulnerabilitiesNew = newKeys.size;
        }
        const ops = await safely(() => loadWazuhOpsState());
        opsSummary = ops
            ? {
                  read: true,
                  containerLoops: Object.values(ops.containerLoops).filter(entry => entry.active).length,
                  diskWarnings: Object.values(ops.diskLatest).flat().filter(mount => mount.usedPercent >= 85).length,
                  silentAgents: Object.values(ops.silentChecks).filter(checks =>
                      checks.some(check => check.status === 'silent')
                  ).length,
              }
            : { read: false, containerLoops: 0, diskWarnings: 0, silentAgents: 0 };
        const health = await safely(() =>
            fetchWazuhHealth(wazuhConfig, now, agents ?? [], ops?.samples ?? [])
        );
        if (health) {
            healthRead = true;
            healthProblems = health.problems;
            diskUsedPercent = health.disk.usedPercent;
            daysUntilFull = health.growth.daysUntilFull;
        } else {
            missingLabel('Zustand von Wazuh', 'Wazuh health');
        }
    }

    return {
        weekKey,
        incidentsRead,
        newIncidents,
        openIncidents,
        wazuhRead,
        newDevices,
        newPorts,
        newUsers,
        blocksRead,
        activeBlocks,
        automationRead,
        automation,
        vulnerabilitiesRead,
        vulnerabilitiesSolved,
        vulnerabilitiesNew,
        vulnerabilitiesOpen,
        vulnerabilitiesOpenWithFix,
        vulnerabilitiesCriticalOpen,
        healthRead,
        healthProblems,
        diskUsedPercent,
        daysUntilFull,
        ...(opsSummary ? { ops: opsSummary } : {}),
        missing,
    };
}

async function fitForEnabledChannels(
    report: RenderedWeeklyReport,
    now: number
): Promise<RenderedWeeklyReport> {
    const config = await safely(() => loadNotificationConfig());
    const limit = config ? weeklyReportLimitForChannels(enabledChannels(config)) : 4000;
    void now;
    return fitWeeklyReport(report, limit);
}

export async function buildWeeklyReportPreview(now: number = Date.now()): Promise<{
    title: string;
    message: string;
    weekKey: string;
    language: WeeklyReportLanguage;
    channelsActive: boolean;
}> {
    const config = await safely(() => loadNotificationConfig());
    const language: WeeklyReportLanguage = config?.language === 'en' ? 'en' : 'de';
    const weekKey = isoWeekKeyFor(now);
    const data = await gatherWeeklyReportData(now, weekKey, language);
    const fitted = await fitForEnabledChannels(buildWeeklyReport(data, language), now);
    return {
        ...fitted,
        weekKey,
        language,
        channelsActive: !!config?.enabled && enabledChannels(config).length > 0,
    };
}

export async function sendWeeklyReportNow(now: number = Date.now()): Promise<{
    outcome: 'sent' | 'notifications_off' | 'error';
    title: string;
    message: string;
}> {
    const preview = await buildWeeklyReportPreview(now);
    const outcome = await enqueueWeeklyReport({ title: preview.title, message: preview.message }, now);
    return { outcome, title: preview.title, message: preview.message };
}

/** One scheduled round. Persists only the report state, never the outbox. */
export async function runWeeklyReportStep(now: number = Date.now()): Promise<void> {
    if (isBuildPhase()) return;
    const config = await safely(() => loadWeeklyReportConfig());
    if (!config?.enabled) return;
    const state = await safely(() => loadWeeklyReportState());
    if (!state) return;
    const result = await runWeeklyReportRound({
        now,
        weekday: config.weekday,
        hour: config.hour,
        state,
        build: async weekKey => {
            const notification = await safely(() => loadNotificationConfig());
            const language: WeeklyReportLanguage =
                notification?.language === 'en' ? 'en' : 'de';
            const data = await gatherWeeklyReportData(now, weekKey, language);
            return fitForEnabledChannels(buildWeeklyReport(data, language), now);
        },
        enqueue: async (report, enqueueNow) => enqueueWeeklyReport(report, enqueueNow),
    });
    if (result.outcome === 'none') return;
    await updateWeeklyReportState(current => ({ ...current, ...result.state }));
}
