// PatchMon API client (server only).
//
// Every request uses node:http/node:https so the CA and `rejectUnauthorized`
// are set per request and never process-wide. Redirects are not followed, the
// deadline is 10 s and a response larger than 5 MB is refused.
//
// Read calls use the API key (Basic auth, scope host:get). Starting updates
// needs a user session: the token is kept only in memory on globalThis,
// keyed by a hash of url + username + password, reused until 60 s before
// expiry, with one login in flight at a time. A 401 on a Bearer request
// drops the token and logs in once more, then gives up; a POST
// /patching/trigger is never retried after a timeout or a connection error,
// because the run may already have started.
//
// Never log or return credentials, tokens, response bodies or raw errors.

import http from 'node:http';
import https from 'node:https';
import { createHash } from 'node:crypto';

import type {
    PatchmonConfig,
    PatchmonDisk,
    PatchmonErrorCode,
    PatchmonHost,
    PatchmonHostDetails,
    PatchmonHostPackages,
    PatchmonHostRun,
    PatchmonPackage,
    PatchmonRun,
    PatchmonRunStatus,
    PatchmonTriggerResult,
    PatchmonUpdateScope,
} from './patchmon-types';
import {
    PATCHMON_RUN_STATUSES,
    PATCHMON_RUN_TERMINAL_STATUSES,
} from './patchmon-types.ts';
import { parseDiskUsedPercent } from './patchmon-parse.ts';

let requestTimeoutMs = 10_000;
const MAX_RESPONSE_BYTES = 5 * 1024 * 1024;
const TOKEN_REFRESH_MS = 60_000;
const DEFAULT_TOKEN_TTL_MS = 5 * 60 * 1000;
const LOGIN_PAUSE_MS = 15 * 60 * 1000;
const MAX_SHELL_OUTPUT = 20_000;
const PACKAGE_NAME_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._+\-]*$/;

/** Only for tests: shorten the deadline so a hung server can be exercised. */
export function setPatchmonRequestTimeoutMs(value: number): void {
    if (Number.isFinite(value) && value > 0) requestTimeoutMs = Math.trunc(value);
}

/** One expected failure, mapped to the dashboard's own code. */
export class PatchmonError extends Error {
    readonly code: PatchmonErrorCode;
    readonly status?: number;

    constructor(code: PatchmonErrorCode, status?: number) {
        super(code);
        this.name = 'PatchmonError';
        this.code = code;
        if (status !== undefined) this.status = status;
    }
}

export function toPatchmonCode(error: unknown): PatchmonErrorCode {
    if (error instanceof PatchmonError) return error.code;
    return mapPatchmonError(error);
}

/** Maps a Node network/TLS error to a PatchMon error code. */
export function mapPatchmonError(error: unknown): PatchmonErrorCode {
    const data = (error ?? {}) as { code?: unknown; message?: unknown };
    const code = typeof data.code === 'string' ? data.code : '';
    const message = typeof data.message === 'string' ? data.message.toLowerCase() : '';

    if (code === 'ETIMEDOUT') return 'timeout';
    if (message.includes('timed out') || message.includes('timeout')) return 'timeout';
    if (
        code === 'ERR_TLS_CERT_ALTNAME_INVALID' ||
        code.startsWith('CERT_') ||
        code.startsWith('DEPTH_') ||
        code.startsWith('UNABLE_') ||
        code === 'SELF_SIGNED_CERT_IN_CHAIN' ||
        code.startsWith('ERR_TLS_') ||
        code.startsWith('ERR_SSL_')
    ) {
        return 'tls_error';
    }
    if (code === 'ERR_BODY_TOO_LARGE') return 'invalid_response';
    if (message.includes('certificate')) return 'tls_error';
    return 'unreachable';
}

/**
 * Mapping for a failure of POST /patching/trigger itself: the request may
 * already have reached the server, so only errors that prove it never did
 * (connection refused / no route / DNS) or a TLS failure keep their code.
 * Everything else (timeout, reset, socket hang up, oversized body) is an
 * unknown result. Login, run reads and package loads never use this.
 */
