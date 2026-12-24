// Opt-in response automation: rules that may block addresses or devices when
// an incident appears. OFF by default, every new rule starts as a dry run.
//
// This module is pure: config and log files are parsed and validated here,
// the runner only injects the actual block calls. A damaged config or log
// file throws, so the runner does nothing instead of falling back to
// defaults that would act.

import type { Incident, IncidentType, Severity } from './security-types.ts';
import { INCIDENT_TYPES } from './security-types.ts';

export const RESPONSE_RULE_ACTIONS = [
    'deviceInternet',
    'deviceDns',
    'remoteIp',
    'wazuhBlockIp',
] as const;
export type ResponseRuleAction = (typeof RESPONSE_RULE_ACTIONS)[number];

export type ResponseRuleMode = 'dryRun' | 'active';

export interface ResponseRule {
    id: string;
    name: string;
    mode: ResponseRuleMode;
    incidentTypes: IncidentType[];
    minSeverity: Severity;
    deviceKey: string | null;
    subjectContains: string;
    action: ResponseRuleAction;
    minutes: 60 | 480 | 1440;
    createdAt: number;
    /** Set when the rule was activated; null while it is a dry run. */
    activatedAt: number | null;
}

export interface ResponseRulesConfig {
    version: 1;
    enabled: boolean;
    /** When the master switch was last turned on; null while it is off. */
    enabledAt: number | null;
    rules: ResponseRule[];
}

export type ResponseRuleLogStatus =
    | 'started'
    | 'dryRun'
    | 'applied'
    | 'refused'
    | 'error'
    | 'limit'
    | 'unknown';

export interface ResponseRuleLogEntry {
    id: string;
    incidentId: string;
    ruleId: string;
    ruleName: string;
    action: ResponseRuleAction;
    minutes: number;
    status: ResponseRuleLogStatus;
    /** Address, user or device key the action would have used. */
    value: string | null;
    /** Refusal/error code when status is 'refused' or 'error'. */
    code: string | null;
    startedAt: number;
    finishedAt: number | null;
}

export interface ResponseRuleLogFile {
    version: 1;
    entries: ResponseRuleLogEntry[];
}

export const MAX_RESPONSE_RULES = 20;
export const MAX_RESPONSE_RULE_LOG = 200;
export const RESPONSE_RULE_RECENT_MS = 15 * 60 * 1000;
export const RESPONSE_RULE_MAX_PER_HOUR = 3;
export const RESPONSE_RULE_MAX_PER_DAY = 10;

export const SEVERITY_RANK: Record<Severity, number> = { low: 0, medium: 1, high: 2 };

/** Types a device-level action (deviceInternet/deviceDns) may watch. */
export const DEVICE_ACTION_TYPES: readonly IncidentType[] = [
    'malware',
    'dnsBypass',
    'tunneling',
    'ids',
    'honeypotHit',
    'uploadSpike',
];

export function createEmptyResponseRulesConfig(): ResponseRulesConfig {
    return { version: 1, enabled: false, enabledAt: null, rules: [] };
}

export function createEmptyResponseRuleLog(): ResponseRuleLogFile {
    return { version: 1, entries: [] };
}

export class ResponseRulesFileError extends Error {
    constructor() {
        super('Unsupported response rules file');
        this.name = 'ResponseRulesFileError';
    }
}

export function isResponseRulesFileError(error: unknown): boolean {
    return (
        error instanceof ResponseRulesFileError ||
        (error instanceof Error && error.name === 'ResponseRulesFileError')
    );
}

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

function isIncidentType(value: unknown): value is IncidentType {
    return typeof value === 'string' && (INCIDENT_TYPES as readonly string[]).includes(value);
}

function isSeverity(value: unknown): value is Severity {
    return value === 'low' || value === 'medium' || value === 'high';
}

function isRuleAction(value: unknown): value is ResponseRuleAction {
    return (
        typeof value === 'string' &&
        (RESPONSE_RULE_ACTIONS as readonly string[]).includes(value)
    );
}

