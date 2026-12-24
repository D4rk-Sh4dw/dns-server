// Notification configuration (server only).
// Stored in the persistent data volume next to the other config files.
// Secrets never leave the server: toPublicNotificationConfig() is the only
// shape that may be sent to the browser.

import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';

export type NotificationLanguage = 'en' | 'de';

export interface NotificationEvents {
    newDevice: boolean;
    backendDown: boolean;
    upstreamDown: boolean;
    dyndnsError: boolean;
    protectionPaused: boolean;
    securityIncident: boolean;
}

export interface NtfyChannelConfig {
    enabled: boolean;
    serverUrl: string;
    topic: string;
    token?: string;
}

export interface TelegramChannelConfig {
    enabled: boolean;
    botToken?: string;
    chatId: string;
}

export interface WebhookChannelConfig {
    enabled: boolean;
    url?: string;
    secret?: string;
}

export interface NotificationConfig {
    enabled: boolean;
    language: NotificationLanguage;
    events: NotificationEvents;
    protectionPausedHours: number;
    ntfy: NtfyChannelConfig;
    telegram: TelegramChannelConfig;
    webhook: WebhookChannelConfig;
}

export type NotificationErrorCode =
    | 'invalid_ntfy_url'
    | 'invalid_ntfy_topic'
    | 'invalid_telegram_token'
    | 'invalid_telegram_chat'
    | 'invalid_webhook_url'
    | 'invalid_hours'
    | 'no_channel';

export type MergeResult = { config: NotificationConfig } | { error: NotificationErrorCode };

export interface PublicNotificationConfig {
    enabled: boolean;
    language: NotificationLanguage;
    events: NotificationEvents;
    protectionPausedHours: number;
    ntfy: {
        enabled: boolean;
        serverUrl: string;
        topic: string;
        hasToken: boolean;
    };
    telegram: {
        enabled: boolean;
        chatId: string;
        hasBotToken: boolean;
    };
    webhook: {
        enabled: boolean;
        hasUrl: boolean;
        webhookHost: string;
        hasSecret: boolean;
    };
}

const DOCKER_CONFIG_PATH = '/app/data_mount/notification-config.json';

const NTFY_TOPIC_PATTERN = /^[-_A-Za-z0-9]{1,64}$/;
const TELEGRAM_TOKEN_PATTERN = /^\d+:[A-Za-z0-9_-]{20,}$/;
const TELEGRAM_CHAT_PATTERN = /^(-?\d{1,20}|@[A-Za-z0-9_]{5,64})$/;

export const DEFAULT_NTFY_SERVER = 'https://ntfy.sh';
export const DEFAULT_PROTECTION_PAUSED_HOURS = 2;

export function getNotificationConfigPath(): string {
    if (typeof window !== 'undefined') {
        throw new Error('Notification config can only be accessed server-side');
    }
    if (existsSync('/app/data_mount')) {
        return DOCKER_CONFIG_PATH;
    }
    return path.resolve(process.cwd(), '..', 'data', 'notification-config.json');
}

export function getDefaultNotificationConfig(): NotificationConfig {
    return {
        enabled: false,
        language: 'de',
        events: {
            newDevice: true,
            backendDown: true,
            upstreamDown: true,
            dyndnsError: true,
            protectionPaused: true,
            securityIncident: true,
        },
        protectionPausedHours: DEFAULT_PROTECTION_PAUSED_HOURS,
        ntfy: { enabled: false, serverUrl: DEFAULT_NTFY_SERVER, topic: '' },
        telegram: { enabled: false, chatId: '' },
        webhook: { enabled: false },
    };
}

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function cloneConfig(config: NotificationConfig): NotificationConfig {
    return {
        enabled: config.enabled,
        language: config.language,
        events: { ...config.events },
        protectionPausedHours: config.protectionPausedHours,
        ntfy: { ...config.ntfy },
        telegram: { ...config.telegram },
        webhook: { ...config.webhook },
    };
}

function readBoolean(value: unknown, fallback: boolean): boolean {
    return typeof value === 'boolean' ? value : fallback;
}

/** Returns the trimmed string, or undefined when the value is not a string. */
function readString(value: unknown): string | undefined {
    return typeof value === 'string' ? value.trim() : undefined;
}

type SecretInput = 'keep' | 'delete' | { value: string };

/**
 * Secret semantics: absent/empty keeps the stored value, explicit null deletes
 * it, any other non-empty string replaces it.
 */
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

