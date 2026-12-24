// Wazuh 5 Server API and indexer client (server only).
//
// Every request uses node:https so the CA and `rejectUnauthorized` are set per
// request and never process-wide. Redirects are not followed, the timeout is
// 15 s and a response larger than 5 MB is refused.
//
// Only the manager token is cached, in memory, keyed by the connection. The
// enrollment token is returned once and never stored or logged.

import https from 'node:https';
import { createHash } from 'node:crypto';

import type {
    WazuhAgent,
    WazuhAgentStatus,
    WazuhConfig,
    WazuhErrorCode,
    WazuhFailedCheck,
    WazuhFinding,
    WazuhFindingGroup,
    WazuhLevel,
    WazuhMute,
    WazuhNoiseCount,
    WazuhPlatform,
    WazuhTodo,
    WazuhVulnerablePackage,
} from './wazuh-types';
import { wazuhLight, wazuhAgentSentence, type WazuhLight } from './wazuh-explain.ts';
import {
    asLevel,
    asRecord,
    cleanText,
    keyText,
    numberOrZero,
    readPath,
    textArray,
} from './wazuh-shared.ts';
import {
    buildDockerdPidsQuery,
    buildEfiCandidatesQuery,
    buildEfiVerifyQuery,
    efiHitsAreKnownNoise,
    emptyWazuhNoiseContext,
    parseDockerdPids,
    parseEfiCandidateAgents,
    parseEfiVerification,
    noiseExclusionQuery,
    type WazuhNoiseContext,
} from './wazuh-noise.ts';
import { fetchWazuhGroups, type WazuhGroupsOptions, type WazuhGroupsResult } from './wazuh-groups.ts';
import {
    parseVulnerabilityHits,
    type VulnerabilityRecord,
} from './wazuh-vulnerabilities.ts';
import { fetchRunningKernels, type DeviceSearch } from './wazuh-inventory.ts';
import { buildWazuhTodos } from './wazuh-todos.ts';
import { muteExclusionQuery } from './wazuh-mutes.ts';
import {
    isValidAgentId,
    isValidGroupId,
    isManagerAgent,
    parseGroupList,
    parseOutdatedAgents,
    parseUpgradeTaskId,
} from './wazuh-devices.ts';
import {
    activeAgents,
    diskState,
    evaluateHealth,
    parseAllocation,
    parseClusterHealthcheck,
    parseClusterStatus,
    parseCtiConsumers,
    parseIndexerHealth,
    parseLastEventTimes,
    type WazuhHealthReport,
} from './wazuh-health.ts';
import {
    buildIntegrationUpdate,
    filterIntegrations,
    isLockedIntegrationTitle,
    isProtectedIntegrationTitle,
    parseIntegrations,
    type WazuhIntegration,
} from './wazuh-sources.ts';
import {
    buildDeleteByQueryBody,
    DELETE_BY_QUERY_PARAMS,
    isFindingsStream,
    isOldIndex,
    isValidDeleteByQueryTaskId,
    listOldIndices,
    parseCatIndices,
    parseDataStreams,
    parseDeleteByQueryTaskId,
    parseDeleteByQueryTaskStatus,
    type DeleteByQueryTaskStatus,
    summarizeFamilies,
} from './wazuh-storage.ts';

const REQUEST_TIMEOUT_MS = 15000;
const MAX_RESPONSE_BYTES = 5 * 1024 * 1024;
const TOKEN_REFRESH_MS = 10 * 60 * 1000;

const AGENT_PAGE_SIZE = 500;
const MAX_AGENTS = 5000;
const MAX_TEXT = 300;
const MAX_FINDINGS = 200;
const MAX_CHECKS = 200;

const FINDINGS_INDEX = 'wazuh-findings-v5*';
const VULNERABILITIES_INDEX = 'wazuh-states-vulnerabilities*';
const SCA_INDEX = 'wazuh-states-sca*';
const INVENTORY_PACKAGES_INDEX = 'wazuh-states-inventory-packages*';
const AGENT_AGG_SIZE = 5000;
const DISPLAY_AGENT_SIZE = 100;

const FINDING_LEVELS: readonly WazuhLevel[] = ['critical', 'high', 'medium'];
const LEVEL_RANK: Record<WazuhLevel, number> = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
    info: 4,
    informational: 5,
};

/** One expected failure, mapped to the dashboard's own code. */
export class WazuhError extends Error {
    readonly code: WazuhErrorCode;
    /** HTTP status when the error came from an HTTP response. */
    readonly status?: number;

    constructor(code: WazuhErrorCode, status?: number) {
        super(code);
        this.name = 'WazuhError';
        this.code = code;
        if (status !== undefined) this.status = status;
    }
}

export function toWazuhCode(error: unknown): WazuhErrorCode {
    if (error instanceof WazuhError) return error.code;
    return mapWazuhError(error);
}

/** Maps a Node network/TLS error to a Wazuh error code. */
export function mapWazuhError(error: unknown): WazuhErrorCode {
    const data = (error ?? {}) as { code?: unknown; message?: unknown };
    const code = typeof data.code === 'string' ? data.code : '';
    const message = typeof data.message === 'string' ? data.message.toLowerCase() : '';

    if (code === 'ERR_TLS_CERT_ALTNAME_INVALID') return 'tls_wrong_host';
    if (code === 'ECONNREFUSED' || code === 'ETIMEDOUT' || code === 'ENOTFOUND') {
        return 'unreachable';
    }
    if (
        code === 'EAI_AGAIN' ||
        code === 'ECONNRESET' ||
        code === 'EHOSTUNREACH' ||
        code === 'ENETUNREACH' ||
        code === 'EPIPE'
    ) {
        return 'unreachable';
    }
    // Certificate problems all start with CERT_/DEPTH_/UNABLE_ or ERR_TLS_.
    if (
        code.startsWith('CERT_') ||
        code.startsWith('DEPTH_') ||
        code.startsWith('UNABLE_') ||
        code === 'SELF_SIGNED_CERT_IN_CHAIN' ||
        code.startsWith('ERR_TLS_')
    ) {
        return 'tls_untrusted';
    }
    if (code === 'ERR_BODY_TOO_LARGE' || code.startsWith('ERR_SSL_')) {
        return code === 'ERR_BODY_TOO_LARGE' ? 'invalid_response' : 'tls_untrusted';
    }
    if (message.includes('timed out') || message.includes('timeout')) return 'unreachable';
    if (message.includes('certificate')) return 'tls_untrusted';
    return 'unreachable';
}

interface HttpResult {
    status: number;
    body: string;
    contentType: string;
}

interface RequestOptions {
    method: 'GET' | 'POST' | 'PUT' | 'DELETE';
    headers: Record<string, string>;
    body?: string;
    config: WazuhConfig;
}

function tlsOptions(config: WazuhConfig): { ca?: string; rejectUnauthorized: boolean } {
    return {
        ...(config.caPem ? { ca: config.caPem } : {}),
        // Only an explicit opt-out disables verification; both values stay on
        // this one request.
        rejectUnauthorized: config.skipTlsVerify !== true,
    };
}

/** One HTTPS request. Never follows a redirect, never touches global TLS state. */
function httpsRequest(url: string, options: RequestOptions): Promise<HttpResult> {
    return new Promise((resolve, reject) => {
        let settled = false;
        let size = 0;

        const finish = (fn: () => void) => {
            if (settled) return;
            settled = true;
            fn();
        };

        let request: ReturnType<typeof https.request>;
        try {
            request = https.request(
                url,
                {
                    method: options.method,
                    headers: options.headers,
                    timeout: REQUEST_TIMEOUT_MS,
                    ...tlsOptions(options.config),
                },
                response => {
                    const chunks: Buffer[] = [];
                    response.on('data', (chunk: Buffer | string) => {
                        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
                        size += buffer.length;
                        if (size > MAX_RESPONSE_BYTES) {
                            const tooLarge = new Error('response too large');
                            (tooLarge as Error & { code?: string }).code = 'ERR_BODY_TOO_LARGE';
                            response.destroy(tooLarge);
                            finish(() => reject(tooLarge));
                            return;
                        }
                        chunks.push(buffer);
                    });
                    response.on('end', () => {
                        finish(() =>
                            resolve({
                                status: response.statusCode ?? 0,
                                body: Buffer.concat(chunks).toString('utf-8'),
                                contentType: String(response.headers['content-type'] ?? ''),
                            })
                        );
                    });
                    response.on('error', error => finish(() => reject(error)));
                }
            );
        } catch (error) {
            reject(error);
            return;
        }

        request.on('timeout', () => {
            const timeout = new Error('request timed out');
            (timeout as Error & { code?: string }).code = 'ETIMEDOUT';
            request.destroy(timeout);
            finish(() => reject(timeout));
        });
        request.on('error', error => finish(() => reject(error)));

        if (options.body !== undefined) request.write(options.body);
        request.end();
    });
}

// ==================== sanitizing untrusted fields ====================

function asStatus(value: unknown): WazuhAgentStatus {
    return value === 'active' || value === 'disconnected' || value === 'pending'
        ? value
        : 'never_connected';
}

function asPlatform(value: unknown): WazuhPlatform {
    const os = asRecord(value);
    const text = `${cleanText(os?.platform, 60)} ${cleanText(os?.name, 60)} ${cleanText(
        os?.type,
        60
    )}`.toLowerCase();
    if (text.includes('windows')) return 'windows';
    if (text.includes('linux') || text.includes('ubuntu') || text.includes('debian')) {
        return 'linux';
    }
    if (text.includes('darwin') || text.includes('macos') || text.includes('mac os')) {
        return 'macos';
    }
    return 'other';
}

function parseTime(value: unknown): number | null {
    if (typeof value !== 'string' || !value.trim()) return null;
    const time = Date.parse(value);
    return Number.isFinite(time) && time > 0 ? time : null;
}

// ==================== HTTP error mapping ====================

/** Reads a Wazuh error number from the response body, without logging it. */
export function wazuhErrorNumber(body: string): number | null {
    let parsed: unknown;
    try {
        parsed = JSON.parse(body);
    } catch {
        return null;
    }

    const top = asRecord(parsed);
    if (!top) return null;
    if (typeof top.error === 'number' && Number.isFinite(top.error)) {
        return top.error === 0 ? null : top.error;
    }

    const data = asRecord(top.data);
    if (!data) return null;
    if (typeof data.error === 'number' && Number.isFinite(data.error)) {
        return data.error === 0 ? null : data.error;
    }

    if (Array.isArray(data.failed_items)) {
        for (const item of data.failed_items) {
            const row = asRecord(item);
            if (!row) continue;
            if (typeof row.error === 'number') return row.error;
            const nested = asRecord(row.error);
            if (nested && typeof nested.code === 'number') return nested.code;
        }
    }
    return null;
}

function codeFromStatus(status: number, body: string): WazuhErrorCode {
    const number = wazuhErrorNumber(body);
    if (number === 1768 || number === 9025) return 'address_not_in_certificate';

    if (status === 401) return 'bad_credentials';
    if (status === 403) return 'missing_permission';
    if (status === 429) return 'rate_limited';
    return 'invalid_response';
}

function parseJson(body: string): unknown {
    if (!body.trim()) return {};
    try {
        return JSON.parse(body);
    } catch {
        throw new WazuhError('invalid_response');
    }
}

// ==================== manager authentication ====================