/** Allowed combinations, enforced on the server. */
export function isAllowedCombination(
    action: ResponseRuleAction,
    incidentTypes: readonly IncidentType[],
    minSeverity: Severity
): boolean {
    if (incidentTypes.length === 0) return false;
    if (action === 'remoteIp') {
        // Only IDS findings, never a low-severity rule.
        return (
            (minSeverity === 'high' || minSeverity === 'medium') &&
            incidentTypes.every(type => type === 'ids')
        );
    }
    if (action === 'wazuhBlockIp') {
        return incidentTypes.every(type => type === 'wazuhFinding');
    }
    return incidentTypes.every(type => DEVICE_ACTION_TYPES.includes(type));
}

function parseRule(value: unknown): ResponseRule | null {
    const data = asRecord(value);
    if (!data) return null;
    if (typeof data.id !== 'string' || !data.id || data.id.length > 64) return null;
    if (typeof data.name !== 'string' || !data.name || data.name.length > 80) return null;
    if (data.mode !== 'dryRun' && data.mode !== 'active') return null;
    if (!Array.isArray(data.incidentTypes) || data.incidentTypes.length === 0) return null;
    if (!data.incidentTypes.every(isIncidentType)) return null;
    if (new Set(data.incidentTypes).size !== data.incidentTypes.length) return null;
    if (!isSeverity(data.minSeverity)) return null;
    if (data.deviceKey !== null && (typeof data.deviceKey !== 'string' || !data.deviceKey)) {
        return null;
    }
    if (typeof data.subjectContains !== 'string' || data.subjectContains.length > 200) {
        return null;
    }
    if (!isRuleAction(data.action)) return null;
    if (data.minutes !== 60 && data.minutes !== 480 && data.minutes !== 1440) return null;
    if (!isFiniteNumber(data.createdAt)) return null;
    if (data.activatedAt !== null && !isFiniteNumber(data.activatedAt)) return null;
    if (!isAllowedCombination(data.action, data.incidentTypes, data.minSeverity)) return null;
    return {
        id: data.id,
        name: data.name,
        mode: data.mode,
        incidentTypes: [...data.incidentTypes],
        minSeverity: data.minSeverity,
        deviceKey: data.deviceKey,
        subjectContains: data.subjectContains,
        action: data.action,
        minutes: data.minutes,
        createdAt: data.createdAt,
        activatedAt: data.activatedAt,
    };
}

/** Validates a stored config; throws ResponseRulesFileError when damaged. */
export function restoreResponseRulesConfig(raw: unknown): ResponseRulesConfig {
    const data = asRecord(raw);
    if (!data || data.version !== 1 || typeof data.enabled !== 'boolean') {
        throw new ResponseRulesFileError();
    }
    if (data.enabledAt !== null && !isFiniteNumber(data.enabledAt)) {
        throw new ResponseRulesFileError();
    }
    if (!Array.isArray(data.rules) || data.rules.length > MAX_RESPONSE_RULES) {
        throw new ResponseRulesFileError();
    }
    const rules: ResponseRule[] = [];
    const ids = new Set<string>();
    for (const item of data.rules) {
        const rule = parseRule(item);
        if (!rule || ids.has(rule.id)) throw new ResponseRulesFileError();
        ids.add(rule.id);
        rules.push(rule);
    }
    return { version: 1, enabled: data.enabled, enabledAt: data.enabledAt, rules };
}

function parseLogEntry(value: unknown): ResponseRuleLogEntry | null {
    const data = asRecord(value);
    if (!data) return null;
    if (typeof data.id !== 'string' || !data.id) return null;
    if (typeof data.incidentId !== 'string' || !data.incidentId) return null;
    if (typeof data.ruleId !== 'string' || !data.ruleId) return null;
    if (typeof data.ruleName !== 'string') return null;
    if (!isRuleAction(data.action)) return null;
    if (data.minutes !== 60 && data.minutes !== 480 && data.minutes !== 1440) return null;
    if (
        data.status !== 'started' &&
        data.status !== 'dryRun' &&
        data.status !== 'applied' &&
        data.status !== 'refused' &&
        data.status !== 'error' &&
        data.status !== 'limit' &&
        data.status !== 'unknown'
    ) {
        return null;
    }
    if (data.value !== null && typeof data.value !== 'string') return null;
    if (data.code !== null && typeof data.code !== 'string') return null;
    if (!isFiniteNumber(data.startedAt)) return null;
    if (data.finishedAt !== null && !isFiniteNumber(data.finishedAt)) return null;
    return {
        id: data.id,
        incidentId: data.incidentId,
        ruleId: data.ruleId,
        ruleName: data.ruleName,
        action: data.action,
        minutes: data.minutes,
        status: data.status,
        value: data.value,
        code: data.code,
        startedAt: data.startedAt,
        finishedAt: data.finishedAt,
    };
}

