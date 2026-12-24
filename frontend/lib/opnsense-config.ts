// OPNsense connection settings (server only).
//
// Modelled on notification-config.ts: a pure merge validates the user input,
// secrets never leave the server (`toPublicOpnsenseConfig` is the only
// browser-safe shape) and the file is written 0600 through a temp file.
//
// Secret semantics: an absent or empty value keeps the stored secret, an
// explicit null deletes it and any other non-empty string replaces it. When
// the origin of the URL changes, kept credentials are dropped: a stored API
// secret must never be sent to a different host.
//
// The module has no runtime import of another local module, so `node --test`
// can load it through type stripping.

import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';

import type { OPNsenseConfig } from './opnsense';

export type OpnsenseErrorCode =
    | 'invalid_url'
    | 'invalid_backend'
    | 'invalid_alias'
    | 'alias_conflict';

export type OpnsenseMergeResult =
    | { config: OPNsenseConfig }
    | { error: OpnsenseErrorCode };

/** Browser-safe view: never contains the API key or secret. */
export interface PublicOpnsenseConfig {
    url: string;
    backend: OPNsenseConfig['backend'];
    skip_ssl_verify: boolean;
    blockAlias: string;
    attackerAlias: string;
    hasKey: boolean;
    hasSecret: boolean;
}

const BLOCK_ALIAS_PATTERN = /^[A-Za-z][A-Za-z0-9_]{0,31}$/;

const DOCKER_CONFIG_PATH = '/app/config_mount/opnsense.json';

export function getOpnsenseConfigPath(): string {
    if (typeof window !== 'undefined') {
        throw new Error('OPNsense config can only be accessed server-side');
    }
    if (existsSync('/app/config_mount')) {
        return DOCKER_CONFIG_PATH;
    }
    return path.resolve(process.cwd(), '..', 'config', 'opnsense.json');
}

export function getDefaultOpnsenseConfig(): OPNsenseConfig {
    return {
        url: '',
        key: '',
        secret: '',
        backend: 'kea',
        skip_ssl_verify: false,
        blockAlias: '',
        attackerAlias: '',
    };
}

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function cloneConfig(config: OPNsenseConfig): OPNsenseConfig {
    return {
        url: config.url,
        key: config.key,
        secret: config.secret,
        backend: config.backend,
        skip_ssl_verify: config.skip_ssl_verify === true,
        blockAlias: config.blockAlias ?? '',
        attackerAlias: config.attackerAlias ?? '',
    };
}

/** Returns the trimmed string, or undefined when the value is not a string. */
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

