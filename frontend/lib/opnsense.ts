/**
 * OPNsense API Client for DHCP Leases
 */

import https from 'node:https';

export interface DHCPLease {
    address: string;
    mac: string;
    hostname: string;
    type: 'static' | 'dynamic';
    state?: string;
    descr?: string;
    start?: string;
    end?: string;
}

export interface OPNsenseConfig {
    url: string;
    key: string;
    secret: string;
    backend: 'kea' | 'dnsmasq';
    skip_ssl_verify?: boolean;
}

const REQUEST_TIMEOUT_MS = 15000;

interface RawResponse {
    status: number;
    body: string;
}

/**
 * One HTTPS request that does not verify the certificate.
 * Uses node:https so that only THIS request ignores the certificate; the
 * process-wide TLS setting (and every parallel request) stays untouched.
 * Redirects are not followed.
 */
function httpsRequestNoVerify(
    url: string,
    options: { method: string; headers: Record<string, string>; body?: string }
): Promise<RawResponse> {
    return new Promise((resolve, reject) => {
        let settled = false;
        const finish = (fn: () => void) => {
            if (settled) return;
            settled = true;
            fn();
        };

        const req = https.request(
            url,
            {
                method: options.method,
                headers: options.headers,
                rejectUnauthorized: false,
                timeout: REQUEST_TIMEOUT_MS,
            },
            res => {
                const chunks: Buffer[] = [];
                res.on('data', chunk => {
                    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
                });
                res.on('end', () => {
                    finish(() =>
                        resolve({
                            status: res.statusCode ?? 0,
                            body: Buffer.concat(chunks).toString('utf-8'),
                        })
                    );
                });
                res.on('error', err => finish(() => reject(err)));
            }
        );

        req.on('timeout', () => {
            req.destroy(new Error('OPNsense request timed out'));
        });
        req.on('error', err => finish(() => reject(err)));

        if (options.body) req.write(options.body);
        req.end();
    });
}

function normalizeHeaders(headers: RequestInit['headers']): Record<string, string> {
    const result: Record<string, string> = {};
    if (!headers) return result;
    if (headers instanceof Headers) {
        headers.forEach((value, key) => {
            result[key] = value;
        });
        return result;
    }
    if (Array.isArray(headers)) {
        for (const [key, value] of headers) result[key] = value;
        return result;
    }
    for (const [key, value] of Object.entries(headers)) {
        if (value !== undefined) result[key] = String(value);
    }
    return result;
}

/**
 * Helper to make authenticated requests to OPNsense API
 */
async function opnsenseFetch(config: OPNsenseConfig, endpoint: string, options: RequestInit = {}) {
    const auth = Buffer.from(`${config.key}:${config.secret}`).toString('base64');
    const url = `${config.url.replace(/\/$/, '')}${endpoint}`;

    const headers = {
        'Authorization': `Basic ${auth}`,
        'Accept': 'application/json',
        ...normalizeHeaders(options.headers),
    };
    const method = (options.method || 'GET').toUpperCase();

    // Self-signed certificates: bypass verification for this single request only.
    if (config.skip_ssl_verify && url.startsWith('https://')) {
        let body: string | undefined;
        if (typeof options.body === 'string') {
            body = options.body;
        } else if (options.body !== undefined && options.body !== null) {
            body = String(options.body);
        }

        const res = await httpsRequestNoVerify(url, { method, headers, body });

        if (res.status < 200 || res.status >= 300) {
            const errorHint = res.body.includes('tp-link')
                ? ' (Warning: Request seems to be hitting a TP-Link device instead of OPNsense!)'
                : '';
            throw new Error(
                `OPNsense API error: ${res.status} at ${url}${errorHint} - ${res.body.substring(0, 200)}`
            );
        }

        return res.body ? JSON.parse(res.body) : {};
    }

    const res = await fetch(url, {
        ...options,
        method,
        headers,
        signal: options.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!res.ok) {
        const text = await res.text();
        let errorHint = '';
        if (text.includes('tp-link')) {
            errorHint = ' (Warning: Request seems to be hitting a TP-Link device instead of OPNsense!)';
        }
        throw new Error(`OPNsense API error: ${res.status} at ${url}${errorHint} - ${text.substring(0, 200)}`);
    }

    return res.json();
}

/**
 * Suricata alerts from the IDS service, newest first. An installation without
 * IDS answers with an empty array. The response is returned unparsed: the
 * security detector validates every field itself.
 */
export async function fetchIdsAlerts(config: OPNsenseConfig): Promise<unknown> {
    return opnsenseFetch(config, '/api/ids/service/query_alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ current: 1, rowCount: 500, searchPhrase: '' })
    });
}