interface CachedToken {
    key: string;
    token: string;
    at: number;
}

let cachedToken: CachedToken | null = null;

function configKey(config: WazuhConfig): string {
    return createHash('sha256')
        .update(
            [
                config.apiUrl,
                config.apiUser,
                config.apiPassword,
                config.caPem,
                String(config.skipTlsVerify === true),
            ].join('\u0000'),
            'utf-8'
        )
        .digest('hex');
}

function basicAuth(user: string, password: string): string {
    return `Basic ${Buffer.from(`${user}:${password}`, 'utf-8').toString('base64')}`;
}

async function authenticate(config: WazuhConfig): Promise<string> {
    if (!config.apiUrl || !config.apiUser || !config.apiPassword) {
        throw new WazuhError('not_configured');
    }

    let response: HttpResult;
    try {
        response = await httpsRequest(
            `${config.apiUrl}/security/user/authenticate?raw=true`,
            {
                method: 'POST',
                config,
                headers: {
                    Authorization: basicAuth(config.apiUser, config.apiPassword),
                    Accept: 'text/plain',
                    'Content-Type': 'application/json',
                },
            }
        );
    } catch (error) {
        throw new WazuhError(mapWazuhError(error));
    }

    if (response.status < 200 || response.status >= 300) {
        throw new WazuhError(codeFromStatus(response.status, response.body));
    }

    const body = response.body.trim();
    let token = '';
    if (body.startsWith('{')) {
        const parsed = asRecord(parseJson(body));
        const data = asRecord(parsed?.data);
        token = cleanText(data?.token, 8192);
    } else {
        token = cleanText(body, 8192);
    }

    // A JWT is base64url plus dots; anything else would be sent as a header.
    if (!/^[A-Za-z0-9._-]{20,8192}$/.test(token)) {
        throw new WazuhError('invalid_response');
    }

    cachedToken = { key: configKey(config), token, at: Date.now() };
    return token;
}

async function getToken(config: WazuhConfig, force: boolean): Promise<string> {
    const key = configKey(config);
    const now = Date.now();
    if (
        !force &&
        cachedToken &&
        cachedToken.key === key &&
        now - cachedToken.at < TOKEN_REFRESH_MS
    ) {
        return cachedToken.token;
    }
    return authenticate(config);
}

function invalidateToken(config: WazuhConfig): void {
    if (cachedToken && cachedToken.key === configKey(config)) cachedToken = null;
}

async function managerRequest(
    config: WazuhConfig,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    path: string,
    options: { body?: string; contentType?: string } = {}
): Promise<HttpResult> {
    const url = `${config.apiUrl}${path}`;

    const send = async (token: string): Promise<HttpResult> => {
        try {
            return await httpsRequest(url, {
                method,
                config,
                ...(options.body !== undefined ? { body: options.body } : {}),
                headers: {
                    Authorization: `Bearer ${token}`,
                    Accept: 'application/json',
                    ...(options.contentType ? { 'Content-Type': options.contentType } : {}),
                },
            });
        } catch (error) {
            throw new WazuhError(mapWazuhError(error));
        }
    };

    let response = await send(await getToken(config, false));

    // A token can expire or be revoked; refresh exactly once.
    if (response.status === 401) {
        invalidateToken(config);
        response = await send(await getToken(config, true));
    }

    if (response.status < 200 || response.status >= 300) {
        throw new WazuhError(codeFromStatus(response.status, response.body), response.status);
    }
    return response;
}

async function managerJson(
    config: WazuhConfig,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    path: string,
    options: { body?: string; contentType?: string } = {}
): Promise<unknown> {
    const response = await managerRequest(config, method, path, options);
    const parsed = parseJson(response.body);
    const data = asRecord(parsed);
    if (data && typeof data.error === 'number' && data.error !== 0) {
        throw new WazuhError(codeFromStatus(200, response.body), response.status);
    }
    return parsed;
}

// ==================== manager calls ====================

export type WazuhPartResult =
    | { ok: true; apiVersion?: string }
    | { ok: false; code: WazuhErrorCode };

/** GET /: checks reachability, credentials and that the API is 5.x. */
export async function testWazuhManager(config: WazuhConfig): Promise<WazuhPartResult> {
    try {
        if (!config.apiUrl || !config.apiUser || !config.apiPassword) {
            return { ok: false, code: 'not_configured' };
        }

        const parsed = asRecord(await managerJson(config, 'GET', '/'));
        const data = asRecord(parsed?.data) ?? parsed;
        const rawVersion = cleanText(data?.api_version, 40);
        const version = rawVersion.replace(/^v/i, '');
        if (!/^5\./.test(version)) {
            return { ok: false, code: 'unsupported_version' };
        }
        return { ok: true, apiVersion: version };
    } catch (error) {
        return { ok: false, code: toWazuhCode(error) };
    }
}

/** Parses GET /agents. Exported for the malformed-response tests. */
export function parseAgentsResponse(raw: unknown): WazuhAgent[] {
    const data = asRecord(asRecord(raw)?.data);
    const items = Array.isArray(data?.affected_items) ? data.affected_items : [];

    const agents: WazuhAgent[] = [];
    const seen = new Set<string>();
    for (const item of items) {
        const row = asRecord(item);
        if (!row) continue;

        const id = cleanText(row.id, 8);
        if (!/^\d{1,8}$/.test(id) || id === '000') continue;
        if (seen.has(id)) continue;
        seen.add(id);

        const os = asRecord(row.os);
        const osName = cleanText(
            `${cleanText(os?.name, 120)} ${cleanText(os?.version, 80)}`.trim()
        );

        agents.push({
            id,
            name: cleanText(row.name, MAX_TEXT),
            ip: cleanText(row.ip, MAX_TEXT),
            status: asStatus(row.status),
            platform: asPlatform(row.os),
            osName,
            version: cleanText(row.version, 60),
            lastSeen: parseTime(row.lastKeepAlive),
            groups: textArray(row.group, 128),
        });
    }
    return agents;
}

/** All agents, following the offset up to 5000. No agent 000. */
export async function fetchWazuhAgents(config: WazuhConfig): Promise<WazuhAgent[]> {
    const agents: WazuhAgent[] = [];
    const seen = new Set<string>();
    let offset = 0;

    while (offset < MAX_AGENTS) {
        const parsed = await managerJson(
            config,
            'GET',
            `/agents?limit=${AGENT_PAGE_SIZE}&offset=${offset}&select=id,name,ip,status,os.name,os.version,os.platform,os.type,version,lastKeepAlive,group`
        );
        const page = parseAgentsResponse(parsed);
        const data = asRecord(asRecord(parsed)?.data);
        const total =
            typeof data?.total_affected_items === 'number' &&
            Number.isFinite(data.total_affected_items)
                ? data.total_affected_items
                : null;

        for (const agent of page) {
            if (seen.has(agent.id)) continue;
            seen.add(agent.id);
            agents.push(agent);
        }

        const rawItems = Array.isArray(data?.affected_items) ? data.affected_items.length : 0;
        if (rawItems === 0) break;
        offset += rawItems;
        if (total !== null && offset >= total) break;
    }

    return agents.slice(0, MAX_AGENTS);
}

export interface WazuhEnrollmentToken {
    token: string;
    expires: string | null;
    address: string;
}

/**
 * Mints the one-time token. The token is returned in this response only; it is
 * never stored, logged or written to the audit log.
 */
export async function createWazuhEnrollmentToken(
    config: WazuhConfig
): Promise<WazuhEnrollmentToken> {
    if (!config.agentAddress) throw new WazuhError('not_configured');

    const body = JSON.stringify({
        address: config.agentAddress,
        ttl: '24h',
        max_uses: 1,
        embed_ca: true,
        description: 'DNS dashboard',
    });

    const parsed = await managerJson(config, 'POST', '/agents/enrollment-tokens', {
        body,
        contentType: 'application/json',
    });
    const data = asRecord(asRecord(parsed)?.data);
    const token = cleanText(data?.token, 8192);

    if (!/^[A-Za-z0-9_-]{20,8192}$/.test(token)) {
        throw new WazuhError('invalid_response');
    }

    return {
        token,
        expires: typeof data?.expires === 'string' ? cleanText(data.expires, 60) : null,
        address: config.agentAddress,
    };
}

/** Raw content of a group's agent.conf. */
export async function getWazuhAgentConf(
    config: WazuhConfig,
    group: string = 'default'
): Promise<string> {
    if (!isValidGroupId(group)) throw new WazuhError('invalid_group');
    const response = await managerRequest(
        config,
        'GET',
        `/groups/${encodeURIComponent(group)}/files/agent.conf?raw=true`
    );
    const body = response.body;
    if (body.trim().startsWith('<')) return body;

    // Fallback for an answer wrapped in JSON despite raw=true.
    try {
        const parsed = JSON.parse(body) as unknown;
        const data = asRecord(parsed)?.data;
        if (typeof data === 'string' && data.trim().startsWith('<')) return data;
        const record = asRecord(data);
        if (record) {
            for (const value of Object.values(record)) {
                if (typeof value === 'string' && value.includes('<agent_config')) {
                    return value;
                }
            }
        }
    } catch {
        // Not JSON and not XML: the caller treats it as foreign anyway.
    }
    return body;
}

/** Replaces a group's agent.conf. The body is fixed XML. */
export async function putWazuhAgentConf(
    config: WazuhConfig,
    xml: string,
    group: string = 'default'
): Promise<void> {
    if (!isValidGroupId(group)) throw new WazuhError('invalid_group');
    const response = await managerRequest(
        config,
        'PUT',
        `/groups/${encodeURIComponent(group)}/configuration`,
        {
            body: xml,
            contentType: 'application/xml',
        }
    );

    if (!response.body.trim()) return;
    const parsed = asRecord(parseJson(response.body));
    if (parsed && typeof parsed.error === 'number' && parsed.error !== 0) {
        throw new WazuhError(codeFromStatus(200, response.body));
    }
}

// ==================== devices and groups ====================

function requireAgentId(id: string): void {
    if (!isValidAgentId(id) || isManagerAgent(id)) {
        throw new WazuhError(isManagerAgent(id) ? 'manager_agent' : 'invalid_agent_id');
    }
}

function requireGroupId(group: string): void {
    if (!isValidGroupId(group)) throw new WazuhError('invalid_group');
}

export async function fetchWazuhOutdatedIds(config: WazuhConfig): Promise<string[]> {
    return parseOutdatedAgents(
        await managerJson(config, 'GET', '/agents/outdated?limit=5000&offset=0')
    );
}

export async function restartWazuhAgent(config: WazuhConfig, agentId: string): Promise<void> {
    requireAgentId(agentId);
    await managerJson(config, 'PUT', `/agents/${encodeURIComponent(agentId)}/restart`);
}

export async function upgradeWazuhAgent(
    config: WazuhConfig,
    agentId: string
): Promise<string | null> {
    requireAgentId(agentId);
    const parsed = await managerJson(
        config,
        'PUT',
        `/agents/upgrade?agents_list=${encodeURIComponent(agentId)}`
    );
    return parseUpgradeTaskId(parsed);
}

export async function deleteWazuhAgent(config: WazuhConfig, agentId: string): Promise<void> {
    requireAgentId(agentId);
    const params = new URLSearchParams({
        agents_list: agentId,
        status: 'all',
        older_than: '0s',
        purge: 'true',
    });
    await managerJson(config, 'DELETE', `/agents?${params.toString()}`);
}

