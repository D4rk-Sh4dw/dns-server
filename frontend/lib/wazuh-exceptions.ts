// Wazuh engine exceptions: dashboard post-filters that drop harmless events.
//
// Pure core with injected I/O, like lib/ids-rules.ts: the indexer calls are
// passed in, `node --test` can load this module through type stripping, and a
// damaged state file raises instead of being overwritten. The state file lives
// on the data volume, is written 0600 through a temp file and every operation
// runs under one promise lock per file.
//
// A post-filter discards every event that does NOT satisfy `check`, so an
// exception is always exactly NOT(<positive conditions>) - a bare positive
// expression would drop everything else. buildExceptionCheck is the only
// place that builds the expression and it can only return that form.

import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import { randomBytes, randomUUID } from 'node:crypto';

import { asLevel, asRecord, cleanText, isFiniteNumber, readPath } from './wazuh-shared.ts';
import { canonicalizeIgnorePath, isProtectedIgnorePath } from './wazuh-features.ts';
import type { WazuhLevel } from './wazuh-types';

export type WazuhExceptionNarrow = 'process' | 'user';

export interface WazuhExceptionInput {
    agentId: string;
    ruleId: string;
    folder: string | null;
    narrow: WazuhExceptionNarrow[];
}

export type WazuhExceptionError =
    | 'invalid_input'
    | 'not_configured'
    | 'no_findings'
    | 'not_uniform'
    | 'level_too_high'
    | 'unknown_level'
    | 'protected_source'
    | 'unsupported_value'
    | 'missing_folder'
    | 'covers_important'
    | 'limit_reached'
    | 'not_found'
    | 'name_mismatch'
    | 'missing_permission'
    | 'unreachable'
    | 'invalid_response'
    | 'invalid_state_file';

export interface ExceptionFields {
    agentId: string;
    integration: string;
    action: string;
    processExecutable?: string;
    userName?: string;
    folder?: string;
}

export interface WazuhExceptionCandidate {
    fields: ExceptionFields;
    title: string;
    level: WazuhLevel;
    available: { process: string | null; user: string | null };
}

export interface WazuhExceptionPreview {
    agentId: string;
    ruleId: string;
    folder: string | null;
    fields: ExceptionFields;
    check: string;
    title: string;
    level: WazuhLevel;
    available: { process: string | null; user: string | null };
    count24h: number;
    otherRules: Array<{ ruleId: string; title: string; count: number }>;
    coversImportant: boolean;
}

export interface WazuhExceptionEntry {
    id: string;
    filterId: string | null;
    filterName: string;
    check: string;
    title: string;
    agentId: string;
    ruleId: string;
    fields: ExceptionFields;
    createdAt: number;
    createdBy: string;
    status: 'pending' | 'active' | 'error';
    baselineCount?: number;
    errorReason?: string;
    zeroStreak?: number;
}

export interface WazuhExceptionFile {
    version: 1;
    exceptions: WazuhExceptionEntry[];
}

export const MAX_WAZUH_EXCEPTIONS = 20;
const FIFTEEN_MINUTES = 15 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;
const PROTECTED_INTEGRATIONS = new Set(['wazuh-rootcheck', 'wazuh-ioc', 'wazuh-manager']);
const AGENT_ID = /^\d{1,8}$/;
const RULE_ID = /^[A-Za-z0-9._-]{1,80}$/;
const SUPPORTED_VALUE = /^[A-Za-z0-9 ._:\/@-]+$/;

// ==================== input ====================

function readFolder(value: unknown): { ok: true; folder: string | null } | { ok: false } {
    if (value === null || value === undefined) return { ok: true, folder: null };
    if (typeof value !== 'string') return { ok: false };
    const trimmed = value.trim();
    if (!trimmed.startsWith('/')) return { ok: false };
    const folder = canonicalizeIgnorePath(trimmed);
    if (folder === null || !folder.startsWith('/') || folder.length > 300) return { ok: false };
    if (/[\u0000-\u001F\u007F-\u009F]/.test(folder)) return { ok: false };
    return { ok: true, folder };
}

/** Only agentId, ruleId, folder and narrow ever come from the browser. */
export function parseWazuhExceptionInput(value: unknown): WazuhExceptionInput | null {
    const data = asRecord(value);
    if (!data) return null;
    const agentId = typeof data.agentId === 'string' ? data.agentId.trim() : '';
    if (!AGENT_ID.test(agentId)) return null;
    const ruleId = typeof data.ruleId === 'string' ? data.ruleId.trim() : '';
    if (!RULE_ID.test(ruleId)) return null;
    const folder = readFolder(data.folder);
    if (!folder.ok) return null;
    const narrow: WazuhExceptionNarrow[] = [];
    if (data.narrow !== undefined) {
        if (!Array.isArray(data.narrow)) return null;
        for (const item of data.narrow) {
            if (item !== 'process' && item !== 'user') return null;
            if (!narrow.includes(item)) narrow.push(item);
        }
    }
    return { agentId, ruleId, folder: folder.folder, narrow };
}

export function isSupportedExceptionValue(value: unknown): value is string {
    return (
        typeof value === 'string' &&
        value.length >= 1 &&
        value.length <= 200 &&
        SUPPORTED_VALUE.test(value)
    );
}

