// Wazuh connection settings (server only).
//
// Same rules as opnsense-config.ts: a pure merge validates the user input,
// secrets never leave the server (`toPublicWazuhConfig` is the only
// browser-safe shape) and the file is written 0600 through a temp file.
//
// Secret semantics: an absent or empty value keeps the stored secret, an
// explicit null deletes it and any other non-empty string replaces it. When
// the origin of the manager URL (or the indexer URL) changes, the kept
// password is dropped: a stored credential must never be sent to a different
// host.
//
// The module only imports the Wazuh types at compile time, so `node --test`
// can load it through type stripping.

import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import { isIP } from 'node:net';
import { X509Certificate } from 'node:crypto';

import type { WazuhConfig } from './wazuh-types';

export type WazuhConfigErrorCode =
    | 'invalid_api_url'
    | 'invalid_indexer_url'
    | 'invalid_api_user'
    | 'invalid_indexer_user'
    | 'invalid_indexer_credentials'
    | 'invalid_agent_address'
    | 'invalid_ca'
    | 'invalid_dashboard_url';

export type WazuhMergeResult = { config: WazuhConfig } | { error: WazuhConfigErrorCode };

/** Browser-safe view: never contains a password or the CA itself. */
export interface PublicWazuhConfig {
    apiUrl: string;
    apiUser: string;
    hasApiPassword: boolean;
    indexerUrl: string;
    indexerUser: string;
    hasIndexerPassword: boolean;
    hasCa: boolean;
    skipTlsVerify: boolean;
    agentAddress: string;
    /** Optional link to the Wazuh web interface. '' = not set. */
    dashboardUrl: string;
}

const MAX_CA_BYTES = 32 * 1024;

const DOCKER_CONFIG_PATH = '/app/config_mount/wazuh.json';

