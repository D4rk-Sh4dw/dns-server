// The one-minute response-automation round.
//
// Only the injected core runs the rules; the default wiring below is the
// only part that touches files, Wazuh, the block store or notifications. A
// damaged config or log file aborts the round before anything is done: no
// fallback defaults, no actions.

import fs from 'fs/promises';
import { existsSync } from 'fs';
import { randomUUID } from 'node:crypto';
import path from 'path';

import { isBuildPhase } from './build-phase.ts';
import { extractRemoteIp } from './response-actions.ts';
import {
    alreadyHandled,
    countRealActions,
    createEmptyResponseRuleLog,
    isMutedIncident,
    limitsReached,
    matchesRule as matchesRuleLocal,
    recoverStartedEntries,
    restoreResponseRuleLog,
    restoreResponseRulesConfig,
    trimResponseRuleLog,
    ruleSince,
    RESPONSE_RULE_RECENT_MS,
    type ResponseRule,
    type ResponseRuleLogEntry,
    type ResponseRuleLogFile,
    type ResponseRulesConfig,
} from './response-rules.ts';
import type { Incident, MuteRule } from './security-types.ts';

const DOCKER_CONFIG_PATH = '/app/data_mount/response-rules.json';
const DOCKER_LOG_PATH = '/app/data_mount/response-rule-log.json';

export function getResponseRulesPath(): string {
    if (typeof window !== 'undefined') {
        throw new Error('Response rules can only be accessed server-side');
    }
    if (existsSync('/app/data_mount')) return DOCKER_CONFIG_PATH;
    return path.resolve(process.cwd(), '..', 'data', 'response-rules.json');
}

export function getResponseRuleLogPath(): string {
    if (typeof window !== 'undefined') {
        throw new Error('Response rule log can only be accessed server-side');
    }
    if (existsSync('/app/data_mount')) return DOCKER_LOG_PATH;
    return path.resolve(process.cwd(), '..', 'data', 'response-rule-log.json');
}

async function readJsonFile(filePath: string): Promise<unknown> {
    let raw: string;
    try {
        raw = await fs.readFile(filePath, 'utf-8');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw error;
    }
    try {
        return JSON.parse(raw);
    } catch {
        // A damaged file must stop the runner, never fall back to defaults.
        throw new Error('response rules file is not valid JSON');
    }
}