export async function fetchWazuhGroupList(config: WazuhConfig): Promise<string[]> {
    const groups: string[] = [];
    let offset = 0;
    while (offset < 500) {
        const parsed = await managerJson(config, 'GET', `/groups?limit=100&offset=${offset}`);
        const page = parseGroupList(parsed);
        for (const group of page) if (!groups.includes(group)) groups.push(group);
        const data = asRecord(asRecord(parsed)?.data);
        const rawItems = Array.isArray(data?.affected_items) ? data.affected_items.length : 0;
        if (rawItems === 0) break;
        offset += rawItems;
        const total =
            typeof data?.total_affected_items === 'number' ? data.total_affected_items : null;
        if (total !== null && offset >= total) break;
    }
    return groups;
}

export async function createWazuhGroup(config: WazuhConfig, group: string): Promise<void> {
    requireGroupId(group);
    await managerJson(config, 'POST', '/groups', {
        body: JSON.stringify({ group_id: group }),
        contentType: 'application/json',
    });
}

export async function deleteWazuhGroup(config: WazuhConfig, group: string): Promise<void> {
    requireGroupId(group);
    if (group === 'default') throw new WazuhError('group_protected');
    await managerJson(
        config,
        'DELETE',
        `/groups?groups_list=${encodeURIComponent(group)}`
    );
}

export async function addWazuhAgentToGroup(
    config: WazuhConfig,
    agentId: string,
    group: string
): Promise<void> {
    requireAgentId(agentId);
    requireGroupId(group);
    await managerJson(
        config,
        'PUT',
        `/agents/${encodeURIComponent(agentId)}/group/${encodeURIComponent(group)}`
    );
}

export async function removeWazuhAgentFromGroup(
    config: WazuhConfig,
    agentId: string,
    group: string
): Promise<void> {
    requireAgentId(agentId);
    requireGroupId(group);
    await managerJson(
        config,
        'DELETE',
        `/agents/${encodeURIComponent(agentId)}/group/${encodeURIComponent(group)}`
    );
}

/** Agent ids that belong to a group, from the `group` field of GET /agents. */
export function agentIdsInGroup(agents: readonly WazuhAgent[], group: string): string[] {
    return agents.filter(agent => agent.groups.includes(group)).map(agent => agent.id);
}

// ==================== indexer ====================

function indexerConfigured(config: WazuhConfig): boolean {
    return !!(config.indexerUrl && config.indexerUser && config.indexerPassword);
}

async function indexerSearch(
    config: WazuhConfig,
    index: string,
    body: unknown
): Promise<unknown> {
    if (!indexerConfigured(config)) throw new WazuhError('not_configured');

    let response: HttpResult;
    try {
        response = await httpsRequest(
            `${config.indexerUrl}/${index}/_search?ignore_unavailable=true&allow_no_indices=true`,
            {
                method: 'POST',
                config,
                body: JSON.stringify(body),
                headers: {
                    Authorization: basicAuth(config.indexerUser, config.indexerPassword),
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                },
            }
        );
    } catch (error) {
        throw new WazuhError(mapWazuhError(error));
    }

    if (response.status < 200 || response.status >= 300) {
        throw new WazuhError(codeFromStatus(response.status, response.body));
    }

    const parsed = parseJson(response.body);
    if (!asRecord(parsed)) throw new WazuhError('invalid_response');
    return parsed;
}

export async function testWazuhIndexer(config: WazuhConfig): Promise<WazuhPartResult> {
    if (!indexerConfigured(config)) return { ok: false, code: 'not_configured' };
    try {
        await indexerSearch(config, FINDINGS_INDEX, {
            size: 0,
            query: {
                bool: {
                    filter: [termInsensitive('wazuh.rule.level', 'critical')],
                },
            },
        });
        return { ok: true };
    } catch (error) {
        return { ok: false, code: toWazuhCode(error) };
    }
}

/** Indexer search bound to one config, for the injected-search modules. */
export function wazuhIndexerSearch(config: WazuhConfig): DeviceSearch {
    return (index, body) => indexerSearch(config, index, body);
}

// ==================== indexer content manager (exceptions) ====================

const THREATINTEL_FILTERS_INDEX = 'wazuh-threatintel-filters';
const EVENTS_INDEX = 'wazuh-events-v5*';

/** One indexer request outside _search (content manager). */
async function indexerRequest(
    config: WazuhConfig,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    path: string,
    body?: unknown
): Promise<HttpResult> {
    if (!indexerConfigured(config)) throw new WazuhError('not_configured');
    try {
        return await httpsRequest(`${config.indexerUrl}${path}`, {
            method,
            config,
            ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
            headers: {
                Authorization: basicAuth(config.indexerUser, config.indexerPassword),
                'Content-Type': 'application/json',
                Accept: 'application/json',
            },
        });
    } catch (error) {
        throw new WazuhError(mapWazuhError(error));
    }
}

/** Creates one post-filter. Returns the new filter id from `message`. */
export async function createWazuhFilter(
    config: WazuhConfig,
    body: Record<string, unknown>
): Promise<string> {
    const response = await indexerRequest(config, 'POST', '/_plugins/_content_manager/filters', body);
    if (response.status < 200 || response.status >= 300) {
        throw new WazuhError(codeFromStatus(response.status, response.body), response.status);
    }
    const parsed = asRecord(parseJson(response.body));
    const id = cleanText(parsed?.message, 64);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
        throw new WazuhError('invalid_response');
    }
    return id;
}

/** Deletes one filter by id. 404 means it is already gone. */
export async function deleteWazuhFilter(config: WazuhConfig, filterId: string): Promise<void> {
    const response = await indexerRequest(
        config,
        'DELETE',
        `/_plugins/_content_manager/filters/${encodeURIComponent(filterId)}`
    );
    if (response.status === 404) return;
    if (response.status < 200 || response.status >= 300) {
        throw new WazuhError(codeFromStatus(response.status, response.body), response.status);
    }
}

export interface WazuhRemoteFilter {
    id: string;
    name: string;
    enabled: boolean;
    check: string;
    space: string;
}

const ACTIVE_RESPONSES_INDEX = 'wazuh-active-responses';

/**
 * Writes one active-response document. Returns the HTTP status: 201 when it
 * was written, 409 when the same document id already exists. The caller
 * decides what a 409 means by reading the document back; this function only
 * reports the status and throws on network/TLS failures.
 */
export async function createWazuhActiveResponse(
    config: WazuhConfig,
    docId: string,
    document: Record<string, unknown>
): Promise<number> {
    if (!indexerConfigured(config)) throw new WazuhError('not_configured');
    const response = await indexerRequest(
        config,
        'POST',
        `/${ACTIVE_RESPONSES_INDEX}/_create/${encodeURIComponent(docId)}`,
        document
    );
    // Every HTTP status is reported; only network/TLS failures throw, so the
    // caller can tell a definite 4xx from an unclear 5xx.
    return response.status;
}

/**
 * Searches one active-response document by id. A data stream has no `_doc`
 * reads (always 404), so the lookup is a `_search` with an ids query.
 * Returns the first hit, or null when no hit exists yet; throws on every
 * failure, so an unknown state stays unknown.
 */
export async function getWazuhActiveResponse(
    config: WazuhConfig,
    docId: string
): Promise<unknown | null> {
    if (!indexerConfigured(config)) throw new WazuhError('not_configured');
    const response = await indexerRequest(config, 'POST', `/${ACTIVE_RESPONSES_INDEX}/_search`, {
        size: 1,
        query: { ids: { values: [docId] } },
    });
    if (response.status < 200 || response.status >= 300) {
        throw new WazuhError(codeFromStatus(response.status, response.body), response.status);
    }
    const parsed = asRecord(parseJson(response.body));
    const documents = Array.isArray(asRecord(parsed?.hits)?.hits)
        ? (asRecord(parsed?.hits)?.hits as unknown[])
        : [];
    return documents.length > 0 ? documents[0] : null;
}

/** Parses a wazuh-threatintel-filters search answer. Wrong types are skipped. */
export function parseThreatintelFilters(raw: unknown): WazuhRemoteFilter[] {
    const root = asRecord(raw);
    const documents = Array.isArray(asRecord(root?.hits)?.hits)
        ? (asRecord(root?.hits)?.hits as unknown[])
        : [];
    const filters: WazuhRemoteFilter[] = [];
    for (const document of documents) {
        const source = asRecord(asRecord(document)?._source);
        if (!source) continue;
        const id = cleanText(readPath(source, 'document.id'), 64);
        const name = cleanText(readPath(source, 'document.name'), 200);
        if (!id || !name) continue;
        filters.push({
            id,
            name,
            enabled: readPath(source, 'document.enabled') === true,
            check: cleanText(readPath(source, 'document.check'), 2000),
            space: cleanText(readPath(source, 'space.name'), 120),
        });
    }
    return filters;
}

export async function searchWazuhThreatintelFilters(
    config: WazuhConfig,
    name: string | null = null
): Promise<WazuhRemoteFilter[]> {
    const query = name
        ? { bool: { filter: [{ term: { 'document.name': name } }] } }
        : { match_all: {} };
    return parseThreatintelFilters(
        await indexerSearch(config, THREATINTEL_FILTERS_INDEX, { size: 100, query })
    );
}

/** The filter with this exact name, or null when there is none. */
export async function findWazuhFilterByName(
    config: WazuhConfig,
    name: string
): Promise<WazuhRemoteFilter | null> {
    const filters = await searchWazuhThreatintelFilters(config, name);
    return filters.find(filter => filter.name === name) ?? null;
}

function hitTotal(raw: unknown): number {
    const hits = asRecord(asRecord(raw)?.hits);
    if (typeof hits?.total === 'number') return numberOrZero(hits.total);
    return numberOrZero(asRecord(hits?.total)?.value);
}

/** Number of documents in wazuh-events-v5-* in [sinceMs, untilMs]. */
export async function countWazuhEvents(
    config: WazuhConfig,
    sinceMs: number,
    untilMs: number
): Promise<number> {
    const raw = await indexerSearch(config, EVENTS_INDEX, {
        size: 0,
        track_total_hits: true,
        query: {
            bool: {
                filter: [{ range: { '@timestamp': { gte: sinceMs, lte: untilMs } } }],
            },
        },
    });
    return hitTotal(raw);
}

/** A term query that ignores the stored case ("Failed" vs "failed"). */
function termInsensitive(field: string, value: string): Record<string, unknown> {
    return { term: { [field]: { value, case_insensitive: true } } };
}

function anyTermInsensitive(field: string, values: readonly string[]): Record<string, unknown> {
    return {
        bool: {
            should: values.map(value => termInsensitive(field, value)),
            minimum_should_match: 1,
        },
    };
}

function agentFilter(agentId: string | null): Record<string, unknown>[] {
    return agentId ? [{ term: { 'wazuh.agent.id': agentId } }] : [];
}

function parseHitTime(source: Record<string, unknown>): number {
    const time = Date.parse(String(source['@timestamp'] ?? ''));
    return Number.isFinite(time) ? time : 0;
}

// ==================== completeness of one index answer ====================

export interface WazuhIndexMeta {
    /** False when the index pattern matched nothing (_shards.total = 0). */
    present: boolean;
    /** True when the answer is partial (timeout, failed shards, capped agg). */
    incomplete: boolean;
}

