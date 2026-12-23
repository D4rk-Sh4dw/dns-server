// Server-side configuration posture.
//
// `evaluatePosture` is pure: everything it needs is passed in, so it never
// touches the environment or a backend and `node --test` can load this module
// without any runtime import of another local module. `collectPosture` gathers
// the input for the API route; every backend call is fault-isolated and
// time-bounded and degrades to the 'unknown' state.
//
// Secrets and their lengths are never returned, logged or put into details.

export type PostureStatus = 'ok' | 'warning' | 'critical' | 'unknown';

export type PostureCheckId =
    | 'defaultPassword'
    | 'weakPassword'
    | 'authSecret'
    | 'authDisabled'
    | 'protection'
    | 'safeBrowsing'
    | 'threatList'
    | 'filterAge'
    | 'queryLog'
    | 'dnssec'
    | 'opnsenseTls';

export interface PostureCheck {
    id: PostureCheckId;
    status: PostureStatus;
    detail?: Record<string, string | number>;
}

export interface PostureEnv {
    adminPassword?: string | null;
    adguardPassword?: string | null;
    technitiumPassword?: string | null;
    authSecret?: string | null;
    authDisabled?: boolean;
}

export interface PostureFilter {
    enabled: boolean;
    url: string;
    /** Last successful update as epoch milliseconds, null when unknown. */
    lastUpdated?: number | null;
}

export interface PostureInput {
    env: PostureEnv;
    /** Clock for the filter age check (defaults to Date.now()). */
    now?: number;
    /** null / undefined = backend could not be asked. */
    protection?: { enabled: boolean } | null;
    safeBrowsing?: { enabled: boolean } | null;
    filters?: PostureFilter[] | null;
    /** Injected threat list catalogue; null / undefined = unknown. */
    threatListUrls?: ReadonlySet<string> | readonly string[] | null;
    queryLog?: { enabled: boolean; anonymizeClientIp: boolean } | null;
    dns?: { dnssecEnabled: boolean } | null;
    opnsense?: { configured: boolean; skipSslVerify: boolean } | null;
}

export const MIN_PASSWORD_LENGTH = 12;
export const MIN_AUTH_SECRET_LENGTH = 32;
export const MAX_FILTER_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** Passwords that every default installation ships with. */
const DEFAULT_PASSWORDS: ReadonlySet<string> = new Set(['admin123', 'admin']);

/** Examples published in documentation and repositories. */
const PUBLISHED_AUTH_SECRETS: ReadonlySet<string> = new Set([
    'this_is_a_very_secret_key_for_nextauth',
    'change_me_to_a_random_string',
]);

function check(
    id: PostureCheckId,
    status: PostureStatus,
    detail?: Record<string, string | number>
): PostureCheck {
    return detail ? { id, status, detail } : { id, status };
}

function isDefaultPassword(value: unknown): boolean {
    return typeof value !== 'string' || value.length === 0 || DEFAULT_PASSWORDS.has(value);
}

function flagCheck(
    id: PostureCheckId,
    value: { enabled: boolean } | null | undefined,
    badStatus: PostureStatus
): PostureCheck {
    if (!value) return check(id, 'unknown');
    return check(id, value.enabled ? 'ok' : badStatus);
}

function threatLists(value: PostureInput['threatListUrls']): ReadonlySet<string> | null {
    if (!value) return null;
    if (Array.isArray(value)) return new Set(value);
    return value as ReadonlySet<string>;
}

/**
 * Evaluates the dashboard posture. Never returns or logs a secret or its
 * length; details only name a variable or count findings.
 */