async function writeJsonFile(filePath: string, value: unknown): Promise<void> {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const tempPath = `${filePath}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
    await fs.writeFile(tempPath, JSON.stringify(value), { encoding: 'utf-8', mode: 0o600 });
    await fs.chmod(tempPath, 0o600).catch(() => undefined);
    await fs.rename(tempPath, filePath);
    await fs.chmod(filePath, 0o600).catch(() => undefined);
}

type LockMap = Map<string, Promise<void>>;

function getLocks(): LockMap {
    const scoped = globalThis as typeof globalThis & { __responseRuleLocks?: LockMap };
    if (!scoped.__responseRuleLocks) scoped.__responseRuleLocks = new Map();
    return scoped.__responseRuleLocks;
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

export async function loadResponseRules(
    filePath: string = getResponseRulesPath()
): Promise<ResponseRulesConfig> {
    return withLock(filePath, async () => {
        const parsed = await readJsonFile(filePath);
        if (parsed === null) return { version: 1, enabled: false, enabledAt: null, rules: [] };
        return restoreResponseRulesConfig(parsed);
    });
}

export async function saveResponseRules(
    config: ResponseRulesConfig,
    filePath: string = getResponseRulesPath()
): Promise<void> {
    return withLock(filePath, () => writeJsonFile(filePath, config));
}

/**
 * One locked read-modify-write shared by all writers (route, emergency
 * stop). `fn` receives the current config and returns the next one, or
 * null to leave the file untouched.
 */
function getStopFlag(): { stopped: boolean } {
    const scoped = globalThis as typeof globalThis & { __dnsAutomationStopped?: { stopped: boolean } };
    if (!scoped.__dnsAutomationStopped) scoped.__dnsAutomationStopped = { stopped: false };
    return scoped.__dnsAutomationStopped;
}

export function setAutomationStopFlag(): void {
    getStopFlag().stopped = true;
}

export function clearAutomationStopFlag(): void {
    getStopFlag().stopped = false;
}

export function isAutomationStopped(): boolean {
    return getStopFlag().stopped;
}

export async function updateResponseRules(
    fn: (current: ResponseRulesConfig) => ResponseRulesConfig | null | Promise<ResponseRulesConfig | null>,
    filePath: string = getResponseRulesPath()
): Promise<ResponseRulesConfig | null> {
    return withLock(filePath, async () => {
        const parsed = await readJsonFile(filePath);
        const current =
            parsed === null
                ? { version: 1 as const, enabled: false, enabledAt: null, rules: [] }
                : restoreResponseRulesConfig(parsed);
        const next = await fn(current);
        if (next === null) return null;
        await writeJsonFile(filePath, next);
        // Switching the automation on again lifts the emergency stop flag.
        if (next.enabled) clearAutomationStopFlag();
        return next;
    });
}

/**
 * Emergency switch-off that always works, even on a damaged config file:
 * a damaged file is renamed to `*.damaged-<time>` (nothing is lost) and
 * replaced by the disabled default.
 */
export async function emergencyDisableRules(
    filePath: string = getResponseRulesPath()
): Promise<ResponseRulesConfig> {
    return withLock(filePath, async () => {
        try {
            const parsed = await readJsonFile(filePath);
            if (parsed !== null) restoreResponseRulesConfig(parsed);
        } catch {
            try {
                await fs.rename(filePath, `${filePath}.damaged-${Date.now()}`);
            } catch {
                // Missing file: nothing to preserve.
            }
            const disabled: ResponseRulesConfig = {
                version: 1,
                enabled: false,
                enabledAt: null,
                rules: [],
            };
            await writeJsonFile(filePath, disabled);
            return disabled;
        }
        const parsed = await readJsonFile(filePath);
        if (parsed === null) {
            const disabled: ResponseRulesConfig = {
                version: 1,
                enabled: false,
                enabledAt: null,
                rules: [],
            };
            await writeJsonFile(filePath, disabled);
            return disabled;
        }
        const current = restoreResponseRulesConfig(parsed);
        const disabled: ResponseRulesConfig = { ...current, enabled: false, enabledAt: null };
        await writeJsonFile(filePath, disabled);
        return disabled;
    });
}

/** Waits until no automation round is running (up to 30 s). */
export async function waitForAutomationIdle(): Promise<void> {
    const deadline = Date.now() + 30_000;
    while (getGuard().running && Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 100));
    }
}

export async function loadResponseRuleLog(
    filePath: string = getResponseRuleLogPath()
): Promise<ResponseRuleLogFile> {
    return withLock(filePath, async () => {
        const parsed = await readJsonFile(filePath);
        if (parsed === null) return createEmptyResponseRuleLog();
        return restoreResponseRuleLog(parsed);
    });
}

export async function saveResponseRuleLog(
    log: ResponseRuleLogFile,
    filePath: string = getResponseRuleLogPath()
): Promise<void> {
    return withLock(filePath, () => writeJsonFile(filePath, trimResponseRuleLog(log, Date.now())));
}

export interface AutomationFinding {
    index: string;
    id: string;
    sourceIp: string | null;
}

export interface AutomationDeps {
    loadConfig: () => Promise<ResponseRulesConfig>;
    loadLog: () => Promise<ResponseRuleLogFile>;
    saveLog: (log: ResponseRuleLogFile) => Promise<void>;
    loadSecurityState: () => Promise<{ incidents: Incident[]; mutes: MuteRule[] }>;
    createBlock: (input: {
        kind: 'deviceInternet' | 'deviceDns' | 'remoteIp';
        target: string;
        durationMinutes: number;
        createdBy: string;
        requesterIp: string;
        automation: true;
    }) => Promise<{ block: unknown } | { error: string }>;
    createWazuhResponse: (input: {
        action: 'blockIp';
        findingIndex: string;
        findingId: string;
        minutes: number;
        confirmPrivate: boolean;
        createdBy: string;
        requesterIp: string;
    }) => Promise<
        | {
              response: {
                  state: 'pending' | 'sent' | 'error' | 'unknown';
                  error: string | null;
              };
          }
        | { error: string }
    >;
    findAgentFinding: (params: {
        agentId: string;
        ruleId: string | null;
        sinceMs: number;
        untilMs: number;
    }) => Promise<AutomationFinding | null>;
    /** Best effort; a failing notification never changes the outcome. */
    notify: (params: {
        status: 'applied' | 'limit' | 'unknown';
        ruleName: string;
        action: ResponseRule['action'];
        value: string | null;
        minutes: number;
    }) => Promise<void>;
    audit: (params: {
        action: string;
        summary: Record<string, string | number | boolean>;
    }) => Promise<void>;
    now?: () => number;
    createId?: () => string;
    log?: (message: string) => void;
}

interface ResolvedTarget {
    value: string;
    finding: AutomationFinding | null;
}

async function resolveTarget(
    deps: AutomationDeps,
    rule: ResponseRule,
    incident: Incident,
    now: number
): Promise<ResolvedTarget | { code: string }> {
    if (rule.action === 'deviceInternet' || rule.action === 'deviceDns') {
        if (!incident.deviceKey) return { code: 'unknown_device' };
        return { value: incident.deviceKey, finding: null };
    }
    if (rule.action === 'remoteIp') {
        const remote = extractRemoteIp(incident);
        if (!remote) return { code: 'invalid_target' };
        return { value: remote, finding: null };
    }
    const agentId = typeof incident.details.agentId === 'string' ? incident.details.agentId : '';
    // Both ids come from the finding group; without a rule id there is
    // nothing to search for, so refuse instead of searching without it.
    const ruleId = typeof incident.details.ruleId === 'string' ? incident.details.ruleId : '';
    if (!agentId || !ruleId) return { code: 'no_finding' };
    let finding: AutomationFinding | null;
    try {
        finding = await deps.findAgentFinding({
            agentId,
            ruleId,
            sinceMs: now - RESPONSE_RULE_RECENT_MS,
            untilMs: now,
        });
    } catch {
        return { code: 'backend_failed' };
    }
    if (!finding || !finding.sourceIp) return { code: 'no_finding' };
    return { value: finding.sourceIp, finding };
}

export async function runAutomationRound(deps: AutomationDeps): Promise<void> {
    const now = deps.now?.() ?? Date.now();
    const createId = deps.createId ?? (() => randomUUID());
    const log = deps.log ?? ((message: string) => console.warn(message));

    // Emergency stop flag: after a failed switch-off the round must not run
    // until the automation is switched on again.
    if (isAutomationStopped()) return;

    let config: ResponseRulesConfig;
    let ruleLog: ResponseRuleLogFile;
    try {
        config = await deps.loadConfig();
        ruleLog = await deps.loadLog();
    } catch {
        // Damaged config or log: do nothing and report it.
        log('[Automation] Config or log file is damaged, round skipped');
        return;
    }

    // Crash recovery first, even while the master switch is off: a 'started'
    // entry that survived a restart becomes 'unknown' and is never repeated.
    const recovered = recoverStartedEntries(ruleLog, now);
    if (recovered !== ruleLog) {
        ruleLog = recovered;
        await deps.saveLog(ruleLog);
    }
    if (!config.enabled || config.enabledAt === null) return;

    let securityState;
    try {
        securityState = await deps.loadSecurityState();
    } catch {
        log('[Automation] Security state unavailable, round skipped');
        return;
    }

    const candidates: Array<{ rule: ResponseRule; incident: Incident }> = [];
    for (const rule of config.rules) {
        const since = Math.max(ruleSince(rule), config.enabledAt);
        for (const incident of securityState.incidents) {
            if (incident.status !== 'open') continue;
            if (now - incident.firstSeen > RESPONSE_RULE_RECENT_MS) continue;
            if (incident.firstSeen <= since || incident.firstSeen > now) continue;
            if (isMutedIncident(incident, securityState.mutes)) continue;
            if (alreadyHandled(ruleLog, incident.id, rule.id)) continue;
            if (!matchesRuleLocal(rule, incident)) continue;
            candidates.push({ rule, incident });
        }
    }
    if (candidates.length === 0) return;

    const append = async (entry: ResponseRuleLogEntry): Promise<void> => {
        ruleLog = { version: 1, entries: [...ruleLog.entries, entry] };
        await deps.saveLog(ruleLog);
    };
    const finish = async (
        entry: ResponseRuleLogEntry,
        status: ResponseRuleLogEntry['status'],
        fields: Partial<Pick<ResponseRuleLogEntry, 'value' | 'code'>>
    ): Promise<void> => {
        const updated = { ...entry, ...fields, status, finishedAt: now };
        ruleLog = {
            version: 1,
            entries: [...ruleLog.entries.filter(candidate => candidate.id !== entry.id), updated],
        };
        await deps.saveLog(ruleLog);
    };

    for (const { rule, incident } of candidates) {
        const resolved = await resolveTarget(deps, rule, incident, now);
        if ('code' in resolved) {
            await append({
                id: createId(),
                incidentId: incident.id,
                ruleId: rule.id,
                ruleName: rule.name,
                action: rule.action,
                minutes: rule.minutes,
                status: 'refused',
                value: null,
                code: resolved.code,
                startedAt: now,
                finishedAt: now,
            });
            continue;
        }

        if (rule.mode === 'dryRun') {
            await append({
                id: createId(),
                incidentId: incident.id,
                ruleId: rule.id,
                ruleName: rule.name,
                action: rule.action,
                minutes: rule.minutes,
                status: 'dryRun',
                value: resolved.value,
                code: null,
                startedAt: now,
                finishedAt: now,
            });
            continue;
        }

        // Re-read the config directly before every single real action: a
        // switch-off or a changed/gone rule must stop the round right away.
        let fresh: ResponseRulesConfig;
        try {
            fresh = await deps.loadConfig();
        } catch {
            log('[Automation] Config changed or damaged, round stopped');
            return;
        }
        const freshRule = fresh.rules.find(candidate => candidate.id === rule.id);
        if (
            !fresh.enabled ||
            !freshRule ||
            freshRule.mode !== 'active' ||
            freshRule.activatedAt !== rule.activatedAt ||
            freshRule.action !== rule.action ||
            freshRule.minutes !== rule.minutes ||
            freshRule.name !== rule.name
        ) {
            return;
        }

        if (limitsReached(countRealActions(ruleLog, now))) {
            await append({
                id: createId(),
                incidentId: incident.id,
                ruleId: rule.id,
                ruleName: rule.name,
                action: rule.action,
                minutes: rule.minutes,
                status: 'limit',
                value: resolved.value,
                code: 'limit_reached',
                startedAt: now,
                finishedAt: now,
            });
            await notifyAndAudit(deps, 'limit', rule, incident, resolved.value, now);
            return;
        }

        // Persist 'started' BEFORE the action; a crash leaves 'unknown'.
        const started: ResponseRuleLogEntry = {
            id: createId(),
            incidentId: incident.id,
            ruleId: rule.id,
            ruleName: rule.name,
            action: rule.action,
            minutes: rule.minutes,
            status: 'started',
            value: resolved.value,
            code: null,
            startedAt: now,
            finishedAt: null,
        };
        await append(started);

        let result:
            | { block: unknown }
            | {
                  response: {
                      state: 'pending' | 'sent' | 'error' | 'unknown';
                      error: string | null;
                  };
              }
            | { error: string };
        try {
            if (rule.action === 'wazuhBlockIp') {
                if (!resolved.finding) {
                    await finish(started, 'refused', { code: 'no_finding' });
                    continue;
                }
                result = await deps.createWazuhResponse({
                    action: 'blockIp',
                    findingIndex: resolved.finding.index,
                    findingId: resolved.finding.id,
                    minutes: rule.minutes,
                    confirmPrivate: false,
                    createdBy: `automation:${rule.name}`,
                    requesterIp: '',
                });
            } else {
                result = await deps.createBlock({
                    kind: rule.action,
                    target: resolved.value,
                    durationMinutes: rule.minutes,
                    createdBy: `automation:${rule.name}`,
                    requesterIp: '',
                    automation: true,
                });
            }
        } catch {
            await finish(started, 'error', { code: 'backend_failed' });
            continue;
        }

        if ('error' in result) {
            await finish(started, 'refused', { code: result.error });
            continue;
        }
        if ('response' in result) {
            // Only 'sent' means handed over to Wazuh. An 'error' response is
            // a failed action; 'unknown'/'pending' means unclear outcome.
            if (result.response.state === 'sent') {
                await finish(started, 'applied', { code: null });
                await notifyAndAudit(deps, 'applied', rule, incident, resolved.value, now);
            } else if (result.response.state === 'error') {
                await finish(started, 'error', { code: result.response.error ?? 'write_failed' });
            } else {
                await finish(started, 'unknown', { code: 'unconfirmed' });
                await notifyAndAudit(deps, 'unknown', rule, incident, resolved.value, now);
            }
            continue;
        }
        await finish(started, 'applied', { code: null });
        await notifyAndAudit(deps, 'applied', rule, incident, resolved.value, now);
    }
}

async function notifyAndAudit(
    deps: AutomationDeps,
    status: 'applied' | 'limit' | 'unknown',
    rule: ResponseRule,
    incident: Incident,
    value: string | null,
    now: number
): Promise<void> {
    if (status === 'limit') {
        // At most one limit notification per hour.
        const scoped = globalThis as typeof globalThis & { __dnsAutomationLimitNoticeAt?: number };
        if (scoped.__dnsAutomationLimitNoticeAt && now - scoped.__dnsAutomationLimitNoticeAt < 60 * 60 * 1000) {
            return;
        }
        scoped.__dnsAutomationLimitNoticeAt = now;
    }
    try {
        await deps.notify({ status, ruleName: rule.name, action: rule.action, value, minutes: rule.minutes });
    } catch {
        // Notifications are best effort; the log entry is the record.
    }
    try {
        await deps.audit({
            action:
                status === 'applied'
                    ? 'automation.action'
                    : status === 'unknown'
                      ? 'automation.unknown'
                      : 'automation.limit',
            summary: {
                rule: rule.name,
                ruleId: rule.id,
                incidentId: incident.id,
                action: rule.action,
                value: value ?? '',
                minutes: rule.minutes,
                at: now,
            },
        });
    } catch {
        // Auditing must never break the round.
    }
}

// ==================== default wiring ====================

type AutomationGuard = { running: boolean };

function getGuard(): AutomationGuard {
    const scoped = globalThis as typeof globalThis & { __dnsAutomationGuard?: AutomationGuard };
    if (!scoped.__dnsAutomationGuard) scoped.__dnsAutomationGuard = { running: false };
    return scoped.__dnsAutomationGuard;
}

export async function runResponseAutomation(now: number = Date.now()): Promise<void> {
    if (isBuildPhase()) return;
    const guard = getGuard();
    if (guard.running) return;
    guard.running = true;
    try {
        const [
            responseActions,
            wazuhResponse,
            securityStore,
            securityRules,
            auditLog,
            notificationConfig,
            notificationStore,
            notificationMessages,
            wazuhClient,
            wazuhConfigModule,
        ] = await Promise.all([
            import('./response-actions.ts'),
            import('./wazuh-response.ts'),
            import('./security-store.ts'),
            import('./security-rules.ts'),
            import('./audit-log.ts'),
            import('./notification-config.ts'),
            import('./notification-store.ts'),
            import('./notification-messages.ts'),
            import('./wazuh-client.ts'),
            import('./wazuh-config.ts'),
        ]);

        await runAutomationRound({
            now: () => now,
            loadConfig: () => loadResponseRules(),
            loadLog: () => loadResponseRuleLog(),
            saveLog: log => saveResponseRuleLog(log),
            loadSecurityState: async () => {
                const state = await securityStore.loadSecurityState(securityRules.restoreDetectorState);
                return { incidents: state.incidents, mutes: state.mutes };
            },
            createBlock: input => responseActions.createBlock(input as Parameters<typeof responseActions.createBlock>[0]),
            createWazuhResponse: input =>
                wazuhResponse.createWazuhResponse({
                    action: input.action,
                    findingIndex: input.findingIndex,
                    findingId: input.findingId,
                    minutes: input.minutes,
                    confirmPrivate: input.confirmPrivate,
                    createdBy: input.createdBy,
                    requesterIp: input.requesterIp,
                }),
            findAgentFinding: async params => {
                const config = await wazuhConfigModule.loadWazuhConfig();
                if (!config) return null;
                return wazuhResponse.findNewestAgentFinding({
                    indexerSearch: wazuhClient.wazuhIndexerSearch(config),
                    agentId: params.agentId,
                    ruleId: params.ruleId,
                    sinceMs: params.sinceMs,
                    untilMs: params.untilMs,
                });
            },
            notify: async params => {
                const config = await notificationConfig.loadNotificationConfig();
                if (!config.enabled) return;
                const channels = ['ntfy', 'telegram', 'webhook'].filter(
                    channel => config[channel as 'ntfy' | 'telegram' | 'webhook'].enabled
                ) as Array<'ntfy' | 'telegram' | 'webhook'>;
                if (channels.length === 0) return;
                const event = {
                    kind: 'automationAction' as const,
                    status: params.status,
                    ruleName: params.ruleName,
                    action: params.action,
                    value: params.value,
                    minutes: params.minutes,
                };
                await notificationStore.updateNotificationState(state => ({
                    rules: state.rules,
                    outbox: notificationStore.enqueue({
                        outbox: state.outbox,
                        events: [event],
                        channels,
                        now,
                        render: () => {
                            const rendered = notificationMessages.renderMessage(event, config.language);
                            return {
                                id: randomUUID(),
                                kind: event.kind,
                                status: 'alert' as const,
                                title: rendered.title,
                                message: rendered.message,
                                priority: rendered.priority,
                                tags: rendered.tags,
                                timestamp: now,
                            };
                        },
                    }),
                    delivery: state.delivery,
                }));
            },
            audit: async params => {
                await auditLog.appendAudit({
                    id: randomUUID(),
                    time: now,
                    user: 'automation',
                    ip: '',
                    action: params.action,
                    method: 'SYSTEM',
                    status: 200,
                    ok: true,
                    summary: params.summary,
                });
            },
        });
    } catch {
        console.warn('[Automation] Round failed');
    } finally {
        guard.running = false;
    }
}