/** Validates a stored log; throws ResponseRulesFileError when damaged. */
export function restoreResponseRuleLog(raw: unknown): ResponseRuleLogFile {
    const data = asRecord(raw);
    if (!data || data.version !== 1 || !Array.isArray(data.entries)) {
        throw new ResponseRulesFileError();
    }
    const entries: ResponseRuleLogEntry[] = [];
    const seen = new Set<string>();
    for (const item of data.entries) {
        const entry = parseLogEntry(item);
        if (!entry || seen.has(entry.id)) throw new ResponseRulesFileError();
        seen.add(entry.id);
        entries.push(entry);
    }
    return { version: 1, entries };
}

const REAL_ACTION_STATUSES: readonly ResponseRuleLogStatus[] = [
    'applied',
    'unknown',
    'started',
    'error',
];

/**
 * Trims the log to MAX_RESPONSE_RULE_LOG entries without ever dropping a
 * real action (applied/unknown/started/error) younger than 48 hours:
 * dry runs must not push them out.
 */
export function trimResponseRuleLog(log: ResponseRuleLogFile, now: number): ResponseRuleLogFile {
    if (log.entries.length <= MAX_RESPONSE_RULE_LOG) return log;
    const protectedEntries = log.entries.filter(
        entry =>
            REAL_ACTION_STATUSES.includes(entry.status) &&
            now - entry.startedAt < 48 * 60 * 60 * 1000
    );
    const rest = log.entries.filter(entry => !protectedEntries.includes(entry));
    // slice(-0) would return everything; guard the room explicitly.
    const room = Math.max(0, MAX_RESPONSE_RULE_LOG - protectedEntries.length);
    const tail = room > 0 ? rest.slice(-room) : [];
    const keep = [...protectedEntries, ...tail].sort((a, b) => a.startedAt - b.startedAt);
    return { version: 1, entries: keep };
}

// ==================== matching ====================

export interface MuteLike {
    type: IncidentType;
    deviceKey: string | null;
    subject: string | null;
}

export function isMutedIncident(incident: Incident, mutes: readonly MuteLike[]): boolean {
    return mutes.some(
        mute =>
            mute.type === incident.type &&
            (mute.deviceKey === null || mute.deviceKey === incident.deviceKey) &&
            (mute.subject === null || mute.subject === incident.subject)
    );
}

/** When the rule may first act: activation, or creation while still dry. */
export function ruleSince(rule: ResponseRule): number {
    return rule.activatedAt ?? rule.createdAt;
}

export function matchesRule(rule: ResponseRule, incident: Incident): boolean {
    if (!rule.incidentTypes.includes(incident.type)) return false;
    if (SEVERITY_RANK[incident.severity] < SEVERITY_RANK[rule.minSeverity]) return false;
    if (rule.deviceKey !== null && rule.deviceKey !== incident.deviceKey) return false;
    if (
        rule.subjectContains &&
        !incident.subject.toLowerCase().includes(rule.subjectContains.toLowerCase())
    ) {
        return false;
    }
    return true;
}

/** An entry in any state blocks a second execution for the same incident+rule. */
export function alreadyHandled(
    log: ResponseRuleLogFile,
    incidentId: string,
    ruleId: string
): boolean {
    return log.entries.some(entry => entry.incidentId === incidentId && entry.ruleId === ruleId);
}

/** Crash recovery: a 'started' entry that survived a restart is 'unknown'. */
export function recoverStartedEntries(
    log: ResponseRuleLogFile,
    now: number
): ResponseRuleLogFile {
    let changed = false;
    const entries = log.entries.map(entry => {
        if (entry.status !== 'started') return entry;
        changed = true;
        return { ...entry, status: 'unknown' as const, finishedAt: now };
    });
    return changed ? { version: 1, entries } : log;
}