export function mapTriggerNetworkError(error: unknown): PatchmonErrorCode {
    const data = (error ?? {}) as { code?: unknown; message?: unknown };
    const code = typeof data.code === 'string' ? data.code : '';
    const message = typeof data.message === 'string' ? data.message.toLowerCase() : '';

    if (
        code === 'ECONNREFUSED' ||
        code === 'ENOTFOUND' ||
        code === 'EAI_AGAIN' ||
        code === 'EHOSTUNREACH' ||
        code === 'ENETUNREACH'
    ) {
        return 'unreachable';
    }
    if (
        code === 'ERR_TLS_CERT_ALTNAME_INVALID' ||
        code.startsWith('CERT_') ||
        code.startsWith('DEPTH_') ||
        code.startsWith('UNABLE_') ||
        code === 'SELF_SIGNED_CERT_IN_CHAIN' ||
        code.startsWith('ERR_TLS_') ||
        code.startsWith('ERR_SSL_') ||
        message.includes('certificate')
    ) {
        return 'tls_error';
    }
    return 'unknown_result';
}

interface HttpResult {
    status: number;
    body: string;
}

interface RequestOptions {
    method: 'GET' | 'POST';
    headers: Record<string, string>;
    body?: string;
    config: PatchmonConfig;
}

function baseUrl(config: PatchmonConfig): string {
    return `${config.url}/api/v1`;
}

function tlsOptions(config: PatchmonConfig): { ca?: string; rejectUnauthorized: boolean } {
    return {
        ...(config.caPem ? { ca: config.caPem } : {}),
        rejectUnauthorized: config.skipTlsVerify !== true,
    };
}

/** One HTTP(S) request. Never follows a redirect, never touches global TLS state. */
function patchmonRequest(url: string, options: RequestOptions): Promise<HttpResult> {
    return new Promise((resolve, reject) => {
        let settled = false;
        let size = 0;

        const finish = (fn: () => void) => {
            if (settled) return;
            settled = true;
            clearTimeout(deadline);
            fn();
        };

        const deadline = setTimeout(() => {
            const timeout = new Error('request timed out');
            (timeout as Error & { code?: string }).code = 'ETIMEDOUT';
            finish(() => reject(timeout));
            request?.destroy(timeout);
        }, requestTimeoutMs);

        let parsed: URL;
        try {
            parsed = new URL(url);
        } catch {
            finish(() => reject(new Error('invalid url')));
            return;
        }
        const transport = parsed.protocol === 'https:' ? https : http;

        let request: ReturnType<typeof https.request> | ReturnType<typeof http.request>;
        try {
            request = transport.request(
                parsed,
                {
                    method: options.method,
                    headers: options.headers,
                    timeout: requestTimeoutMs,
                    ...(parsed.protocol === 'https:' ? tlsOptions(options.config) : {}),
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
                            })
                        );
                    });
                    response.on('error', error => finish(() => reject(error)));
                }
            );
        } catch (error) {
            finish(() => reject(error));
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

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function cleanText(value: unknown, max: number): string {
    if (typeof value !== 'string') return '';
    return value
        .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max);
}

function numberOrZero(value: unknown): number {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0
        ? Math.trunc(value)
        : 0;
}

function parseTime(value: unknown): number | null {
    if (typeof value !== 'string' || !value.trim()) return null;
    const time = Date.parse(value);
    return Number.isFinite(time) && time > 0 ? time : null;
}

function cleanShellOutput(value: unknown): string {
    if (typeof value !== 'string') return '';
    // Keep line breaks and tabs, drop every other control character, and
    // keep only the tail: the beginning of a long log is the least useful.
    return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, '').slice(-MAX_SHELL_OUTPUT);
}

function parseJson(body: string): unknown {
    if (!body.trim()) return {};
    try {
        return JSON.parse(body);
    } catch {
        throw new PatchmonError('invalid_response');
    }
}

function codeFromStatus(status: number): PatchmonErrorCode {
    if (status === 401) return 'unauthorized';
    if (status === 403) return 'forbidden';
    if (status === 404) return 'not_found';
    if (status === 409) return 'run_active';
    if (status === 400) return 'unsupported';
    return 'invalid_response';
}

// ==================== session token cache ====================

interface CachedSession {
    token: string;
    expiresAt: number;
}

interface PatchmonSessionState {
    sessions: Map<string, CachedSession>;
    inflight: Map<string, Promise<string>>;
    pause: { key: string; until: number; code: PatchmonErrorCode } | null;
}

function getState(): PatchmonSessionState {
    const scoped = globalThis as typeof globalThis & { __patchmonState?: PatchmonSessionState };
    if (!scoped.__patchmonState) {
        scoped.__patchmonState = {
            sessions: new Map(),
            inflight: new Map(),
            pause: null,
        };
    }
    return scoped.__patchmonState;
}

