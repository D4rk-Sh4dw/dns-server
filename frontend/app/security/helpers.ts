import type {
    Incident,
    IncidentType,
    MonitorStatus,
    PostureCheck,
    PostureStatus,
    Severity,
} from './types';

export type Translate = (key: string, args?: (string | number)[]) => string;

/** Anything older than this means the monitor silently stopped. */
export const STALE_AFTER_MS = 5 * 60 * 1000;

const SEVERITY_RANK: Record<Severity, number> = { high: 0, medium: 1, low: 2 };

const POSTURE_RANK: Record<PostureStatus, number> = {
    critical: 0,
    warning: 1,
    unknown: 2,
    ok: 3,
};

/** Detail keys the UI knows how to label. Unknown keys fall back to the raw key. */
const DETAIL_KEYS: ReadonlySet<string> = new Set([
    'source',
    'category',
    'blocked',
    'uniqueSubdomains',
    'txtShare',
    'domains',
    'knownDomains',
    'current',
    'usual',
    'sid',
    'action',
    'remote',
    'port',
    'issuer',
    'daysLeft',
    'selfSigned',
    'nameMatches',
    'target',
    'protocol',
    'destinationPort',
    'localPort',
    'commonName',
    'failures',
    'sourceMasked',
    'sender',
    'service',
    'bytes',
    'median',
    'day',
    'agent',
    'agentId',
    'transport',
    'process',
    'user',
    'admin',
    'count',
    'level',
    'ruleId',
    'reason',
    'folder',
    'example',
    'lastSeen',
    'hours',
    'perHour',
    'mount',
    'usedPercent',
    'daysUntilFull',
    'topContainer',
    'topCount',
    'kind',
    'containersKnown',
    'containers',
]);

export function errorMessage(err: unknown, fallback: string): string {
    return err instanceof Error && err.message ? err.message : fallback;
}

export async function getJson(url: string): Promise<unknown> {
    const res = await fetch(url, { cache: 'no-store' });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
        const message =
            data && typeof data === 'object' && typeof (data as { error?: unknown }).error === 'string'
                ? (data as { error: string }).error
                : `Request failed (HTTP ${res.status})`;
        throw new Error(message);
    }
    return data;
}

export async function postJson(url: string, body: unknown): Promise<Record<string, unknown>> {
    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) {
        const message =
            data && typeof data.error === 'string' && data.error
                ? data.error
                : `Request failed (HTTP ${res.status})`;
        throw new Error(message);
    }
    return data ?? {};
}

export async function patchJson(url: string, body: unknown): Promise<Record<string, unknown>> {
    const res = await fetch(url, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) {
        const message =
            data && typeof data.error === 'string' && data.error
                ? data.error
                : `Request failed (HTTP ${res.status})`;
        throw new Error(message);
    }
    return data ?? {};
}

export async function deleteJson(url: string, body: unknown): Promise<Record<string, unknown>> {
    const res = await fetch(url, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) {
        const message =
            data && typeof data.error === 'string' && data.error
                ? data.error
                : `Request failed (HTTP ${res.status})`;
        throw new Error(message);
    }
    return data ?? {};
}

export function absoluteTime(ms: number): string {
    return new Date(ms).toLocaleString();
}

export function relativeTime(ms: number | null, t: Translate): string {
    if (ms === null || !Number.isFinite(ms)) return t('security.time.never');
    const seconds = Math.max(0, Math.floor((Date.now() - ms) / 1000));
    if (seconds < 60) return t('security.time.seconds_ago', [seconds]);
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return t('security.time.minutes_ago', [minutes]);
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return t('security.time.hours_ago', [hours]);
    const days = Math.floor(hours / 24);
    if (days === 1) return t('security.time.days_ago_one');
    if (days < 30) return t('security.time.days_ago', [days]);
    return new Date(ms).toLocaleDateString();
}

export function severityVariant(severity: Severity): 'danger' | 'warning' | 'neutral' {
    if (severity === 'high') return 'danger';
    if (severity === 'medium') return 'warning';
    return 'neutral';
}

export function severityLabel(severity: Severity, t: Translate): string {
    return t(`security.severity.${severity}`);
}

export function incidentTypeLabel(type: IncidentType, t: Translate): string {
    return t(`security.incident_type.${type}`);
}

// ==================== automation errors and log reasons ====================

/** Every code the automation PUT route can answer with. */
export const AUTOMATION_ERROR_KEYS: Readonly<Record<string, string>> = {
    invalid_enabled: 'security.automation.error_invalid_enabled',
    invalid_rules: 'security.automation.error_invalid_rules',
    too_many_rules: 'security.automation.error_too_many_rules',
    duplicate_rule_id: 'security.automation.error_duplicate_rule_id',
    invalid_rule: 'security.automation.error_invalid_rule',
    invalid_action: 'security.automation.error_invalid_action',
    invalid_types: 'security.automation.error_invalid_types',
    invalid_severity: 'security.automation.error_invalid_severity',
    invalid_device: 'security.automation.error_invalid_device',
    invalid_subject: 'security.automation.error_invalid_subject',
    invalid_duration: 'security.automation.error_invalid_duration',
    invalid_combination: 'security.automation.error_invalid_combination',
    new_rule_not_dry_run: 'security.automation.error_new_rule_not_dry_run',
    unknown_rule_id: 'security.automation.error_unknown_rule_id',
    activation_not_confirmed: 'security.automation.error_activation_not_confirmed',
    unknown_field: 'security.automation.error_unknown_field',
    unknown_rule_field: 'security.automation.error_unknown_rule_field',
    rules_file_invalid: 'security.automation.error_rules_file_invalid',
    save_failed: 'security.automation.save_failed',
};

