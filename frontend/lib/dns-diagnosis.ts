// Pure DNS diagnosis logic.
//
// This module must stay importable by `node --test` through Node's type
// stripping, so it only imports `node:net`, uses no path aliases and no TS
// enums / namespaces / parameter properties.

import { BlockList, isIP } from 'node:net';

// ==================== Domain validation ====================

const LABEL_PATTERN = /^[a-z0-9_]([a-z0-9_-]*[a-z0-9_])?$/;

/**
 * Normalizes user input (domain or pasted URL) into a strictly validated
 * lowercase punycode domain.
 *
 * The result is embedded into AdGuard filter rules, so it is a security
 * boundary: anything that could break out of a rule (`^`, `$`, `|`, `,`,
 * `/`, `*`, whitespace, ...) is rejected.
 */
export function normalizeDomain(input: string): string | null {
    if (typeof input !== 'string') return null;

    const trimmed = input.trim();
    if (!trimmed) return null;

    let host: string;
    try {
        if (/^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) {
            host = new URL(trimmed).hostname;
        } else if (/[/?#]/.test(trimmed)) {
            // Pasted URL without scheme, e.g. "example.com/path?x=1".
            host = new URL(`http://${trimmed}`).hostname;
        } else {
            host = trimmed;
        }
    } catch {
        return null;
    }

    host = host.trim().toLowerCase();
    if (host.endsWith('.')) host = host.slice(0, -1);

    // IDN -> punycode (and a second normalization pass for percent escapes).
    try {
        host = new URL(`http://${host}`).hostname.toLowerCase();
    } catch {
        return null;
    }
    if (host.endsWith('.')) host = host.slice(0, -1);

    if (!host) return null;
    if (isIP(host) !== 0) return null;
    if (host.length > 253) return null;

    const labels = host.split('.');
    for (const label of labels) {
        if (label.length < 1 || label.length > 63) return null;
        if (!LABEL_PATTERN.test(label)) return null;
    }

    return host;
}

const CLIENT_ID_PATTERN = /^[a-z0-9]([a-z0-9-]{0,62}[a-z0-9])?$/;

/** Validates an AdGuard client identifier (IP address or ClientID). */
export function isValidClient(input: string): boolean {
    if (typeof input !== 'string') return false;
    const value = input.trim();
    if (!value) return false;

    // IPv6 zone IDs ("fe80::1%eth0") are not valid in filter rules.
    if (value.includes('%')) return false;

    if (isIP(value) !== 0) return true;
    return CLIENT_ID_PATTERN.test(value);
}

/** Builds an AdGuard exception rule that unblocks a domain. */
export function buildUnblockRule(
    domain: string,
    client?: { address: string; name?: string }
): string {
    const normalized = normalizeDomain(domain);
    if (!normalized) {
        throw new Error(`Invalid domain: ${domain}`);
    }

    if (!client) {
        return `@@||${normalized}^$important`;
    }

    const address = client.address.trim();
    if (!isValidClient(address)) {
        throw new Error(`Invalid client address: ${client.address}`);
    }

    const name = client.name?.trim();
    const clientId = name && /^[\p{L}\p{N} _.-]+$/u.test(name) ? `'${name}'` : address;

    return `@@||${normalized}^$important,client=${clientId}`;
}

// ==================== Upstream selection ====================

export interface ForwardRule {
    domains: string[];
    servers: string[];
    raw: string;
}

/**
 * Parses a conditional forwarding line like `[/a.com/b.com/]1.1.1.1 8.8.8.8`.
 * `[//]` targets unqualified names and is returned as `domains: ['']`.
 */
export function parseForwardRule(line: string): ForwardRule | null {
    if (typeof line !== 'string') return null;
    const raw = line.trim();
    if (!raw.startsWith('[')) return null;

    const closing = raw.indexOf(']');
    if (closing < 0) return null;

    const inside = raw.slice(1, closing);
    if (!inside.startsWith('/')) return null;

    const domainPart = inside.replace(/^\/+/, '').replace(/\/+$/, '');
    const domains = domainPart.split('/');
    const serversPart = raw.slice(closing + 1).trim();
    const servers = serversPart ? serversPart.split(/\s+/) : [];

    return { domains, servers, raw };
}

interface RuleSet {
    defaults: string[];
    specified: Map<string, string[]>;
    reserved: Map<string, string[]>;
    exclusions: Set<string>;
    specifiedRules: Map<string, string>;
    reservedRules: Map<string, string>;
}

function addServers(
    map: Map<string, string[]>,
    domain: string,
    servers: string[],
    rules: Map<string, string>,
    raw: string
): void {
    const list = map.get(domain) ?? [];
    for (const server of servers) {
        if (server !== '#') list.push(server);
    }
    map.set(domain, list);
    rules.set(domain, raw);
}

function buildRuleSet(lines: string[]): RuleSet {
    const set: RuleSet = {
        defaults: [],
        specified: new Map(),
        reserved: new Map(),
        exclusions: new Set(),
        specifiedRules: new Map(),
        reservedRules: new Map(),
    };

    for (const line of lines ?? []) {
        if (typeof line !== 'string') continue;
        const raw = line.trim();
        if (!raw || raw.startsWith('#')) continue;

        if (!raw.startsWith('[')) {
            set.defaults.push(raw);
            continue;
        }

        const parsed = parseForwardRule(raw);
        if (!parsed) continue;

        for (const ruleDomain of parsed.domains) {
            const domain = ruleDomain.toLowerCase();
            if (domain.startsWith('*.')) {
                const base = domain.slice(2);
                if (!base) continue;
                set.exclusions.add(base);
                addServers(set.reserved, base, parsed.servers, set.reservedRules, raw);
            } else {
                addServers(set.specified, domain, parsed.servers, set.specifiedRules, raw);
                addServers(set.reserved, domain, parsed.servers, set.reservedRules, raw);
            }
        }
    }

    return set;
}

function resolveReserved(
    set: RuleSet,
    domain: string
): { servers: string[]; matchedRule: string | null } {
    const reserved = set.reserved.get(domain) ?? [];
    return {
        servers: reserved.length > 0 ? [...reserved] : [...set.defaults],
        matchedRule: set.reservedRules.get(domain) ?? null,
    };
}

function lookupDomain(
    set: RuleSet,
    host: string
): { servers: string[]; matchedRule: string | null } {
    // 1. Wildcards exclude the apex from the reserved entry.
    if (set.exclusions.has(host)) {
        const specified = set.specified.get(host);
        if (specified && specified.length > 0) {
            return {
                servers: [...specified],
                matchedRule: set.specifiedRules.get(host) ?? null,
            };
        }

        const dot = host.indexOf('.');
        const parent = dot >= 0 ? host.slice(dot + 1) : '';
        if (parent && set.reserved.has(parent)) {
            return resolveReserved(set, parent);
        }

        return { servers: [...set.defaults], matchedRule: null };
    }

    // 2. Reserved entries, most specific first.
    let candidate = host;
    for (;;) {
        if (set.reserved.has(candidate)) {
            return resolveReserved(set, candidate);
        }
        const dot = candidate.indexOf('.');
        if (dot < 0) break;
        candidate = candidate.slice(dot + 1);
    }

    // 3. Unqualified (single-label) host names.
    if (!host.includes('.') && set.reserved.has('')) {
        return resolveReserved(set, '');
    }

    return { servers: [...set.defaults], matchedRule: null };
}

/**
 * Replicates AdGuard Home's (dnsproxy's) upstream selection for a domain.
 */
export function selectUpstreams(
    domain: string,
    lines: string[]
): { servers: string[]; matchedRule: string | null } {
    const host = domain.trim().toLowerCase().replace(/\.$/, '');
    const set = buildRuleSet(lines);
    return lookupDomain(set, host);
}

/** Client-specific upstreams first, global upstreams as fallback. */
export function selectUpstreamsForClient(
    domain: string,
    clientLines: string[],
    globalLines: string[]
): { servers: string[]; matchedRule: string | null; source: 'client' | 'global' } {
    const clientResult = selectUpstreams(domain, clientLines ?? []);
    if (clientResult.servers.length > 0) {
        return { ...clientResult, source: 'client' };
    }

    const globalResult = selectUpstreams(domain, globalLines ?? []);
    return { ...globalResult, source: 'global' };
}

export type DnsProtocol = 'Udp' | 'Tcp' | 'Tls' | 'Https' | 'Quic';

/**
 * Converts an AdGuard upstream into a Technitium `dnsClient/resolve` target.
 * Returns null for upstreams Technitium cannot query (sdns://, h3://, '#').
 */
export function toTechnitiumTarget(
    upstream: string,
    technitiumHosts: string[]
): { server: string; protocol: DnsProtocol; isTechnitium: boolean } | null {
    if (typeof upstream !== 'string') return null;
    const raw = upstream.trim();
    if (!raw || raw === '#') return null;
    if (/^(sdns|h3):\/\//i.test(raw)) return null;

    if (/^https:\/\//i.test(raw)) {
        try {
            new URL(raw);
        } catch {
            return null;
        }
        return { server: raw, protocol: 'Https', isTechnitium: false };
    }

    let protocol: DnsProtocol = 'Udp';
    let rest = raw;

    const scheme = /^(udp|tcp|tls|quic):\/\/(.*)$/i.exec(raw);
    if (scheme) {
        const map: Record<string, DnsProtocol> = {
            udp: 'Udp',
            tcp: 'Tcp',
            tls: 'Tls',
            quic: 'Quic',
        };
        protocol = map[scheme[1].toLowerCase()];
        rest = scheme[2];
    } else if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) {
        return null;
    }

    rest = rest.trim();
    if (!rest || /\s/.test(rest) || rest.includes('/')) return null;

    let hostPart: string;
    if (rest.startsWith('[')) {
        const end = rest.indexOf(']');
        if (end < 0) return null;
        hostPart = rest.slice(1, end);
        const after = rest.slice(end + 1);
        if (after && !/^:\d+$/.test(after)) return null;
    } else if (isIP(rest) === 6) {
        // A bare IPv6 literal has no port; the last colon is not a separator.
        hostPart = rest;
    } else {
        const colon = rest.lastIndexOf(':');
        if (colon >= 0) {
            const port = rest.slice(colon + 1);
            if (!/^\d+$/.test(port)) return null;
            hostPart = rest.slice(0, colon);
        } else {
            hostPart = rest;
        }
    }

    const hostname = hostPart.toLowerCase();
    if (!hostname) return null;

    const known = (technitiumHosts ?? []).map(host => host.toLowerCase());
    if (known.includes(hostname)) {
        return { server: 'this-server', protocol: 'Udp', isTechnitium: true };
    }

    return { server: rest, protocol, isTechnitium: false };
}

// ==================== Clients & zones ====================

function normalizeMac(value: string): string {
    return value.trim().toLowerCase().replace(/[:-]/g, '');
}

function looksLikeMac(value: string): boolean {
    return (
        /^([0-9a-f]{2}[:-]){5}[0-9a-f]{2}$/i.test(value.trim()) ||
        /^[0-9a-f]{12}$/i.test(value.trim())
    );
}

interface Cidr {
    network: string;
    prefix: number;
    family: 'ipv4' | 'ipv6';
}

function parseCidr(id: string): Cidr | null {
    const slash = id.indexOf('/');
    if (slash <= 0) return null;

    const network = id.slice(0, slash);
    const prefixText = id.slice(slash + 1);
    if (!/^\d{1,3}$/.test(prefixText)) return null;

    const familyCode = isIP(network);
    if (familyCode === 0) return null;

    const prefix = Number(prefixText);
    const max = familyCode === 4 ? 32 : 128;
    if (prefix < 1 || prefix > max) return null;

    return { network, prefix, family: familyCode === 4 ? 'ipv4' : 'ipv6' };
}

function matchesCidr(cidr: Cidr, address: string): boolean {
    const familyCode = isIP(address);
    if (familyCode !== (cidr.family === 'ipv4' ? 4 : 6)) return false;

    const blockList = new BlockList();
    blockList.addSubnet(cidr.network, cidr.prefix, cidr.family);
    return blockList.check(address, cidr.family);
}

/**
 * Finds the persistent AdGuard client matching an address.
 * Precedence: exact id > most specific CIDR > MAC address.
 * `ipToMac` maps IP addresses (lowercase) to the MAC leased to them.
 */
export function findClient<T extends { name: string; ids: string[] }>(
    address: string,
    clients: T[] | null | undefined,
    ipToMac: Record<string, string>
): T | null {
    const value = (address ?? '').trim().toLowerCase();
    if (!value || !Array.isArray(clients)) return null;

    for (const client of clients) {
        for (const id of client.ids ?? []) {
            if (id.trim().toLowerCase() === value) return client;
        }
    }

    let best: T | null = null;
    let bestPrefix = -1;
    for (const client of clients) {
        for (const id of client.ids ?? []) {
            const cidr = parseCidr(id.trim());
            if (!cidr) continue;
            if (!matchesCidr(cidr, value)) continue;
            if (cidr.prefix > bestPrefix) {
                best = client;
                bestPrefix = cidr.prefix;
            }
        }
    }
    if (best) return best;

    const mac = ipToMac[value];
    if (!mac) return null;

    const normalizedMac = normalizeMac(mac);
    if (!normalizedMac) return null;

    for (const client of clients) {
        for (const id of client.ids ?? []) {
            if (!looksLikeMac(id)) continue;
            if (normalizeMac(id) === normalizedMac) return client;
        }
    }

    return null;
}

/** Longest suffix zone match, skipping internal zones and the empty name. */
export function findZone<T extends { name: string; internal?: boolean }>(
    domain: string,
    zones: T[] | null | undefined
): T | null {
    const host = (domain ?? '').toLowerCase().replace(/\.$/, '');
    if (!host) return null;

    let best: T | null = null;
    let bestLength = -1;

    for (const zone of zones ?? []) {
        const name = (zone.name ?? '').toLowerCase().replace(/\.$/, '');
        if (!name) continue;
        if (zone.internal === true) continue;

        if (host !== name && !host.endsWith(`.${name}`)) continue;
        if (name.length > bestLength) {
            best = zone;
            bestLength = name.length;
        }
    }

    return best;
}

/** Compares "v0.107.58" style versions. Unparsable input counts as current. */
export function isVersionAtLeast(version: string, min: string): boolean {
    const parse = (value: string): number[] | null => {
        if (typeof value !== 'string') return null;
        const match = /^v?(\d+)\.(\d+)\.(\d+)/i.exec(value.trim());
        if (!match) return null;
        return [Number(match[1]), Number(match[2]), Number(match[3])];
    };

    const current = parse(version);
    const required = parse(min);
    if (!current || !required) return true;

    for (let index = 0; index < 3; index++) {
        if (current[index] > required[index]) return true;
        if (current[index] < required[index]) return false;
    }
    return true;
}

// ==================== Verdict ====================

export type Verdict =
    | 'blocked'
    | 'rewritten'
    | 'safesearch'
    | 'zone_not_forwarded'
    | 'upstream_blocked'
    | 'nxdomain'
    | 'no_data'
    | 'resolve_failed'
    | 'ok'
    | 'unknown';

export interface VerdictAnswer {
    rcode: string;
    records: { type: string; value: string }[];
}

export interface VerdictInput {
    /** Raw `reason` from AdGuard's check_host, null when unavailable. */
    filterReason?: string | null;
    /** Whether filtering is enabled for this client (protection ignored). */
    filteringEnabled: boolean;
    /** Whether AdGuard protection is enabled. */
    protectionEnabled: boolean;
    /** A CNAME target of the answer was blocked by the blacklist. */
    blockedCname?: boolean;
    answer?: VerdictAnswer | null;
    answerError?: string | null;
    /** An enabled Technitium zone matches, but the upstream is not Technitium. */
    zoneNotForwarded?: boolean;
    /** Whether an upstream query was actually attempted. */
    queried?: boolean;
}

/** Reasons that need protection *and* filtering for this client. */
const FILTERING_AND_PROTECTION_REASONS = new Set([
    'FilteredBlackList',
    'FilteredInvalid',
]);

/** Reasons that only need protection (global toggles). */
const PROTECTION_ONLY_REASONS = new Set([
    'FilteredSafeBrowsing',
    'FilteredParental',
    'FilteredBlockedService',
    'FilteredSafeSearch',
]);

const REWRITE_REASONS = new Set(['Rewrite', 'RewriteEtcHosts', 'RewriteRule']);

const UPSTREAM_BLOCK_ANSWERS = new Set(['0.0.0.0', '::']);

/** Derives the user-facing verdict in the documented precedence order. */
export function decideVerdict(input: VerdictInput): Verdict {
    const reason = input.filterReason ?? null;
    const protectionEnabled = input.protectionEnabled === true;
    const filteringEnabled = input.filteringEnabled === true;
    const filteringActive = protectionEnabled && filteringEnabled;

    if (
        reason !== null &&
        FILTERING_AND_PROTECTION_REASONS.has(reason) &&
        filteringActive
    ) {
        return 'blocked';
    }
    if (input.blockedCname === true && filteringActive) {
        return 'blocked';
    }
    if (reason !== null && PROTECTION_ONLY_REASONS.has(reason) && protectionEnabled) {
        return reason === 'FilteredSafeSearch' ? 'safesearch' : 'blocked';
    }
    // Rewrites are applied as long as filtering is enabled.
    if (reason !== null && REWRITE_REASONS.has(reason) && filteringEnabled) {
        return 'rewritten';
    }

    if (input.answerError) {
        return input.queried === false ? 'unknown' : 'resolve_failed';
    }
    if (!input.answer) {
        return 'unknown';
    }

    const rcode = (input.answer.rcode || '').toLowerCase();
    if (rcode !== 'noerror' && rcode !== 'nxdomain') {
        return 'resolve_failed';
    }
    if (rcode === 'nxdomain') {
        return input.zoneNotForwarded ? 'zone_not_forwarded' : 'nxdomain';
    }

    const records = input.answer.records ?? [];
    const addresses = records.filter(record => record.type === 'A' || record.type === 'AAAA');
    if (
        addresses.length > 0 &&
        addresses.every(record => UPSTREAM_BLOCK_ANSWERS.has(record.value))
    ) {
        return 'upstream_blocked';
    }
    // The answer came from the wrong server, so it proves nothing about the zone.
    if (input.zoneNotForwarded) {
        return 'zone_not_forwarded';
    }
    if (records.length === 0) {
        return 'no_data';
    }

    // Without a filter check we cannot claim that resolution is fine.
    return reason === null ? 'unknown' : 'ok';
}

// ==================== AdGuard check_host / TTL parsing ====================

export interface ParsedFilterRule {
    text: string;
    /** `filter_list_id` as sent by AdGuard; null when absent (blocked services). */
    listId: number | null;
    listName: string;
}

export interface ParsedCheckHost {
    reason: string | null;
    rules: ParsedFilterRule[];
    serviceName: string | null;
    /** The rewrite target: `cname` plus `ip_addrs`. */
    rewriteTarget: string[];
}

type JsonObject = Record<string, unknown>;

function asObject(value: unknown): JsonObject | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as JsonObject)
        : null;
}

