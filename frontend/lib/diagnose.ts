// DNS diagnosis orchestration: combines AdGuard Home, Technitium and the
// query log into one fault-isolated "why doesn't this work?" result.

import * as adguard from './adguard';
import * as technitium from './technitium';
import {
    decideVerdict,
    findClient,
    findZone,
    isVersionAtLeast,
    normalizeDomain,
    parseCheckHostResult,
    parseTtl,
    selectUpstreamsForClient,
    toTechnitiumTarget,
} from './dns-diagnosis';
import type { ParsedCheckHost, ParsedFilterRule, Verdict } from './dns-diagnosis';

const QUERY_TIMEOUT_MS = 8000;
const MAX_UPSTREAMS = 3;
const MAX_CNAME_CHECKS = 8;

export type DiagnosisFilterRule = ParsedFilterRule;

export interface DiagnosisResult {
    domain: string;
    qtype: string;
    client: { address: string; name: string | null } | null;
    verdict: Verdict;
    filter: {
        reason: string;
        rules: DiagnosisFilterRule[];
        serviceName: string | null;
        rewriteTarget: string[];
    } | null;
    blockedCname: { target: string; rules: DiagnosisFilterRule[] } | null;
    route: {
        servers: string[];
        matchedRule: string | null;
        source: 'client' | 'global';
        viaTechnitium: boolean;
    } | null;
    zone: { name: string; type: string; disabled: boolean } | null;
    answer: {
        rcode: string;
        records: { type: string; value: string; ttl: number }[];
        server: string;
        rttMs: string | null;
    } | null;
    answerError: string | null;
    recentQueries: {
        time: string;
        client: string;
        reason: string;
        upstream: string;
        elapsedMs: number;
    }[];
    warnings: string[];
    canUnblock: boolean;
}

export interface PersistentClientInfo {
    name: string;
    ids: string[];
    upstreams: string[];
    use_global_settings: boolean;
    filtering_enabled: boolean;
}

interface ZoneInfo {
    name: string;
    type?: string;
    disabled?: boolean;
    internal?: boolean;
}

type JsonObject = Record<string, unknown>;

function toObject(value: unknown): JsonObject | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as JsonObject)
        : null;
}

function toStringValue(value: unknown): string | null {
    return typeof value === 'string' ? value : null;
}

/** Treats anything that is not a boolean as "unknown", i.e. the fallback. */
function booleanOrDefault(value: unknown, fallback: boolean): boolean {
    return typeof value === 'boolean' ? value : fallback;
}

function toNumberValue(value: unknown): number | null {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() !== '') {
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
}

function toArray(value: unknown): unknown[] {
    return Array.isArray(value) ? value : [];
}

function toStringArray(value: unknown): string[] {
    return toArray(value).filter((item): item is string => typeof item === 'string');
}

function addWarning(warnings: string[], code: string): void {
    if (!warnings.includes(code)) warnings.push(code);
}

async function settle<T>(
    promise: Promise<T>,
    code: string,
    warnings: string[]
): Promise<T | null> {
    try {
        return await withTimeout(promise, QUERY_TIMEOUT_MS);
    } catch (error) {
        addWarning(warnings, code);
        console.warn(`[Diagnose] ${code}:`, error);
        return null;
    }
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await Promise.race([
            promise,
            new Promise<never>((_, reject) => {
                timer = setTimeout(
                    () => reject(new Error(`Query timed out after ${ms} ms`)),
                    ms
                );
            }),
        ]);
    } finally {
        if (timer) clearTimeout(timer);
    }
}

export function parsePersistentClients(value: unknown): PersistentClientInfo[] {
    const data = toObject(value);
    const clients: PersistentClientInfo[] = [];

    for (const item of toArray(data?.clients)) {
        const client = toObject(item);
        if (!client) continue;
        const name = toStringValue(client.name);
        if (name === null) continue;

        clients.push({
            name,
            ids: toStringArray(client.ids),
            upstreams: toStringArray(client.upstreams),
            use_global_settings: client.use_global_settings !== false,
            filtering_enabled: client.filtering_enabled === true,
        });
    }

    return clients;
}

function parseFilterListNames(value: unknown): Map<number, string> {
    const names = new Map<number, string>();
    const filtering = toObject(value);
    if (!filtering) return names;

    for (const key of ['filters', 'whitelist_filters']) {
        for (const item of toArray(filtering[key])) {
            const list = toObject(item);
            if (!list) continue;
            const id = toNumberValue(list.id);
            const name = toStringValue(list.name);
            if (id !== null && name) names.set(id, name);
        }
    }

    return names;
}