export function automationErrorKey(code: string | null | undefined): string {
    return (code ? AUTOMATION_ERROR_KEYS[code] : undefined) ?? 'security.automation.save_failed';
}

/**
 * Every code the block store, the Wazuh response store and the automation
 * runner can put into a log entry. Unknown codes (including the dynamic
 * `write_failed_<status>`) fall back to a generic sentence.
 */
export const AUTOMATION_LOG_REASON_KEYS: Readonly<Record<string, string>> = {
    invalid_kind: 'security.automation.log_reason_invalid_kind',
    invalid_target: 'security.automation.log_reason_invalid_target',
    invalid_duration: 'security.automation.log_reason_invalid_duration',
    unknown_device: 'security.automation.log_reason_unknown_device',
    no_addresses: 'security.automation.log_reason_no_addresses',
    not_configured: 'security.automation.log_reason_not_configured',
    allowlist_mode: 'security.automation.log_reason_allowlist_mode',
    already_blocked: 'security.automation.log_reason_already_blocked',
    already_blocked_elsewhere: 'security.automation.log_reason_already_blocked_elsewhere',
    protected_device: 'security.automation.log_reason_protected_device',
    requester_unknown: 'security.automation.log_reason_requester_unknown',
    backend_failed: 'security.automation.log_reason_backend_failed',
    protection_unavailable: 'security.automation.log_reason_protection_unavailable',
    invalid_action: 'security.automation.log_reason_invalid_action',
    invalid_index: 'security.automation.log_reason_invalid_index',
    invalid_id: 'security.automation.log_reason_invalid_id',
    finding_not_found: 'security.automation.log_reason_finding_not_found',
    finding_too_old: 'security.automation.log_reason_finding_too_old',
    agent_not_found: 'security.automation.log_reason_agent_not_found',
    agent_inactive: 'security.automation.log_reason_agent_inactive',
    agent_version: 'security.automation.log_reason_agent_version',
    invalid_address: 'security.automation.log_reason_invalid_address',
    protected_address: 'security.automation.log_reason_protected_address',
    private_requires_confirm: 'security.automation.log_reason_private_requires_confirm',
    invalid_user: 'security.automation.log_reason_invalid_user',
    unknown_user: 'security.automation.log_reason_unknown_user',
    system_account: 'security.automation.log_reason_system_account',
    last_admin: 'security.automation.log_reason_last_admin',
    inventory_unknown: 'security.automation.log_reason_inventory_unknown',
    duplicate: 'security.automation.log_reason_duplicate',
    rate_limited: 'security.automation.log_reason_rate_limited',
    no_finding: 'security.automation.log_reason_no_finding',
    limit_reached: 'security.automation.log_reason_limit_reached',
    unconfirmed: 'security.automation.log_reason_unconfirmed',
    write_failed: 'security.automation.log_reason_write_failed',
};

export function automationLogReasonKey(code: string | null | undefined): string {
    return (code ? AUTOMATION_LOG_REASON_KEYS[code] : undefined) ??
        'security.automation.log_reason_unknown';
}

export function incidentHint(type: IncidentType, t: Translate, args?: (string | number)[]): string {
    return t(`security.incident_type.${type}_hint`, args);
}

/** High first, then the most recent. Keeps a stable order for the list. */
export function sortIncidents(incidents: Incident[]): Incident[] {
    return [...incidents].sort(
        (a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || b.lastSeen - a.lastSeen
    );
}

export function sortPosture(checks: PostureCheck[]): PostureCheck[] {
    return [...checks].sort(
        (a, b) => POSTURE_RANK[a.status] - POSTURE_RANK[b.status] || a.id.localeCompare(b.id)
    );
}

export function detailLabel(key: string, t: Translate): string {
    if (!DETAIL_KEYS.has(key)) return key;
    return t(`security.detail.${key}`);
}

const WAZUH_LEVEL_NAMES: ReadonlySet<string> = new Set([
    'critical',
    'high',
    'medium',
    'low',
    'info',
    'informational',
]);

/**
 * Formats one incident detail value. Timestamps become relative times, a
 * Wazuh level becomes its translated text.
 */
export function detailValue(
    key: string,
    value: string | number | boolean,
    t: Translate
): string {
    if (typeof value === 'boolean') return value ? t('security.value.yes') : t('security.value.no');
    if (key === 'lastSeen' && typeof value === 'number' && value > 0) {
        return relativeTime(value, t);
    }
    if (key === 'level' && typeof value === 'string' && WAZUH_LEVEL_NAMES.has(value)) {
        return t(`wazuh.level.${value}`);
    }
    return String(value);
}

/** True when the monitor is enabled but clearly not working. */
export function monitorTroubled(status: MonitorStatus): boolean {
    if (status.lastError) return true;
    if (status.lastSuccessAt === null) return true;
    return Date.now() - status.lastSuccessAt > STALE_AFTER_MS;
}

export function diagnoseHref(incident: Incident): string {
    if (incident.deviceKey === `ip:${incident.ip}` || !incident.subject) {
        return `/diagnose?client=${encodeURIComponent(incident.ip)}`;
    }
    return `/diagnose?domain=${encodeURIComponent(incident.subject)}`;
}

/** Shortens a string for a cell without breaking the layout. */
export function truncate(value: string, max: number): string {
    return value.length > max ? `${value.slice(0, max)}…` : value;
}

export function detectorLabel(detector: string, t: Translate): string {
    return t(`security.detector.${detector}`);
}

export function detectorDescription(detector: string, t: Translate): string {
    return t(`security.detector.${detector}_desc`);
}