export interface LimitState {
    hour: number;
    day: number;
}

/** Real actions in the last hour and day; 'started' and 'error' count too. */
export function countRealActions(log: ResponseRuleLogFile, now: number): LimitState {
    let hour = 0;
    let day = 0;
    for (const entry of log.entries) {
        if (!REAL_ACTION_STATUSES.includes(entry.status)) continue;
        if (now - entry.startedAt < 60 * 60 * 1000) hour++;
        if (now - entry.startedAt < 24 * 60 * 60 * 1000) day++;
    }
    return { hour, day };
}

export function limitsReached(counts: LimitState): boolean {
    return counts.hour >= RESPONSE_RULE_MAX_PER_HOUR || counts.day >= RESPONSE_RULE_MAX_PER_DAY;
}

// ==================== validation of PUT input ====================

export type RuleValidationError =
    | 'invalid_enabled'
    | 'invalid_rules'
    | 'too_many_rules'
    | 'duplicate_rule_id'
    | 'invalid_rule'
    | 'invalid_action'
    | 'invalid_types'
    | 'invalid_severity'
    | 'invalid_device'
    | 'invalid_subject'
    | 'invalid_duration'
    | 'invalid_combination'
    | 'new_rule_not_dry_run'
    | 'unknown_rule_id'
    | 'activation_not_confirmed'
    | 'unknown_field'
    | 'unknown_rule_field';

const RULE_FIELDS = new Set([
    'id',
    'name',
    'mode',
    'incidentTypes',
    'minSeverity',
    'deviceKey',
    'subjectContains',
    'action',
    'minutes',
    'createdAt',
    // Sent back by the client, but the server manages it.
    'activatedAt',
]);

export interface ParsedRuleInput {
    id: string | null;
    name: string;
    mode: ResponseRuleMode;
    incidentTypes: IncidentType[];
    minSeverity: Severity;
    deviceKey: string | null;
    subjectContains: string;
    action: ResponseRuleAction;
    minutes: 60 | 480 | 1440;
    createdAt: number | null;
}

export function parseRuleInput(
    value: unknown,
    now: number
): { rule: ParsedRuleInput } | { error: RuleValidationError } {
    const data = asRecord(value);
    if (!data) return { error: 'invalid_rule' };
    for (const key of Object.keys(data)) {
        if (!RULE_FIELDS.has(key)) return { error: 'unknown_rule_field' };
    }
    if (data.id !== undefined && (typeof data.id !== 'string' || !data.id || data.id.length > 64)) {
        return { error: 'invalid_rule' };
    }
    if (typeof data.name !== 'string' || !data.name.trim() || data.name.length > 80) {
        return { error: 'invalid_rule' };
    }
    if (data.mode !== 'dryRun' && data.mode !== 'active') return { error: 'invalid_rule' };
    if (!Array.isArray(data.incidentTypes) || data.incidentTypes.length === 0) {
        return { error: 'invalid_types' };
    }
    if (!data.incidentTypes.every(isIncidentType)) return { error: 'invalid_types' };
    if (new Set(data.incidentTypes).size !== data.incidentTypes.length) {
        return { error: 'invalid_types' };
    }
    if (!isSeverity(data.minSeverity)) return { error: 'invalid_severity' };
    if (
        data.deviceKey !== null &&
        data.deviceKey !== undefined &&
        (typeof data.deviceKey !== 'string' || !data.deviceKey)
    ) {
        return { error: 'invalid_device' };
    }
    if (
        data.subjectContains !== undefined &&
        (typeof data.subjectContains !== 'string' || data.subjectContains.length > 200)
    ) {
        return { error: 'invalid_subject' };
    }
    if (!isRuleAction(data.action)) return { error: 'invalid_action' };
    if (data.minutes !== 60 && data.minutes !== 480 && data.minutes !== 1440) {
        return { error: 'invalid_duration' };
    }
    if (data.createdAt !== undefined && !isFiniteNumber(data.createdAt)) {
        return { error: 'invalid_rule' };
    }
    if (
        !isAllowedCombination(
            data.action,
            data.incidentTypes as IncidentType[],
            data.minSeverity
        )
    ) {
        return { error: 'invalid_combination' };
    }
    return {
        rule: {
            id: typeof data.id === 'string' ? data.id : null,
            name: data.name.trim(),
            mode: data.mode,
            incidentTypes: [...(data.incidentTypes as IncidentType[])],
            minSeverity: data.minSeverity,
            deviceKey:
                typeof data.deviceKey === 'string' ? data.deviceKey : null,
            subjectContains: typeof data.subjectContains === 'string' ? data.subjectContains : '',
            action: data.action,
            minutes: data.minutes,
            createdAt: isFiniteNumber(data.createdAt) ? data.createdAt : now,
        },
    };
}

