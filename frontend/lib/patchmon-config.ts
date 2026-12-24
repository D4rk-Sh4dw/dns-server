// PatchMon connection settings (server only).
//
// Same rules as wazuh-config.ts: a pure merge validates the user input,
// secrets never leave the server (`toPublicPatchmonConfig` is the only
// browser-safe shape) and the file is written 0600 through a temp file.
//
// Secret semantics: an absent or empty value keeps the stored secret, an
// explicit null deletes it and any other non-empty string replaces it. When
// the origin of the URL changes, the kept apiSecret and password are dropped:
// a stored credential must never be sent to a different host. Changing the
// username without a new password drops the kept password, and changing the
// apiKey without a new apiSecret drops the kept apiSecret.
//
// The module only imports the PatchMon types at compile time, so `node --test`
// can load it through type stripping.

import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import { isIP } from 'node:net';
import { X509Certificate } from 'node:crypto';

import type { PatchmonConfig } from './patchmon-types';

export type PatchmonConfigErrorCode =
    | 'invalid_url'
    | 'invalid_api_key'
    | 'invalid_username'
    | 'invalid_ca';

/** Browser-safe view: never contains an apiSecret, password or the CA itself. */
export interface PublicPatchmonConfig {
    url: string;
    apiKey: string;
    hasApiSecret: boolean;
    username: string;
    hasPassword: boolean;
    hasCa: boolean;
    skipTlsVerify: boolean;
}

export type PatchmonMergeResult = { config: PatchmonConfig } | { error: PatchmonConfigErrorCode };

const MAX_CA_BYTES = 32 * 1024;

const DOCKER_CONFIG_PATH = '/app/config_mount/patchmon.json';

export function getPatchmonConfigPath(): string {
    if (typeof window !== 'undefined') {
        throw new Error('PatchMon config can only be accessed server-side');
    }
    if (existsSync('/app/config_mount')) {
        return DOCKER_CONFIG_PATH;
    }
    return path.resolve(process.cwd(), '..', 'config', 'patchmon.json');
}

export function getDefaultPatchmonConfig(): PatchmonConfig {
    return {
        url: '',
        apiKey: '',
        apiSecret: '',
        username: '',
        password: '',
        caPem: '',
        skipTlsVerify: false,
    };
}

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function cloneConfig(config: PatchmonConfig): PatchmonConfig {
    return {
        url: config.url ?? '',
        apiKey: config.apiKey ?? '',
        apiSecret: config.apiSecret ?? '',
        username: config.username ?? '',
        password: config.password ?? '',
        caPem: config.caPem ?? '',
        skipTlsVerify: config.skipTlsVerify === true,
    };
}

function readString(value: unknown): string | undefined {
    return typeof value === 'string' ? value.trim() : undefined;
}

type SecretInput = 'keep' | 'delete' | { value: string };

function readSecret(value: unknown): SecretInput {
    if (value === null) return 'delete';
    if (typeof value !== 'string') return 'keep';
    const trimmed = value.trim();
    return trimmed ? { value: trimmed } : 'keep';
}

/** RFC 1918 plus loopback: a literal private IPv4 address. */
export function isPrivateIpv4Address(hostname: string): boolean {
    if (isIP(hostname) !== 4) return false;
    const parts = hostname.split('.').map(part => Number(part));
    if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255)) {
        return false;
    }
    const [a, b] = parts;
    if (a === 10 || a === 127) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    return false;
}

/**
 * https with any host, or http only for a literal private IPv4 address.
 * No credentials, query or fragment. Trailing slashes and a trailing
 * `/api/v1` are removed by `normalizePatchmonUrl` before this runs.
 */
export function isValidPatchmonUrl(value: string): boolean {
    if (!value) return false;
    try {
        const url = new URL(value);
        if (url.username || url.password) return false;
        if (url.search || url.hash) return false;
        if (!url.hostname) return false;
        if (url.protocol === 'https:') return true;
        if (url.protocol === 'http:') return isPrivateIpv4Address(url.hostname);
        return false;
    } catch {
        return false;
    }
}

/** Removes trailing slashes and a trailing `/api/v1` (in any order). */
export function normalizePatchmonUrl(value: string): string {
    let result = value.trim().replace(/\/+$/, '');
    if (result.endsWith('/api/v1')) {
        result = result.slice(0, -'/api/v1'.length).replace(/\/+$/, '');
    }
    return result;
}

function originOf(url: string | undefined): string | null {
    if (!url) return null;
    try {
        return new URL(url).origin;
    } catch {
        return null;
    }
}

/** True when the PEM holds at least one certificate and every certificate parses. */
export function isValidCaPem(value: string): boolean {
    if (!value || Buffer.byteLength(value, 'utf-8') > MAX_CA_BYTES) return false;
    if (/\u0000/.test(value)) return false;
    const blocks = value.match(
        /-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g
    );
    if (!blocks || blocks.length === 0) return false;
    for (const block of blocks) {
        try {
            new X509Certificate(block);
        } catch {
            return false;
        }
    }
    return true;
}

/**
 * Merges user input into the stored config and validates the result.
 * Pure: never touches the disk and never mutates its arguments.
 */
