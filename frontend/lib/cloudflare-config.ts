// Cloudflare credentials storage (server only).
// The config file lives in the persistent data volume so that the DynDNS
// background job and the API routes always read the same, current credentials.

import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';

export interface CloudflareCredentials {
    authType: 'token' | 'key';
    email?: string;
    apiToken?: string;
    apiKey?: string;
}

const DOCKER_CONFIG_PATH = '/app/data_mount/cloudflare-config.json';

export function getCloudflareConfigPath(): string {
    if (typeof window !== 'undefined') {
        throw new Error('Cloudflare config can only be accessed server-side');
    }
    // Docker environment
    if (existsSync('/app/data_mount')) {
        return DOCKER_CONFIG_PATH;
    }
    // Local development: data dir is one level up from frontend/
    return path.resolve(process.cwd(), '..', 'data', 'cloudflare-config.json');
}

export function isConfigured(cfg: CloudflareCredentials | null | undefined): cfg is CloudflareCredentials {
    if (!cfg) return false;
    if (cfg.authType === 'key') {
        return !!(cfg.apiKey && cfg.email);
    }
    return !!cfg.apiToken;
}

export async function loadCloudflareConfig(): Promise<CloudflareCredentials | null> {
    const cfg = await readStoredCloudflareConfig();
    return isConfigured(cfg) ? cfg : null;
}

/**
 * Reads whatever is stored - even if it is incomplete or not usable yet.
 * Used by the settings API so that partially filled forms do not drop secrets.
 */
export async function readStoredCloudflareConfig(): Promise<CloudflareCredentials> {
    const empty: CloudflareCredentials = { authType: 'token' };
    const configPath = getCloudflareConfigPath();
    let raw: string;
    try {
        raw = await fs.readFile(configPath, 'utf-8');
    } catch {
        // Missing file is not an error: Cloudflare is simply not configured yet.
        return empty;
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch (err) {
        console.error('[Cloudflare] Failed to parse config file:', err);
        return empty;
    }

    if (!parsed || typeof parsed !== 'object') return empty;

    const data = parsed as Record<string, unknown>;
    return {
        authType: data.authType === 'key' ? 'key' : 'token',
        email: typeof data.email === 'string' && data.email ? data.email : undefined,
        apiToken: typeof data.apiToken === 'string' && data.apiToken ? data.apiToken : undefined,
        apiKey: typeof data.apiKey === 'string' && data.apiKey ? data.apiKey : undefined,
    };
}

export async function saveCloudflareConfig(cfg: CloudflareCredentials): Promise<void> {
    const configPath = getCloudflareConfigPath();
    await fs.mkdir(path.dirname(configPath), { recursive: true });
    const payload = {
        email: cfg.email ?? '',
        apiToken: cfg.apiToken ?? '',
        apiKey: cfg.apiKey ?? '',
        authType: cfg.authType === 'key' ? 'key' : 'token',
    };
    await fs.writeFile(configPath, JSON.stringify(payload, null, 2), { encoding: 'utf-8', mode: 0o600 });
    // writeFile's mode only applies to new files; tighten existing ones too.
    await fs.chmod(configPath, 0o600).catch(() => undefined);
}