export interface WazuhCountsData extends WazuhIndexMeta {
    byAgent: Map<string, { critical: number; high: number }>;
}

export interface WazuhInventoryData extends WazuhIndexMeta {
    agents: Set<string>;
}

function readIndexMeta(
    root: Record<string, unknown> | null,
    aggregation: Record<string, unknown> | null
): WazuhIndexMeta {
    const shards = asRecord(root?._shards);
    const total = typeof shards?.total === 'number' ? shards.total : null;
    const failed = typeof shards?.failed === 'number' ? shards.failed : 0;
    const timedOut = root?.timed_out === true;
    const sumOther =
        typeof aggregation?.sum_other_doc_count === 'number'
            ? aggregation.sum_other_doc_count
            : 0;

    return {
        // Older OpenSearch versions may omit _shards; assume the index exists.
        present: total === null ? true : total > 0,
        incomplete: timedOut || failed > 0 || sumOther > 0,
    };
}

function emptyCountsData(): WazuhCountsData {
    return { present: false, incomplete: false, byAgent: new Map() };
}

function emptyInventoryData(): WazuhInventoryData {
    return { present: false, incomplete: false, agents: new Set() };
}

// ==================== findings ====================

export interface WazuhFindingResult {
    findings: WazuhFinding[];
    /** Count per agent and level from the aggregation (kept for old answers). */
    byAgentLevel: Record<string, Record<WazuhLevel, number>>;
}

function emptyLevelCounts(): Record<WazuhLevel, number> {
    return { critical: 0, high: 0, medium: 0, low: 0, info: 0, informational: 0 };
}

/** Parses the fixed findings search. Wrong types are skipped, never thrown. */
export function parseFindingsResponse(raw: unknown): WazuhFindingResult {
    const root = asRecord(raw);
    const hits = asRecord(root?.hits);
    const documents = Array.isArray(hits?.hits) ? hits.hits : [];

    const findings: WazuhFinding[] = [];
    for (const document of documents) {
        const row = asRecord(document);
        const source = asRecord(row?._source);
        if (!row || !source) continue;

        const level = asLevel(readPath(source, 'wazuh.rule.level'));
        if (!level || !(FINDING_LEVELS as readonly string[]).includes(level)) continue;

        const agentId = cleanText(readPath(source, 'wazuh.agent.id'), 8);
        const ruleId = cleanText(readPath(source, 'wazuh.rule.id'), 40);
        const title = cleanText(readPath(source, 'wazuh.rule.title'), MAX_TEXT);
        const category = cleanText(readPath(source, 'wazuh.rule.category'), MAX_TEXT);
        const techniques = textArray(
            readPath(source, 'wazuh.rule.mitre.technique.id'),
            20
        ).filter(technique => /^T\d{4}(?:\.\d{3})?$/.test(technique));

        const id =
            cleanText(row._id, 120) ||
            `${agentId || 'unknown'}:${ruleId || 'rule'}:${parseHitTime(source)}`;

        findings.push({
            id,
            index: cleanText(row._index, 120),
            time: parseHitTime(source),
            agentId,
            agentName: cleanText(readPath(source, 'wazuh.agent.name'), MAX_TEXT),
            level,
            title,
            ruleId,
            category,
            techniques,
            sourceIp: (() => {
                const value = cleanText(readPath(source, 'source.ip'), 64);
                return value || null;
            })(),
            userName: (() => {
                const value = cleanText(readPath(source, 'user.name'), 120).trim();
                return value || null;
            })(),
        });
    }

    const byAgentLevel: Record<string, Record<WazuhLevel, number>> = {};
    const aggregations = asRecord(root?.aggregations);
    const byAgent = asRecord(aggregations?.by_agent_level);
    const agentBuckets = Array.isArray(byAgent?.buckets) ? byAgent.buckets : [];
    for (const item of agentBuckets) {
        const bucket = asRecord(item);
        const agentId = keyText(bucket?.key, 8);
        if (!agentId) continue;
        const counts = emptyLevelCounts();
        const levelBuckets = asRecord(bucket?.level);
        const rows = Array.isArray(levelBuckets?.buckets) ? levelBuckets.buckets : [];
        for (const entry of rows) {
            const levelBucket = asRecord(entry);
            const level = asLevel(levelBucket?.key);
            const count = levelBucket?.doc_count;
            if (!level || typeof count !== 'number' || !Number.isFinite(count)) continue;
            counts[level] = count;
        }
        byAgentLevel[agentId] = counts;
    }

    const seen = new Set<string>();
    const unique = findings.filter(finding => {
        if (seen.has(finding.id)) return false;
        seen.add(finding.id);
        return true;
    });

    return { findings: unique, byAgentLevel };
}

/** Findings of the last 7 days: critical, high and medium, newest first. */
export async function fetchWazuhFindings(
    config: WazuhConfig,
    agentId: string | null = null,
    exclusion: Record<string, unknown> | null = null
): Promise<WazuhFindingResult> {
    const query = {
        size: MAX_FINDINGS,
        _source: [
            '@timestamp',
            'wazuh.agent.id',
            'wazuh.agent.name',
            'wazuh.rule.level',
            'wazuh.rule.title',
            'wazuh.rule.id',
            'wazuh.rule.category',
            'wazuh.rule.mitre.technique.id',
            'source.ip',
            'user.name',
        ],
        sort: [{ '@timestamp': { order: 'desc', unmapped_type: 'date' } }],
        query: {
            bool: {
                filter: [
                    { range: { '@timestamp': { gte: 'now-7d', lte: 'now' } } },
                    anyTermInsensitive('wazuh.rule.level', FINDING_LEVELS),
                    ...agentFilter(agentId),
                ],
                ...(exclusion ? { must_not: [exclusion] } : {}),
            },
        },
    };

    return parseFindingsResponse(await indexerSearch(config, FINDINGS_INDEX, query));
}

/** Counts per agent and level. One bucket per agent, up to 5000 agents. */
export function parseFindingsCounts(raw: unknown): WazuhCountsData {
    const root = asRecord(raw);
    const aggregation = asRecord(asRecord(root?.aggregations)?.by_agent);
    const meta = readIndexMeta(root, aggregation);
    const buckets = Array.isArray(aggregation?.buckets) ? aggregation.buckets : [];

    const byAgent = new Map<string, { critical: number; high: number }>();
    for (const item of buckets) {
        const bucket = asRecord(item);
        const agentId = keyText(bucket?.key, 8);
        if (!agentId) continue;
        byAgent.set(agentId, {
            critical: numberOrZero(asRecord(bucket?.critical)?.doc_count),
            high: numberOrZero(asRecord(bucket?.high)?.doc_count),
        });
    }
    return { ...meta, byAgent };
}

export async function fetchWazuhFindingsCounts(
    config: WazuhConfig,
    agentId: string | null = null,
    exclusion: Record<string, unknown> | null = null
): Promise<WazuhCountsData> {
    const query = {
        size: 0,
        query: {
            bool: {
                filter: [
                    { range: { '@timestamp': { gte: 'now-7d', lte: 'now' } } },
                    ...agentFilter(agentId),
                ],
                // Noise and mutes never carry a critical level, so the traffic
                // light keeps counting critical findings.
                ...(exclusion ? { must_not: [exclusion] } : {}),
            },
        },
        aggs: {
            by_agent: {
                terms: { field: 'wazuh.agent.id', size: AGENT_AGG_SIZE },
                aggs: {
                    critical: { filter: termInsensitive('wazuh.rule.level', 'critical') },
                    high: { filter: termInsensitive('wazuh.rule.level', 'high') },
                },
            },
        },
    };

    return parseFindingsCounts(await indexerSearch(config, FINDINGS_INDEX, query));
}

// ==================== vulnerabilities ====================

export interface WazuhVulnerabilityResult {
    packages: WazuhVulnerablePackage[];
}

function severityLevel(value: unknown): WazuhLevel | null {
    return asLevel(value);
}

/**
 * Parses the vulnerability aggregation (agent -> package). Every value comes
 * from the indexer and is checked before use.
 */
export function parseVulnerabilitiesResponse(raw: unknown): WazuhVulnerabilityResult {
    const root = asRecord(raw);
    const aggregations = asRecord(root?.aggregations);
    const byAgent = asRecord(aggregations?.by_agent);
    const agentBuckets = Array.isArray(byAgent?.buckets) ? byAgent.buckets : [];

    const packages: WazuhVulnerablePackage[] = [];
    for (const item of agentBuckets) {
        const agentBucket = asRecord(item);
        const agentId = keyText(agentBucket?.key, 8);
        if (!agentId) continue;

        const packageAgg = asRecord(agentBucket?.by_package);
        const packageBuckets = Array.isArray(packageAgg?.buckets) ? packageAgg.buckets : [];
        for (const entry of packageBuckets) {
            const bucket = asRecord(entry);
            if (!bucket) continue;
            const packageName = cleanText(bucket.key, MAX_TEXT);
            if (!packageName) continue;

            const severityBuckets = asRecord(bucket?.worst_severity);
            const severities = Array.isArray(severityBuckets?.buckets)
                ? severityBuckets.buckets
                : [];
            let worst: WazuhLevel | null = null;
            for (const severity of severities) {
                const row = asRecord(severity);
                const level = severityLevel(keyText(row?.key, 20));
                if (!level) continue;
                if (worst === null || LEVEL_RANK[level] < LEVEL_RANK[worst]) worst = level;
            }

            const cveBuckets = asRecord(bucket?.cves);
            const cves = Array.isArray(cveBuckets?.buckets) ? cveBuckets.buckets : [];
            const cveIds: string[] = [];
            for (const cve of cves) {
                const id = cleanText(asRecord(cve)?.key, 40);
                if (/^CVE-\d{4}-\d{4,}$/i.test(id) && !cveIds.includes(id)) cveIds.push(id);
            }

            const count = bucket?.doc_count;
            packages.push({
                agentId,
                packageName,
                packageVersion: parsePackageVersion(bucket),
                worst: worst ?? 'low',
                cveIds,
                count:
                    typeof count === 'number' && Number.isFinite(count) && count >= 0
                        ? Math.trunc(count)
                        : 0,
            });
        }
    }

    return { packages };
}

function parsePackageVersion(bucket: Record<string, unknown>): string {
    const top = asRecord(bucket.version);
    const hits = asRecord(top?.hits);
    const rows = Array.isArray(hits?.hits) ? hits.hits : [];
    const first = asRecord(rows[0]);
    const source = asRecord(first?._source);
    // _source is nested: { package: { version } }.
    return cleanText(readPath(source, 'package.version'), 120);
}