// ==================== check expression ====================

/**
 * The one place that builds a `check`. Returns null for any unsupported
 * value instead of escaping it. Always exactly NOT(...) - nothing else.
 */
export function buildExceptionCheck(fields: ExceptionFields): string | null {
    if (!isSupportedExceptionValue(fields?.agentId)) return null;
    if (!isSupportedExceptionValue(fields?.integration)) return null;
    if (!isSupportedExceptionValue(fields?.action)) return null;
    if (fields.processExecutable !== undefined && !isSupportedExceptionValue(fields.processExecutable)) {
        return null;
    }
    if (fields.userName !== undefined && !isSupportedExceptionValue(fields.userName)) {
        return null;
    }
    let folderPrefix = '';
    if (fields.folder !== undefined) {
        if (!isSupportedExceptionValue(fields.folder)) return null;
        if (fields.folder.split('/').some(segment => segment === '.' || segment === '..')) {
            return null;
        }
        folderPrefix = fields.folder === '/' ? '/' : `${fields.folder.replace(/\/+$/, '')}/`;
    }
    const parts = [
        `$wazuh.agent.id == '${fields.agentId}'`,
        `$wazuh.integration.name == '${fields.integration}'`,
        `$event.action == '${fields.action}'`,
    ];
    if (fields.processExecutable !== undefined) {
        parts.push(`$process.executable == '${fields.processExecutable}'`);
    }
    if (fields.userName !== undefined) {
        parts.push(`$user.name == '${fields.userName}'`);
    }
    if (folderPrefix) parts.push(`starts_with($file.path, '${folderPrefix}')`);
    return `NOT (${parts.join(' AND ')})`;
}

export function buildExceptionFilterBody(params: {
    filterName: string;
    title: string;
    check: string;
}): Record<string, unknown> {
    return {
        space: 'standard',
        resource: {
            name: params.filterName,
            type: 'post-filter',
            enabled: true,
            check: params.check,
            metadata: {
                title: `UnifiedDNS: ${params.title}`,
                author: 'UnifiedDNS',
                description: `Created from the UnifiedDNS dashboard: ${params.title}`,
            },
        },
    };
}

// ==================== queries ====================

const CANDIDATE_SOURCE = [
    '@timestamp',
    'wazuh.agent.id',
    'wazuh.integration.name',
    'wazuh.rule.id',
    'wazuh.rule.level',
    'wazuh.rule.title',
    'event.action',
    'process.executable',
    'user.name',
    'file.path',
];

export function buildCandidateQuery(input: WazuhExceptionInput): Record<string, unknown> {
    const filter: Record<string, unknown>[] = [
        { term: { 'wazuh.agent.id': input.agentId } },
        { term: { 'wazuh.rule.id': input.ruleId } },
    ];
    if (input.folder !== null) {
        filter.push({ prefix: { 'file.path': input.folder === '/' ? '/' : `${input.folder}/` } });
    }
    return {
        size: 100,
        _source: CANDIDATE_SOURCE,
        sort: [{ '@timestamp': { order: 'desc', unmapped_type: 'date' } }],
        query: { bool: { filter } },
    };
}

export interface CandidateDoc {
    agentId: string;
    integration: string;
    action: string;
    processExecutable: string | null;
    userName: string | null;
    level: WazuhLevel | null;
    ruleId: string;
    title: string;
}

export function parseCandidateDocs(raw: unknown): CandidateDoc[] {
    const root = asRecord(raw);
    const documents = Array.isArray(asRecord(root?.hits)?.hits)
        ? (asRecord(root?.hits)?.hits as unknown[])
        : [];
    const docs: CandidateDoc[] = [];
    for (const document of documents) {
        const source = asRecord(asRecord(document)?._source);
        if (!source) continue;
        docs.push({
            agentId: cleanText(readPath(source, 'wazuh.agent.id'), 8),
            integration: cleanText(readPath(source, 'wazuh.integration.name'), 200),
            action: cleanText(readPath(source, 'event.action'), 200),
            processExecutable: cleanText(readPath(source, 'process.executable'), 200) || null,
            userName: cleanText(readPath(source, 'user.name'), 200) || null,
            level: asLevel(readPath(source, 'wazuh.rule.level')),
            ruleId: cleanText(readPath(source, 'wazuh.rule.id'), 80),
            title: cleanText(readPath(source, 'wazuh.rule.title'), 300),
        });
    }
    return docs;
}

function uniformValue(
    docs: readonly CandidateDoc[],
    pick: (doc: CandidateDoc) => string | null
): string | null {
    const first = pick(docs[0]);
    if (!first) return null;
    return docs.every(doc => pick(doc) === first) ? first : null;
}

