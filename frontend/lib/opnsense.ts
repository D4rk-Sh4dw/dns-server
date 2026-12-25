/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * OPNsense API Client for DHCP Leases
 */

import https from 'node:https';
import { isIP } from 'node:net';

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
    /** Firewall alias for device blocks. '' or absent = feature off. */
    blockAlias?: string;
    /** Firewall alias for remote (attacker) addresses. '' or absent = feature off. */
    attackerAlias?: string;
}

/** One row of the OPNsense ARP table. Every field is untrusted input. */
export interface ArpEntry {
    mac: string;
    ip: string;
    intf: string;
    intf_description: string;
    expired: boolean;
    permanent: boolean;
    manufacturer: string;
    hostname: string;
}

const REQUEST_TIMEOUT_MS = 15000;

interface RawResponse {
    status: number;
    body: string;
}

/** An OPNsense answer with a non-2xx status; `status` stays machine readable. */
export class OpnsenseApiError extends Error {
    status: number;

    constructor(status: number, message: string) {
        super(message);
        this.name = 'OpnsenseApiError';
        this.status = status;
    }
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
            throw new OpnsenseApiError(
                res.status,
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
        throw new OpnsenseApiError(
            res.status,
            `OPNsense API error: ${res.status} at ${url}${errorHint} - ${text.substring(0, 200)}`
        );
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

// ==================== IDS rules (Suricata) ====================

export type IdsMode = 'off' | 'detect' | 'prevent' | 'unknown';

export interface IdsRule {
    sid: string;
    msg: string;
    source: string;
    enabled: boolean;
    action: string;
    enabledDefault: string;
    actionDefault: string;
    classtype: string;
}

export const SID_PATTERN = /^\d{1,10}$/;

export function isValidSid(value: unknown): value is string {
    return typeof value === 'string' && SID_PATTERN.test(value);
}

function idsEnabledValue(value: unknown): boolean | null {
    if (value === '1' || value === 1 || value === true) return true;
    if (value === '0' || value === 0 || value === false) return false;
    return null;
}

function idsText(value: unknown): string {
    return typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '';
}

function parseIdsRuleRow(row: unknown, sid: string): IdsRule | null {
    const data = asObject(row);
    if (!data) return null;
    // Exact match only: a search for 200 must not accept 2000.
    if (String(data.sid) !== sid) return null;
    const enabled = idsEnabledValue(data.enabled);
    if (enabled === null) return null;
    return {
        sid,
        msg: idsText(data.msg),
        source: idsText(data.source),
        enabled,
        action: idsText(data.action),
        enabledDefault: idsText(data.enabled_default),
        actionDefault: idsText(data.action_default),
        classtype: idsText(data.classtype),
    };
}

function idsRuleRows(response: unknown): unknown[] {
    if (Array.isArray(response)) return response;
    const data = asObject(response);
    return data && Array.isArray(data.rows) ? data.rows : [];
}

/** Parses a search_installed_rules answer; null when no row matches exactly. */
export function parseIdsRuleResponse(response: unknown, sid: string): IdsRule | null {
    if (!isValidSid(sid)) return null;
    for (const row of idsRuleRows(response)) {
        const parsed = parseIdsRuleRow(row, sid);
        if (parsed) return parsed;
    }
    return null;
}

async function searchInstalledRules(
    config: OPNsenseConfig,
    sid: string
): Promise<unknown> {
    return opnsenseFetch(config, '/api/ids/settings/search_installed_rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ current: 1, rowCount: 20, searchPhrase: sid }),
    });
}

export async function fetchIdsRule(config: OPNsenseConfig, sid: string): Promise<IdsRule | null> {
    if (!isValidSid(sid)) throw new Error('invalid_sid');
    return parseIdsRuleResponse(await searchInstalledRules(config, sid), sid);
}

/**
 * The raw row of one installed rule, matched by exact sid, or null when no
 * row matches. The caller parses the row itself; this stays unparsed.
 */
export async function fetchIdsRuleRow(
    config: OPNsenseConfig,
    sid: string
): Promise<Record<string, unknown> | null> {
    if (!isValidSid(sid)) throw new Error('invalid_sid');
    for (const row of idsRuleRows(await searchInstalledRules(config, sid))) {
        const data = asObject(row);
        if (data && String(data.sid) === sid) return data;
    }
    return null;
}

function generalFromIdsResponse(response: unknown): Record<string, unknown> | null {
    const data = asObject(response);
    if (!data) return null;
    const ids = asObject(data.ids);
    if (ids) {
        const general = asObject(ids.general);
        if (general) return general;
    }
    // Some answers nest the general block directly.
    if ('enabled' in data || 'mode' in data || 'ips' in data) return data;
    return null;
}

function selectedModeKey(mode: Record<string, unknown>): string | null {
    for (const [key, entry] of Object.entries(mode)) {
        const option = asObject(entry);
        if (!option) continue;
        if (option.selected === 1 || option.selected === '1' || option.selected === true) {
            return key;
        }
    }
    return null;
}

/** Pure mode parsing for GET /api/ids/settings/get. */
export function parseIdsModeResponse(response: unknown): IdsMode {
    const general = generalFromIdsResponse(response);
    if (!general) return 'unknown';
    const enabled = idsEnabledValue(general.enabled);
    if (enabled === null) return 'unknown';
    if (!enabled) return 'off';

    const mode = general.mode;
    if (mode !== undefined && mode !== null && typeof mode === 'object' && !Array.isArray(mode)) {
        const selected = selectedModeKey(mode as Record<string, unknown>);
        if (!selected) return 'unknown';
        return selected === 'pcap' ? 'detect' : 'prevent';
    }
    if (typeof mode === 'string' && mode) {
        return mode === 'pcap' ? 'detect' : 'prevent';
    }
    // Older versions: no mode map, only the ips flag (1 = IPS/prevent).
    const ips = idsEnabledValue(general.ips);
    if (ips === null) return 'unknown';
    return ips ? 'prevent' : 'detect';
}

export async function fetchIdsMode(config: OPNsenseConfig): Promise<IdsMode> {
    const response: unknown = await opnsenseFetch(config, '/api/ids/settings/get');
    return parseIdsModeResponse(response);
}

export async function setIdsRuleEnabled(
    config: OPNsenseConfig,
    sid: string,
    enabled: boolean
): Promise<void> {
    if (!isValidSid(sid)) throw new Error('invalid_sid');
    await opnsenseFetch(config, `/api/ids/settings/toggle_rule/${sid}/${enabled ? 1 : 0}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
    });
}

/** Applies pending IDS rule changes. The caller decides when this runs. */
export async function reloadIdsRules(config: OPNsenseConfig): Promise<void> {
    await opnsenseFetch(config, '/api/ids/service/reload_rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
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

/** Builds the read-only NetFlow path; OPNsense does not decode %2C, so the comma stays raw. */
export function buildFlowSourceTotalsPath(
    fromSeconds: number,
    toSeconds: number,
    limit = 500
): string {
    const from = Math.max(0, Math.floor(fromSeconds));
    const to = Math.max(0, Math.floor(toSeconds));
    return `/api/diagnostics/networkinsight/top/FlowSourceAddrTotals/${from}/${to}/src_addr,direction/octets/${limit}?filter_field=direction&filter_value=in`;
}

/**
 * NetFlow top talkers by source address, direction "in" = into the firewall
 * (i.e. sent by the device). Read-only. The response is returned unparsed: the sensors module validates it.
 */
export async function fetchFlowSourceTotals(
    config: OPNsenseConfig,
    fromSeconds: number,
    toSeconds: number,
    limit = 500
): Promise<unknown> {
    return opnsenseFetch(config, buildFlowSourceTotalsPath(fromSeconds, toSeconds, limit));
}

function asText(value: unknown): string {
    return typeof value === 'string' ? value.trim() : '';
}

function asObject(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

/**
 * All port-forward rules of the OPNsense NAT page. The endpoint is read-only
 * and uses the same request helper (and its per-request TLS switch) as the
 * other calls. Pagination stops after 2000 rows; an incomplete or failed read
 * throws, so a caller never overwrites a complete stored list with a partial
 * one. A missing endpoint (older OPNsense) or a missing privilege surfaces as
 * `OpnsenseApiError` with the HTTP status.
 */
export async function fetchPortForwardRules(config: OPNsenseConfig): Promise<unknown[]> {
    const pageSize = 500;
    const maxRows = 2000;
    const rows: unknown[] = [];
    let total: number | null = null;

    for (let current = 1; current <= maxRows / pageSize; current++) {
        const response: unknown = await opnsenseFetch(
            config,
            `/api/firewall/d_nat/search_rule?current=${current}&rowCount=${pageSize}`
        );
        const data = asObject(response);
        if (!data || !Array.isArray(data.rows)) {
            throw new Error('Unexpected port forward response');
        }

        rows.push(...data.rows);
        if (typeof data.total === 'number' && Number.isFinite(data.total)) {
            total = data.total;
        }

        if (data.rows.length < pageSize) break;
        if (total !== null && rows.length >= total) break;
    }

    if (total !== null && total > maxRows) {
        throw new Error('Port forward response is paged beyond the limit');
    }
    if (total !== null && rows.length < total) {
        throw new Error('Port forward response is partial');
    }

    return rows.slice(0, maxRows);
}


/**
 * ARP table of the firewall: the devices that actually answered on the LAN.
 * `expired` rows are gone, `permanent` rows are the firewall's own addresses
 * (a static DHCP reservation is NOT permanent, so it stays). A missing
 * privilege only fails this one call.
 */
export async function fetchArpTable(config: OPNsenseConfig): Promise<ArpEntry[]> {
    const response: unknown = await opnsenseFetch(
        config,
        '/api/diagnostics/interface/get_arp'
    );

    if (!Array.isArray(response)) {
        throw new Error('Unexpected ARP response');
    }

    const entries: ArpEntry[] = [];
    for (const item of response) {
        const row = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;

        const ip = asText(row.ip).replace(/^\[|\]$/g, '');
        if (!ip || isIP(ip) === 0) continue;
        if (row.expired === true) continue;
        if (row.permanent === true) continue;

        const mac = asText(row.mac);
        if (!mac) continue;

        entries.push({
            mac,
            ip,
            intf: asText(row.intf),
            intf_description: asText(row.intf_description),
            expired: false,
            permanent: false,
            manufacturer: asText(row.manufacturer),
            hostname: asText(row.hostname),
        });
    }

    return entries;
}

/**
 * The firewall's own addresses from the ARP table: only `permanent` rows.
 * (fetchArpTable drops exactly those; here they are the point.) Used to
 * never block the user's own WAN address.
 */
export async function fetchOwnArpAddresses(config: OPNsenseConfig): Promise<string[]> {
    const response: unknown = await opnsenseFetch(
        config,
        '/api/diagnostics/interface/get_arp'
    );
    if (!Array.isArray(response)) {
        throw new Error('Unexpected ARP response');
    }
    const addresses: string[] = [];
    for (const item of response) {
        const row = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        if (row.permanent !== true) continue;
        const ip = asText(row.ip).replace(/^\[|\]$/g, '');
        if (!ip || isIP(ip) === 0) continue;
        if (!addresses.includes(ip)) addresses.push(ip);
    }
    return addresses;
}

// ==================== Firewall aliases ====================

function aliasEndpoint(alias: string, action: 'add' | 'delete' | 'list'): string {
    return `/api/firewall/alias_util/${action}/${encodeURIComponent(alias)}`;
}

/** Addresses currently stored in one alias. */
export async function listAliasAddresses(
    config: OPNsenseConfig,
    alias: string
): Promise<string[]> {
    const response: unknown = await opnsenseFetch(config, aliasEndpoint(alias, 'list'));
    const data =
        response !== null && typeof response === 'object' && !Array.isArray(response)
            ? (response as Record<string, unknown>)
            : null;
    if (!data || !Array.isArray(data.rows)) {
        throw new Error('Unexpected alias response');
    }
    // A paged answer would silently look complete and then be written back.
    if (typeof data.total === 'number' && Number.isFinite(data.total) && data.total > data.rows.length) {
        throw new Error('Alias response is paged');
    }

    const addresses: string[] = [];
    for (const item of data.rows) {
        const row = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        const address = asText(row.ip);
        if (!address) continue;
        if (!addresses.includes(address)) addresses.push(address);
    }
    return addresses;
}

/** Adds one address. Anything but `{ status: 'done' }` counts as a failure. */
export async function addAliasAddress(
    config: OPNsenseConfig,
    alias: string,
    address: string
): Promise<void> {
    const response: unknown = await opnsenseFetch(config, aliasEndpoint(alias, 'add'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address }),
    });

    const status =
        response !== null && typeof response === 'object' && !Array.isArray(response)
            ? (response as Record<string, unknown>).status
            : null;
    if (status !== 'done') {
        throw new Error('OPNsense alias add failed');
    }
}

/** Removes one address. Anything but `{ status: 'done' }` is a failure. */
export async function removeAliasAddress(
    config: OPNsenseConfig,
    alias: string,
    address: string
): Promise<void> {
    const response: unknown = await opnsenseFetch(config, aliasEndpoint(alias, 'delete'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address }),
    });

    const status =
        response !== null && typeof response === 'object' && !Array.isArray(response)
            ? (response as Record<string, unknown>).status
            : null;
    if (status !== 'done') {
        throw new Error('OPNsense alias delete failed');
    }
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
            opnsenseFetch(config, '/api/kea/dhcpv4/search_reservation', {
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
                mac: row.hw_address || row.hwaddr || row.mac ||
                    // Client id type 01 is an Ethernet MAC.
                    /^01:((?:[0-9a-f]{2}:){5}[0-9a-f]{2})$/i.exec(row.client_id ?? '')?.[1] || '',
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