export function evaluatePosture(input: PostureInput): PostureCheck[] {
    const now = input.now ?? Date.now();
    const env = input.env ?? {};

    const passwordVariables: Array<[string, string | null | undefined]> = [
        ['ADMIN_PASSWORD', env.adminPassword],
        ['ADGUARD_PASS', env.adguardPassword],
        ['TECHNITIUM_PASSWORD', env.technitiumPassword],
    ];
    const defaultVariables = passwordVariables
        .filter(([, value]) => isDefaultPassword(value))
        .map(([name]) => name)
        .join(', ');
    const adminPassword = typeof env.adminPassword === 'string' ? env.adminPassword : '';

    const authSecret = typeof env.authSecret === 'string' ? env.authSecret : '';
    const authSecretStatus: PostureStatus =
        authSecret.length === 0 ||
        authSecret.length < MIN_AUTH_SECRET_LENGTH ||
        PUBLISHED_AUTH_SECRETS.has(authSecret)
            ? 'critical'
            : 'ok';

    let threatListStatus: PostureStatus = 'unknown';
    const allowedThreatUrls = threatLists(input.threatListUrls);
    if (input.filters && allowedThreatUrls) {
        const enabled = input.filters.filter(filter => filter.enabled);
        threatListStatus = enabled.some(filter => allowedThreatUrls.has(filter.url))
            ? 'ok'
            : 'warning';
    }

    let filterAgeStatus: PostureStatus = 'unknown';
    let staleFilters = 0;
    if (input.filters) {
        const enabled = input.filters.filter(filter => filter.enabled);
        const dated = enabled.filter(
            filter =>
                typeof filter.lastUpdated === 'number' && Number.isFinite(filter.lastUpdated)
        );
        if (enabled.length === 0) {
            filterAgeStatus = 'ok';
        } else if (dated.length > 0) {
            staleFilters = dated.filter(
                filter => now - (filter.lastUpdated as number) > MAX_FILTER_AGE_MS
            ).length;
            filterAgeStatus = staleFilters > 0 ? 'warning' : 'ok';
        }
    }

    let queryLogStatus: PostureStatus = 'unknown';
    if (input.queryLog) {
        queryLogStatus =
            input.queryLog.enabled && !input.queryLog.anonymizeClientIp ? 'ok' : 'warning';
    }

    let dnssecStatus: PostureStatus = 'unknown';
    if (input.dns) {
        dnssecStatus = input.dns.dnssecEnabled ? 'ok' : 'warning';
    }

    let opnsenseStatus: PostureStatus = 'unknown';
    if (input.opnsense) {
        opnsenseStatus =
            input.opnsense.configured && input.opnsense.skipSslVerify ? 'warning' : 'ok';
    }

    return [
        check(
            'defaultPassword',
            defaultVariables ? 'critical' : 'ok',
            defaultVariables ? { variable: defaultVariables } : undefined
        ),
        check(
            'weakPassword',
            adminPassword.length < MIN_PASSWORD_LENGTH ? 'warning' : 'ok'
        ),
        check('authSecret', authSecretStatus),
        check('authDisabled', env.authDisabled === true ? 'warning' : 'ok'),
        flagCheck('protection', input.protection, 'critical'),
        flagCheck('safeBrowsing', input.safeBrowsing, 'warning'),
        check('threatList', threatListStatus),
        check(
            'filterAge',
            filterAgeStatus,
            filterAgeStatus === 'unknown' ? undefined : { count: staleFilters }
        ),
        check('queryLog', queryLogStatus),
        check('dnssec', dnssecStatus),
        check('opnsenseTls', opnsenseStatus),
    ];
}

// ==================== server-side collection ====================

const BACKEND_TIMEOUT_MS = 5000;

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

/** Resolves to null instead of throwing when the backend fails or is slow. */
async function bounded<T>(label: string, task: () => Promise<T>): Promise<T | null> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await Promise.race([
            task(),
            new Promise<never>((_, reject) => {
                timer = setTimeout(
                    () => reject(new Error(`${label} timed out`)),
                    BACKEND_TIMEOUT_MS
                );
            }),
        ]);
    } catch (error) {
        console.warn(
            `[Posture] ${label} unavailable:`,
            error instanceof Error ? error.message : error
        );
        return null;
    } finally {
        if (timer) clearTimeout(timer);
    }
}

function parseTimestamp(value: unknown): number | null {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value) {
        const parsed = Date.parse(value);
        return Number.isNaN(parsed) ? null : parsed;
    }
    return null;
}

