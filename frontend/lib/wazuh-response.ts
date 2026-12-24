// Wazuh 5 active responses: block an attacker address on one agent or lock
// one user account, for a fixed time. The agent reverts by itself after the
// timeout; there is no recall.
//
// The core is dependency-injected: every Wazuh call and every lookup is passed
// in, so `node --test` can load this module through type stripping (only
// `import type` of local modules). The state file lives on the data volume,
// is written 0600 through a temp file and every operation runs under one
// global promise lock.
//
// Safety rules of this module:
//  - the finding is re-read server-side by id on the validated index; the
//    agent, the address and the user name never come from the browser;
//  - an entry is persisted as 'pending' BEFORE the document is written, and
//    an unclear write result is resolved by reading the document id back;
//  - 'sent' only means "handed over to Wazuh", never "executed";
//  - at most one running response per agent + action + value, at most 10
//    responses per hour;
//  - addresses that could cut the dashboard, the firewall or another agent
//    off are refused, private addresses need an explicit confirmation.

import fs from 'fs/promises';
import { existsSync } from 'fs';
import { randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import { lookup } from 'node:dns/promises';
import path from 'path';

import type { WazuhAgent } from './wazuh-types.ts';
import type { DeviceUser, DeviceUsersResult } from './wazuh-inventory.ts';
import type { ProtectionInputs } from './response-actions.ts';
import {
    isOwnPublicAddress,
    isPrivateAddress,
    isProtectedAddress,
    normalizeAddress,
} from './response-actions.ts';

export const WAZUH_FINDING_INDEX_PATTERN =
    /^(?:\.ds-)?wazuh-(?:events|findings)-v5-[a-z0-9][a-z0-9._-]*$/;

export const WAZUH_RESPONSE_MINUTES: readonly number[] = [60, 480, 1440];
export const WAZUH_RESPONSE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
export const WAZUH_RESPONSE_MAX_PER_HOUR = 10;
export const WAZUH_RESPONSE_HOUR_MS = 60 * 60 * 1000;

const DOCKER_DATA_FILE = '/app/data_mount/wazuh-responses.json';

export type WazuhResponseAction = 'blockIp' | 'lockAccount';

export type WazuhResponseState = 'pending' | 'sent' | 'error' | 'unknown';

export interface WazuhResponseEntry {
    /** Our document id (uuid), also the id of the active-response document. */
    id: string;
    /** `unifieddns-<8 hex>` name the document carries. */
    name: string;
    action: WazuhResponseAction;
    findingIndex: string;
    findingId: string;
    agentId: string;
    /** Address for blockIp, user name for lockAccount. */
    value: string;
    minutes: number;
    state: WazuhResponseState;
    createdAt: number;
    expiresAt: number;
    createdBy: string;
    /** Short error code when state is 'error'. */
    error: string | null;
}

export interface WazuhResponseFile {
    version: 1;
    responses: WazuhResponseEntry[];
}

export interface WazuhResponseDeps {
    filePath: string | (() => string);
    /** Indexer search bound to one config: (index, body) => raw answer. */
    indexerSearch: (index: string, body: Record<string, unknown>) => Promise<unknown>;
    /** Writes the document; returns the HTTP status. Throws on network/TLS failure. */
    writeActiveResponse: (docId: string, document: Record<string, unknown>) => Promise<number>;
    /**
     * Searches a written document by id in the data stream; null when no hit
     * exists yet. Throws on network/TLS failure.
     */
    readActiveResponse: (docId: string) => Promise<unknown | null>;
    /** Waits ms before the next confirmation lookup (search visibility lag). */
    sleep?: (ms: number) => Promise<void>;
    fetchAgents: () => Promise<WazuhAgent[]>;
    getProtection: () => Promise<ProtectionInputs> | ProtectionInputs;
    /** Resolved addresses of the Wazuh manager/indexer (and agent address). */
    getInfrastructureAddresses: () => Promise<string[]>;
    /**
     * Permanent OPNsense ARP addresses. undefined = OPNsense not configured;
     * a throw means configured but unreachable and fails closed.
     */
    getArpAddresses: () => Promise<string[] | undefined>;
    /** Own public addresses (ARP permanent + detected public IP). */
    getOwnPublicAddresses: () => Promise<string[]>;
    /** Plain-IP upstream DNS addresses. */
    getUpstreamAddresses: () => Promise<string[]>;
    /**
     * Every address of every Wazuh agent (wazuh-states-inventory-networks).
     * A throw fails closed.
     */
    fetchAgentNetworkAddresses: () => Promise<string[]>;
    /** Addresses of real users from the audit log (automation only). */
    getAdminAddresses: () => Promise<string[]>;
    /** Inventory users of one agent; present=false means unknown. */
    fetchUsers: (agentId: string) => Promise<DeviceUsersResult>;
    now?: () => number;
    createId?: () => string;
    log?: (message: string) => void;
}

export interface CreateWazuhResponseInput {
    action: unknown;
    findingIndex: unknown;
    findingId: unknown;
    minutes: unknown;
    /** Required for private addresses (manual use only). */
    confirmPrivate?: unknown;
    createdBy: string;
    requesterIp: string;
}

export type WazuhResponseErrorCode =
    | 'invalid_action'
    | 'invalid_index'
    | 'invalid_id'
    | 'invalid_duration'
    | 'finding_not_found'
    | 'finding_too_old'
    | 'agent_not_found'
    | 'agent_inactive'
    | 'agent_version'
    | 'invalid_address'
    | 'protected_address'
    | 'private_requires_confirm'
    | 'invalid_user'
    | 'unknown_user'
    | 'system_account'
    | 'last_admin'
    | 'inventory_unknown'
    | 'duplicate'
    | 'rate_limited'
    | 'protection_unavailable'
    | 'backend_failed';

export type CreateWazuhResponseResult =
    | { response: WazuhResponseEntry }
    | { error: WazuhResponseErrorCode };

export interface WazuhResponseStore {
    list(): Promise<WazuhResponseEntry[]>;
    create(input: CreateWazuhResponseInput): Promise<CreateWazuhResponseResult>;
    /**
     * Settles 'pending'/'unknown' entries older than 15 minutes: found in
     * the indexer -> 'sent', not found -> 'error'. Called by the Wazuh
     * five-minute job.
     */
    settleStale(now?: number): Promise<void>;
}

export function isValidWazuhFindingIndex(value: unknown): value is string {
    return typeof value === 'string' && WAZUH_FINDING_INDEX_PATTERN.test(value);
}

export const WAZUH_USER_NAME_PATTERN = /^[A-Za-z0-9_][A-Za-z0-9._$-]{0,63}$/;

export function isValidWazuhUserName(value: unknown): value is string {
    return typeof value === 'string' && WAZUH_USER_NAME_PATTERN.test(value);
}

/**
 * The exact active-response document. No other keys: the manager validates
 * strictly and the mapping is strict.
 */
export function buildActiveResponseDocument(params: {
    nowIso: string;
    findingIndex: string;
    findingId: string;
    agentId: string;
    name: string;
    executable: 'block-ip' | 'disable-account';
    statefulTimeoutSeconds: number;
}): Record<string, unknown> {
    return {
        '@timestamp': params.nowIso,
        event: { index: params.findingIndex, doc_id: params.findingId },
        wazuh: {
            agent: { id: params.agentId },
            active_response: {
                name: params.name,
                executable: params.executable,
                extra_arguments: null,
                type: 'stateful',
                stateful_timeout: params.statefulTimeoutSeconds,
                location: 'local',
            },
        },
    };
}

export function responseNameFor(docId: string): string {
    return `unifieddns-${docId.replace(/[^0-9a-f]/gi, '').slice(0, 8).toLowerCase()}`;
}

export function getWazuhResponseFilePath(): string {
    if (typeof window !== 'undefined') {
        throw new Error('Wazuh responses can only be accessed server-side');
    }
    if (existsSync('/app/data_mount')) return DOCKER_DATA_FILE;
    return path.resolve(process.cwd(), '..', 'data', 'wazuh-responses.json');
}

// ==================== reserved address classes ====================

function isUnspecified(address: string): boolean {
    return address === '::' || address === '0.0.0.0';
}

function isMulticast(address: string): boolean {
    if (isIP(address) === 6) return address.toLowerCase().startsWith('ff');
    const first = Number(address.split('.')[0]);
    return first >= 224 && first <= 239;
}

function isLinkLocal(address: string): boolean {
    if (isIP(address) === 4) return address.startsWith('169.254.');
    const first = address.split(':')[0].toLowerCase();
    return /^fe[89ab]/.test(first);
}

function isLoopback(address: string): boolean {
    if (isIP(address) === 6) return address === '::1' || address === '::';
    return address.startsWith('127.');
}

/** Unspecified, loopback, link-local and multicast: never blockable. */
export function isReservedClassAddress(value: unknown): boolean {
    const address = normalizeAddress(value);
    if (!address) return false;
    return (
        isUnspecified(address) ||
        isLoopback(address) ||
        isLinkLocal(address) ||
        isMulticast(address)
    );
}

// ==================== finding re-read ====================

export interface ReReadFinding {
    index: string;
    id: string;
    timeMs: number;
    agentId: string;
    sourceIp: string | null;
    userName: string | null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function readPath(source: Record<string, unknown>, dotted: string): unknown {
    let current: unknown = source;
    for (const part of dotted.split('.')) {
        const record = asRecord(current);
        if (!record) return undefined;
        current = record[part];
    }
    return current;
}

function textOf(value: unknown, max: number): string {
    return typeof value === 'string' ? value.slice(0, max).replace(/[\u0000-\u001F\u007F]/g, ' ') : '';
}

/** Parses one ids-query answer; null when it does not hold exactly this hit. */
export function parseFindingHit(
    raw: unknown,
    expectedIndex: string,
    expectedId: string
): ReReadFinding | null {
    const root = asRecord(raw);
    const hits = asRecord(root?.hits);
    const documents = Array.isArray(hits?.hits) ? hits.hits : [];
    if (documents.length !== 1) return null;
    const row = asRecord(documents[0]);
    const source = asRecord(row?._source);
    if (!row || !source) return null;
    if (row._id !== expectedId || row._index !== expectedIndex) return null;
    const timeMs = Date.parse(String(source['@timestamp'] ?? ''));
    if (!Number.isFinite(timeMs) || timeMs <= 0) return null;
    const sourceIp = normalizeAddress(textOf(readPath(source, 'source.ip'), 64));
    const userName = textOf(readPath(source, 'user.name'), 120).trim();
    return {
        index: expectedIndex,
        id: expectedId,
        timeMs,
        agentId: textOf(readPath(source, 'wazuh.agent.id'), 8).trim(),
        sourceIp,
        userName: userName || null,
    };
}

export function buildFindingIdsQuery(findingId: string): Record<string, unknown> {
    // `ids` lives inside `query`; a top-level `ids` key is rejected (HTTP 400).
    return {
        size: 1,
        query: { ids: { values: [findingId] } },
        _source: ['@timestamp', 'wazuh.agent.id', 'source.ip', 'user.name'],
    };
}

export interface AgentFinding {
    index: string;
    id: string;
    timeMs: number;
    agentId: string;
    sourceIp: string | null;
    userName: string | null;
}

/** One agent's findings in [sinceMs, untilMs], newest first. */
export function buildAgentFindingsQuery(
    agentId: string,
    sinceMs: number,
    untilMs: number,
    ruleId: string | null
): Record<string, unknown> {
    return {
        size: 50,
        _source: ['@timestamp', 'wazuh.agent.id', 'wazuh.rule.id', 'source.ip', 'user.name'],
        sort: [{ '@timestamp': { order: 'desc', unmapped_type: 'date' } }],
        query: {
            bool: {
                filter: [
                    { range: { '@timestamp': { gte: sinceMs, lte: untilMs } } },
                    { term: { 'wazuh.agent.id': agentId } },
                    ...(ruleId ? [{ term: { 'wazuh.rule.id': ruleId } }] : []),
                ],
            },
        },
    };
}

export function parseAgentFindingsResponse(raw: unknown): AgentFinding[] {
    const root = asRecord(raw);
    const documents = Array.isArray(asRecord(root?.hits)?.hits)
        ? (asRecord(root?.hits)?.hits as unknown[])
        : [];
    const findings: AgentFinding[] = [];
    for (const document of documents) {
        const row = asRecord(document);
        const source = asRecord(row?._source);
        if (!row || !source) continue;
        const id = textOf(row._id, 120).trim();
        const index = textOf(row._index, 120).trim();
        const timeMs = Date.parse(String(source['@timestamp'] ?? ''));
        if (!id || !index || !Number.isFinite(timeMs) || timeMs <= 0) continue;
        findings.push({
            index,
            id,
            timeMs,
            agentId: textOf(readPath(source, 'wazuh.agent.id'), 8).trim(),
            sourceIp: normalizeAddress(textOf(readPath(source, 'source.ip'), 64)),
            userName: textOf(readPath(source, 'user.name'), 120).trim() || null,
        });
    }
    findings.sort((a, b) => b.timeMs - a.timeMs);
    return findings;
}

/** The newest finding of one agent (optionally one rule) with a source.ip. */
export async function findNewestAgentFinding(params: {
    indexerSearch: (index: string, body: Record<string, unknown>) => Promise<unknown>;
    agentId: string;
    ruleId: string | null;
    sinceMs: number;
    untilMs: number;
}): Promise<AgentFinding | null> {
    const query = buildAgentFindingsQuery(
        params.agentId,
        params.sinceMs,
        params.untilMs,
        params.ruleId
    );
    // Only the findings stream: events carry no finding-group context.
    const found = parseAgentFindingsResponse(
        await params.indexerSearch('wazuh-findings-v5*', query)
    );
    found.sort((a, b) => b.timeMs - a.timeMs);
    return found.find(finding => finding.sourceIp !== null) ?? null;
}

// ==================== state file ====================

export class WazuhResponseFileError extends Error {
    constructor() {
        super('Unsupported Wazuh response file');
        this.name = 'WazuhResponseFileError';
    }
}

export function isWazuhResponseFileError(error: unknown): boolean {
    return (
        error instanceof WazuhResponseFileError ||
        (error instanceof Error && error.name === 'WazuhResponseFileError')
    );
}

export function createEmptyWazuhResponseFile(): WazuhResponseFile {
    return { version: 1, responses: [] };
}

function parseEntry(value: unknown): WazuhResponseEntry | null {
    const data = asRecord(value);
    if (!data) return null;
    if (typeof data.id !== 'string' || !data.id) return null;
    if (data.action !== 'blockIp' && data.action !== 'lockAccount') return null;
    if (typeof data.name !== 'string' || !data.name) return null;
    if (typeof data.findingIndex !== 'string' || !data.findingIndex) return null;
    if (typeof data.findingId !== 'string' || !data.findingId) return null;
    if (typeof data.agentId !== 'string' || !data.agentId) return null;
    if (typeof data.value !== 'string' || !data.value) return null;
    if (data.minutes !== 60 && data.minutes !== 480 && data.minutes !== 1440) return null;
    if (
        data.state !== 'pending' &&
        data.state !== 'sent' &&
        data.state !== 'error' &&
        data.state !== 'unknown'
    ) {
        return null;
    }
    if (typeof data.createdAt !== 'number' || !Number.isFinite(data.createdAt)) return null;
    if (typeof data.expiresAt !== 'number' || !Number.isFinite(data.expiresAt)) return null;
    if (typeof data.createdBy !== 'string') return null;
    if (data.error !== null && typeof data.error !== 'string') return null;
    return {
        id: data.id,
        name: data.name,
        action: data.action,
        findingIndex: data.findingIndex,
        findingId: data.findingId,
        agentId: data.agentId,
        value: data.value,
        minutes: data.minutes,
        state: data.state,
        createdAt: data.createdAt,
        expiresAt: data.expiresAt,
        createdBy: data.createdBy,
        error: data.error,
    };
}

export const WAZUH_RESPONSE_PRUNE_AFTER_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Validates a stored response file. Any invalid entry or duplicate id
 * throws: silently dropping an entry could hide a live block. When `now`
 * is given, only entries that ended more than 30 days ago are pruned.
 */
export function restoreWazuhResponseFile(raw: unknown, now?: number): WazuhResponseFile {
    const data = asRecord(raw);
    if (!data || data.version !== 1 || !Array.isArray(data.responses)) {
        throw new WazuhResponseFileError();
    }
    const responses: WazuhResponseEntry[] = [];
    const seen = new Set<string>();
    for (const item of data.responses) {
        const entry = parseEntry(item);
        if (!entry || seen.has(entry.id)) throw new WazuhResponseFileError();
        seen.add(entry.id);
        if (now !== undefined && entry.expiresAt < now - WAZUH_RESPONSE_PRUNE_AFTER_MS) continue;
        responses.push(entry);
    }
    return { version: 1, responses };
}

type LockMap = Map<string, Promise<void>>;

function getLocks(): LockMap {
    const scoped = globalThis as typeof globalThis & {
        __wazuhResponseLocks?: LockMap;
    };
    if (!scoped.__wazuhResponseLocks) scoped.__wazuhResponseLocks = new Map();
    return scoped.__wazuhResponseLocks;
}

async function withLock<T>(key: string, task: () => Promise<T>): Promise<T> {
    const locks = getLocks();
    const previous = locks.get(key) ?? Promise.resolve();
    const run = previous.then(task, task);
    const settled = run.then(
        () => undefined,
        () => undefined
    );
    locks.set(key, settled);
    try {
        return await run;
    } finally {
        if (locks.get(key) === settled) locks.delete(key);
    }
}

async function loadResponses(filePath: string, now: number = Date.now()): Promise<WazuhResponseFile> {
    let raw: string;
    try {
        raw = await fs.readFile(filePath, 'utf-8');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            return createEmptyWazuhResponseFile();
        }
        throw error;
    }
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        console.error('[Wazuh Responses] Response file is not valid JSON');
        throw new WazuhResponseFileError();
    }
    return restoreWazuhResponseFile(parsed, now);
}