export function deriveCandidate(
    input: WazuhExceptionInput,
    docs: readonly CandidateDoc[]
): { ok: true; candidate: WazuhExceptionCandidate } | { ok: false; error: WazuhExceptionError } {
    if (docs.length === 0) return { ok: false, error: 'no_findings' };
    if (docs.some(doc => doc.level === null)) return { ok: false, error: 'unknown_level' };
    if (docs.some(doc => doc.level === 'high' || doc.level === 'critical')) {
        return { ok: false, error: 'level_too_high' };
    }
    if (docs.some(doc => PROTECTED_INTEGRATIONS.has(doc.integration))) {
        return { ok: false, error: 'protected_source' };
    }
    // A folder exception must not target a protected location; reuse the
    // ignore-path protection check on the canonical folder.
    let canonicalFolder: string | null = null;
    if (input.folder !== null) {
        canonicalFolder = canonicalizeIgnorePath(input.folder);
        if (canonicalFolder === null || !canonicalFolder.startsWith('/')) {
            return { ok: false, error: 'unsupported_value' };
        }
        if (isProtectedIgnorePath(canonicalFolder)) {
            return { ok: false, error: 'protected_source' };
        }
        if (canonicalFolder.split('/').some(segment => segment === '.' || segment === '..')) {
            return { ok: false, error: 'unsupported_value' };
        }
    }
    const integration = uniformValue(docs, doc => doc.integration || null);
    const action = uniformValue(docs, doc => doc.action || null);
    if (
        !docs.every(doc => doc.agentId === input.agentId) ||
        !integration ||
        !action
    ) {
        return { ok: false, error: 'not_uniform' };
    }
    if (integration === 'wazuh-fim' && input.folder === null) {
        return { ok: false, error: 'missing_folder' };
    }
    const processUniform = uniformValue(docs, doc => doc.processExecutable);
    const userUniform = uniformValue(docs, doc => doc.userName);
    if (
        !isSupportedExceptionValue(input.agentId) ||
        !isSupportedExceptionValue(integration) ||
        !isSupportedExceptionValue(action) ||
        (canonicalFolder !== null && !isSupportedExceptionValue(canonicalFolder))
    ) {
        return { ok: false, error: 'unsupported_value' };
    }
    const available: WazuhExceptionCandidate['available'] = {
        process: processUniform && isSupportedExceptionValue(processUniform) ? processUniform : null,
        user: userUniform && isSupportedExceptionValue(userUniform) ? userUniform : null,
    };
    if (
        (input.narrow.includes('process') && !available.process) ||
        (input.narrow.includes('user') && !available.user)
    ) {
        if (
            (input.narrow.includes('process') && processUniform && !isSupportedExceptionValue(processUniform)) ||
            (input.narrow.includes('user') && userUniform && !isSupportedExceptionValue(userUniform))
        ) {
            return { ok: false, error: 'unsupported_value' };
        }
        return { ok: false, error: 'not_uniform' };
    }
    const fields: ExceptionFields = { agentId: input.agentId, integration, action };
    if (input.narrow.includes('process') && available.process) {
        fields.processExecutable = available.process;
    }
    if (input.narrow.includes('user') && available.user) {
        fields.userName = available.user;
    }
    if (canonicalFolder !== null) fields.folder = canonicalFolder;
    // Title and level come from the documents themselves; a null level for
    // any document already refused above, so no default is invented here.
    const level = docs[0].level;
    if (level === null) return { ok: false, error: 'unknown_level' };
    return {
        ok: true,
        candidate: {
            fields,
            title: docs.find(doc => doc.title)?.title ?? input.ruleId,
            level,
            available,
        },
    };
}

function conditionFilters(fields: ExceptionFields): Record<string, unknown>[] {
    const filter: Record<string, unknown>[] = [
        { term: { 'wazuh.agent.id': fields.agentId } },
        { term: { 'wazuh.integration.name': fields.integration } },
        { term: { 'event.action': fields.action } },
    ];
    if (fields.processExecutable) filter.push({ term: { 'process.executable': fields.processExecutable } });
    if (fields.userName) filter.push({ term: { 'user.name': fields.userName } });
    if (fields.folder) {
        filter.push({
            prefix: { 'file.path': fields.folder === '/' ? '/' : `${fields.folder}/` },
        });
    }
    return filter;
}

export function buildPreviewQuery(
    fields: ExceptionFields,
    sinceMs: number,
    untilMs: number
): Record<string, unknown> {
    return {
        size: 0,
        track_total_hits: true,
        query: {
            bool: {
                filter: [
                    { range: { '@timestamp': { gte: sinceMs, lte: untilMs } } },
                    ...conditionFilters(fields),
                ],
            },
        },
        aggs: {
            by_rule: {
                terms: { field: 'wazuh.rule.id', size: 11 },
                aggs: { title: { terms: { field: 'wazuh.rule.title', size: 1 } } },
            },
        },
    };
}

function hitCount(raw: unknown): number {
    const hits = asRecord(asRecord(raw)?.hits);
    if (typeof hits?.total === 'number') {
        return Number.isFinite(hits.total) && hits.total >= 0 ? Math.trunc(hits.total) : 0;
    }
    const total = asRecord(hits?.total);
    return typeof total?.value === 'number' && Number.isFinite(total.value) && total.value >= 0
        ? Math.trunc(total.value)
        : 0;
}

