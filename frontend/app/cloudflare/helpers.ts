import type {
    CloudflareRecord,
    DynDnsEntry,
    FieldErrors,
    RecordFormState,
} from './types';

export type Translate = (key: string, args?: (string | number)[]) => string;

export function errorMessage(err: unknown, fallback: string): string {
    return err instanceof Error && err.message ? err.message : fallback;
}

export async function getJson(url: string): Promise<unknown> {
    const res = await fetch(url);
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

export function recordValue(rec: CloudflareRecord): string {
    if (rec.type === 'SRV' && rec.data) {
        const { priority = 0, weight = 0, port = 0, target = '' } = rec.data;
        return `${priority} ${weight} ${port} ${target}`.trim();
    }
    return rec.content ?? '';
}

export function shortName(fullName: string, zoneName: string): string {
    const zone = (zoneName || '').replace(/\.$/, '').toLowerCase();
    const name = (fullName || '').replace(/\.$/, '');
    if (!name) return '@';
    if (!zone || name.toLowerCase() === zone) return '@';
    if (name.toLowerCase().endsWith(`.${zone}`)) return name.slice(0, -(zone.length + 1));
    return name;
}

export function absoluteName(name: string, zoneName: string): string {
    const zone = zoneName.replace(/\.$/, '');
    const raw = name.replace(/\.$/, '').trim();
    if (!raw || raw === '@') return zone;
    if (raw.toLowerCase() === zone.toLowerCase()) return zone;
    if (raw.toLowerCase().endsWith(`.${zone.toLowerCase()}`)) return raw;
    return `${raw}.${zone}`;
}

export function formatTtl(ttl: number | undefined, t: Translate): string {
    if (!ttl || ttl === 1) return t('cloudflare.ttl_auto');
    if (ttl % 86400 === 0) return `${ttl / 86400} d`;
    if (ttl % 3600 === 0) return `${ttl / 3600} h`;
    if (ttl % 60 === 0) return `${ttl / 60} min`;
    return `${ttl} s`;
}

export function formatInterval(minutes?: number): string {
    if (!minutes) return '-';
    if (minutes % 1440 === 0) return `${minutes / 1440} d`;
    if (minutes % 60 === 0) return `${minutes / 60} h`;
    return `${minutes} min`;
}

export function relativeTime(value: string | undefined, t: Translate): string {
    if (!value) return t('cloudflare.time_never');
    const time = new Date(value).getTime();
    if (Number.isNaN(time)) return t('cloudflare.time_never');
    const seconds = Math.max(0, Math.floor((Date.now() - time) / 1000));
    if (seconds < 60) return t('cloudflare.time_seconds_ago', [seconds]);
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return t('cloudflare.time_minutes_ago', [minutes]);
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return t('cloudflare.time_hours_ago', [hours]);
    const days = Math.floor(hours / 24);
    if (days === 1) return t('cloudflare.time_days_ago_one');
    if (days < 30) return t('cloudflare.time_days_ago', [days]);
    return new Date(value).toLocaleDateString();
}

export function hostnameOf(entry: DynDnsEntry): string {
    if (!entry.name || entry.name === '@') return entry.zone;
    return `${entry.name}.${entry.zone}`;
}

function isValidIPv4(value: string): boolean {
    const parts = value.trim().split('.');
    if (parts.length !== 4) return false;
    return parts.every(part => /^\d{1,3}$/.test(part) && Number(part) <= 255);
}

function isIntegerInRange(value: number, min: number, max: number): boolean {
    return Number.isInteger(value) && value >= min && value <= max;
}

export function validateRecordForm(form: RecordFormState, t: Translate): FieldErrors {
    const errors: FieldErrors = {};
    const content = form.content.trim();

    if (form.type === 'A') {
        if (!content) errors.content = t('cloudflare.err_ipv4_required');
        else if (!isValidIPv4(content)) errors.content = t('cloudflare.err_ipv4_invalid');
    } else if (form.type === 'AAAA') {
        if (!content) errors.content = t('cloudflare.err_ipv6_required');
        else if (!content.includes(':')) errors.content = t('cloudflare.err_ipv6_invalid');
    } else if (form.type === 'CNAME') {
        if (!content) errors.content = t('cloudflare.err_target_required');
    } else if (form.type === 'MX') {
        if (!content) errors.content = t('cloudflare.err_mail_required');
    }

    if (form.type === 'SRV') {
        if (!form.target.trim()) errors.target = t('cloudflare.err_target_required');
        if (!isIntegerInRange(form.priority, 0, 65535)) errors.priority = t('cloudflare.err_priority_range');
        if (!isIntegerInRange(form.port, 1, 65535)) errors.port = t('cloudflare.err_port_range');
    } else if (form.type === 'MX' && !isIntegerInRange(form.priority, 0, 65535)) {
        errors.priority = t('cloudflare.err_priority_range');
    }

    return errors;
}