async function saveResponses(filePath: string, file: WazuhResponseFile): Promise<void> {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const tempPath = `${filePath}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
    await fs.writeFile(tempPath, JSON.stringify(file), { encoding: 'utf-8', mode: 0o600 });
    await fs.chmod(tempPath, 0o600).catch(() => undefined);
    await fs.rename(tempPath, filePath);
    await fs.chmod(filePath, 0o600).catch(() => undefined);
}

function isRunning(entry: WazuhResponseEntry, now: number): boolean {
    // 'unknown' counts as running: the document may be live, so a duplicate
    // must be refused until the five-minute job settles it.
    return (
        (entry.state === 'pending' || entry.state === 'sent' || entry.state === 'unknown') &&
        entry.expiresAt > now
    );
}

export function isWazuhResponseRunning(entry: WazuhResponseEntry, now: number): boolean {
    return isRunning(entry, now);
}

function uidOf(user: DeviceUser): number | null {
    if (!/^\d+$/.test(user.id)) return null;
    return Number(user.id);
}

function isSystemUser(user: DeviceUser): boolean {
    if (user.name === 'root') return true;
    const uid = uidOf(user);
    if (uid !== null && uid < 1000) return true;
    return !user.canLogin;
}

export function createWazuhResponses(deps: WazuhResponseDeps): WazuhResponseStore {
    const clock = deps.now ?? (() => Date.now());
    const createId = deps.createId ?? (() => randomUUID());
    const log = deps.log ?? ((message: string) => console.warn(message));
    const resolvePath = (): string =>
        typeof deps.filePath === 'function' ? deps.filePath() : deps.filePath;

    async function safeProtection(): Promise<ProtectionInputs | null> {
        try {
            const value = await deps.getProtection();
            return {
                ignoredIps: value.ignoredIps.filter(v => typeof v === 'string' && !!v),
                opnsenseHostIps: value.opnsenseHostIps.filter(v => typeof v === 'string' && !!v),
                networkIps: value.networkIps.filter(v => typeof v === 'string' && !!v),
            };
        } catch {
            log('[Wazuh Responses] Protection data unavailable');
            return null;
        }
    }

    async function safeInfrastructure(): Promise<string[] | null> {
        try {
            const values = await deps.getInfrastructureAddresses();
            return Array.isArray(values)
                ? values.filter((v): v is string => typeof v === 'string' && !!v)
                : null;
        } catch {
            log('[Wazuh Responses] Infrastructure addresses unavailable');
            return null;
        }
    }

    async function safeAddressList(
        fetch: () => Promise<string[]>,
        label: string
    ): Promise<string[] | null> {
        try {
            const values = await fetch();
            return Array.isArray(values)
                ? values.filter((v): v is string => typeof v === 'string' && !!v)
                : null;
        } catch {
            log(`[Wazuh Responses] ${label} unavailable`);
            return null;
        }
    }

    /** undefined = OPNsense not configured; null = configured but failed. */
    async function safeArpAddresses(): Promise<string[] | undefined | null> {
        try {
            const values = await deps.getArpAddresses();
            if (values === undefined) return undefined;
            return Array.isArray(values)
                ? values.filter((v): v is string => typeof v === 'string' && !!v)
                : null;
        } catch {
            log('[Wazuh Responses] ARP addresses unavailable');
            return null;
        }
    }

    /** Administrator addresses protect only automatic (automation:) actions. */
    async function safeAdminAddresses(): Promise<string[] | null> {
        return safeAddressList(() => deps.getAdminAddresses(), 'Admin addresses');
    }

    async function checkBlockIp(
        finding: ReReadFinding,
        input: CreateWazuhResponseInput,
        agents: WazuhAgent[]
    ): Promise<{ ok: true; value: string } | { error: WazuhResponseErrorCode }> {
        const rawAddress = finding.sourceIp;
        if (!rawAddress) return { error: 'invalid_address' };
        const address = normalizeAddress(rawAddress);
        if (!address) return { error: 'invalid_address' };
        if (isReservedClassAddress(address)) return { error: 'protected_address' };

        const protection = await safeProtection();
        if (!protection) return { error: 'protection_unavailable' };
        if (
            isProtectedAddress({
                address,
                ignoredIps: protection.ignoredIps,
                requesterIp: typeof input.requesterIp === 'string' ? input.requesterIp : '',
                opnsenseHostIps: protection.opnsenseHostIps,
                networkIps: protection.networkIps,
            })
        ) {
            return { error: 'protected_address' };
        }

        const infrastructure = await safeInfrastructure();
        if (infrastructure === null) return { error: 'protection_unavailable' };
        if (infrastructure.some(candidate => normalizeAddress(candidate) === address)) {
            return { error: 'protected_address' };
        }

        // Any address of any agent of the same Wazuh.
        for (const other of agents) {
            if (normalizeAddress(other.ip) === address) return { error: 'protected_address' };
        }

        const arp = await safeArpAddresses();
        if (arp === null) return { error: 'protection_unavailable' };
        if (arp?.some(candidate => normalizeAddress(candidate) === address)) {
            return { error: 'protected_address' };
        }

        const ownPublic = await safeAddressList(
            () => deps.getOwnPublicAddresses(),
            'Own public addresses'
        );
        if (ownPublic === null) return { error: 'protection_unavailable' };
        if (isOwnPublicAddress(address, ownPublic)) return { error: 'protected_address' };

        const upstream = await safeAddressList(
            () => deps.getUpstreamAddresses(),
            'Upstream DNS addresses'
        );
        if (upstream === null) return { error: 'protection_unavailable' };
        if (upstream.some(candidate => normalizeAddress(candidate) === address)) {
            return { error: 'protected_address' };
        }

        // Every address of every agent, not just the reported one.
        const agentNetworks = await safeAddressList(
            () => deps.fetchAgentNetworkAddresses(),
            'Agent network addresses'
        );
        if (agentNetworks === null) return { error: 'protection_unavailable' };
        if (agentNetworks.some(candidate => normalizeAddress(candidate) === address)) {
            return { error: 'protected_address' };
        }

        if (typeof input.createdBy === 'string' && input.createdBy.startsWith('automation:')) {
            const admins = await safeAdminAddresses();
            if (admins === null) return { error: 'protection_unavailable' };
            if (admins.some(candidate => normalizeAddress(candidate) === address)) {
                return { error: 'protected_address' };
            }
        }

        if (isPrivateAddress(address) && input.confirmPrivate !== true) {
            return { error: 'private_requires_confirm' };
        }
        return { ok: true, value: address };
    }

    async function checkLockAccount(
        finding: ReReadFinding
    ): Promise<{ ok: true; value: string } | { error: WazuhResponseErrorCode }> {
        const name = finding.userName;
        if (!name || !isValidWazuhUserName(name)) return { error: 'invalid_user' };

        let users: DeviceUsersResult;
        try {
            users = await deps.fetchUsers(finding.agentId);
        } catch {
            log('[Wazuh Responses] User inventory unavailable');
            return { error: 'inventory_unknown' };
        }
        if (!users.present) return { error: 'inventory_unknown' };

        const target = users.users.find(user => user.name === name);
        if (!target) return { error: 'unknown_user' };
        if (isSystemUser(target)) return { error: 'system_account' };

        if (target.isAdmin) {
            const otherAdmins = users.users.filter(
                user =>
                    user.name !== name &&
                    user.isAdmin &&
                    user.canLogin &&
                    !isSystemUser(user)
            );
            if (otherAdmins.length === 0) return { error: 'last_admin' };
        }
        return { ok: true, value: name };
    }

    async function create(input: CreateWazuhResponseInput): Promise<CreateWazuhResponseResult> {
        const filePath = resolvePath();
        return withLock(filePath, async () => {
            const now = clock();
            const file = await loadResponses(filePath, now);

            if (input.action !== 'blockIp' && input.action !== 'lockAccount') {
                return { error: 'invalid_action' };
            }
            if (!isValidWazuhFindingIndex(input.findingIndex)) {
                return { error: 'invalid_index' };
            }
            if (typeof input.findingId !== 'string' || !input.findingId || input.findingId.length > 120) {
                return { error: 'invalid_id' };
            }
            if (
                typeof input.minutes !== 'number' ||
                !(WAZUH_RESPONSE_MINUTES as readonly number[]).includes(input.minutes)
            ) {
                return { error: 'invalid_duration' };
            }

            // Re-read the finding server-side; nothing from the browser is
            // trusted for agent, address or user.
            let rawHit: unknown;
            try {
                rawHit = await deps.indexerSearch(
                    input.findingIndex,
                    buildFindingIdsQuery(input.findingId)
                );
            } catch {
                log('[Wazuh Responses] Finding lookup failed');
                return { error: 'backend_failed' };
            }
            const finding = parseFindingHit(rawHit, input.findingIndex, input.findingId);
            if (!finding) return { error: 'finding_not_found' };
            if (!finding.agentId) return { error: 'finding_not_found' };
            // Up to 5 minutes in the future is clock skew, not staleness.
            if (
                now - finding.timeMs > WAZUH_RESPONSE_MAX_AGE_MS ||
                finding.timeMs > now + 5 * 60_000
            ) {
                return { error: 'finding_too_old' };
            }

            let agents: WazuhAgent[];
            try {
                agents = await deps.fetchAgents();
            } catch {
                log('[Wazuh Responses] Agent list failed');
                return { error: 'backend_failed' };
            }
            const agent = agents.find(candidate => candidate.id === finding.agentId);
            if (!agent) return { error: 'agent_not_found' };
            if (agent.status !== 'active') return { error: 'agent_inactive' };
            if (!/^v?5\./.test(agent.version.trim())) return { error: 'agent_version' };

            const check =
                input.action === 'blockIp'
                    ? await checkBlockIp(finding, input, agents)
                    : await checkLockAccount(finding);
            if ('error' in check) return check;

            if (
                file.responses.some(entry =>
                    isRunning(entry, now) &&
                    entry.agentId === finding.agentId &&
                    entry.action === input.action &&
                    entry.value === check.value
                )
            ) {
                return { error: 'duplicate' };
            }
            const recent = file.responses.filter(
                entry =>
                    entry.state !== 'error' &&
                    now - entry.createdAt < WAZUH_RESPONSE_HOUR_MS
            );
            if (recent.length >= WAZUH_RESPONSE_MAX_PER_HOUR) {
                return { error: 'rate_limited' };
            }

            const id = createId();
            const entry: WazuhResponseEntry = {
                id,
                name: responseNameFor(id),
                action: input.action,
                findingIndex: input.findingIndex,
                findingId: input.findingId,
                agentId: finding.agentId,
                value: check.value,
                minutes: input.minutes,
                state: 'pending',
                createdAt: now,
                expiresAt: now + input.minutes * 60_000,
                createdBy: input.createdBy,
                error: null,
            };
            // Persist BEFORE touching the indexer.
            await saveResponses(filePath, { version: 1, responses: [...file.responses, entry] });

            const document = buildActiveResponseDocument({
                nowIso: new Date(now).toISOString(),
                findingIndex: input.findingIndex,
                findingId: input.findingId,
                agentId: finding.agentId,
                name: entry.name,
                executable: input.action === 'blockIp' ? 'block-ip' : 'disable-account',
                statefulTimeoutSeconds: input.minutes * 60,
            });

            let status: number | null = null;
            try {
                status = await deps.writeActiveResponse(id, document);
            } catch {
                status = null; // Unclear: the document may have been written.
            }

            const settle = async (state: WazuhResponseState, error: string | null) => {
                const next = { ...entry, state, error };
                await saveResponses(filePath, {
                    version: 1,
                    responses: [...file.responses, next],
                });
                return { response: next };
            };

            if (status === 201) return settle('sent', null);
            if (status !== null && status >= 400 && status < 500 && status !== 409) {
                // Definite refusal by the indexer. 409 is not: it may mean
                // the document was already written, so confirm below.
                return settle('error', `write_failed_${status}`);
            }
            // 409, 5xx or a network failure: confirm by searching the data
            // stream (new documents need ~5 s to become searchable).
            if (await confirmWritten(id)) return settle('sent', null);
            return settle('unknown', 'unconfirmed');
        });
    }

    // Looks the document up at 0, 3 and 7 seconds. A thrown lookup counts
    // as "not found yet", not as proof of absence.
    async function confirmWritten(docId: string): Promise<boolean> {
        const sleep = deps.sleep ?? ((ms: number) => new Promise(resolve => setTimeout(resolve, ms)));
        for (const delay of [0, 3000, 7000]) {
            if (delay > 0) await sleep(delay);
            try {
                if ((await deps.readActiveResponse(docId)) !== null) return true;
            } catch {
                // Not searchable yet; try again.
            }
        }
        return false;
    }

    async function settleStale(at?: number): Promise<void> {
        const filePath = resolvePath();
        await withLock(filePath, async () => {
            const now = typeof at === 'number' && Number.isFinite(at) ? at : clock();
            const file = await loadResponses(filePath, now);
            const stale = file.responses.filter(
                entry =>
                    (entry.state === 'pending' || entry.state === 'unknown') &&
                    now - entry.createdAt >= 15 * 60_000
            );
            if (stale.length === 0) return;
            const responses = [...file.responses];
            for (const entry of stale) {
                let found = false;
                try {
                    found = (await deps.readActiveResponse(entry.id)) !== null;
                } catch {
                    continue; // Leave the state untouched.
                }
                const index = responses.findIndex(candidate => candidate.id === entry.id);
                if (index === -1) continue;
                responses[index] = found
                    ? { ...entry, state: 'sent', error: null }
                    : { ...entry, state: 'error', error: 'not_found_after_15m' };
            }
            await saveResponses(filePath, { version: 1, responses });
        });
    }

    return {
        list: async () => {
            const filePath = resolvePath();
            return withLock(filePath, async () => {
                const file = await loadResponses(filePath, clock());
                return file.responses.map(entry => ({ ...entry }));
            });
        },
        create,
        settleStale,
    };
}

// ==================== default wiring ====================

let defaultStore: Promise<WazuhResponseStore> | null = null;

async function createDefaultStore(): Promise<WazuhResponseStore> {
    const [configModule, client, inventory, securityConfig, deviceInventory, opnsenseModule] =
        await Promise.all([
            import('./wazuh-config.ts'),
            import('./wazuh-client.ts'),
            import('./wazuh-inventory.ts'),
            import('./security-config.ts'),
            import('./device-inventory.ts'),
            import('./opnsense-config.ts'),
        ]);

    async function loadConfig() {
        const config = await configModule.loadWazuhConfig();
        if (!config) throw new Error('wazuh_unconfigured');
        return config;
    }

    async function search(index: string, body: Record<string, unknown>): Promise<unknown> {
        return client.wazuhIndexerSearch(await loadConfig())(index, body);
    }

    return createWazuhResponses({
        filePath: getWazuhResponseFilePath,
        indexerSearch: search,
        writeActiveResponse: async (docId, document) =>
            client.createWazuhActiveResponse(await loadConfig(), docId, document),
        readActiveResponse: async docId =>
            client.getWazuhActiveResponse(await loadConfig(), docId),
        fetchAgents: async () => client.fetchWazuhAgents(await loadConfig()),
        getProtection: async () => {
            const [security, currentInventory, stored] = await Promise.all([
                securityConfig.loadSecurityConfig(),
                deviceInventory.loadDeviceInventory(),
                opnsenseModule.loadOpnsenseConfig(),
            ]);
            const { opnsenseHostIps } = await import('./response-actions.ts');
            const hostIps = await opnsenseHostIps(stored);
            const networkIps: string[] = [];
            for (const device of Object.values(currentInventory.devices)) {
                if (device.type !== 'network') continue;
                for (const entry of device.ips) networkIps.push(entry.address);
            }
            return {
                ignoredIps: [...security.ignoredIps],
                opnsenseHostIps: hostIps,
                networkIps,
            };
        },
        getInfrastructureAddresses: async () => {
            const config = await loadConfig();
            const hosts = new Set<string>();
            for (const url of [config.apiUrl, config.indexerUrl]) {
                try {
                    const host = new URL(url).hostname.replace(/^\[|\]$/g, '');
                    if (host) hosts.add(host);
                } catch {
                    throw new Error('invalid wazuh url');
                }
            }
            const addresses: string[] = [];
            for (const host of hosts) {
                if (isIP(host) !== 0) {
                    if (!addresses.includes(host)) addresses.push(host);
                    continue;
                }
                const resolved = await lookup(host, { all: true });
                for (const entry of resolved) {
                    if (!addresses.includes(entry.address)) addresses.push(entry.address);
                }
            }
            if (config.agentAddress && isIP(config.agentAddress) !== 0) {
                if (!addresses.includes(config.agentAddress)) addresses.push(config.agentAddress);
            }
            return addresses;
        },
        getArpAddresses: async () => {
            const stored = await opnsenseModule.loadOpnsenseConfig();
            if (!stored) return undefined;
            const { fetchOwnArpAddresses } = await import('./opnsense.ts');
            return fetchOwnArpAddresses(stored);
        },
        getOwnPublicAddresses: async () => {
            const addresses: string[] = [];
            const stored = await opnsenseModule.loadOpnsenseConfig();
            if (stored) {
                try {
                    const { fetchOwnArpAddresses } = await import('./opnsense.ts');
                    addresses.push(...(await fetchOwnArpAddresses(stored)));
                } catch {
                    // Fall through to the public-IP detection below.
                }
            }
            const { getPublicIp } = await import('./dyndns.ts');
            for (const type of ['A', 'AAAA'] as const) {
                try {
                    const detected = await getPublicIp(type);
                    if (detected && !addresses.includes(detected)) addresses.push(detected);
                } catch {
                    // getPublicIp already returns null on failure.
                }
            }
            return addresses;
        },
        getUpstreamAddresses: async () => {
            const { getDnsConfig } = await import('./adguard.ts');
            const { upstreamAddressesFromDnsInfo, upstreamAddressesFromTechnitiumSettings } =
                await import('./response-actions.ts');
            const info: unknown = await getDnsConfig();
            const addresses = upstreamAddressesFromDnsInfo(info);
            const { getTechnitiumConfig, getSettings } = await import('./technitium.ts');
            if (getTechnitiumConfig().password) {
                const settings: unknown = await getSettings();
                for (const address of upstreamAddressesFromTechnitiumSettings(settings)) {
                    if (!addresses.includes(address)) addresses.push(address);
                }
            }
            return addresses;
        },
        fetchAgentNetworkAddresses: async () => {
            const { fetchAgentNetworkAddresses } = await import('./wazuh-inventory.ts');
            return fetchAgentNetworkAddresses(client.wazuhIndexerSearch(await loadConfig()));
        },
        getAdminAddresses: async () => {
            const { getAdminAddresses } = await import('./admin-addresses.ts');
            return getAdminAddresses();
        },
        fetchUsers: async agentId =>
            inventory.fetchDeviceUsers(client.wazuhIndexerSearch(await loadConfig()), agentId),
    });
}

export async function settleWazuhResponses(now?: number): Promise<void> {
    return (await getWazuhResponseStore()).settleStale(now);
}

export function getWazuhResponseStore(): Promise<WazuhResponseStore> {
    if (!defaultStore) {
        defaultStore = createDefaultStore().catch(error => {
            defaultStore = null;
            throw error;
        });
    }
    return defaultStore;
}

export async function listWazuhResponses(): Promise<WazuhResponseEntry[]> {
    return (await getWazuhResponseStore()).list();
}

export async function createWazuhResponse(
    input: CreateWazuhResponseInput
): Promise<CreateWazuhResponseResult> {
    return (await getWazuhResponseStore()).create(input);
}