async function collectFilters(): Promise<PostureFilter[] | null> {
    const adguard = await import('./adguard');
    const response = await adguard.getFiltering();
    const data = asRecord(response);
    if (!data || !Array.isArray(data.filters)) return null;

    const filters: PostureFilter[] = [];
    for (const item of data.filters) {
        const filter = asRecord(item);
        if (!filter) continue;
        filters.push({
            enabled: filter.enabled === true,
            url: typeof filter.url === 'string' ? filter.url : '',
            lastUpdated: parseTimestamp(filter.last_updated),
        });
    }
    return filters;
}

async function collectOpnsense(): Promise<{ configured: boolean; skipSslVerify: boolean } | null> {
    const fs = await import('node:fs/promises');
    const { existsSync } = await import('node:fs');
    const path = await import('node:path');

    const candidates = ['/app/config_mount/opnsense.json'];
    candidates.push(path.resolve(process.cwd(), '..', 'config', 'opnsense.json'));

    for (const candidate of candidates) {
        if (!existsSync(candidate)) continue;
        const raw = await fs.readFile(candidate, 'utf-8');
        const data = asRecord(JSON.parse(raw) as unknown);
        if (!data) return null;
        return {
            configured: typeof data.url === 'string' && data.url.length > 0,
            skipSslVerify: data.skip_ssl_verify === true,
        };
    }
    return { configured: false, skipSslVerify: false };
}

/**
 * Collects the current posture from the environment and the backends. A
 * backend that fails or exceeds its time budget only makes its checks
 * 'unknown'.
 */
export async function collectPosture(): Promise<PostureCheck[]> {
    const env: PostureEnv = {
        adminPassword: process.env.ADMIN_PASSWORD,
        adguardPassword: process.env.ADGUARD_PASS,
        technitiumPassword: process.env.TECHNITIUM_PASSWORD,
        authSecret: process.env.AUTH_SECRET,
        authDisabled: process.env.AUTH_DISABLED === 'true',
    };

    const [dnsInfo, safeBrowsingInfo, filters, queryLogInfo, opnsense, threatListUrls] =
        await Promise.all([
            bounded('AdGuard DNS info', async () => {
                const adguard = await import('./adguard');
                return adguard.getDnsConfig();
            }),
            bounded('AdGuard Safe Browsing', async () => {
                const adguard = await import('./adguard');
                return adguard.getSafeBrowsingStatus();
            }),
            bounded('AdGuard filtering', collectFilters),
            bounded('AdGuard query log', async () => {
                const adguard = await import('./adguard');
                return adguard.getQueryLogConfig();
            }),
            bounded('OPNsense config', collectOpnsense),
            bounded('Threat list catalogue', async () => {
                const lists = await import('../constants/predefined-lists');
                return lists.THREAT_LIST_URLS;
            }),
        ]);

    const dns = asRecord(dnsInfo);
    const safeBrowsing = asRecord(safeBrowsingInfo);
    const queryLog = asRecord(queryLogInfo);

    const protection =
        dns && typeof dns.protection_enabled === 'boolean'
            ? { enabled: dns.protection_enabled }
            : null;
    const dnsStatus =
        dns && typeof dns.dnssec_enabled === 'boolean'
            ? { dnssecEnabled: dns.dnssec_enabled }
            : null;
    const safeBrowsingStatus =
        safeBrowsing && typeof safeBrowsing.enabled === 'boolean'
            ? { enabled: safeBrowsing.enabled }
            : null;
    const queryLogStatus =
        queryLog &&
        typeof queryLog.enabled === 'boolean' &&
        typeof queryLog.anonymize_client_ip === 'boolean'
            ? {
                  enabled: queryLog.enabled,
                  anonymizeClientIp: queryLog.anonymize_client_ip,
              }
            : null;

    return evaluatePosture({
        env,
        protection,
        safeBrowsing: safeBrowsingStatus,
        filters,
        threatListUrls: threatListUrls ?? null,
        queryLog: queryLogStatus,
        dns: dnsStatus,
        opnsense,
    });
}