/** Only for tests: forget the cached token, inflight logins and the pause. */
export function resetPatchmonCaches(): void {
    const state = getState();
    state.sessions.clear();
    state.inflight.clear();
    state.pause = null;
}

function sessionKey(config: PatchmonConfig): string {
    return createHash('sha256')
        .update([config.url, config.username, config.password].join('\u0000'), 'utf-8')
        .digest('hex');
}

function readConfigured(config: PatchmonConfig): boolean {
    return !!(config.url && config.apiKey && config.apiSecret);
}

function updateConfigured(config: PatchmonConfig): boolean {
    return readConfigured(config) && !!(config.username && config.password);
}

function basicAuth(user: string, secret: string): string {
    return `Basic ${Buffer.from(`${user}:${secret}`, 'utf-8').toString('base64')}`;
}

function setLoginPause(config: PatchmonConfig, code: PatchmonErrorCode): void {
    getState().pause = {
        key: sessionKey(config),
        until: Date.now() + LOGIN_PAUSE_MS,
        code,
    };
}

async function doLogin(config: PatchmonConfig): Promise<string> {
    let response: HttpResult;
    try {
        response = await patchmonRequest(`${baseUrl(config)}/auth/login`, {
            method: 'POST',
            config,
            body: JSON.stringify({ username: config.username, password: config.password }),
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
            },
        });
    } catch (error) {
        throw new PatchmonError(mapPatchmonError(error));
    }

    if (response.status === 401) {
        setLoginPause(config, 'login_failed');
        throw new PatchmonError('login_failed', response.status);
    }
    if (response.status === 423 || response.status === 429) {
        setLoginPause(config, 'locked');
        throw new PatchmonError('locked', response.status);
    }
    if (response.status === 403) {
        throw new PatchmonError('forbidden', response.status);
    }
    if (response.status < 200 || response.status >= 300) {
        throw new PatchmonError('invalid_response', response.status);
    }

    const parsed = asRecord(parseJson(response.body));
    if (!parsed) throw new PatchmonError('invalid_response');

    if (parsed.requiresTfa === true) {
        setLoginPause(config, 'tfa_required');
        throw new PatchmonError('tfa_required', response.status);
    }

    const token = cleanText(parsed.token, 8192);
    if (!token) throw new PatchmonError('invalid_response');

    const expiresIn =
        typeof parsed.expires_in === 'number' && Number.isFinite(parsed.expires_in)
            ? parsed.expires_in
            : null;
    const ttlMs = expiresIn !== null && expiresIn > 0 ? expiresIn * 1000 : DEFAULT_TOKEN_TTL_MS;
    getState().sessions.set(sessionKey(config), { token, expiresAt: Date.now() + ttlMs });
    return token;
}

async function login(config: PatchmonConfig): Promise<string> {
    const key = sessionKey(config);
    const state = getState();

    if (state.pause && state.pause.key === key && Date.now() < state.pause.until) {
        throw new PatchmonError(state.pause.code);
    }
    if (state.pause && state.pause.key !== key) {
        // A changed config resets the pause.
        state.pause = null;
    }

    const existing = state.inflight.get(key);
    if (existing) return existing;

    const promise = doLogin(config).finally(() => {
        if (state.inflight.get(key) === promise) state.inflight.delete(key);
    });
    state.inflight.set(key, promise);
    return promise;
}

async function getToken(config: PatchmonConfig, force: boolean): Promise<string> {
    if (!updateConfigured(config)) throw new PatchmonError('update_not_configured');
    const key = sessionKey(config);
    const cached = getState().sessions.get(key);
    if (!force && cached && Date.now() < cached.expiresAt - TOKEN_REFRESH_MS) {
        return cached.token;
    }
    return login(config);
}

function invalidateToken(config: PatchmonConfig): void {
    getState().sessions.delete(sessionKey(config));
}

async function basicRequest(config: PatchmonConfig, path: string): Promise<HttpResult> {
    if (!readConfigured(config)) throw new PatchmonError('not_configured');
    let response: HttpResult;
    try {
        response = await patchmonRequest(`${baseUrl(config)}${path}`, {
            method: 'GET',
            config,
            headers: {
                Authorization: basicAuth(config.apiKey, config.apiSecret),
                Accept: 'application/json',
            },
        });
    } catch (error) {
        throw new PatchmonError(mapPatchmonError(error));
    }
    if (response.status < 200 || response.status >= 300) {
        throw new PatchmonError(codeFromStatus(response.status), response.status);
    }
    return response;
}

