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
    'folder',
    'example',
    'lastSeen',
    'hours',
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

export function incidentHint(type: IncidentType, t: Translate): string {
    return t(`security.incident_type.${type}_hint`);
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
