export interface CloudflareStatus {
    configured: boolean;
    authType: 'token' | 'key';
    email: string;
    hasApiToken: boolean;
    hasApiKey: boolean;
}

export interface CloudflareZone {
    id: string;
    name: string;
    status: string;
    name_servers?: string[];
    plan?: { name?: string };
    created_on?: string;
    modified_on?: string;
}

export interface CloudflareSrvData {
    priority?: number;
    weight?: number;
    port?: number;
    target?: string;
}

export interface CloudflareRecord {
    id: string;
    zone_id?: string;
    zone_name?: string;
    name: string;
    type: string;
    content: string;
    ttl: number;
    proxied?: boolean;
    priority?: number;
    data?: CloudflareSrvData;
    comment?: string;
    modified_on?: string;
}

export interface DynDnsEntry {
    id: string;
    zone: string;
    name: string;
    type: 'A' | 'AAAA';
    intervalMinutes: number;
    enabled: boolean;
    lastIp?: string;
    lastCheckedAt?: string;
    lastError?: string;
}

export interface RecordFormState {
    type: string;
    name: string;
    content: string;
    ttl: number;
    priority: number;
    proxied: boolean;
    weight: number;
    port: number;
    target: string;
}

/** A zone reference used across the page, record dialog and DynDNS tab. */
export interface ZoneRef {
    id?: string;
    name: string;
}

export type FieldErrorKey = 'content' | 'target' | 'priority' | 'port';
export type FieldErrors = Partial<Record<FieldErrorKey, string>>;

export const CF_DASHBOARD_URL = 'https://dash.cloudflare.com';

export const RECORD_TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'SRV', 'CAA', 'PTR'];

export const PROXYABLE_TYPES = ['A', 'AAAA', 'CNAME'];

export const TTL_OPTIONS = [
    { value: 1, labelKey: 'cloudflare.ttl_auto' },
    { value: 60, labelKey: 'cloudflare.ttl_1_minute' },
    { value: 300, labelKey: 'cloudflare.ttl_5_minutes' },
    { value: 1800, labelKey: 'cloudflare.ttl_30_minutes' },
    { value: 3600, labelKey: 'cloudflare.ttl_1_hour' },
    { value: 86400, labelKey: 'cloudflare.ttl_1_day' },
];

export const EMPTY_FORM: RecordFormState = {
    type: 'A',
    name: '@',
    content: '',
    ttl: 1,
    priority: 10,
    proxied: false,
    weight: 0,
    port: 0,
    target: '',
};