async function bearerRequest(
    config: PatchmonConfig,
    method: 'GET' | 'POST',
    path: string,
    body?: unknown,
    options: { isTrigger?: boolean } = {}
): Promise<HttpResult> {
    if (!updateConfigured(config)) throw new PatchmonError('update_not_configured');

    const send = async (token: string): Promise<HttpResult> => {
        try {
            return await patchmonRequest(`${baseUrl(config)}${path}`, {
                method,
                config,
                ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
                headers: {
                    Authorization: `Bearer ${token}`,
                    Accept: 'application/json',
                    ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
                },
            });
        } catch (error) {
            // Network failures propagate without retry: for a trigger the run
            // may already have started, so its mapping is trigger-specific.
            // Login failures come from getToken, never from here.
            throw new PatchmonError(
                options.isTrigger ? mapTriggerNetworkError(error) : mapPatchmonError(error)
            );
        }
    };

    let response = await send(await getToken(config, false));

    // A token can expire or be revoked; refresh exactly once, only on 401.
    if (response.status === 401) {
        invalidateToken(config);
        response = await send(await getToken(config, true));
    }

    if (options.isTrigger && response.status >= 500) {
        throw new PatchmonError('unknown_result', response.status);
    }
    if (response.status < 200 || response.status >= 300) {
        throw new PatchmonError(codeFromStatus(response.status), response.status);
    }
    return response;
}

// ==================== parsing ====================

export function parseHostsResponse(raw: unknown): PatchmonHost[] {
    const root = asRecord(raw);
    if (!root || !Array.isArray(root.hosts)) return [];

    const hosts: PatchmonHost[] = [];
    for (const item of root.hosts) {
        const row = asRecord(item);
        if (!row) continue;
        const id = cleanText(row.id, 64);
        if (!id) continue;
        hosts.push({
            id,
            friendlyName: cleanText(row.friendly_name, 200),
            hostname: cleanText(row.hostname, 200),
            ip: cleanText(row.ip, 64),
            osType: cleanText(row.os_type, 120),
            osVersion: cleanText(row.os_version, 120),
            lastUpdate: parseTime(row.last_update),
            effectiveStatus: cleanText(row.effective_status, 60),
            needsReboot: row.needs_reboot === true,
            updatesCount: numberOrZero(row.updates_count),
            securityUpdatesCount: numberOrZero(row.security_updates_count),
            totalPackages: numberOrZero(row.total_packages),
        });
    }
    return hosts;
}

export function parsePackagesResponse(raw: unknown): PatchmonHostPackages {
    const root = asRecord(raw);
    if (!root || !Array.isArray(root.packages)) return { host: '', packages: [], total: 0 };

    const packages: PatchmonPackage[] = [];
    for (const item of root.packages) {
        const row = asRecord(item);
        if (!row) continue;
        const name = cleanText(row.name, 256);
        if (!name) continue;
        packages.push({
            name,
            currentVersion: cleanText(row.current_version, 120),
            availableVersion: cleanText(row.available_version, 120),
            needsUpdate: row.needs_update === true,
            isSecurityUpdate: row.is_security_update === true,
            description: cleanText(row.description, 1000),
        });
    }
    return {
        host: cleanText(root.host, 200),
        packages,
        total: typeof root.total === 'number' ? numberOrZero(root.total) : packages.length,
    };
}

export function normalizePatchmonRunStatus(value: unknown): PatchmonRunStatus | 'unknown' {
    const text = typeof value === 'string' ? value.trim() : '';
    return (PATCHMON_RUN_STATUSES as readonly string[]).includes(text)
        ? (text as PatchmonRunStatus)
        : 'unknown';
}

export function isPatchmonRunTerminal(status: PatchmonRunStatus | 'unknown'): boolean {
    return (PATCHMON_RUN_TERMINAL_STATUSES as readonly string[]).includes(status);
}

export function parseRunResponse(raw: unknown): PatchmonRun | null {
    const root = asRecord(raw);
    if (!root) return null;
    const id = cleanText(root.id, 64);
    if (!id) return null;
    return {
        id,
        hostId: cleanText(root.host_id, 64),
        status: normalizePatchmonRunStatus(root.status),
        errorMessage: cleanText(root.error_message, 500),
        shellOutput: cleanShellOutput(root.shell_output),
        startedAt: parseTime(root.started_at),
        completedAt: parseTime(root.completed_at),
        rebootRequired: root.reboot_required === true,
        // The API returns an array of package names (or omits the field).
        packagesAffected: Array.isArray(root.packages_affected)
            ? root.packages_affected.length
            : 0,
    };
}