/** Vulnerable packages for display: critical and high first, capped. */
export async function fetchWazuhVulnerabilities(
    config: WazuhConfig,
    agentId: string | null = null
): Promise<WazuhVulnerabilityResult> {
    const query = {
        size: 0,
        query: {
            bool: {
                filter: [...agentFilter(agentId)],
                should: [
                    termInsensitive('vulnerability.severity', 'critical'),
                    termInsensitive('vulnerability.severity', 'high'),
                ],
                minimum_should_match: 1,
                must_not: [{ term: { 'vulnerability.under_evaluation': true } }],
            },
        },
        aggs: {
            by_agent: {
                terms: { field: 'wazuh.agent.id', size: DISPLAY_AGENT_SIZE },
                aggs: {
                    by_package: {
                        terms: { field: 'package.name', size: 50 },
                        aggs: {
                            worst_severity: {
                                terms: { field: 'vulnerability.severity', size: 10 },
                            },
                            cves: { terms: { field: 'vulnerability.id', size: 50 } },
                            version: {
                                top_hits: {
                                    size: 1,
                                    _source: ['package.version'],
                                },
                            },
                        },
                    },
                },
            },
        },
    };

    return parseVulnerabilitiesResponse(
        await indexerSearch(config, VULNERABILITIES_INDEX, query)
    );
}

/** Counts of critical/high **programs** per agent (cardinality of package.name). */
export function parseVulnerabilityCounts(raw: unknown): WazuhCountsData {
    const root = asRecord(raw);
    const aggregation = asRecord(asRecord(root?.aggregations)?.by_agent);
    const meta = readIndexMeta(root, aggregation);
    const buckets = Array.isArray(aggregation?.buckets) ? aggregation.buckets : [];

    const byAgent = new Map<string, { critical: number; high: number }>();
    for (const item of buckets) {
        const bucket = asRecord(item);
        const agentId = keyText(bucket?.key, 8);
        if (!agentId) continue;
        const critical = asRecord(asRecord(bucket?.critical)?.packages);
        const high = asRecord(asRecord(bucket?.high)?.packages);
        byAgent.set(agentId, {
            critical: numberOrZero(critical?.value),
            high: numberOrZero(high?.value),
        });
    }
    return { ...meta, byAgent };
}

export async function fetchWazuhVulnerabilityCounts(
    config: WazuhConfig,
    agentId: string | null = null
): Promise<WazuhCountsData> {
    const query = {
        size: 0,
        query: {
            bool: {
                filter: [...agentFilter(agentId)],
                must_not: [{ term: { 'vulnerability.under_evaluation': true } }],
            },
        },
        aggs: {
            by_agent: {
                terms: { field: 'wazuh.agent.id', size: AGENT_AGG_SIZE },
                aggs: {
                    critical: {
                        filter: termInsensitive('vulnerability.severity', 'critical'),
                        aggs: { packages: { cardinality: { field: 'package.name' } } },
                    },
                    high: {
                        filter: termInsensitive('vulnerability.severity', 'high'),
                        aggs: { packages: { cardinality: { field: 'package.name' } } },
                    },
                },
            },
        },
    };

    return parseVulnerabilityCounts(
        await indexerSearch(config, VULNERABILITIES_INDEX, query)
    );
}

export interface VulnerabilityRecordsResult {
    records: VulnerabilityRecord[];
    /** Real total from the first page's hits.total, never a page length. */
    total: number;
    present: boolean;
    incomplete: boolean;
}

const VULNERABILITY_PAGE_SIZE = 5000;
const VULNERABILITY_MAX_RECORDS = 20000;
const VULNERABILITY_CACHE_MS = 5 * 60 * 1000;

interface VulnerabilityRecordsCacheEntry {
    key: string;
    at: number;
    data: VulnerabilityRecordsResult;
}
let vulnerabilityRecordsCache: VulnerabilityRecordsCacheEntry | null = null;
let vulnerabilityRecordsInflight: { key: string; promise: Promise<VulnerabilityRecordsResult> } | null = null;

function vulnerabilityRecordsKey(config: WazuhConfig, agentId: string | null): string {
    return `${config.indexerUrl}\u0000${config.indexerUser}\u0000${agentId ?? 'all'}`;
}

export function buildVulnerabilityHitsQuery(
    agentId: string | null,
    searchAfter: unknown[] | null
): Record<string, unknown> {
    return {
        size: VULNERABILITY_PAGE_SIZE,
        track_total_hits: true,
        _source: [
            '@timestamp',
            'wazuh.agent.id',
            'wazuh.agent.name',
            'vulnerability.id',
            'vulnerability.severity',
            'vulnerability.under_evaluation',
            'vulnerability.score.base',
            'vulnerability.score.version',
            'vulnerability.scanner.condition',
            'vulnerability.detected_at',
            'vulnerability.published_at',
            'package.name',
            'package.version',
            'host.os.kernel',
        ],
        sort: [
            { '@timestamp': { order: 'asc', unmapped_type: 'date' } },
            { _id: { order: 'asc', unmapped_type: 'keyword' } },
        ],
        query: {
            bool: {
                filter: [...agentFilter(agentId)],
            },
        },
        ...(searchAfter ? { search_after: searchAfter } : {}),
    };
}

/**
 * All vulnerability documents, paged with search_after. The result is
 * incomplete when a page is timed out / has failed shards or the cap hits.
 */
async function fetchVulnerabilityRecordsUncached(
    config: WazuhConfig,
    agentId: string | null = null
): Promise<VulnerabilityRecordsResult> {
    if (agentId !== null && !/^\d{3,10}$/.test(agentId)) {
        throw new WazuhError('invalid_agent_id');
    }
    const records: VulnerabilityRecord[] = [];
    let total = 0;
    let present = true;
    let incomplete = false;
    let searchAfter: unknown[] | null = null;

    for (;;) {
        const raw = await indexerSearch(
            config,
            VULNERABILITIES_INDEX,
            buildVulnerabilityHitsQuery(agentId, searchAfter)
        );
        const root = asRecord(raw);
        const shards = asRecord(root?._shards);
        if (typeof shards?.total === 'number' && shards.total === 0) present = false;
        if (root?.timed_out === true || (typeof shards?.failed === 'number' && shards.failed > 0)) {
            incomplete = true;
        }
        if (total === 0) total = hitTotal(raw);
        const documents = Array.isArray(asRecord(root?.hits)?.hits)
            ? (asRecord(root?.hits)?.hits as unknown[])
            : [];
        records.push(...parseVulnerabilityHits(raw));
        if (documents.length === 0 || records.length >= VULNERABILITY_MAX_RECORDS) {
            if (records.length >= VULNERABILITY_MAX_RECORDS && total > records.length) {
                incomplete = true;
            }
            break;
        }
        const last = asRecord(documents[documents.length - 1]);
        const sort = Array.isArray(last?.sort) ? last.sort : null;
        if (!sort || sort.length === 0) break;
        searchAfter = sort;
    }
    return { records, total, present, incomplete };
}

/**
 * Cached for 5 minutes per agent filter, in memory. Concurrent requests for
 * the same filter share one running fetch; failures are never cached.
 */
export async function fetchVulnerabilityRecords(
    config: WazuhConfig,
    agentId: string | null = null,
    now: number = Date.now()
): Promise<VulnerabilityRecordsResult> {
    const key = vulnerabilityRecordsKey(config, agentId);
    if (
        vulnerabilityRecordsCache &&
        vulnerabilityRecordsCache.key === key &&
        now - vulnerabilityRecordsCache.at < VULNERABILITY_CACHE_MS
    ) {
        return vulnerabilityRecordsCache.data;
    }
    if (vulnerabilityRecordsInflight && vulnerabilityRecordsInflight.key === key) {
        return vulnerabilityRecordsInflight.promise;
    }
    const promise = fetchVulnerabilityRecordsUncached(config, agentId)
        .then(data => {
            vulnerabilityRecordsCache = { key, at: now, data };
            return data;
        })
        .finally(() => {
            if (vulnerabilityRecordsInflight?.key === key) vulnerabilityRecordsInflight = null;
        });
    vulnerabilityRecordsInflight = { key, promise };
    return promise;
}

export interface VulnerabilityTotals {
    total: number;
    /** Counts per severity text as stored ("critical", "-", ...). */
    bySeverity: Record<string, number>;
    present: boolean;
    incomplete: boolean;
}

/** Real totals from a terms aggregation, not from a fetched page. */
export function parseVulnerabilityTotals(raw: unknown): VulnerabilityTotals {
    const root = asRecord(raw);
    const aggregation = asRecord(asRecord(root?.aggregations)?.by_severity);
    const meta = readIndexMeta(root, aggregation);
    const bySeverity: Record<string, number> = {};
    const buckets = Array.isArray(aggregation?.buckets) ? aggregation.buckets : [];
    for (const item of buckets) {
        const bucket = asRecord(item);
        const key = keyText(bucket?.key, 20);
        if (!key) continue;
        bySeverity[key] = numberOrZero(bucket?.doc_count);
    }
    return { total: hitTotal(raw), bySeverity, ...meta };
}

export async function fetchVulnerabilityTotals(
    config: WazuhConfig,
    agentId: string | null = null
): Promise<VulnerabilityTotals> {
    if (agentId !== null && !/^\d{3,10}$/.test(agentId)) {
        throw new WazuhError('invalid_agent_id');
    }
    const raw = await indexerSearch(config, VULNERABILITIES_INDEX, {
        size: 0,
        track_total_hits: true,
        query: {
            bool: {
                filter: [...agentFilter(agentId)],
                must_not: [{ term: { 'vulnerability.under_evaluation': true } }],
            },
        },
        aggs: {
            by_severity: { terms: { field: 'vulnerability.severity', size: 20 } },
        },
    });
    return parseVulnerabilityTotals(raw);
}

// ==================== inventory packages (evidence of monitoring) ====================

export function parseInventoryAgents(raw: unknown): WazuhInventoryData {
    const root = asRecord(raw);
    const aggregation = asRecord(asRecord(root?.aggregations)?.by_agent);
    const meta = readIndexMeta(root, aggregation);
    const buckets = Array.isArray(aggregation?.buckets) ? aggregation.buckets : [];

    const agents = new Set<string>();
    for (const item of buckets) {
        const agentId = keyText(asRecord(item)?.key, 8);
        if (agentId) agents.add(agentId);
    }
    return { ...meta, agents };
}

export async function fetchWazuhInventoryAgents(
    config: WazuhConfig,
    agentId: string | null = null
): Promise<WazuhInventoryData> {
    const query = {
        size: 0,
        query: { bool: { filter: [...agentFilter(agentId)] } },
        aggs: {
            by_agent: {
                terms: { field: 'wazuh.agent.id', size: AGENT_AGG_SIZE },
            },
        },
    };

    return parseInventoryAgents(
        await indexerSearch(config, INVENTORY_PACKAGES_INDEX, query)
    );
}

// ==================== SCA ====================

/** Parses failed SCA checks. */
export function parseScaResponse(raw: unknown): WazuhFailedCheck[] {
    const root = asRecord(raw);
    const hits = asRecord(root?.hits);
    const documents = Array.isArray(hits?.hits) ? hits.hits : [];

    const checks: WazuhFailedCheck[] = [];
    for (const document of documents) {
        const row = asRecord(document);
        const source = asRecord(row?._source);
        if (!row || !source) continue;

        const agentId = cleanText(readPath(source, 'wazuh.agent.id'), 8);
        const checkId = cleanText(readPath(source, 'check.id'), 80);
        const title = cleanText(readPath(source, 'check.name'), MAX_TEXT);
        if (!agentId || !checkId) continue;

        checks.push({
            agentId,
            checkId,
            title,
            remediation: cleanText(readPath(source, 'check.remediation'), MAX_TEXT),
        });
    }
    return checks;
}