function parseHttpUrl(value: string): URL | null {
    if (!value) return null;
    try {
        const url = new URL(value);
        if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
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

/**
 * Merges user input into the stored config and validates the result.
 * Pure: never touches the disk and never mutates its arguments.
 */
export function mergeOpnsenseConfig(
    stored: OPNsenseConfig | null,
    input: unknown
): OpnsenseMergeResult {
    const base = stored ? cloneConfig(stored) : getDefaultOpnsenseConfig();
    const data = asRecord(input) ?? {};

    const urlInput = readString(data.url);
    const url = normalizeServerUrl(urlInput === undefined ? base.url : urlInput);
    if (!url || !parseHttpUrl(url)) return { error: 'invalid_url' };

    // Never keep a stored credential for a different host.
    const originChanged = originOf(url) !== originOf(base.url);

    const keyInput = readSecret(data.key);
    let key = base.key;
    if (keyInput === 'delete') {
        key = '';
    } else if (keyInput !== 'keep') {
        key = keyInput.value;
    } else if (originChanged) {
        key = '';
    }

    const secretInput = readSecret(data.secret);
    let secret = base.secret;
    if (secretInput === 'delete') {
        secret = '';
    } else if (secretInput !== 'keep') {
        secret = secretInput.value;
    } else if (originChanged) {
        secret = '';
    }

    let backend: OPNsenseConfig['backend'] = base.backend;
    if (data.backend !== undefined && data.backend !== null) {
        if (data.backend !== 'kea' && data.backend !== 'dnsmasq') {
            return { error: 'invalid_backend' };
        }
        backend = data.backend;
    }

    const aliasInput = readString(data.blockAlias);
    const blockAlias = aliasInput === undefined ? base.blockAlias ?? '' : aliasInput;
    // '' turns the feature off; a name must be a safe alias identifier.
    if (blockAlias && !BLOCK_ALIAS_PATTERN.test(blockAlias)) {
        return { error: 'invalid_alias' };
    }

    const attackerInput = readString(data.attackerAlias);
    const attackerAlias = attackerInput === undefined ? base.attackerAlias ?? '' : attackerInput;
    if (attackerAlias && !BLOCK_ALIAS_PATTERN.test(attackerAlias)) {
        return { error: 'invalid_alias' };
    }
    if (blockAlias && attackerAlias && blockAlias === attackerAlias) {
        return { error: 'alias_conflict' };
    }

    return {
        config: {
            url,
            key,
            secret,
            backend,
            skip_ssl_verify:
                typeof data.skip_ssl_verify === 'boolean'
                    ? data.skip_ssl_verify
                    : base.skip_ssl_verify === true,
            blockAlias,
            attackerAlias,
        },
    };
}

/** Browser-safe view: only flags, never a secret value. */
export function toPublicOpnsenseConfig(config: OPNsenseConfig | null): PublicOpnsenseConfig {
    return {
        url: config?.url ?? '',
        backend: config?.backend ?? 'kea',
        skip_ssl_verify: config?.skip_ssl_verify === true,
        blockAlias: config?.blockAlias ?? '',
        attackerAlias: config?.attackerAlias ?? '',
        hasKey: !!config?.key,
        hasSecret: !!config?.secret,
    };
}

/**
 * Validates a persisted config without the merge semantics of user input: a
 * hand-edited alias is dropped instead of disabling the whole connection.
 * Returns null for "not configured" (missing file, garbage, incomplete).
 */
function parseStoredConfig(raw: unknown): OPNsenseConfig | null {
    const data = asRecord(raw);
    if (!data) return null;

    const url = normalizeServerUrl(typeof data.url === 'string' ? data.url.trim() : '');
    if (!url || !parseHttpUrl(url)) return null;

    if (data.backend !== 'kea' && data.backend !== 'dnsmasq') return null;

    const key = typeof data.key === 'string' ? data.key : '';
    const secret = typeof data.secret === 'string' ? data.secret : '';
    if (!key || !secret) return null;

    const aliasText = typeof data.blockAlias === 'string' ? data.blockAlias.trim() : '';
    const blockAlias = aliasText && BLOCK_ALIAS_PATTERN.test(aliasText) ? aliasText : '';

    const attackerText = typeof data.attackerAlias === 'string' ? data.attackerAlias.trim() : '';
    let attackerAlias = attackerText && BLOCK_ALIAS_PATTERN.test(attackerText) ? attackerText : '';
    // The two aliases must stay distinct; drop the attacker one on conflict.
    if (attackerAlias && blockAlias && attackerAlias === blockAlias) attackerAlias = '';

    return {
        url,
        key,
        secret,
        backend: data.backend,
        skip_ssl_verify: data.skip_ssl_verify === true,
        blockAlias,
        attackerAlias,
    };
}

/**
 * Reads the stored connection. A missing, incomplete or corrupt file means
 * "not configured"; any other read error is thrown.
 */
export async function loadOpnsenseConfig(
    filePath: string = getOpnsenseConfigPath()
): Promise<OPNsenseConfig | null> {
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
        // and that content is the API secret.
        console.error('[OPNsense] Config file is not valid JSON');
        return null;
    }

    return parseStoredConfig(parsed);
}

export async function saveOpnsenseConfig(
    config: OPNsenseConfig,
    filePath: string = getOpnsenseConfigPath()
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