export function parseHostDetailsResponse(raw: unknown): PatchmonHostDetails | null {
    const root = asRecord(raw);
    if (!root) return null;
    const disks: PatchmonDisk[] = [];
    if (Array.isArray(root.disk_details)) {
        for (const item of root.disk_details) {
            const row = asRecord(item);
            if (!row) continue;
            const mountpoint = cleanText(row.mountpoint, 200);
            const name = cleanText(row.name, 200);
            if (!mountpoint && !name) continue;
            disks.push({
                mountpoint,
                name,
                sizeText: cleanText(row.size, 200),
                usedPercent: parseDiskUsedPercent(row.size),
            });
        }
    }
    return {
        architecture: cleanText(root.architecture, 120),
        kernelVersion: cleanText(root.kernel_version, 120),
        installedKernelVersion: cleanText(root.installed_kernel_version, 120),
        systemUptime: cleanText(root.system_uptime, 200),
        bootTime: parseTime(root.boot_time),
        cpuModel: cleanText(root.cpu_model, 200),
        cpuCores: numberOrZero(root.cpu_cores),
        ramInstalled:
            typeof root.ram_installed === 'number' &&
            Number.isFinite(root.ram_installed) &&
            root.ram_installed >= 0
                ? root.ram_installed
                : 0,
        needsReboot: root.needs_reboot === true,
        rebootReason: cleanText(root.reboot_reason, 1000),
        disks,
    };
}

export function parseHostRunsResponse(raw: unknown): PatchmonHostRun[] {
    const root = asRecord(raw);
    if (!root || !Array.isArray(root.runs)) return [];
    const runs: PatchmonHostRun[] = [];
    for (const item of root.runs) {
        const row = asRecord(item);
        if (!row) continue;
        const id = cleanText(row.id, 64);
        if (!id) continue;
        runs.push({
            id,
            hostId: cleanText(row.host_id, 64),
            patchType:
                row.patch_type === 'patch_all' || row.patch_type === 'patch_package'
                    ? row.patch_type
                    : 'unknown',
            status: normalizePatchmonRunStatus(row.status),
            errorMessage: cleanText(row.error_message, 500),
            createdAt: parseTime(row.created_at),
            startedAt: parseTime(row.started_at),
            completedAt: parseTime(row.completed_at),
            scheduledAt: parseTime(row.scheduled_at),
            triggeredByUsername: cleanText(row.triggered_by_username, 120),
            packageCount: Array.isArray(row.package_names) ? row.package_names.length : null,
        });
    }
    return runs;
}

export function parseTriggerResponse(raw: unknown): PatchmonTriggerResult {
    const root = asRecord(raw);
    if (!root) throw new PatchmonError('invalid_response');
    const runId = cleanText(root.patch_run_id, 64);
    if (!runId) throw new PatchmonError('invalid_response');
    return {
        runId,
        queued: root.queued === true,
        runAt: parseTime(root.run_at),
    };
}

// ==================== package selection ====================

export type PatchmonSelectionResult =
    | { ok: true; names: string[]; patchType: 'patch_package' | 'patch_all' }
    | {
          ok: false;
          error: 'packages_changed' | 'nothing_to_update' | 'invalid_package' | 'too_many_packages';
      };

/**
 * Pure selection for an update request: the server reloads the package list
 * and only starts a run when the selected set matches what the user saw.
 */
export function selectPatchmonPackages(
    packages: readonly PatchmonPackage[],
    scope: PatchmonUpdateScope,
    expected: readonly unknown[]
): PatchmonSelectionResult {
    const seen = new Set<string>();
    const names: string[] = [];
    for (const pkg of packages) {
        if (!pkg.needsUpdate) continue;
        if (scope === 'security' && !pkg.isSecurityUpdate) continue;
        if (!seen.has(pkg.name)) {
            seen.add(pkg.name);
            names.push(pkg.name);
        }
    }

    if (names.length === 0) return { ok: false, error: 'nothing_to_update' };

    const expectedNames = new Set(
        expected.filter((value): value is string => typeof value === 'string')
    );
    const changed =
        expectedNames.size !== seen.size ||
        [...seen].some(name => !expectedNames.has(name));
    if (changed) return { ok: false, error: 'packages_changed' };

    if (scope === 'security') {
        if (names.some(name => name.length > 256 || !PACKAGE_NAME_PATTERN.test(name))) {
            return { ok: false, error: 'invalid_package' };
        }
        if (names.length > 100) return { ok: false, error: 'too_many_packages' };
        return { ok: true, names, patchType: 'patch_package' };
    }
    return { ok: true, names: [], patchType: 'patch_all' };
}