/** Failed configuration checks. Stored values are "Failed", hence case-insensitive. */
export async function fetchWazuhSca(
    config: WazuhConfig,
    agentId: string | null = null
): Promise<WazuhFailedCheck[]> {
    const query = {
        size: MAX_CHECKS,
        _source: ['wazuh.agent.id', 'check.id', 'check.name', 'check.remediation'],
        query: {
            bool: {
                filter: [
                    termInsensitive('check.result', 'Failed'),
                    ...agentFilter(agentId),
                ],
            },
        },
    };
    return parseScaResponse(await indexerSearch(config, SCA_INDEX, query));
}

// ==================== insights: noise, groups, exclusions ====================

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_EFI_VERIFY_QUERIES = 10;

/**
 * Runs the preparatory queries for known noise. A failing part simply means
 * "no such noise": the overview must never fail because of it.
 */
export async function fetchWazuhNoiseContext(
    config: WazuhConfig,
    sinceMs: number,
    untilMs: number
): Promise<WazuhNoiseContext> {
    const context = emptyWazuhNoiseContext();

    try {
        const raw = await indexerSearch(config, FINDINGS_INDEX, buildDockerdPidsQuery(untilMs));
        for (const [agentId, pids] of parseDockerdPids(raw)) {
            if (pids.length > 0) context.dockerPids.set(agentId, pids);
        }
    } catch {
        // Without known pids there is no docker_firewall noise in this answer.
    }

    try {
        const candidates = parseEfiCandidateAgents(
            await indexerSearch(
                config,
                FINDINGS_INDEX,
                buildEfiCandidatesQuery(sinceMs, untilMs)
            )
        );
        for (const agentId of candidates.slice(0, MAX_EFI_VERIFY_QUERIES)) {
            try {
                const verification = parseEfiVerification(
                    await indexerSearch(
                        config,
                        FINDINGS_INDEX,
                        buildEfiVerifyQuery(agentId, sinceMs, untilMs)
                    )
                );
                if (
                    efiHitsAreKnownNoise(
                        verification.total,
                        verification.originals,
                        verification.partial
                    )
                ) {
                    context.efiNoiseAgents.add(agentId);
                }
            } catch {
                // Unverifiable hits stay important.
            }
        }
    } catch {
        // No candidates: no efi noise.
    }

    return context;
}

/** Noise and mutes in one filter, or null when neither applies. */
export function buildWazuhExclusion(
    noise: WazuhNoiseContext,
    mutes: readonly WazuhMute[],
    agentId: string | null = null
): Record<string, unknown> | null {
    const parts = [noiseExclusionQuery(noise, agentId), muteExclusionQuery(mutes)].filter(
        (part): part is Record<string, unknown> => part !== null
    );
    if (parts.length === 0) return null;
    if (parts.length === 1) return parts[0];
    // One exclusion predicate: noise OR muted. The caller puts it in must_not.
    return { bool: { should: parts, minimum_should_match: 1 } };
}

/** The group query, bound to the findings index. */
export async function fetchWazuhFindingGroups(
    config: WazuhConfig,
    options: WazuhGroupsOptions
): Promise<WazuhGroupsResult> {
    return fetchWazuhGroups(body => indexerSearch(config, FINDINGS_INDEX, body), options);
}

// ==================== health ====================

async function indexerJson(
    config: WazuhConfig,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    path: string,
    body?: unknown
): Promise<unknown> {
    const response = await indexerRequest(config, method, path, body);
    if (response.status < 200 || response.status >= 300) {
        throw new WazuhError(codeFromStatus(response.status, response.body), response.status);
    }
    return parseJson(response.body);
}

async function tryHealthPart<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
    try {
        return await fn();
    } catch {
        return fallback;
    }
}

/**
 * Fetches every health part independently: one failing part becomes
 * 'unknown' and never breaks the others. `samples` are the stored hourly
 * disk sizes used for the growth estimate.
 */
export async function fetchWazuhHealth(
    config: WazuhConfig,
    now: number = Date.now(),
    agents: readonly WazuhAgent[] = [],
    samples: readonly import('./wazuh-health.ts').HealthSample[] = []
): Promise<WazuhHealthReport> {
    const manager = await tryHealthPart(async () => {
        const [status, healthcheck] = await Promise.all([
            managerJson(config, 'GET', '/cluster/status'),
            managerJson(config, 'GET', '/cluster/healthcheck'),
        ]);
        const a = parseClusterStatus(status);
        const b = parseClusterHealthcheck(healthcheck);
        if (a.state === 'problem' || b.state === 'problem') return { state: 'problem' as const, detail: 'unhealthy' };
        if (a.state === 'unknown' || b.state === 'unknown') return { state: 'unknown' as const, detail: 'no_answer' };
        return { state: 'ok' as const, detail: 'reachable' };
    }, { state: 'unknown' as const, detail: 'no_answer' });

    const indexer = await tryHealthPart(async () => parseIndexerHealth(await indexerJson(config, 'GET', '/_cluster/health')), {
        state: 'unknown' as const,
        detail: 'no_answer',
    });

    const allocation = await tryHealthPart(async () => parseAllocation(await indexerJson(config, 'GET', '/_cat/allocation?format=json&bytes=b')), {
        usedBytes: null,
        totalBytes: null,
        usedPercent: null,
    });

    const rules = await tryHealthPart(
        async () =>
            parseCtiConsumers(
                await indexerSearch(config, '.wazuh-cti-consumers', { size: 10, query: { match_all: {} } })
            ),
        { status: null, localOffset: null, remoteOffset: null, updatedAt: null, pendingSyncPhases: null }
    );

    let lastEventByAgent: Record<string, number> = {};
    let lastEventByAgentKnown = true;
    const active = activeAgents(agents);
    if (active.length > 0) {
        const found = await tryHealthPart(
            async () => {
                const raw = await indexerSearch(config, EVENTS_INDEX, {
                    size: 0,
                    query: {
                        bool: {
                            filter: [
                                { range: { '@timestamp': { gte: now - 7 * 24 * 60 * 60 * 1000 } } },
                            ],
                        },
                    },
                    aggs: {
                        by_agent: {
                            terms: { field: 'wazuh.agent.id', size: 5000 },
                            aggs: { latest: { max: { field: '@timestamp' } } },
                        },
                    },
                });
                return parseLastEventTimes(raw);
            },
            null as Record<string, number> | null
        );
        if (found === null) {
            lastEventByAgentKnown = false;
        } else {
            lastEventByAgent = found;
        }
    }

    return evaluateHealth({
        manager,
        indexer,
        disk: allocation,
        rules,
        samples,
        lastEventByAgent,
        lastEventByAgentKnown,
        agents,
        now,
    });
}

// ==================== log sources (integrations) ====================

const INTEGRATIONS_INDEX = 'wazuh-threatintel-integrations';

/**
 * All integrations of `space.name = standard` (size 500), searched in
 * memory. No wildcard query ever reaches the indexer.
 */
export async function fetchWazuhIntegrations(
    config: WazuhConfig,
    query: string = ''
): Promise<WazuhIntegration[]> {
    const parsed = parseIntegrations(
        await indexerSearch(config, INTEGRATIONS_INDEX, {
            size: 500,
            query: { bool: { filter: [{ term: { 'space.name': 'standard' } }] } },
        })
    );
    return filterIntegrations(parsed, query);
}

async function fetchWazuhIntegrationDoc(config: WazuhConfig, id: string): Promise<unknown | null> {
    const raw = await indexerSearch(config, INTEGRATIONS_INDEX, {
        size: 1,
        query: {
            bool: {
                filter: [{ term: { 'space.name': 'standard' } }, { term: { 'document.id': id } }],
            },
        },
    });
    const hits = asRecord(asRecord(raw)?.hits);
    const documents = Array.isArray(hits?.hits) ? hits.hits : [];
    return asRecord(asRecord(documents[0])?._source) ?? null;
}

function integrationDocTitle(stored: unknown): string {
    return cleanText(asRecord(asRecord(asRecord(stored)?.document)?.metadata)?.title, 200);
}

/**
 * Toggles one integration by uuid and verifies by re-reading. The lock and
 * the protected warning are decided against the re-read title, not the
 * client-supplied id. A 400 from the content manager becomes
 * `not_supported`.
 */
export async function setWazuhIntegrationEnabled(
    config: WazuhConfig,
    id: string,
    enabled: boolean,
    options: {
        attempts?: number;
        delayMs?: number;
        sleep?: (ms: number) => Promise<void>;
        confirmProtected?: boolean;
    } = {}
): Promise<'verified' | 'pending'> {
    const stored = await fetchWazuhIntegrationDoc(config, id);
    if (!stored) throw new WazuhError('invalid_response');
    const title = integrationDocTitle(stored);
    if (!title) throw new WazuhError('invalid_response');
    if (isLockedIntegrationTitle(title)) throw new WazuhError('locked_source');
    if (!enabled && isProtectedIntegrationTitle(title) && options.confirmProtected !== true) {
        throw new WazuhError('protected_integration');
    }
    const body = buildIntegrationUpdate(stored, enabled);
    if (!body) throw new WazuhError('invalid_response');

    const response = await indexerRequest(
        config,
        'PUT',
        `/_plugins/_content_manager/integrations/${encodeURIComponent(id)}`,
        body
    );
    if (response.status === 400) throw new WazuhError('not_supported', 400);
    if (response.status < 200 || response.status >= 300) {
        throw new WazuhError(codeFromStatus(response.status, response.body), response.status);
    }

    // Poll at most 20 s (first check immediately, then every 5 s). The PUT
    // already landed; if verification has not caught up, report 'pending'
    // instead of blocking the request for a minute.
    const attempts = Math.max(1, options.attempts ?? 5);
    const delayMs = options.delayMs ?? 5000;
    const sleep = options.sleep ?? ((ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms)));
    for (let attempt = 0; attempt < attempts; attempt++) {
        if (attempt > 0) await sleep(delayMs);
        try {
            const current = await fetchWazuhIntegrationDoc(config, id);
            if (current && asRecord(asRecord(current)?.document)?.enabled === enabled) return 'verified';
        } catch {
            // Keep polling; an unclear read is not proof of failure.
        }
    }
    return 'pending';
}

// ==================== storage ====================

export interface WazuhStorageData {
    families: ReturnType<typeof summarizeFamilies>;
    totalBytes: number;
    old: { indices: ReturnType<typeof listOldIndices>['indices']; totalBytes: number };
    findingsStreams: string[];
    disk: ReturnType<typeof parseAllocation> & { state: ReturnType<typeof diskState> };
}

/** Findings data streams from GET /_data_stream (there is no bare `wazuh-findings-v5`). */
export async function fetchWazuhFindingsStreams(config: WazuhConfig): Promise<string[]> {
    return parseDataStreams(await indexerJson(config, 'GET', '/_data_stream'));
}

export async function fetchWazuhStorage(config: WazuhConfig): Promise<WazuhStorageData> {
    const [indicesRaw, allocationRaw] = await Promise.all([
        indexerJson(config, 'GET', '/_cat/indices?format=json&bytes=b&h=index,store.size,docs.count'),
        indexerJson(config, 'GET', '/_cat/allocation?format=json&bytes=b'),
    ]);
    const rows = parseCatIndices(indicesRaw);
    const allocation = parseAllocation(allocationRaw);
    const findingsStreams = await fetchWazuhFindingsStreams(config).catch(() => [] as string[]);
    return {
        families: summarizeFamilies(rows),
        totalBytes: rows.reduce((sum, row) => sum + row.storeBytes, 0),
        old: listOldIndices(rows),
        findingsStreams,
        disk: { ...allocation, state: diskState(allocation) },
    };
}