function readHours(value: unknown, fallback: number): number | null {
    if (value === undefined || value === null) return fallback;
    const parsed = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) return null;
    if (parsed < 1 || parsed > 72) return null;
    return parsed;
}

/**
 * Merges user input into the stored config and validates the result.
 * Pure: never touches the disk and never mutates its arguments.
 */
export function mergeNotificationConfig(stored: NotificationConfig, input: unknown): MergeResult {
    const base = cloneConfig(stored);
    const data = asRecord(input) ?? {};

    const enabled = readBoolean(data.enabled, base.enabled);
    const language: NotificationLanguage =
        data.language === 'de' || data.language === 'en' ? data.language : base.language;

    const inputEvents = asRecord(data.events);
    const events: NotificationEvents = {
        newDevice: readBoolean(inputEvents?.newDevice, base.events.newDevice),
        backendDown: readBoolean(inputEvents?.backendDown, base.events.backendDown),
        upstreamDown: readBoolean(inputEvents?.upstreamDown, base.events.upstreamDown),
        dyndnsError: readBoolean(inputEvents?.dyndnsError, base.events.dyndnsError),
        protectionPaused: readBoolean(inputEvents?.protectionPaused, base.events.protectionPaused),
        // A config stored before this event existed has no key; the default is
        // "on", so incidents are not silently swallowed after an update.
        securityIncident: readBoolean(
            inputEvents?.securityIncident,
            base.events.securityIncident ?? true
        ),
    };

    const hours = readHours(data.protectionPausedHours, base.protectionPausedHours);
    if (hours === null) return { error: 'invalid_hours' };

    // ---- ntfy ----
    const inputNtfy = asRecord(data.ntfy) ?? {};
    const ntfyEnabled = readBoolean(inputNtfy.enabled, base.ntfy.enabled);
    const ntfyServerRaw = readString(inputNtfy.serverUrl);
    const ntfyServerUrl = normalizeServerUrl(ntfyServerRaw || base.ntfy.serverUrl || DEFAULT_NTFY_SERVER);
    const ntfyParsed = parseHttpUrl(ntfyServerUrl);
    if (!ntfyParsed) return { error: 'invalid_ntfy_url' };

    const ntfyTopicRaw = readString(inputNtfy.topic);
    const ntfyTopic = ntfyTopicRaw === undefined ? base.ntfy.topic : ntfyTopicRaw;
    if (ntfyTopic && !NTFY_TOPIC_PATTERN.test(ntfyTopic)) return { error: 'invalid_ntfy_topic' };
    if (ntfyEnabled && !ntfyTopic) return { error: 'invalid_ntfy_topic' };

    const ntfyTokenInput = readSecret(inputNtfy.token);
    let ntfyToken = base.ntfy.token;
    if (ntfyTokenInput === 'delete') {
        ntfyToken = undefined;
    } else if (ntfyTokenInput !== 'keep') {
        ntfyToken = ntfyTokenInput.value;
    } else if (originOf(ntfyServerUrl) !== originOf(base.ntfy.serverUrl)) {
        // Never send a stored token to a different host.
        ntfyToken = undefined;
    }
    if (!ntfyToken) ntfyToken = undefined;

    // ---- telegram ----
    const inputTelegram = asRecord(data.telegram) ?? {};
    const telegramEnabled = readBoolean(inputTelegram.enabled, base.telegram.enabled);
    const botTokenInput = readSecret(inputTelegram.botToken);
    let botToken = base.telegram.botToken;
    if (botTokenInput === 'delete') {
        botToken = undefined;
    } else if (botTokenInput !== 'keep') {
        botToken = botTokenInput.value;
    }
    if (!botToken) botToken = undefined;

    if (botTokenInput !== 'keep' && botToken && !TELEGRAM_TOKEN_PATTERN.test(botToken)) {
        return { error: 'invalid_telegram_token' };
    }
    if (telegramEnabled) {
        if (!botToken || !TELEGRAM_TOKEN_PATTERN.test(botToken)) return { error: 'invalid_telegram_token' };
    }

    const chatIdRaw = readString(inputTelegram.chatId);
    const chatId = chatIdRaw === undefined ? base.telegram.chatId : chatIdRaw;
    if (chatId && !TELEGRAM_CHAT_PATTERN.test(chatId)) return { error: 'invalid_telegram_chat' };
    if (telegramEnabled && !TELEGRAM_CHAT_PATTERN.test(chatId)) return { error: 'invalid_telegram_chat' };

    // ---- webhook ----
    const inputWebhook = asRecord(data.webhook) ?? {};
    const webhookEnabled = readBoolean(inputWebhook.enabled, base.webhook.enabled);
    const webhookUrlInput = readSecret(inputWebhook.url);
    let webhookUrl = base.webhook.url;
    if (webhookUrlInput === 'delete') {
        webhookUrl = undefined;
    } else if (webhookUrlInput !== 'keep') {
        webhookUrl = webhookUrlInput.value;
    }
    if (webhookUrl) {
        const parsed = parseHttpUrl(webhookUrl);
        if (!parsed) return { error: 'invalid_webhook_url' };
        // A trailing slash is significant for a webhook URL: keep it as sent.
    } else {
        webhookUrl = undefined;
    }
    if (webhookEnabled && !webhookUrl) return { error: 'invalid_webhook_url' };

    const secretInput = readSecret(inputWebhook.secret);
    let webhookSecret = base.webhook.secret;
    if (secretInput === 'delete') {
        webhookSecret = undefined;
    } else if (secretInput !== 'keep') {
        webhookSecret = secretInput.value;
    } else if (originOf(webhookUrl) !== originOf(base.webhook.url)) {
        // A URL change to another host invalidates the stored signature secret.
        webhookSecret = undefined;
    }
    if (!webhookSecret) webhookSecret = undefined;

    if (enabled && !ntfyEnabled && !telegramEnabled && !webhookEnabled) {
        return { error: 'no_channel' };
    }

    const config: NotificationConfig = {
        enabled,
        language,
        events,
        protectionPausedHours: hours,
        ntfy: { enabled: ntfyEnabled, serverUrl: ntfyServerUrl, topic: ntfyTopic },
        telegram: { enabled: telegramEnabled, chatId },
        webhook: { enabled: webhookEnabled },
    };
    if (ntfyToken) config.ntfy.token = ntfyToken;
    if (botToken) config.telegram.botToken = botToken;
    if (webhookUrl) config.webhook.url = webhookUrl;
    if (webhookSecret) config.webhook.secret = webhookSecret;

    return { config };
}