// ==================== API calls ====================

export async function fetchPatchmonHosts(config: PatchmonConfig): Promise<PatchmonHost[]> {
    const response = await basicRequest(config, '/api/hosts?include=stats');
    const raw = parseJson(response.body);
    const root = asRecord(raw);
    if (!root || !Array.isArray(root.hosts)) throw new PatchmonError('invalid_response');
    return parseHostsResponse(raw);
}

export async function fetchPatchmonPackages(
    config: PatchmonConfig,
    hostId: string
): Promise<PatchmonHostPackages> {
    const response = await basicRequest(
        config,
        `/api/hosts/${encodeURIComponent(hostId)}/packages?updates_only=true`
    );
    const raw = parseJson(response.body);
    const root = asRecord(raw);
    if (!root || !Array.isArray(root.packages)) throw new PatchmonError('invalid_response');
    return parsePackagesResponse(raw);
}

export async function fetchPatchmonHostDetails(
    config: PatchmonConfig,
    hostId: string
): Promise<PatchmonHostDetails> {
    const response = await basicRequest(
        config,
        `/api/hosts/${encodeURIComponent(hostId)}/system`
    );
    const details = parseHostDetailsResponse(parseJson(response.body));
    if (!details) throw new PatchmonError('invalid_response');
    return details;
}

export async function fetchPatchmonHostRuns(
    config: PatchmonConfig,
    hostId: string
): Promise<PatchmonHostRun[]> {
    const response = await bearerRequest(
        config,
        'GET',
        `/patching/runs?host_id=${encodeURIComponent(hostId)}&limit=20`
    );
    const raw = parseJson(response.body);
    const root = asRecord(raw);
    if (!root || !Array.isArray(root.runs)) throw new PatchmonError('invalid_response');
    // shell_output is deliberately never returned by this list call.
    return parseHostRunsResponse(raw);
}

export async function triggerPatchmonUpdate(
    config: PatchmonConfig,
    params: { hostId: string; scope: PatchmonUpdateScope; names: readonly string[] }
): Promise<PatchmonTriggerResult> {
    const body: Record<string, unknown> =
        params.scope === 'security'
            ? {
                  host_id: params.hostId,
                  patch_type: 'patch_package',
                  package_names: [...params.names],
                  schedule_override: 'immediate',
              }
            : {
                  host_id: params.hostId,
                  patch_type: 'patch_all',
                  schedule_override: 'immediate',
              };
    const response = await bearerRequest(config, 'POST', '/patching/trigger', body, {
        isTrigger: true,
    });
    // A 2xx answer without a usable run id is ambiguous: the run may have
    // started, so report an unknown result instead of a plain parse error.
    try {
        return parseTriggerResponse(parseJson(response.body));
    } catch {
        throw new PatchmonError('unknown_result');
    }
}

export async function getPatchmonRun(
    config: PatchmonConfig,
    runId: string
): Promise<PatchmonRun> {
    const response = await bearerRequest(config, 'GET', `/patching/runs/${encodeURIComponent(runId)}`);
    const run = parseRunResponse(parseJson(response.body));
    if (!run) throw new PatchmonError('invalid_response');
    return run;
}

export interface PatchmonPartResult {
    ok: boolean;
    code?: PatchmonErrorCode;
    configured?: boolean;
}

export async function testPatchmonRead(config: PatchmonConfig): Promise<PatchmonPartResult> {
    if (!readConfigured(config)) return { ok: false, code: 'not_configured', configured: false };
    try {
        await fetchPatchmonHosts(config);
        return { ok: true, configured: true };
    } catch (error) {
        return { ok: false, code: toPatchmonCode(error), configured: true };
    }
}

export async function testPatchmonLogin(config: PatchmonConfig): Promise<PatchmonPartResult> {
    if (!updateConfigured(config)) {
        return { ok: false, code: 'update_not_configured', configured: false };
    }
    try {
        await login(config);
        return { ok: true, configured: true };
    } catch (error) {
        return { ok: false, code: toPatchmonCode(error), configured: true };
    }
}