export function parsePreview(raw: unknown, excludeRuleId: string): {
    count: number;
    otherRules: Array<{ ruleId: string; title: string; count: number }>;
} {
    const root = asRecord(raw);
    const byRule = asRecord(asRecord(root?.aggregations)?.by_rule);
    const buckets = Array.isArray(byRule?.buckets) ? byRule.buckets : [];
    const otherRules: Array<{ ruleId: string; title: string; count: number }> = [];
    for (const bucket of buckets) {
        const row = asRecord(bucket);
        if (!row || typeof row.key !== 'string' || row.key === excludeRuleId) continue;
        const titleBuckets = asRecord(row.title)?.buckets;
        const title = Array.isArray(titleBuckets)
            ? cleanText(asRecord(titleBuckets[0])?.key, 300)
            : '';
        const count =
            typeof row.doc_count === 'number' && Number.isFinite(row.doc_count) ? Math.trunc(row.doc_count) : 0;
        if (title) otherRules.push({ ruleId: row.key, title, count });
        if (otherRules.length >= 10) break;
    }
    return { count: hitCount(raw), otherRules };
}

export function buildImportantQuery(
    fields: ExceptionFields,
    sinceMs: number,
    untilMs: number
): Record<string, unknown> {
    return {
        size: 0,
        track_total_hits: true,
        query: {
            bool: {
                filter: [
                    { range: { '@timestamp': { gte: sinceMs, lte: untilMs } } },
                    ...conditionFilters(fields),
                ],
                should: [
                    { term: { 'wazuh.rule.level': { value: 'high', case_insensitive: true } } },
                    { term: { 'wazuh.rule.level': { value: 'critical', case_insensitive: true } } },
                ],
                minimum_should_match: 1,
            },
        },
    };
}

// ==================== state file ====================

const DOCKER_STATE_PATH = '/app/data_mount/wazuh-exceptions.json';

export function getWazuhExceptionsPath(): string {
    if (typeof window !== 'undefined') {
        throw new Error('Wazuh exceptions can only be accessed server-side');
    }
    if (existsSync('/app/data_mount')) return DOCKER_STATE_PATH;
    return path.resolve(process.cwd(), '..', 'data', 'wazuh-exceptions.json');
}

export class WazuhExceptionFileError extends Error {
    constructor() {
        super('Unsupported Wazuh exceptions file');
        this.name = 'WazuhExceptionFileError';
    }
}

export function isWazuhExceptionFileError(error: unknown): boolean {
    return (
        error instanceof WazuhExceptionFileError ||
        (error instanceof Error && error.name === 'WazuhExceptionFileError')
    );
}

export function createEmptyWazuhExceptionFile(): WazuhExceptionFile {
    return { version: 1, exceptions: [] };
}

function parseFields(value: unknown): ExceptionFields | null {
    const data = asRecord(value);
    if (!data) return null;
    if (typeof data.agentId !== 'string' || !AGENT_ID.test(data.agentId)) return null;
    if (!isSupportedExceptionValue(data.integration) || !isSupportedExceptionValue(data.action)) {
        return null;
    }
    const fields: ExceptionFields = {
        agentId: data.agentId,
        integration: data.integration,
        action: data.action,
    };
    if (data.processExecutable !== undefined) {
        if (!isSupportedExceptionValue(data.processExecutable)) return null;
        fields.processExecutable = data.processExecutable;
    }
    if (data.userName !== undefined) {
        if (!isSupportedExceptionValue(data.userName)) return null;
        fields.userName = data.userName;
    }
    if (data.folder !== undefined) {
        if (!isSupportedExceptionValue(data.folder)) return null;
        fields.folder = data.folder;
    }
    return fields;
}

function parseEntry(value: unknown): WazuhExceptionEntry | null {
    const data = asRecord(value);
    if (!data) return null;
    if (typeof data.id !== 'string' || !data.id || data.id.length > 120) return null;
    if (data.filterId !== null && (typeof data.filterId !== 'string' || !data.filterId || data.filterId.length > 64)) {
        return null;
    }
    if (typeof data.filterName !== 'string' || !data.filterName.startsWith('filter/unifieddns-')) return null;
    if (typeof data.check !== 'string' || !data.check.startsWith('NOT (')) return null;
    if (typeof data.title !== 'string' || data.title.length > 300) return null;
    if (typeof data.agentId !== 'string' || !AGENT_ID.test(data.agentId)) return null;
    if (typeof data.ruleId !== 'string' || !RULE_ID.test(data.ruleId)) return null;
    const fields = parseFields(data.fields);
    if (!fields) return null;
    if (!isFiniteNumber(data.createdAt) || data.createdAt < 0) return null;
    if (typeof data.createdBy !== 'string' || !data.createdBy || data.createdBy.length > 120) return null;
    if (data.status !== 'pending' && data.status !== 'active' && data.status !== 'error') return null;
    if (
        data.baselineCount !== undefined &&
        (!isFiniteNumber(data.baselineCount) || data.baselineCount < 0)
    ) {
        return null;
    }
    if (data.errorReason !== undefined && (typeof data.errorReason !== 'string' || data.errorReason.length > 80)) {
        return null;
    }
    if (data.zeroStreak !== undefined && (!isFiniteNumber(data.zeroStreak) || data.zeroStreak < 0)) {
        return null;
    }
    return {
        id: data.id,
        filterId: data.filterId,
        filterName: data.filterName,
        check: data.check,
        title: data.title,
        agentId: data.agentId,
        ruleId: data.ruleId,
        fields,
        createdAt: data.createdAt,
        createdBy: data.createdBy,
        status: data.status,
        ...(data.baselineCount !== undefined ? { baselineCount: data.baselineCount } : {}),
        ...(data.errorReason !== undefined ? { errorReason: data.errorReason } : {}),
        ...(data.zeroStreak !== undefined ? { zeroStreak: data.zeroStreak } : {}),
    };
}