function recordValue(record: JsonObject): string {
    const rdata = record.RDATA ?? record.rdata ?? record.RData;
    if (typeof rdata === 'string') return rdata;

    const data = toObject(rdata);
    if (!data) return '';

    const direct = toStringValue(
        data.IPAddress ??
            data.ipAddress ??
            data.Domain ??
            data.domain ??
            data.Text ??
            data.text ??
            data.Value ??
            data.value
    );
    if (direct !== null) return direct;

    const preference = toNumberValue(data.Preference ?? data.preference);
    const exchange = toStringValue(data.Exchange ?? data.exchange);
    if (exchange !== null) {
        return preference !== null ? `${preference} ${exchange}` : exchange;
    }

    for (const candidate of Object.values(data)) {
        if (typeof candidate === 'string') return candidate;
    }
    return '';
}

function parseResolveResponse(
    value: unknown,
    server: string
): DiagnosisResult['answer'] | null {
    const root = toObject(value);
    if (!root) return null;

    const result = toObject(root.result) ?? root;
    const metadata = toObject(result.Metadata ?? result.metadata);
    const rcodeValue = toStringValue(result.RCODE ?? result.rcode);
    const answers = toArray(result.Answer ?? result.answer);
    if (rcodeValue === null && answers.length === 0) return null;
    const rcode = rcodeValue ?? 'NoError';

    const records: { type: string; value: string; ttl: number }[] = [];
    for (const item of answers) {
        const record = toObject(item);
        if (!record) continue;
        const type = (toStringValue(record.Type ?? record.type) ?? '').toUpperCase();
        if (!type) continue;
        records.push({
            type,
            value: recordValue(record),
            ttl: parseTtl(record.TTL ?? record.ttl),
        });
    }

    return {
        rcode,
        records,
        server,
        rttMs: toStringValue(metadata?.RoundTripTime ?? metadata?.roundTripTime),
    };
}

function parseZones(value: unknown): ZoneInfo[] {
    const data = toObject(value);
    const zones: ZoneInfo[] = [];

    for (const item of toArray(data?.zones)) {
        const zone = toObject(item);
        if (!zone) continue;
        const name = toStringValue(zone.name);
        if (name === null) continue;
        zones.push({
            name,
            type: toStringValue(zone.type) ?? undefined,
            disabled: zone.disabled === true,
            internal: zone.internal === true,
        });
    }

    return zones;
}

/** Builds the IP -> MAC map used to resolve MAC-based AdGuard clients. */
export function buildIpMacIndex(
    adguardDhcp: unknown,
    technitiumLeases: unknown
): Record<string, string> {
    const ipToMac: Record<string, string> = {};
    const dhcp = toObject(adguardDhcp);

    const add = (ip: string | null, mac: string | null) => {
        if (!ip || !mac) return;
        ipToMac[ip.trim().toLowerCase()] = mac.trim();
    };

    for (const key of ['leases', 'static_leases']) {
        for (const item of toArray(dhcp?.[key])) {
            const lease = toObject(item);
            if (!lease) continue;
            add(toStringValue(lease.ip), toStringValue(lease.mac));
        }
    }

    for (const item of toArray(technitiumLeases)) {
        const lease = toObject(item);
        if (!lease) continue;
        add(
            toStringValue(lease.ipAddress ?? lease.ip_address),
            toStringValue(lease.hardwareAddress ?? lease.hardware_address)
        );
    }

    return ipToMac;
}

/** Resolves the persistent AdGuard client for an address (fault isolated). */
export async function resolvePersistentClient(
    address: string
): Promise<PersistentClientInfo | null> {
    const [clientsData, dhcp, technitiumLeases] = await Promise.all([
        settle(adguard.getClients(), 'clients_unavailable', []),
        settle(adguard.getDhcpStatus(), 'dhcp_unavailable', []),
        settle(technitium.listDHCPLeases(), 'technitium_leases_unavailable', []),
    ]);

    const clients = parsePersistentClients(clientsData);
    const ipToMac = buildIpMacIndex(dhcp, technitiumLeases);
    return findClient(address, clients, ipToMac);
}

function getTechnitiumHosts(): string[] {
    const hosts = ['dns-technitium', '172.25.0.101'];
    try {
        const hostname = new URL(technitium.getTechnitiumConfig().url).hostname;
        if (hostname) hosts.push(hostname);
    } catch {
        // Ignore malformed configuration URLs.
    }
    return hosts;
}