/**
 * Live firewall log, newest first. With a digest the response ends at the row
 * carrying that digest, so the digest works as a cursor between runs.
 */
export async function fetchFirewallLog(
    config: OPNsenseConfig,
    options: { limit?: number; digest?: string | null } = {}
): Promise<unknown> {
    const limit =
        typeof options.limit === 'number' && Number.isFinite(options.limit) && options.limit > 0
            ? Math.trunc(options.limit)
            : 5000;
    const digest = options.digest ?? null;
    const query = digest
        ? `?limit=${limit}&digest=${encodeURIComponent(digest)}`
        : `?limit=${limit}`;

    return opnsenseFetch(config, `/api/diagnostics/firewall/log${query}`);
}

/**
 * Fetch DHCPv4 leases based on the configured backend.
 * With `strict`, only the dynamic leases are requested and returned; a failed
 * dynamic-lease request throws instead of returning a partial list (used by
 * the notification monitor).
 */
export async function getDHCPLeases(
    config: OPNsenseConfig,
    options: { strict?: boolean } = {}
): Promise<DHCPLease[]> {
    const strict = options.strict === true;

    // Standard OPNsense MVC search body for grids
    const searchBody = { rowCount: 1000, current: 1, searchPhrase: "" };
    const leases: DHCPLease[] = [];

    console.log(`Starting OPNsense discovery for backend: ${config.backend}`);

    if (strict) {
        // Strict mode is used by the notification monitor: only dynamic leases,
        // no static/legacy requests. A failing static request during the silent
        // baseline would later announce every reserved device as new.
        const endpoint =
            config.backend === 'kea' ? '/api/kea/leases4/search' : '/api/dnsmasq/service/search';
        const response = await opnsenseFetch(config, endpoint, {
            method: 'POST',
            body: JSON.stringify(searchBody),
            headers: { 'Content-Type': 'application/json' }
        });

        const text = (value: unknown): string => (typeof value === 'string' ? value : '');
        const rawRows: unknown[] = Array.isArray(response?.rows) ? response.rows : [];

        return rawRows.map((item): DHCPLease => {
            const row = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
            const hostname = text(row.hostname) || 'Unknown';
            if (config.backend === 'kea') {
                return {
                    address: text(row.address),
                    mac: text(row.hwaddr),
                    hostname,
                    type: 'dynamic',
                    state: text(row.state),
                    start: text(row.cltt),
                    end: text(row.expire)
                };
            }
            return {
                address: text(row.address),
                mac: text(row.hwaddr),
                hostname,
                type: 'dynamic',
                descr: text(row.description)
            };
        });
    }

    if (config.backend === 'kea') {
        const [dynamicRes, staticRes, legacyRes] = await Promise.allSettled([
            opnsenseFetch(config, '/api/kea/leases4/search', {
                method: 'POST',
                body: JSON.stringify(searchBody),
                headers: { 'Content-Type': 'application/json' }
            }),
            opnsenseFetch(config, '/api/kea/dhcpv4/searchSubnetReservations', {
                method: 'POST',
                body: JSON.stringify(searchBody),
                headers: { 'Content-Type': 'application/json' }
            }),
            opnsenseFetch(config, '/api/dhcpv4/static_mappings/search', {
                method: 'POST',
                body: JSON.stringify(searchBody),
                headers: { 'Content-Type': 'application/json' }
            })
        ]);

        console.log('[OPNsense] Kea API results:', {
            dynamic: dynamicRes.status,
            static: staticRes.status,
            legacy: legacyRes.status
        });

        if (dynamicRes.status === 'rejected') {
            console.error('[OPNsense] Dynamic leases API failed:', dynamicRes.reason);
        }
        if (staticRes.status === 'rejected') {
            console.error('[OPNsense] Static reservations API failed:', staticRes.reason);
        }
        if (legacyRes.status === 'rejected') {
            console.error('[OPNsense] Legacy static API failed:', legacyRes.reason);
        }

        if (dynamicRes.status === 'fulfilled' && Array.isArray(dynamicRes.value.rows)) {
            console.log(`Found ${dynamicRes.value.rows.length} dynamic Kea leases`);
            leases.push(...dynamicRes.value.rows.map((row: any) => ({
                address: row.address,
                mac: row.hwaddr,
                hostname: row.hostname || 'Unknown',
                type: 'dynamic' as const,
                state: row.state,
                start: row.cltt,
                end: row.expire
            })));
        }

        if (staticRes.status === 'fulfilled' && Array.isArray(staticRes.value.rows)) {
            console.log(`Found ${staticRes.value.rows.length} static Kea reservations`);
            leases.push(...staticRes.value.rows.map((row: any) => ({
                address: row.ip_address || row.address,
                mac: row.hwaddr || row.mac,
                hostname: row.hostname || 'Unknown',
                type: 'static' as const,
                descr: row.description || row.descr
            })));
        }

        if (legacyRes.status === 'fulfilled' && Array.isArray(legacyRes.value.rows)) {
            console.log(`Found ${legacyRes.value.rows.length} legacy DHCPv4 mappings`);
            leases.push(...legacyRes.value.rows.map((row: any) => ({
                address: row.ipaddr || row.address,
                mac: row.mac,
                hostname: row.hostname || 'Unknown',
                type: 'static' as const,
                descr: row.descr || row.description
            })));
        }

    } else {
        // Dnsmasq Backend
        const [dynamicRes, staticRes, legacyRes] = await Promise.allSettled([
            opnsenseFetch(config, '/api/dnsmasq/service/search', {
                method: 'POST',
                body: JSON.stringify(searchBody),
                headers: { 'Content-Type': 'application/json' }
            }),
            opnsenseFetch(config, '/api/dnsmasq/service/searchStatic', {
                method: 'POST',
                body: JSON.stringify(searchBody),
                headers: { 'Content-Type': 'application/json' }
            }),
            opnsenseFetch(config, '/api/dhcpv4/static_mappings/search', {
                method: 'POST',
                body: JSON.stringify(searchBody),
                headers: { 'Content-Type': 'application/json' }
            })
        ]);

        if (dynamicRes.status === 'fulfilled' && Array.isArray(dynamicRes.value.rows)) {
            console.log(`Found ${dynamicRes.value.rows.length} dynamic Dnsmasq leases`);
            leases.push(...dynamicRes.value.rows.map((row: any) => ({
                address: row.address,
                mac: row.hwaddr,
                hostname: row.hostname || 'Unknown',
                type: 'dynamic' as const,
                descr: row.description
            })));
        }

        if (staticRes.status === 'fulfilled' && Array.isArray(staticRes.value.rows)) {
            console.log(`Found ${staticRes.value.rows.length} static Dnsmasq entries`);
            leases.push(...staticRes.value.rows.map((row: any) => ({
                address: row.address || row.ip,
                mac: row.hwaddr || row.mac,
                hostname: row.hostname || 'Unknown',
                type: 'static' as const,
                descr: row.description || row.descr
            })));
        }

        if (legacyRes.status === 'fulfilled' && Array.isArray(legacyRes.value.rows)) {
            console.log(`Found ${legacyRes.value.rows.length} legacy DHCPv4 mappings`);
            leases.push(...legacyRes.value.rows.map((row: any) => ({
                address: row.ipaddr || row.address,
                mac: row.mac,
                hostname: row.hostname || 'Unknown',
                type: 'static' as const,
                descr: row.descr || row.description
            })));
        }
    }

    // Deduplicate by IP (prefer dynamic if both exist? actually static is more "correct" for hostnames)
    const uniqueLeases = new Map();
    leases.forEach(l => {
        if (!uniqueLeases.has(l.address) || l.type === 'static') {
            uniqueLeases.set(l.address, l);
        }
    });

    return Array.from(uniqueLeases.values());
}