/**
 * Validates a PUT body and builds the next config. Existing rules keep their
 * activation state; a dryRun -> active switch needs `confirmActivation`, a
 * master switch-on needs `confirmEnable`, and a new rule always starts as a
 * dry run.
 */
export function buildNextConfig(
    current: ResponseRulesConfig,
    body: unknown,
    now: number,
    createId: () => string
): { config: ResponseRulesConfig } | { error: RuleValidationError } {
    const data = asRecord(body);
    if (!data) return { error: 'invalid_rules' };
    for (const key of Object.keys(data)) {
        if (
            key !== 'enabled' &&
            key !== 'rules' &&
            key !== 'confirmEnable' &&
            key !== 'confirmActivation' &&
            key !== 'emergencyStop'
        ) {
            return { error: 'unknown_field' };
        }
    }
    if (typeof data.enabled !== 'boolean') return { error: 'invalid_enabled' };
    if (!Array.isArray(data.rules)) return { error: 'invalid_rules' };
    if (data.rules.length > MAX_RESPONSE_RULES) return { error: 'too_many_rules' };

    const previousById = new Map(current.rules.map(rule => [rule.id, rule]));
    const rules: ResponseRule[] = [];
    const seen = new Set<string>();
    for (const item of data.rules) {
        const parsed = parseRuleInput(item, now);
        if ('error' in parsed) return parsed;
        const input = parsed.rule;
        const previous = input.id ? previousById.get(input.id) : undefined;
        // Rule ids are always created by the server; an unknown client id
        // is refused instead of being adopted.
        if (input.id && !previous) return { error: 'unknown_rule_id' };
        if (input.mode === 'active' && !previous) {
            return { error: 'new_rule_not_dry_run' };
        }
        if (input.mode === 'active' && previous && previous.mode === 'dryRun' && data.confirmActivation !== true) {
            return { error: 'activation_not_confirmed' };
        }
        let mode = input.mode;
        let activatedAt: number | null = null;
        if (input.mode === 'active' && previous) {
            // Any change of an active rule other than its name needs a new
            // confirmation and restarts the activation clock.
            const changed =
                previous.action !== input.action ||
                previous.minSeverity !== input.minSeverity ||
                previous.deviceKey !== input.deviceKey ||
                previous.subjectContains !== input.subjectContains ||
                previous.minutes !== input.minutes ||
                previous.incidentTypes.join(',') !== input.incidentTypes.join(',');
            if (changed && data.confirmActivation !== true) {
                mode = 'dryRun';
                activatedAt = null;
            } else if (changed) {
                activatedAt = now;
            } else {
                activatedAt = previous.activatedAt ?? now;
            }
        } else if (input.mode === 'active') {
            activatedAt = now;
        }
        const id = input.id ?? createId();
        if (seen.has(id)) return { error: 'duplicate_rule_id' };
        seen.add(id);
        rules.push({
            id,
            name: input.name,
            mode,
            incidentTypes: input.incidentTypes,
            minSeverity: input.minSeverity,
            deviceKey: input.deviceKey,
            subjectContains: input.subjectContains,
            action: input.action,
            minutes: input.minutes,
            createdAt: previous ? previous.createdAt : (input.createdAt ?? now),
            activatedAt,
        });
    }

    let enabledAt = current.enabledAt;
    if (data.enabled && !current.enabled) {
        if (data.confirmEnable !== true) return { error: 'invalid_enabled' };
        enabledAt = now;
    } else if (!data.enabled) {
        enabledAt = null;
    }
    return { config: { version: 1, enabled: data.enabled, enabledAt, rules } };
}