export function mergePatchmonConfig(
    stored: PatchmonConfig | null,
    input: unknown
): PatchmonMergeResult {
    const base = stored ? cloneConfig(stored) : getDefaultPatchmonConfig();
    const data = asRecord(input) ?? {};

    const urlInput = readString(data.url);
    const url = normalizePatchmonUrl(urlInput === undefined ? base.url : urlInput);
    if (!isValidPatchmonUrl(url)) return { error: 'invalid_url' };

    const apiKeyInput = readString(data.apiKey);
    const apiKey = apiKeyInput === undefined ? base.apiKey : apiKeyInput;
    if (!apiKey || apiKey.length > 128) return { error: 'invalid_api_key' };

    const usernameInput = readString(data.username);
    const username = usernameInput === undefined ? base.username : usernameInput;
    if (username.length > 128) return { error: 'invalid_username' };

    // Never keep a stored credential for a different host.
    const originChanged = originOf(url) !== originOf(base.url);
    const apiKeyChanged = apiKey !== base.apiKey;
    const usernameChanged = username !== base.username;

    const apiSecretInput = readSecret(data.apiSecret);
    let apiSecret = base.apiSecret;
    if (apiSecretInput === 'delete') {
        apiSecret = '';
    } else if (apiSecretInput !== 'keep') {
        apiSecret = apiSecretInput.value;
    } else if (originChanged || apiKeyChanged) {
        apiSecret = '';
    }

    const passwordInput = readSecret(data.password);
    let password = base.password;
    if (passwordInput === 'delete') {
        password = '';
    } else if (passwordInput !== 'keep') {
        password = passwordInput.value;
    } else if (originChanged || usernameChanged) {
        password = '';
    }

    let caPem = base.caPem;
    if (data.caPem === null) {
        caPem = '';
    } else if (typeof data.caPem === 'string' && data.caPem.trim()) {
        caPem = data.caPem.trim();
        if (!isValidCaPem(caPem)) return { error: 'invalid_ca' };
    }

    return {
        config: {
            url,
            apiKey,
            apiSecret,
            username,
            password,
            caPem,
            skipTlsVerify:
                typeof data.skipTlsVerify === 'boolean'
                    ? data.skipTlsVerify
                    : base.skipTlsVerify === true,
        },
    };
}

/** Browser-safe view: only flags, never an apiSecret, password or the CA text. */
export function toPublicPatchmonConfig(
    config: PatchmonConfig | null
): PublicPatchmonConfig {
    return {
        url: config?.url ?? '',
        apiKey: config?.apiKey ?? '',
        hasApiSecret: !!config?.apiSecret,
        username: config?.username ?? '',
        hasPassword: !!config?.password,
        hasCa: !!config?.caPem,
        skipTlsVerify: config?.skipTlsVerify === true,
    };
}

/** Reading the host list needs url + apiKey + apiSecret. */
export function isPatchmonReadConfigured(config: PatchmonConfig | null): boolean {
    return !!(config?.url && config.apiKey && config.apiSecret);
}

/** Starting updates additionally needs a PatchMon user with a password. */
export function isPatchmonUpdateConfigured(config: PatchmonConfig | null): boolean {
    return isPatchmonReadConfigured(config) && !!(config?.username && config.password);
}

/**
 * Validates a persisted config. Returns null for "not configured" (missing
 * file, garbage, or the read credentials are incomplete); the user/password
 * may be absent, then only reading works.
 */
function parseStoredConfig(raw: unknown): PatchmonConfig | null {
    const data = asRecord(raw);
    if (!data) return null;

    const url = normalizePatchmonUrl(typeof data.url === 'string' ? data.url : '');
    if (!isValidPatchmonUrl(url)) return null;

    const apiKey = typeof data.apiKey === 'string' ? data.apiKey.trim() : '';
    const apiSecret = typeof data.apiSecret === 'string' ? data.apiSecret : '';
    if (!apiKey || !apiSecret) return null;

    const username = typeof data.username === 'string' ? data.username.trim() : '';
    if (username.length > 128) return null;
    const password = typeof data.password === 'string' ? data.password : '';

    const caText = typeof data.caPem === 'string' ? data.caPem.trim() : '';
    const caPem = caText && isValidCaPem(caText) ? caText : '';

    return {
        url,
        apiKey,
        apiSecret,
        username,
        password,
        caPem,
        skipTlsVerify: data.skipTlsVerify === true,
    };
}

/**
 * Reads the stored connection. A missing, incomplete or corrupt file means
 * "not configured"; any other read error is thrown.
 */
export async function loadPatchmonConfig(
    filePath: string = getPatchmonConfigPath()
): Promise<PatchmonConfig | null> {
    let raw: string;
    try {
        raw = await fs.readFile(filePath, 'utf-8');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw error;
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        // Never log the parser error: its message contains the file content,
        // and that content holds the secrets.
        console.error('[PatchMon] Config file is not valid JSON');
        return null;
    }

    return parseStoredConfig(parsed);
}

export async function savePatchmonConfig(
    config: PatchmonConfig,
    filePath: string = getPatchmonConfigPath()
): Promise<void> {
    await fs.mkdir(path.dirname(filePath), { recursive: true });

    const tempPath = `${filePath}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
    await fs.writeFile(tempPath, JSON.stringify(config, null, 2), {
        encoding: 'utf-8',
        mode: 0o600,
    });
    await fs.chmod(tempPath, 0o600).catch(() => undefined);
    await fs.rename(tempPath, filePath);
    await fs.chmod(filePath, 0o600).catch(() => undefined);
}