function asString(value: unknown): string | null {
    return typeof value === 'string' ? value : null;
}

function asArray(value: unknown): unknown[] {
    return Array.isArray(value) ? value : [];
}

function asNumber(value: unknown): number | null {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() !== '') {
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
}

/**
 * Parses the `GET /control/filtering/check_host` response.
 * The real response carries `reason`, `rules` (optional `filter_list_id`),
 * `service_name`, `cname` and `ip_addrs`.
 */
export function parseCheckHostResult(
    value: unknown,
    listNames?: Map<number, string> | null
): ParsedCheckHost {
    const result = asObject(value);
    if (!result) {
        return { reason: null, rules: [], serviceName: null, rewriteTarget: [] };
    }

    const rules: ParsedFilterRule[] = [];
    for (const item of asArray(result.rules)) {
        const rule = asObject(item);
        if (!rule) continue;

        const listId = asNumber(rule.filter_list_id);
        rules.push({
            text: asString(rule.text) ?? '',
            listId,
            listName: listId !== null ? (listNames?.get(listId) ?? '') : '',
        });
    }

    const cname = asString(result.cname)?.trim() ?? '';
    const ipAddrs = asArray(result.ip_addrs).filter(
        (entry): entry is string => typeof entry === 'string' && entry !== ''
    );
    const rewriteTarget = cname ? [cname, ...ipAddrs] : [...ipAddrs];

    const reasonValue = asString(result.reason)?.trim() ?? '';

    return {
        reason: reasonValue ? reasonValue : null,
        rules,
        serviceName: asString(result.service_name),
        rewriteTarget,
    };
}

/**
 * Parses a Technitium TTL, which is a string like "300 (5 mins)";
 * returns the leading integer.
 */
export function parseTtl(value: unknown): number {
    if (typeof value === 'number' && Number.isFinite(value)) {
        return Math.max(0, Math.trunc(value));
    }
    if (typeof value !== 'string') return 0;

    const match = /^\s*(\d+)/.exec(value);
    return match ? Number(match[1]) : 0;
}