export function restoreWazuhExceptionFile(raw: unknown): WazuhExceptionFile {
    const data = asRecord(raw);
    if (!data || data.version !== 1 || !Array.isArray(data.exceptions)) {
        throw new WazuhExceptionFileError();
    }
    const entries: WazuhExceptionEntry[] = [];
    const seen = new Set<string>();
    for (const item of data.exceptions) {
        const entry = parseEntry(item);
        if (!entry || seen.has(entry.id)) throw new WazuhExceptionFileError();
        seen.add(entry.id);
        entries.push(entry);
    }
    return { version: 1, exceptions: entries };
}

type LockMap = Map<string, Promise<void>>;

function getLocks(): LockMap {
    const scoped = globalThis as typeof globalThis & { __wazuhExceptionLocks?: LockMap };
    if (!scoped.__wazuhExceptionLocks) scoped.__wazuhExceptionLocks = new Map();
    return scoped.__wazuhExceptionLocks;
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

async function loadWazuhExceptionFile(filePath: string): Promise<WazuhExceptionFile> {
    let raw: string;
    try {
        raw = await fs.readFile(filePath, 'utf-8');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            return createEmptyWazuhExceptionFile();
        }
        throw error;
    }
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        console.error('[Wazuh exceptions] State file is not valid JSON');
        throw new WazuhExceptionFileError();
    }
    return restoreWazuhExceptionFile(parsed);
}