/** Host name per RFC 1123, without a trailing dot. */
const HOSTNAME_PATTERN =
    /^(?=.{1,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)(?:\.(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?))*$/;

export function getWazuhConfigPath(): string {
    if (typeof window !== 'undefined') {
        throw new Error('Wazuh config can only be accessed server-side');
    }
    if (existsSync('/app/config_mount')) {
        return DOCKER_CONFIG_PATH;
    }
    return path.resolve(process.cwd(), '..', 'config', 'wazuh.json');
}

export function getDefaultWazuhConfig(): WazuhConfig {
    return {
        apiUrl: '',
        apiUser: '',
        apiPassword: '',
        indexerUrl: '',
        indexerUser: '',
        indexerPassword: '',
        caPem: '',
        skipTlsVerify: false,
        agentAddress: '',
        dashboardUrl: '',
    };
}

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function cloneConfig(config: WazuhConfig): WazuhConfig {
    return {
        apiUrl: config.apiUrl,
        apiUser: config.apiUser,
        apiPassword: config.apiPassword,
        indexerUrl: config.indexerUrl ?? '',
        indexerUser: config.indexerUser ?? '',
        indexerPassword: config.indexerPassword ?? '',
        caPem: config.caPem ?? '',
        skipTlsVerify: config.skipTlsVerify === true,
        agentAddress: config.agentAddress ?? '',
        dashboardUrl: config.dashboardUrl ?? '',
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

function parseHttpsUrl(value: string): URL | null {
    if (!value) return null;
    try {
        const url = new URL(value);
        if (url.protocol !== 'https:') return null;
        // Credentials in the URL would end up in logs and error messages.
        if (url.username || url.password) return null;
        if (!url.hostname) return null;
        return url;
    } catch {
        return null;
    }
}

function normalizeServerUrl(value: string): string {
    return value.replace(/\/+$/, '');
}

function originOf(url: string | undefined): string | null {
    if (!url) return null;
    try {
        return new URL(url).origin;
    } catch {
        return null;
    }
}

/** Accepts an IP address (v4/v6) or a plain host name. Nothing else. */
export function isValidAgentAddress(value: string): boolean {
    const text = value.trim();
    if (!text || text.length > 253) return false;
    if (/[\u0000-\u0020\u007F-\u009F]/.test(text)) return false;

    const bare =
        text.startsWith('[') && text.endsWith(']') ? text.slice(1, -1) : text;
    if (isIP(bare) !== 0) return true;

    // A URL, a port or a path is not an address.
    if (/[/:@\\?#]/.test(text)) return false;
    return HOSTNAME_PATTERN.test(text);
}

/**
 * True when the PEM holds at least one certificate and every certificate in it
 * parses. Several certificates are allowed (root plus intermediates).
 */
export function isValidCaPem(value: string): boolean {
    if (!value || Buffer.byteLength(value, 'utf-8') > MAX_CA_BYTES) return false;
    if (/\u0000/.test(value)) return false;

    const blocks = value.match(
        /-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g
    );
    if (!blocks || blocks.length === 0) return false;

    for (const block of blocks) {
        try {
            // Throws for garbage, an unsupported key or a broken base64 body.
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
export function mergeWazuhConfig(
    stored: WazuhConfig | null,
    input: unknown
): WazuhMergeResult {
    const base = stored ? cloneConfig(stored) : getDefaultWazuhConfig();
    const data = asRecord(input) ?? {};

    const apiUrlInput = readString(data.apiUrl);
    const apiUrl = normalizeServerUrl(
        apiUrlInput === undefined ? base.apiUrl : apiUrlInput
    );
    if (!apiUrl || !parseHttpsUrl(apiUrl)) return { error: 'invalid_api_url' };

    const apiUserInput = readString(data.apiUser);
    const apiUser = apiUserInput === undefined ? base.apiUser : apiUserInput;
    if (!apiUser || apiUser.length > 128) return { error: 'invalid_api_user' };

    // Never keep a stored credential for a different host.
    const apiOriginChanged = originOf(apiUrl) !== originOf(base.apiUrl);

    const apiPasswordInput = readSecret(data.apiPassword);
    let apiPassword = base.apiPassword;
    if (apiPasswordInput === 'delete') {
        apiPassword = '';
    } else if (apiPasswordInput !== 'keep') {
        apiPassword = apiPasswordInput.value;
    } else if (apiOriginChanged) {
        apiPassword = '';
    }

    const indexerUrlInput = readString(data.indexerUrl);
    const indexerUrlRaw =
        indexerUrlInput === undefined ? base.indexerUrl : indexerUrlInput;
    // '' switches the indexer off: findings and vulnerabilities are then missing.
    const indexerUrl = indexerUrlRaw ? normalizeServerUrl(indexerUrlRaw) : '';
    if (indexerUrl && !parseHttpsUrl(indexerUrl)) {
        return { error: 'invalid_indexer_url' };
    }

    const indexerUserInput = readString(data.indexerUser);
    const indexerUser =
        indexerUserInput === undefined ? base.indexerUser : indexerUserInput;
    if (indexerUser.length > 128) return { error: 'invalid_indexer_user' };

    const indexerOriginChanged = originOf(indexerUrl) !== originOf(base.indexerUrl);

    const indexerPasswordInput = readSecret(data.indexerPassword);
    let indexerPassword = base.indexerPassword;
    if (indexerPasswordInput === 'delete') {
        indexerPassword = '';
    } else if (indexerPasswordInput !== 'keep') {
        indexerPassword = indexerPasswordInput.value;
    } else if (indexerOriginChanged) {
        indexerPassword = '';
    }

    if (!indexerUrl) {
        // Keep the user name for a later re-enable, but never a password that
        // belongs to no indexer.
        if (indexerPasswordInput === 'delete' || indexerOriginChanged) {
            indexerPassword = '';
        }
    }

    let caPem = base.caPem;
    if (data.caPem === null) {
        caPem = '';
    } else if (typeof data.caPem === 'string' && data.caPem.trim()) {
        caPem = data.caPem.trim();
        if (!isValidCaPem(caPem)) return { error: 'invalid_ca' };
    }

    const agentAddressInput = readString(data.agentAddress);
    const agentAddress =
        agentAddressInput === undefined ? base.agentAddress : agentAddressInput;
    if (!isValidAgentAddress(agentAddress)) return { error: 'invalid_agent_address' };

    const dashboardUrlInput = readString(data.dashboardUrl);
    const dashboardUrlRaw =
        dashboardUrlInput === undefined ? base.dashboardUrl : dashboardUrlInput;
    // '' switches the link off. Only a link: the server never requests it.
    const dashboardUrl = dashboardUrlRaw ? normalizeServerUrl(dashboardUrlRaw) : '';
    if (dashboardUrl) {
        const parsed = parseHttpsUrl(dashboardUrl);
        if (!parsed || parsed.search || parsed.hash) {
            return { error: 'invalid_dashboard_url' };
        }
    }

    return {
        config: {
            apiUrl,
            apiUser,
            apiPassword,
            indexerUrl,
            indexerUser,
            indexerPassword,
            caPem,
            skipTlsVerify:
                typeof data.skipTlsVerify === 'boolean'
                    ? data.skipTlsVerify
                    : base.skipTlsVerify === true,
            agentAddress,
            dashboardUrl,
        },
    };
}

/** Browser-safe view: only flags, never a password or the CA text. */
export function toPublicWazuhConfig(config: WazuhConfig | null): PublicWazuhConfig {
    return {
        apiUrl: config?.apiUrl ?? '',
        apiUser: config?.apiUser ?? '',
        hasApiPassword: !!config?.apiPassword,
        indexerUrl: config?.indexerUrl ?? '',
        indexerUser: config?.indexerUser ?? '',
        hasIndexerPassword: !!config?.indexerPassword,
        hasCa: !!config?.caPem,
        skipTlsVerify: config?.skipTlsVerify === true,
        agentAddress: config?.agentAddress ?? '',
        dashboardUrl: config?.dashboardUrl ?? '',
    };
}

/**
 * Validates a persisted config without the merge semantics of user input.
 * Returns null for "not configured" (missing file, garbage, incomplete).
 */
function parseStoredConfig(raw: unknown): WazuhConfig | null {
    const data = asRecord(raw);
    if (!data) return null;

    const apiUrl = normalizeServerUrl(
        typeof data.apiUrl === 'string' ? data.apiUrl.trim() : ''
    );
    if (!apiUrl || !parseHttpsUrl(apiUrl)) return null;

    const apiUser = typeof data.apiUser === 'string' ? data.apiUser.trim() : '';
    const apiPassword = typeof data.apiPassword === 'string' ? data.apiPassword : '';
    if (!apiUser || !apiPassword) return null;

    const agentAddress =
        typeof data.agentAddress === 'string' ? data.agentAddress.trim() : '';
    if (!isValidAgentAddress(agentAddress)) return null;

    const caText = typeof data.caPem === 'string' ? data.caPem.trim() : '';
    const caPem = caText && isValidCaPem(caText) ? caText : '';

    // A broken indexer section disables the indexer, it does not disable the
    // manager connection. The URL and user stay so the form can show them
    // after an origin change dropped the password.
    let indexerUrl = normalizeServerUrl(
        typeof data.indexerUrl === 'string' ? data.indexerUrl.trim() : ''
    );
    if (indexerUrl && !parseHttpsUrl(indexerUrl)) indexerUrl = '';
    const indexerUser =
        typeof data.indexerUser === 'string' ? data.indexerUser.trim() : '';
    const indexerPassword =
        typeof data.indexerPassword === 'string' ? data.indexerPassword : '';

    let dashboardUrl = normalizeServerUrl(
        typeof data.dashboardUrl === 'string' ? data.dashboardUrl.trim() : ''
    );
    if (dashboardUrl) {
        const parsed = parseHttpsUrl(dashboardUrl);
        if (!parsed || parsed.search || parsed.hash) dashboardUrl = '';
    }

    return {
        apiUrl,
        apiUser,
        apiPassword,
        indexerUrl,
        indexerUser,
        indexerPassword: indexerUrl ? indexerPassword : '',
        caPem,
        skipTlsVerify: data.skipTlsVerify === true,
        agentAddress,
        dashboardUrl,
    };
}

/**
 * Reads the stored connection. A missing, incomplete or corrupt file means
 * "not configured"; any other read error is thrown.
 */
export async function loadWazuhConfig(
    filePath: string = getWazuhConfigPath()
): Promise<WazuhConfig | null> {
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
        // and that content holds the passwords.
        console.error('[Wazuh] Config file is not valid JSON');
        return null;
    }

    return parseStoredConfig(parsed);
}

export async function saveWazuhConfig(
    config: WazuhConfig,
    filePath: string = getWazuhConfigPath()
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