export async function diagnose(params: {
    domain: string;
    client?: string | null;
    qtype?: string;
}): Promise<DiagnosisResult> {
    const domain = normalizeDomain(params.domain);
    if (!domain) {
        throw new Error(`Invalid domain: ${params.domain}`);
    }

    const client = params.client?.trim() || null;
    const qtype = (params.qtype || 'A').toUpperCase();
    const warnings: string[] = [];

    // ---- Step 1: fetch every backend in parallel, fault isolated ----------
    const [status, filtering, dnsInfo, clientsData, dhcp, zonesData, technitiumLeases] =
        await Promise.all([
            settle(adguard.getStatus(), 'adguard_unavailable', warnings),
            settle(adguard.getFiltering(), 'filtering_unavailable', warnings),
            settle(adguard.getDnsConfig(), 'dns_config_unavailable', warnings),
            settle(adguard.getClients(), 'clients_unavailable', warnings),
            settle(adguard.getDhcpStatus(), 'dhcp_unavailable', warnings),
            settle(technitium.listZones(), 'technitium_unavailable', warnings),
            settle(technitium.listDHCPLeases(), 'technitium_leases_unavailable', warnings),
        ]);

    const statusObject = toObject(status);
    const filteringObject = toObject(filtering);
    const dnsInfoObject = toObject(dnsInfo);

    // Unknown status defaults to "active" so a real block is never reported
    // as unfiltered just because AdGuard's status endpoint failed.
    const protectionEnabled = booleanOrDefault(statusObject?.protection_enabled, true);
    const version = toStringValue(statusObject?.version);
    const filteringEnabled = booleanOrDefault(filteringObject?.enabled, true);
    const listNames = parseFilterListNames(filtering);

    const clients = parsePersistentClients(clientsData);
    const ipToMac = buildIpMacIndex(dhcp, technitiumLeases);
    const persistentClient = client ? findClient(client, clients, ipToMac) : null;

    const usesGlobalSettings =
        !persistentClient || persistentClient.use_global_settings !== false;
    const clientFilteringEnabled = usesGlobalSettings
        ? filteringEnabled
        : persistentClient.filtering_enabled === true;

    if (statusObject && !protectionEnabled) addWarning(warnings, 'protection_paused');
    if (filteringObject && !filteringEnabled && usesGlobalSettings) {
        addWarning(warnings, 'filtering_disabled');
    }
    if (
        persistentClient &&
        persistentClient.use_global_settings === false &&
        !persistentClient.filtering_enabled
    ) {
        addWarning(warnings, 'client_filtering_disabled');
    }
    if (client && version && !isVersionAtLeast(version, 'v0.107.58')) {
        addWarning(warnings, 'client_not_supported');
    }

    // ---- Step 2: AdGuard's own filter check -------------------------------
    let check: ParsedCheckHost | null = null;
    try {
        const raw = await withTimeout(
            adguard.checkHost(domain, client ?? undefined, qtype),
            QUERY_TIMEOUT_MS
        );
        check = parseCheckHostResult(raw, listNames);
    } catch (error) {
        addWarning(warnings, 'filter_check_unavailable');
        console.warn('[Diagnose] check_host failed:', error);
    }

    // ---- Step 3: upstream route + real upstream answer --------------------
    const globalLines = toStringArray(dnsInfoObject?.upstream_dns);
    const clientLines = persistentClient?.upstreams ?? [];
    const selection = selectUpstreamsForClient(domain, clientLines, globalLines);
    const technitiumHosts = getTechnitiumHosts();

    const attempted = selection.servers
        .slice(0, MAX_UPSTREAMS)
        .map(upstream => toTechnitiumTarget(upstream, technitiumHosts));
    const viaTechnitium = attempted.some(target => target?.isTechnitium === true);

    const route: DiagnosisResult['route'] = dnsInfoObject
        ? {
              servers: selection.servers,
              matchedRule: selection.matchedRule,
              source: selection.source,
              viaTechnitium,
          }
        : null;

    const legacyRewrite = check?.reason === 'Rewrite';

    // Without a configured Technitium the upstream answer cannot be queried
    // at all; the verdict then stays "unknown" unless a filter decided.
    let technitiumAvailable = false;
    try {
        const config = technitium.getTechnitiumConfig();
        technitiumAvailable = Boolean(config.url) && Boolean(config.password);
    } catch {
        technitiumAvailable = false;
    }

    let answer: DiagnosisResult['answer'] = null;
    let answerError: string | null = null;
    let queried = false;

    if (route && technitiumAvailable && zonesData !== null && !legacyRewrite) {
        for (let index = 0; index < attempted.length; index++) {
            const target = attempted[index];
            if (!target) continue;
            queried = true;
            try {
                const raw = await withTimeout(
                    technitium.resolveQuery(
                        target.server,
                        domain,
                        qtype,
                        target.protocol
                    ),
                    QUERY_TIMEOUT_MS
                );
                const parsed = parseResolveResponse(
                    raw,
                    selection.servers[index] ?? target.server
                );
                if (parsed) {
                    answer = parsed;
                    answerError = null;
                    break;
                }
                answerError = 'Empty response from upstream';
            } catch (error) {
                answerError = error instanceof Error ? error.message : String(error);
            }
        }
    }

    if (!answer && !answerError && queried) {
        answerError = 'No upstream answered the query';
    }
    if (answerError) {
        addWarning(warnings, 'answer_unavailable');
    }

    // ---- Step 4: CNAME cloaking -------------------------------------------
    let blockedCname: DiagnosisResult['blockedCname'] = null;
    if (answer && check && check.reason !== 'NotFilteredWhiteList') {
        const targets = Array.from(
            new Set(
                answer.records
                    .filter(record => record.type === 'CNAME' && record.value)
                    .map(record => record.value)
            )
        ).slice(0, MAX_CNAME_CHECKS);

        for (const target of targets) {
            const normalized = normalizeDomain(target);
            if (!normalized) continue;
            try {
                const raw = await withTimeout(
                    adguard.checkHost(normalized, client ?? undefined, 'CNAME'),
                    QUERY_TIMEOUT_MS
                );
                const result = parseCheckHostResult(raw, listNames);
                if (result.reason === 'FilteredBlackList') {
                    blockedCname = { target: normalized, rules: result.rules };
                    break;
                }
            } catch (error) {
                addWarning(warnings, 'cname_check_unavailable');
                console.warn('[Diagnose] CNAME check failed:', error);
                break;
            }
        }
    }

    // ---- Step 5: Technitium zone ------------------------------------------
    const zones = parseZones(zonesData);
    const matchedZone = zonesData ? findZone(domain, zones) : null;
    const zone: DiagnosisResult['zone'] = matchedZone
        ? {
              name: matchedZone.name,
              type: matchedZone.type ?? '',
              disabled: matchedZone.disabled === true,
          }
        : null;

    if (zone) {
        if (zone.disabled) {
            addWarning(warnings, 'zone_disabled');
        } else if (route && !viaTechnitium) {
            addWarning(warnings, 'zone_not_forwarded');
        }
    }

    // ---- Verdict ----------------------------------------------------------
    const verdict = decideVerdict({
        filterReason: check?.reason ?? null,
        filteringEnabled: clientFilteringEnabled,
        protectionEnabled,
        blockedCname: blockedCname !== null,
        zoneNotForwarded:
            zone !== null && !zone.disabled && route !== null && !viaTechnitium,
        answer: answer
            ? {
                  rcode: answer.rcode,
                  records: answer.records.map(record => ({
                      type: record.type,
                      value: record.value,
                  })),
              }
            : null,
        answerError,
        queried,
    });

    // ---- Step 6: recent query log entries ---------------------------------
    const recentQueries: DiagnosisResult['recentQueries'] = [];
    try {
        const log = await withTimeout(
            adguard.getQueryLog(200, undefined, domain),
            QUERY_TIMEOUT_MS
        );
        for (const item of toArray(toObject(log)?.data)) {
            const entry = toObject(item);
            if (!entry) continue;

            const question = toObject(entry.question);
            const name = (toStringValue(question?.name) ?? '').toLowerCase().replace(/\.$/, '');
            if (name !== domain) continue;

            const entryClient = toStringValue(entry.client) ?? '';
            const entryClientId = toStringValue(entry.client_id ?? entry.clientId) ?? '';
            if (client && entryClient !== client && entryClientId !== client) continue;

            recentQueries.push({
                time: toStringValue(entry.time) ?? '',
                client: entryClient || entryClientId,
                reason: toStringValue(entry.reason) ?? '',
                upstream: toStringValue(entry.upstream) ?? '',
                elapsedMs: toNumberValue(entry.elapsedMs) ?? 0,
            });

            if (recentQueries.length >= 5) break;
        }
    } catch (error) {
        addWarning(warnings, 'querylog_unavailable');
        console.warn('[Diagnose] query log failed:', error);
    }

    return {
        domain,
        qtype,
        client: client ? { address: client, name: persistentClient?.name ?? null } : null,
        verdict,
        filter: check
            ? {
                  reason: check.reason ?? '',
                  rules: check.rules,
                  serviceName: check.serviceName,
                  rewriteTarget: check.rewriteTarget,
              }
            : null,
        blockedCname,
        route,
        zone,
        answer,
        answerError,
        recentQueries,
        warnings,
        canUnblock: verdict === 'blocked' || verdict === 'safesearch',
    };
}