async function saveWazuhExceptionFile(filePath: string, file: WazuhExceptionFile): Promise<void> {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const tempPath = `${filePath}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
    await fs.writeFile(tempPath, JSON.stringify(file), { encoding: 'utf-8', mode: 0o600 });
    await fs.chmod(tempPath, 0o600).catch(() => undefined);
    await fs.rename(tempPath, filePath);
    await fs.chmod(filePath, 0o600).catch(() => undefined);
}

function cloneEntry(entry: WazuhExceptionEntry): WazuhExceptionEntry {
    return { ...entry, fields: { ...entry.fields } };
}

// ==================== store ====================

export interface WazuhExceptionBackend {
    searchFindings(body: Record<string, unknown>): Promise<unknown>;
    countEvents(sinceMs: number, untilMs: number): Promise<number>;
    createFilter(body: Record<string, unknown>): Promise<string>;
    deleteFilter(filterId: string): Promise<void>;
    findFilterByName(
        name: string
    ): Promise<{ id: string; name: string; enabled: boolean; check: string } | null>;
}

export interface WazuhExceptionDeps {
    filePath: string | (() => string);
    backend: WazuhExceptionBackend;
    now?: () => number;
    createId?: () => string;
    randomHex?: () => string;
    log?: (message: string) => void;
    /** Delay between retries of the post-create lookup; injected in tests. */
    sleep?: (ms: number) => Promise<void>;
}

export type WazuhExceptionResult =
    | { ok: true; exception: WazuhExceptionEntry }
    | { ok: false; error: WazuhExceptionError };
export type WazuhExceptionPreviewResult =
    | { ok: true; preview: WazuhExceptionPreview }
    | { ok: false; error: WazuhExceptionError };
export type WazuhExceptionRemoveResult =
    | { ok: true; id: string }
    | { ok: false; error: WazuhExceptionError };

export interface WazuhExceptionSafetyResult {
    removed: boolean;
    removedIds: string[];
    /** Entries whose remote filter could not be deleted; still active. */
    failingIds: string[];
}

export interface WazuhExceptionSettleResult {
    activated: string[];
    dropped: string[];
}

export interface WazuhExceptionStore {
    list(): Promise<WazuhExceptionEntry[]>;
    preview(input: WazuhExceptionInput): Promise<WazuhExceptionPreviewResult>;
    create(input: WazuhExceptionInput, createdBy: string): Promise<WazuhExceptionResult>;
    remove(id: string): Promise<WazuhExceptionRemoveResult>;
    settlePending(now: number): Promise<WazuhExceptionSettleResult>;
    runSafetyWatch(now: number, hasActiveAgent: boolean): Promise<WazuhExceptionSafetyResult>;
}

const KNOWN_ERROR_CODES = new Set<string>([
    'not_configured',
    'unreachable',
    'tls_untrusted',
    'tls_wrong_host',
    'bad_credentials',
    'missing_permission',
    'unsupported_version',
    'address_not_in_certificate',
    'rate_limited',
    'invalid_response',
    'invalid_input',
    'no_findings',
    'not_uniform',
    'level_too_high',
    'unknown_level',
    'protected_source',
    'unsupported_value',
    'missing_folder',
    'covers_important',
    'limit_reached',
    'not_found',
    'name_mismatch',
    'invalid_state_file',
]);

export function classifyExceptionError(error: unknown): WazuhExceptionError {
    if (error instanceof WazuhExceptionFileError) return 'invalid_state_file';
    const data = (error ?? {}) as { code?: unknown; status?: unknown; message?: unknown };
    if (typeof data.code === 'string' && KNOWN_ERROR_CODES.has(data.code)) {
        return data.code as WazuhExceptionError;
    }
    if (typeof data.message === 'string' && KNOWN_ERROR_CODES.has(data.message)) {
        return data.message as WazuhExceptionError;
    }
    if (data.status === 401 || data.status === 403) return 'missing_permission';
    return 'unreachable';
}

/**
 * A definite rejection (HTTP 4xx, except rate limiting) means the filter
 * was not created. Anything else (timeout, 5xx, no status) is unclear.
 */
export function isDefiniteRejection(error: unknown): boolean {
    const data = (error ?? {}) as { code?: unknown; status?: unknown };
    if (typeof data.status === 'number' && Number.isFinite(data.status)) {
        if (data.status >= 400 && data.status < 500 && data.status !== 429) return true;
        if (data.status >= 500) return false;
    }
    return (
        data.code === 'bad_credentials' ||
        data.code === 'missing_permission' ||
        data.code === 'invalid_input' ||
        data.code === 'unsupported_version'
    );
}

export function createWazuhExceptionStore(deps: WazuhExceptionDeps): WazuhExceptionStore {
    const clock = deps.now ?? (() => Date.now());
    const log = deps.log ?? ((message: string) => console.warn(message));
    const resolvePath = (): string =>
        typeof deps.filePath === 'function' ? deps.filePath() : deps.filePath;
    const makeId = deps.createId ?? (() => randomUUID());
    const makeHex = deps.randomHex ?? (() => randomBytes(4).toString('hex'));

    async function candidateFor(
        input: WazuhExceptionInput
    ): Promise<
        | { ok: true; candidate: WazuhExceptionCandidate }
        | { ok: false; error: WazuhExceptionError }
    > {
        let docs: CandidateDoc[];
        try {
            docs = parseCandidateDocs(await deps.backend.searchFindings(buildCandidateQuery(input)));
        } catch (error) {
            return { ok: false, error: classifyExceptionError(error) };
        }
        return deriveCandidate(input, docs);
    }

    async function coversImportant(fields: ExceptionFields, now: number): Promise<boolean> {
        const raw = await deps.backend.searchFindings(
            buildImportantQuery(fields, now - WEEK_MS, now)
        );
        return hitCount(raw) > 0;
    }

    async function list(): Promise<WazuhExceptionEntry[]> {
        return withLock(resolvePath(), async () => {
            const file = await loadWazuhExceptionFile(resolvePath());
            return file.exceptions.map(cloneEntry);
        });
    }

    async function preview(input: WazuhExceptionInput): Promise<WazuhExceptionPreviewResult> {
        const derived = await candidateFor(input);
        if (!derived.ok) return derived;
        const check = buildExceptionCheck(derived.candidate.fields);
        if (!check) return { ok: false, error: 'unsupported_value' };
        const now = clock();
        try {
            const [previewRaw, important] = await Promise.all([
                deps.backend.searchFindings(
                    buildPreviewQuery(derived.candidate.fields, now - DAY_MS, now)
                ),
                coversImportant(derived.candidate.fields, now),
            ]);
            const parsed = parsePreview(previewRaw, input.ruleId);
            return {
                ok: true,
                preview: {
                    agentId: input.agentId,
                    ruleId: input.ruleId,
                    folder: input.folder,
                    fields: { ...derived.candidate.fields },
                    check,
                    title: derived.candidate.title,
                    level: derived.candidate.level,
                    available: { ...derived.candidate.available },
                    count24h: parsed.count,
                    otherRules: parsed.otherRules,
                    coversImportant: important,
                },
            };
        } catch (error) {
            return { ok: false, error: classifyExceptionError(error) };
        }
    }

    async function create(
        input: WazuhExceptionInput,
        createdBy: string
    ): Promise<WazuhExceptionResult> {
        return withLock(resolvePath(), async () => {
            const filePath = resolvePath();
            const file = await loadWazuhExceptionFile(filePath);
            if (file.exceptions.length >= MAX_WAZUH_EXCEPTIONS) {
                return { ok: false, error: 'limit_reached' };
            }
            const derived = await candidateFor(input);
            if (!derived.ok) return derived;
            const check = buildExceptionCheck(derived.candidate.fields);
            if (!check) return { ok: false, error: 'unsupported_value' };

            let important: boolean;
            let baselineCount: number;
            try {
                const now = clock();
                important = await coversImportant(derived.candidate.fields, now);
                if (important) return { ok: false, error: 'covers_important' };
                baselineCount = await deps.backend.countEvents(now - FIFTEEN_MINUTES, now);
            } catch (error) {
                return { ok: false, error: classifyExceptionError(error) };
            }

            const now = clock();
            const hex = makeHex();
            if (!/^[0-9a-f]{8}$/.test(hex)) return { ok: false, error: 'invalid_response' };
            const entry: WazuhExceptionEntry = {
                id: makeId(),
                filterId: null,
                filterName: `filter/unifieddns-${hex}/0`,
                check,
                title: derived.candidate.title,
                agentId: input.agentId,
                ruleId: input.ruleId,
                fields: { ...derived.candidate.fields },
                createdAt: now,
                createdBy:
                    typeof createdBy === 'string' && createdBy ? createdBy.slice(0, 120) : 'anonymous',
                status: 'pending',
                baselineCount,
            };
            // Persist as pending BEFORE the POST.
            await saveWazuhExceptionFile(filePath, {
                version: 1,
                exceptions: [...file.exceptions, entry],
            });

            const body = buildExceptionFilterBody({
                filterName: entry.filterName,
                title: entry.title,
                check,
            });
            let createError: unknown;
            try {
                const filterId = await deps.backend.createFilter(body);
                const active = { ...entry, filterId, status: 'active' as const };
                await saveWazuhExceptionFile(filePath, {
                    version: 1,
                    exceptions: [
                        ...file.exceptions.filter(candidate => candidate.id !== entry.id),
                        active,
                    ],
                });
                return { ok: true, exception: cloneEntry(active) };
            } catch (error) {
                createError = error;
            }

            // Unclear result: the search index refreshes with delay, so look
            // the unique name up up to four times (delays 0, 2, 4, 6 s).
            const sleep =
                deps.sleep ?? ((ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms)));
            for (const delayMs of [0, 2000, 4000, 6000]) {
                await sleep(delayMs);
                let found: Awaited<ReturnType<WazuhExceptionBackend['findFilterByName']>> = null;
                try {
                    found = await deps.backend.findFilterByName(entry.filterName);
                } catch {
                    found = null;
                }
                if (found && found.name === entry.filterName && found.check === check) {
                    const active = { ...entry, filterId: found.id, status: 'active' as const };
                    await saveWazuhExceptionFile(filePath, {
                        version: 1,
                        exceptions: [
                            ...file.exceptions.filter(candidate => candidate.id !== entry.id),
                            active,
                        ],
                    });
                    return { ok: true, exception: cloneEntry(active) };
                }
            }
            if (isDefiniteRejection(createError)) {
                // The POST was rejected, no filter exists: drop the entry.
                await saveWazuhExceptionFile(filePath, {
                    version: 1,
                    exceptions: file.exceptions.filter(candidate => candidate.id !== entry.id),
                });
            }
            // Otherwise keep the entry as 'pending': the five-minute job
            // settles it once the index catches up.
            return { ok: false, error: classifyExceptionError(createError) };
        });
    }

    async function remove(id: string): Promise<WazuhExceptionRemoveResult> {
        return withLock(resolvePath(), async () => {
            const filePath = resolvePath();
            const file = await loadWazuhExceptionFile(filePath);
            const entry = file.exceptions.find(candidate => candidate.id === id);
            if (!entry) return { ok: false, error: 'not_found' };
            // Always look the unique name up: even a pending/error entry with
            // filterId null may still have a live filter (index lag, failed
            // lookup). Delete only the match on name AND check, adopting its
            // id; if the search finds nothing but an id is known, still call
            // deleteFilter (404 is fine).
            let remote: Awaited<ReturnType<WazuhExceptionBackend['findFilterByName']>>;
            try {
                remote = await deps.backend.findFilterByName(entry.filterName);
            } catch (error) {
                return { ok: false, error: classifyExceptionError(error) };
            }
            if (remote) {
                if (remote.name !== entry.filterName || remote.check !== entry.check) {
                    return { ok: false, error: 'name_mismatch' };
                }
                try {
                    await deps.backend.deleteFilter(remote.id);
                } catch (error) {
                    return { ok: false, error: classifyExceptionError(error) };
                }
            } else if (entry.filterId !== null) {
                try {
                    await deps.backend.deleteFilter(entry.filterId);
                } catch (error) {
                    return { ok: false, error: classifyExceptionError(error) };
                }
            }
            await saveWazuhExceptionFile(filePath, {
                version: 1,
                exceptions: file.exceptions.filter(candidate => candidate.id !== id),
            });
            return { ok: true, id };
        });
    }

    async function settlePending(now: number): Promise<WazuhExceptionSettleResult> {
        return withLock(resolvePath(), async () => {
            const filePath = resolvePath();
            const file = await loadWazuhExceptionFile(filePath);
            const activated: string[] = [];
            const dropped: string[] = [];
            const next: WazuhExceptionEntry[] = [];
            for (const entry of file.exceptions) {
                if (entry.status !== 'pending') {
                    next.push({ ...entry });
                    continue;
                }
                let remote: Awaited<ReturnType<WazuhExceptionBackend['findFilterByName']>> = null;
                let lookupFailed = false;
                try {
                    remote = await deps.backend.findFilterByName(entry.filterName);
                } catch {
                    lookupFailed = true;
                }
                if (remote && remote.name === entry.filterName && remote.check === entry.check) {
                    activated.push(entry.id);
                    next.push({ ...entry, filterId: remote.id, status: 'active' as const });
                } else if (!remote && !lookupFailed && now - entry.createdAt > FIFTEEN_MINUTES) {
                    dropped.push(entry.id);
                } else {
                    next.push({ ...entry });
                }
            }
            if (activated.length > 0 || dropped.length > 0) {
                await saveWazuhExceptionFile(filePath, { version: 1, exceptions: next });
            }
            return { activated, dropped };
        });
    }

    async function runSafetyWatch(
        now: number,
        hasActiveAgent: boolean
    ): Promise<WazuhExceptionSafetyResult> {
        return withLock(resolvePath(), async () => {
            const filePath = resolvePath();
            const file = await loadWazuhExceptionFile(filePath);
            const active = file.exceptions.filter(candidate => candidate.status === 'active');
            if (active.length === 0 || !hasActiveAgent) {
                return { removed: false, removedIds: [], failingIds: [] };
            }
            const newest = active.reduce((a, b) => (b.createdAt > a.createdAt ? b : a));
            const empty = (): WazuhExceptionSafetyResult => ({
                removed: false,
                removedIds: [],
                failingIds: [],
            });
            if (now - newest.createdAt < FIFTEEN_MINUTES) return empty();
            if (!isFiniteNumber(newest.baselineCount) || newest.baselineCount < 20) return empty();
            let current: number;
            try {
                current = await deps.backend.countEvents(now - FIFTEEN_MINUTES, now);
            } catch {
                // A failing query changes nothing.
                return empty();
            }
            const withStreak = (streak: number): WazuhExceptionFile => ({
                version: 1,
                exceptions: file.exceptions.map(candidate =>
                    candidate.id === newest.id ? { ...candidate, zeroStreak: streak } : { ...candidate }
                ),
            });
            if (current > 0) {
                if ((newest.zeroStreak ?? 0) !== 0) await saveWazuhExceptionFile(filePath, withStreak(0));
                return empty();
            }
            const streak = (newest.zeroStreak ?? 0) + 1;
            if (streak < 2) {
                await saveWazuhExceptionFile(filePath, withStreak(streak));
                return empty();
            }
            // Delete every entry with a live filter (active, pending and
            // error alike). Only entries whose delete really succeeded
            // become 'auto_removed'; failures stay as they are and are
            // retried on the next run (streak kept at 2).
            const outcome = new Map<string, 'deleted' | 'failing' | 'none'>();
            for (const entry of file.exceptions) {
                let remote: Awaited<ReturnType<WazuhExceptionBackend['findFilterByName']>> = null;
                try {
                    remote = await deps.backend.findFilterByName(entry.filterName);
                } catch {
                    outcome.set(entry.id, 'failing');
                    log('[Wazuh exceptions] Safety watch lookup failed for one entry');
                    continue;
                }
                if (remote) {
                    if (remote.name !== entry.filterName || remote.check !== entry.check) {
                        outcome.set(entry.id, 'failing');
                        continue;
                    }
                    try {
                        await deps.backend.deleteFilter(remote.id);
                        outcome.set(entry.id, 'deleted');
                    } catch {
                        outcome.set(entry.id, 'failing');
                        log('[Wazuh exceptions] Safety watch delete failed for one entry');
                    }
                } else if (entry.filterId !== null) {
                    try {
                        await deps.backend.deleteFilter(entry.filterId);
                        outcome.set(entry.id, 'deleted');
                    } catch {
                        outcome.set(entry.id, 'failing');
                        log('[Wazuh exceptions] Safety watch delete failed for one entry');
                    }
                } else {
                    outcome.set(entry.id, 'none');
                }
            }
            const removedIds: string[] = [];
            const failingIds: string[] = [];
            const next: WazuhExceptionEntry[] = file.exceptions.map(candidate => {
                const result = outcome.get(candidate.id);
                if (result === 'deleted') {
                    removedIds.push(candidate.id);
                    return {
                        ...candidate,
                        status: 'error' as const,
                        errorReason: 'auto_removed',
                        zeroStreak: 0,
                    };
                }
                if (result === 'failing') {
                    failingIds.push(candidate.id);
                    return { ...candidate, zeroStreak: Math.max(candidate.zeroStreak ?? 0, 2) };
                }
                return { ...candidate };
            });
            await saveWazuhExceptionFile(filePath, { version: 1, exceptions: next });
            return { removed: removedIds.length > 0, removedIds, failingIds };
        });
    }

    return { list, preview, create, remove, settlePending, runSafetyWatch };
}

// ==================== default wiring ====================

let defaultStore: Promise<WazuhExceptionStore> | null = null;

async function createDefaultStore(): Promise<WazuhExceptionStore> {
    const client = await import('./wazuh-client.ts');
    const configModule = await import('./wazuh-config.ts');

    async function connection() {
        const stored = await configModule.loadWazuhConfig();
        if (!stored) throw new Error('not_configured');
        return stored;
    }

    return createWazuhExceptionStore({
        filePath: getWazuhExceptionsPath,
        backend: {
            searchFindings: async body =>
                client.wazuhIndexerSearch(await connection())('wazuh-findings-v5-*', body),
            countEvents: async (sinceMs, untilMs) =>
                client.countWazuhEvents(await connection(), sinceMs, untilMs),
            createFilter: async body => client.createWazuhFilter(await connection(), body),
            deleteFilter: async filterId => client.deleteWazuhFilter(await connection(), filterId),
            findFilterByName: async name => client.findWazuhFilterByName(await connection(), name),
        },
    });
}

export function getWazuhExceptionStore(): Promise<WazuhExceptionStore> {
    if (!defaultStore) {
        defaultStore = createDefaultStore().catch(error => {
            defaultStore = null;
            throw error;
        });
    }
    return defaultStore;
}

export async function listWazuhExceptions(): Promise<WazuhExceptionEntry[]> {
    return (await getWazuhExceptionStore()).list();
}