/** Deletes one exact index name (never a wildcard). */
export async function deleteWazuhIndex(config: WazuhConfig, name: string): Promise<void> {
    if (!isOldIndex(name)) throw new WazuhError('invalid_index');
    const response = await indexerRequest(config, 'DELETE', `/${encodeURIComponent(name)}`);
    if (response.status < 200 || response.status >= 300) {
        throw new WazuhError(codeFromStatus(response.status, response.body), response.status);
    }
}

export async function countFindingsOlderThan(config: WazuhConfig, cutoffMs: number): Promise<number> {
    if (!Number.isFinite(cutoffMs) || cutoffMs <= 0) throw new WazuhError('invalid_response');
    const raw = await indexerSearch(config, FINDINGS_INDEX, {
        size: 0,
        track_total_hits: true,
        query: { range: { '@timestamp': { lt: cutoffMs, format: 'epoch_millis' } } },
    });
    return hitTotal(raw);
}

/**
 * One delete_by_query run on one findings data stream, at the given
 * absolute cutoff. Returns the async task id, or null when the answer
 * carries none (the caller treats that as `start_failed`, never as done).
 */
export async function deleteFindingsOlderThan(
    config: WazuhConfig,
    stream: string,
    cutoffMs: number
): Promise<string | null> {
    if (!isFindingsStream(stream)) throw new WazuhError('invalid_index');
    if (!Number.isFinite(cutoffMs) || cutoffMs <= 0) throw new WazuhError('invalid_response');
    const response = await indexerRequest(
        config,
        'POST',
        `/${stream}/_delete_by_query?${DELETE_BY_QUERY_PARAMS}`,
        buildDeleteByQueryBody(cutoffMs)
    );
    if (response.status < 200 || response.status >= 300) {
        throw new WazuhError(codeFromStatus(response.status, response.body), response.status);
    }
    return parseDeleteByQueryTaskId(response.body);
}

/** Status of a running delete_by_query task, for the five-minute round. */
export async function fetchDeleteByQueryTask(
    config: WazuhConfig,
    taskId: string
): Promise<DeleteByQueryTaskStatus> {
    if (!isValidDeleteByQueryTaskId(taskId)) throw new WazuhError('invalid_response');
    try {
        return parseDeleteByQueryTaskStatus(
            await indexerJson(config, 'GET', `/_tasks/${encodeURIComponent(taskId)}`)
        );
    } catch (error) {
        // 404: the task is gone (e.g. indexer restart). That is a known
        // state, unlike every other read error, which keeps waiting.
        if (error instanceof WazuhError && error.status === 404) return 'lost';
        throw error;
    }
}

/** Cancels a running delete_by_query task (turning retention off). */
export async function cancelDeleteByQueryTask(config: WazuhConfig, taskId: string): Promise<void> {
    if (!isValidDeleteByQueryTaskId(taskId)) throw new WazuhError('invalid_response');
    const response = await indexerRequest(
        config,
        'POST',
        `/_tasks/${encodeURIComponent(taskId)}/_cancel`,
        {}
    );
    if (response.status < 200 || response.status >= 300) {
        throw new WazuhError(codeFromStatus(response.status, response.body), response.status);
    }
}

// ==================== shared light calculation ====================

export interface WazuhAgentLightData {
    status: WazuhAgentStatus;
    lastSeen: number | null;
    now: number;
    indexerConfigured: boolean;
    agentId: string;
    /** Agent version; chooses the old-agent sentence. */
    agentVersion?: string;
    findings: WazuhCountsData;
    vulnerabilities: WazuhCountsData;
    inventory: WazuhInventoryData;
}

export interface WazuhAgentLightResult {
    light: WazuhLight;
    hasIndexerData: boolean;
    sentenceKey: string;
    sentenceCount: number;
    criticalFindings: number;
    highFindings: number;
    criticalVulnerabilities: number;
    highVulnerabilities: number;
}

/**
 * One calculation for overview and detail. Data is missing when an index is
 * absent, when Wazuh does not inventory the agent (no package document), or
 * when a capped/incomplete answer has no bucket for this agent.
 */
export function computeWazuhAgentLight(data: WazuhAgentLightData): WazuhAgentLightResult {
    const ownFindings = data.findings.byAgent.get(data.agentId) ?? null;
    const ownVulnerabilities = data.vulnerabilities.byAgent.get(data.agentId) ?? null;

    const missingIndex =
        !data.findings.present || !data.vulnerabilities.present || !data.inventory.present;
    const incomplete =
        data.findings.incomplete || data.vulnerabilities.incomplete || data.inventory.incomplete;
    const inventoried = data.inventory.agents.has(data.agentId);

    // A missing index, no inventory document for the agent, or no indexer at
    // all means "no data" and never green. Known findings still count: a
    // critical one must stay visible although other data is missing.
    const hasIndexerData =
        data.indexerConfigured && !missingIndex && inventoried && !incomplete;

    const criticalFindings = ownFindings?.critical ?? 0;
    const highFindings = ownFindings?.high ?? 0;
    const criticalVulnerabilities = ownVulnerabilities?.critical ?? 0;
    const highVulnerabilities = ownVulnerabilities?.high ?? 0;

    const lightInput = {
        status: data.status,
        lastSeen: data.lastSeen,
        now: data.now,
        indexerConfigured: data.indexerConfigured,
        version: data.agentVersion,
        hasIndexerData,
        criticalFindings,
        highFindings,
        criticalVulnerabilities,
        highVulnerabilities,
    };
    const sentence = wazuhAgentSentence(lightInput);

    return {
        light: wazuhLight(lightInput),
        hasIndexerData,
        sentenceKey: sentence.key,
        sentenceCount: sentence.count,
        criticalFindings,
        highFindings,
        criticalVulnerabilities,
        highVulnerabilities,
    };
}

// ==================== overview ====================

export interface WazuhOverviewAgent extends WazuhAgent {
    light: WazuhLight;
    hasIndexerData: boolean;
    sentenceKey: string;
    sentenceCount: number;
    criticalFindings: number;
    highFindings: number;
    criticalVulnerabilities: number;
    highVulnerabilities: number;
}

export interface WazuhOverview {
    generatedAt: number;
    manager: WazuhPartResult;
    indexer: WazuhPartResult & { configured: boolean };
    agents: WazuhOverviewAgent[];
    counts: {
        agents: number;
        red: number;
        yellow: number;
        green: number;
        grey: number;
        criticalFindings: number;
        highFindings: number;
        criticalVulnerabilities: number;
        highVulnerabilities: number;
    };
    topFindings: WazuhFinding[];
    vulnerablePackages: WazuhVulnerablePackage[];
    failedChecks: WazuhFailedCheck[];
    /** Rule/folder groups, noise and mutes excluded. */
    groups: WazuhFindingGroup[];
    groupsTruncated: boolean;
    /** Known noise per agent and kind. */
    noise: WazuhNoiseCount[];
    mutedCount: number;
    mutes: WazuhMute[];
    todos: WazuhTodo[];
}

export interface WazuhOverviewOptions {
    /** Groups the user marked as normal; part of the cache key. */
    mutes?: readonly WazuhMute[];
}

interface OverviewCacheEntry {
    key: string;
    at: number;
    data: WazuhOverview;
}

const OVERVIEW_MAX_AGE_MS = 60 * 1000;

let overviewCache: OverviewCacheEntry | null = null;
let overviewInflight: { key: string; promise: Promise<WazuhOverview> } | null = null;

function lightCounts(): Record<WazuhLight, number> {
    return { red: 0, yellow: 0, green: 0, grey: 0 };
}

function byWorst(a: WazuhVulnerablePackage, b: WazuhVulnerablePackage): number {
    return LEVEL_RANK[a.worst] - LEVEL_RANK[b.worst] || b.count - a.count;
}

function sumCounts(data: WazuhCountsData): { critical: number; high: number } {
    let critical = 0;
    let high = 0;
    for (const counts of data.byAgent.values()) {
        critical += counts.critical;
        high += counts.high;
    }
    return { critical, high };
}

/** Cache key addition: a mute change must produce a fresh answer. */
function mutesCacheKey(mutes: readonly WazuhMute[]): string {
    return createHash('sha256')
        .update(
            mutes
                .map(mute => `${mute.agentId}\u0000${mute.ruleId}\u0000${mute.folder ?? ''}`)
                .sort()
                .join('|'),
            'utf-8'
        )
        .digest('hex');
}

function overviewKey(config: WazuhConfig, mutes: readonly WazuhMute[]): string {
    return `${configKey(config)}|${mutesCacheKey(mutes)}`;
}

function emptyGroupsResult(): WazuhGroupsResult {
    return { groups: [], truncated: false, noise: [], mutedCount: 0 };
}