/** Browser-safe view: never contains a secret value. */
export function toPublicNotificationConfig(config: NotificationConfig): PublicNotificationConfig {
    let webhookHost = '';
    if (config.webhook.url) {
        try {
            webhookHost = new URL(config.webhook.url).host;
        } catch {
            webhookHost = '';
        }
    }

    return {
        enabled: config.enabled,
        language: config.language,
        events: { ...config.events },
        protectionPausedHours: config.protectionPausedHours,
        ntfy: {
            enabled: config.ntfy.enabled,
            serverUrl: config.ntfy.serverUrl,
            topic: config.ntfy.topic,
            hasToken: !!config.ntfy.token,
        },
        telegram: {
            enabled: config.telegram.enabled,
            chatId: config.telegram.chatId,
            hasBotToken: !!config.telegram.botToken,
        },
        webhook: {
            enabled: config.webhook.enabled,
            hasUrl: !!config.webhook.url,
            webhookHost,
            hasSecret: !!config.webhook.secret,
        },
    };
}

export async function loadNotificationConfig(): Promise<NotificationConfig> {
    const defaults = getDefaultNotificationConfig();
    const configPath = getNotificationConfigPath();

    let raw: string;
    try {
        raw = await fs.readFile(configPath, 'utf-8');
    } catch (error) {
        // Only a missing file means "not configured yet". Any other read
        // error must surface: saving defaults would wipe stored secrets.
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            return defaults;
        }
        throw error;
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch (err) {
        console.error('[Notifications] Failed to parse config file:', err);
        return defaults;
    }

    const merged = mergeNotificationConfig(defaults, parsed);
    if ('error' in merged) {
        console.error('[Notifications] Stored config is invalid:', merged.error);
        return defaults;
    }
    return merged.config;
}

export async function saveNotificationConfig(config: NotificationConfig): Promise<void> {
    const configPath = getNotificationConfigPath();
    await fs.mkdir(path.dirname(configPath), { recursive: true });

    const tempPath = `${configPath}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
    await fs.writeFile(tempPath, JSON.stringify(config, null, 2), { encoding: 'utf-8', mode: 0o600 });
    await fs.chmod(tempPath, 0o600).catch(() => undefined);
    await fs.rename(tempPath, configPath);
    await fs.chmod(configPath, 0o600).catch(() => undefined);
}