/** Loads manager + indexer and builds the cached overview. Failures stay per part. */
export async function buildWazuhOverview(
    config: WazuhConfig,
    now: number = Date.now(),
    options: WazuhOverviewOptions = {}
): Promise<WazuhOverview> {
    const mutes = options.mutes ?? [];
    let manager = await testWazuhManager(config);
    let agents: WazuhAgent[] = [];
    if (manager.ok) {
        try {
            agents = await fetchWazuhAgents(config);
        } catch (error) {
            // A failing agent list is a manager failure, not "zero devices".
            manager = { ok: false, code: toWazuhCode(error) };
            agents = [];
        }
    }
    const apiVersion = manager.ok ? manager.apiVersion : undefined;

    const indexerConfiguredNow = indexerConfigured(config);
    const notConfigured = () => Promise.reject(new WazuhError('not_configured'));

    // Prepared once, used by every query of this overview.
    const noise = indexerConfiguredNow
        ? await fetchWazuhNoiseContext(config, now - 7 * DAY_MS, now)
        : emptyWazuhNoiseContext();
    const exclusion = buildWazuhExclusion(noise, mutes);
    const groupOptions: WazuhGroupsOptions = {
        sinceMs: now - 7 * DAY_MS,
        untilMs: now,
        noise,
        mutes,
    };

    const [
        findingsCountsResult,
        vulnerabilitiesCountsResult,
        inventoryResult,
        findingsResult,
        vulnerabilitiesResult,
        scaResult,
        groupsResult,
        runningKernelsResult,
    ] = await Promise.allSettled([
        indexerConfiguredNow ? fetchWazuhFindingsCounts(config, null, exclusion) : notConfigured(),
        indexerConfiguredNow ? fetchWazuhVulnerabilityCounts(config) : notConfigured(),
        indexerConfiguredNow ? fetchWazuhInventoryAgents(config) : notConfigured(),
        indexerConfiguredNow ? fetchWazuhFindings(config, null, exclusion) : notConfigured(),
        indexerConfiguredNow ? fetchWazuhVulnerabilities(config) : notConfigured(),
        indexerConfiguredNow ? fetchWazuhSca(config) : notConfigured(),
        indexerConfiguredNow ? fetchWazuhFindingGroups(config, groupOptions) : notConfigured(),
        // Kernel detail for the to-do list only; failure is tolerated.
        indexerConfiguredNow ? fetchRunningKernels(wazuhIndexerSearch(config)) : notConfigured(),
    ]);

    const findingsCounts =
        findingsCountsResult.status === 'fulfilled'
            ? findingsCountsResult.value
            : emptyCountsData();
    const vulnerabilityCounts =
        vulnerabilitiesCountsResult.status === 'fulfilled'
            ? vulnerabilitiesCountsResult.value
            : emptyCountsData();
    const inventory =
        inventoryResult.status === 'fulfilled' ? inventoryResult.value : emptyInventoryData();
    const findings = findingsResult.status === 'fulfilled' ? findingsResult.value : null;
    const vulnerabilities =
        vulnerabilitiesResult.status === 'fulfilled' ? vulnerabilitiesResult.value : null;
    const failedChecks = scaResult.status === 'fulfilled' ? scaResult.value : [];
    const groupData = groupsResult.status === 'fulfilled' ? groupsResult.value : emptyGroupsResult();
    const packages = vulnerabilities?.packages ?? [];

    const rejected = [
        findingsCountsResult,
        vulnerabilitiesCountsResult,
        inventoryResult,
        findingsResult,
        vulnerabilitiesResult,
        scaResult,
        groupsResult,
    ].find(result => result.status === 'rejected');
    const dataQueriesOk =
        findingsCountsResult.status === 'fulfilled' &&
        vulnerabilitiesCountsResult.status === 'fulfilled' &&
        inventoryResult.status === 'fulfilled' &&
        groupsResult.status === 'fulfilled';
    const indexerOk = indexerConfiguredNow && dataQueriesOk;
    const indexerCode: WazuhErrorCode = !indexerConfiguredNow
        ? 'not_configured'
        : rejected && rejected.status === 'rejected'
          ? toWazuhCode(rejected.reason)
          : 'invalid_response';

    const lights = lightCounts();
    const overviewAgents: WazuhOverviewAgent[] = agents.map(agent => {
        const lightData = computeWazuhAgentLight({
            status: agent.status,
            lastSeen: agent.lastSeen,
            now,
            indexerConfigured: indexerConfiguredNow,
            agentId: agent.id,
            agentVersion: agent.version,
            findings: findingsCounts,
            vulnerabilities: vulnerabilityCounts,
            inventory,
        });
        lights[lightData.light] += 1;
        return { ...agent, ...lightData };
    });

    overviewAgents.sort((a, b) => {
        const order: Record<WazuhLight, number> = { red: 0, yellow: 1, grey: 2, green: 3 };
        return order[a.light] - order[b.light] || a.name.localeCompare(b.name);
    });

    const topFindings = (findings?.findings ?? [])
        .slice()
        .sort((a, b) => b.time - a.time)
        .slice(0, 50);
    const findingTotals = sumCounts(findingsCounts);
    const vulnerabilityTotals = sumCounts(vulnerabilityCounts);

    const todos = buildWazuhTodos({
        now,
        agents,
        groups: groupData.groups,
        vulnerablePackages: packages,
        failedChecks,
        managerVersion: apiVersion ?? null,
        runningKernels:
            runningKernelsResult.status === 'fulfilled' ? runningKernelsResult.value : undefined,
    });

    return {
        generatedAt: now,
        manager: apiVersion ? { ok: true, apiVersion } : manager,
        indexer: {
            configured: indexerConfiguredNow,
            ...(indexerOk ? { ok: true } : { ok: false, code: indexerCode }),
        },
        agents: overviewAgents,
        counts: {
            agents: overviewAgents.length,
            ...lights,
            criticalFindings: findingTotals.critical,
            highFindings: findingTotals.high,
            criticalVulnerabilities: vulnerabilityTotals.critical,
            highVulnerabilities: vulnerabilityTotals.high,
        },
        topFindings,
        vulnerablePackages: packages.slice().sort(byWorst).slice(0, 50),
        failedChecks: failedChecks.slice(0, 200),
        groups: groupData.groups,
        groupsTruncated: groupData.truncated,
        noise: groupData.noise,
        mutedCount: groupData.mutedCount,
        mutes: mutes.map(mute => ({ ...mute })),
        todos,
    };
}

/**
 * The overview, cached for 60 s in memory. Concurrent requests share one
 * fetch; a config or mute change starts a new entry.
 */
export async function loadWazuhOverview(
    config: WazuhConfig,
    now: number = Date.now(),
    options: WazuhOverviewOptions = {}
): Promise<WazuhOverview> {
    const mutes = options.mutes ?? [];
    const key = overviewKey(config, mutes);
    if (overviewCache && overviewCache.key === key && now - overviewCache.at < OVERVIEW_MAX_AGE_MS) {
        return overviewCache.data;
    }
    if (overviewInflight && overviewInflight.key === key) return overviewInflight.promise;

    const promise = buildWazuhOverview(config, now, { mutes })
        .then(data => {
            overviewCache = { key, at: now, data };
            return data;
        })
        .finally(() => {
            if (overviewInflight && overviewInflight.key === key) overviewInflight = null;
        });

    overviewInflight = { key, promise };
    return promise;
}

/**
 * Never blocks a caller: returns the cached overview when it is fresh enough,
 * otherwise starts a refresh in the background. Used by the device list, which
 * must stay fast when Wazuh is slow.
 */
export function peekWazuhOverview(
    config: WazuhConfig,
    now: number = Date.now(),
    options: WazuhOverviewOptions = {}
): WazuhOverview | null {
    const mutes = options.mutes ?? [];
    const key = overviewKey(config, mutes);
    if (overviewCache && overviewCache.key === key && now - overviewCache.at < OVERVIEW_MAX_AGE_MS) {
        return overviewCache.data;
    }
    if (!overviewInflight || overviewInflight.key !== key) {
        void loadWazuhOverview(config, now, { mutes }).catch(() => undefined);
    }
    return overviewCache?.key === key ? overviewCache.data : null;
}

/** Only for tests: forget the cached token and overview. */
export function resetWazuhCaches(): void {
    cachedToken = null;
    overviewCache = null;
    overviewInflight = null;
    vulnerabilityRecordsCache = null;
    vulnerabilityRecordsInflight = null;
}

export interface WazuhAgentDetail {
    agent: WazuhAgent;
    light: WazuhLight;
    hasIndexerData: boolean;
    findings: WazuhFinding[];
    vulnerabilities: WazuhVulnerablePackage[];
    failedChecks: WazuhFailedCheck[];
    findingsCode: WazuhErrorCode | null;
    vulnerabilitiesCode: WazuhErrorCode | null;
    scaCode: WazuhErrorCode | null;
    /** Rule/folder groups of this agent, noise and mutes excluded. */
    groups: WazuhFindingGroup[];
    /** Known noise of this agent per kind. */
    noise: WazuhNoiseCount[];
}

/** One agent plus its findings, vulnerable packages and failed checks. */
export async function loadWazuhAgentDetail(
    config: WazuhConfig,
    agentId: string,
    now: number = Date.now(),
    options: WazuhOverviewOptions = {}
): Promise<WazuhAgentDetail | null> {
    if (!/^\d{1,8}$/.test(agentId)) return null;

    const mutes = options.mutes ?? [];
    const agents = await fetchWazuhAgents(config);
    const agent = agents.find(entry => entry.id === agentId);
    if (!agent) return null;

    const indexerConfiguredNow = indexerConfigured(config);
    const notConfigured = () => Promise.reject(new WazuhError('not_configured'));

    const noise = indexerConfiguredNow
        ? await fetchWazuhNoiseContext(config, now - 7 * DAY_MS, now)
        : emptyWazuhNoiseContext();
    const exclusion = buildWazuhExclusion(noise, mutes, agentId);

    const [
        findingsCountsResult,
        vulnerabilitiesCountsResult,
        inventoryResult,
        findingsResult,
        vulnerabilitiesResult,
        scaResult,
        groupsResult,
    ] = await Promise.allSettled([
        indexerConfiguredNow
            ? fetchWazuhFindingsCounts(config, agentId, exclusion)
            : notConfigured(),
        indexerConfiguredNow
            ? fetchWazuhVulnerabilityCounts(config, agentId)
            : notConfigured(),
        indexerConfiguredNow ? fetchWazuhInventoryAgents(config, agentId) : notConfigured(),
        indexerConfiguredNow ? fetchWazuhFindings(config, agentId, exclusion) : notConfigured(),
        indexerConfiguredNow ? fetchWazuhVulnerabilities(config, agentId) : notConfigured(),
        indexerConfiguredNow ? fetchWazuhSca(config, agentId) : notConfigured(),
        indexerConfiguredNow
            ? fetchWazuhFindingGroups(config, {
                  sinceMs: now - 7 * DAY_MS,
                  untilMs: now,
                  noise,
                  mutes,
                  agentId,
              })
            : notConfigured(),
    ]);

    const findingsCounts =
        findingsCountsResult.status === 'fulfilled'
            ? findingsCountsResult.value
            : emptyCountsData();
    const vulnerabilityCounts =
        vulnerabilitiesCountsResult.status === 'fulfilled'
            ? vulnerabilitiesCountsResult.value
            : emptyCountsData();
    const inventory =
        inventoryResult.status === 'fulfilled' ? inventoryResult.value : emptyInventoryData();
    const findings = findingsResult.status === 'fulfilled' ? findingsResult.value.findings : [];
    const vulnerabilities =
        vulnerabilitiesResult.status === 'fulfilled'
            ? vulnerabilitiesResult.value.packages
            : [];
    const failedChecks = scaResult.status === 'fulfilled' ? scaResult.value : [];
    const groupData = groupsResult.status === 'fulfilled' ? groupsResult.value : emptyGroupsResult();

    // Same calculation and the same count source as the overview.
    const lightData = computeWazuhAgentLight({
        status: agent.status,
        lastSeen: agent.lastSeen,
        now,
        indexerConfigured: indexerConfiguredNow,
        agentId: agent.id,
        agentVersion: agent.version,
        findings: findingsCounts,
        vulnerabilities: vulnerabilityCounts,
        inventory,
    });

    return {
        agent,
        light: lightData.light,
        hasIndexerData: lightData.hasIndexerData,
        findings,
        vulnerabilities,
        failedChecks,
        findingsCode:
            findingsResult.status === 'rejected'
                ? toWazuhCode(findingsResult.reason)
                : findingsCountsResult.status === 'rejected'
                  ? toWazuhCode(findingsCountsResult.reason)
                  : null,
        vulnerabilitiesCode:
            vulnerabilitiesResult.status === 'rejected'
                ? toWazuhCode(vulnerabilitiesResult.reason)
                : vulnerabilitiesCountsResult.status === 'rejected'
                  ? toWazuhCode(vulnerabilitiesCountsResult.reason)
                  : null,
        scaCode: scaResult.status === 'rejected' ? toWazuhCode(scaResult.reason) : null,
        groups: groupData.groups,
        noise: groupData.noise.filter(entry => entry.agentId === agentId),
    };
}

/** Exposed for the device list: only active agents get a light there. */
export function agentLightByAddress(
    overview: WazuhOverview
): Map<string, { light: WazuhLight; name: string }> {
    const result = new Map<string, { light: WazuhLight; name: string }>();
    for (const agent of overview.agents) {
        if (agent.status !== 'active' || !agent.ip) continue;
        if (!result.has(agent.ip)) result.set(agent.ip, { light: agent.light, name: agent.name });
    }
    return result;
}
