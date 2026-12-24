'use client';

import { useCallback, useEffect, useState } from 'react';
import { Bell, Send, Trash2 } from 'lucide-react';

import { Badge, Button, Input, Select, Switch } from '../components/ui';
import { useToast } from '../components/ui/Toast';
import { useTranslation } from '@/lib/i18n-context';

type Language = 'en' | 'de';

interface EventSettings {
    newDevice: boolean;
    backendDown: boolean;
    upstreamDown: boolean;
    dyndnsError: boolean;
    protectionPaused: boolean;
    securityIncident: boolean;
}

interface PublicConfig {
    enabled: boolean;
    language: Language;
    events: EventSettings;
    protectionPausedHours: number;
    ntfy: { enabled: boolean; serverUrl: string; topic: string; hasToken: boolean };
    telegram: { enabled: boolean; chatId: string; hasBotToken: boolean };
    webhook: { enabled: boolean; hasUrl: boolean; webhookHost: string; hasSecret: boolean };
}

interface DeliveryStatus {
    lastSuccessAt?: number;
    lastError?: string;
    lastErrorAt?: number;
}

type DeliveryRecord = Record<'ntfy' | 'telegram' | 'webhook', DeliveryStatus>;
type Channel = 'ntfy' | 'telegram' | 'webhook';

interface FormState {
    enabled: boolean;
    language: Language;
    events: EventSettings;
    /** Raw input value while typing; sent as a number on save. */
    protectionPausedHours: string;
    ntfy: { enabled: boolean; serverUrl: string; topic: string };
    telegram: { enabled: boolean; chatId: string };
    webhook: { enabled: boolean };
}

interface SecretState {
    ntfyToken: string;
    botToken: string;
    webhookUrl: string;
    webhookSecret: string;
}

interface ClearState {
    ntfyToken: boolean;
    botToken: boolean;
    webhookUrl: boolean;
    webhookSecret: boolean;
}

const EMPTY_SECRETS: SecretState = {
    ntfyToken: '',
    botToken: '',
    webhookUrl: '',
    webhookSecret: '',
};

const EMPTY_CLEARED: ClearState = {
    ntfyToken: false,
    botToken: false,
    webhookUrl: false,
    webhookSecret: false,
};

function toForm(config: PublicConfig): FormState {
    return {
        enabled: config.enabled,
        language: config.language,
        events: { ...config.events },
        protectionPausedHours: String(config.protectionPausedHours),
        ntfy: {
            enabled: config.ntfy.enabled,
            serverUrl: config.ntfy.serverUrl,
            topic: config.ntfy.topic,
        },
        telegram: { enabled: config.telegram.enabled, chatId: config.telegram.chatId },
        webhook: { enabled: config.webhook.enabled },
    };
}

function errorText(code: string, t: (key: string, args?: (string | number)[]) => string): string {
    const known = [
        'invalid_ntfy_url',
        'invalid_ntfy_topic',
        'invalid_telegram_token',
        'invalid_telegram_chat',
        'invalid_webhook_url',
        'invalid_hours',
        'no_channel',
    ];
    if (known.includes(code)) return t(`notifications.error.${code}`);
    return t('notifications.save_failed');
}

function formatTimestamp(value: number | undefined): string {
    if (!value) return '';
    return new Date(value).toLocaleString();
}

export default function NotificationSettings() {
    const { t } = useTranslation();
    const toast = useToast();

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [testing, setTesting] = useState<Channel | null>(null);
    const [config, setConfig] = useState<PublicConfig | null>(null);
    const [form, setForm] = useState<FormState | null>(null);
    const [secrets, setSecrets] = useState<SecretState>(EMPTY_SECRETS);
    const [cleared, setCleared] = useState<ClearState>(EMPTY_CLEARED);
    const [delivery, setDelivery] = useState<DeliveryRecord | null>(null);
    const [pending, setPending] = useState(0);
    const [weekly, setWeekly] = useState<{ enabled: boolean; weekday: number; hour: number } | null>(null);
    const [weeklyLastSent, setWeeklyLastSent] = useState<string | null>(null);
    const [weeklyChannelsActive, setWeeklyChannelsActive] = useState(false);
    const [weeklySaving, setWeeklySaving] = useState(false);
    const [weeklyPreviewing, setWeeklyPreviewing] = useState(false);
    const [weeklySending, setWeeklySending] = useState(false);
    const [weeklyPreview, setWeeklyPreview] = useState<string | null>(null);

    const load = useCallback(async () => {
        const res = await fetch('/api/system/notifications', { cache: 'no-store' });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'load failed');

        const next = data.config as PublicConfig;
        setConfig(next);
        setForm(toForm(next));
        setDelivery((data.delivery as DeliveryRecord) ?? null);
        setPending(typeof data.pending === 'number' ? data.pending : 0);
        setSecrets(EMPTY_SECRETS);
        setCleared(EMPTY_CLEARED);
    }, []);

    useEffect(() => {
        load()
            .catch(() => setConfig(null))
            .finally(() => setLoading(false));
    }, [load]);

    const loadWeekly = useCallback(async () => {
        const res = await fetch('/api/system/notifications/weekly-report', { cache: 'no-store' });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data) throw new Error('weekly load failed');
        setWeekly(data.config);
        setWeeklyLastSent(data.state?.lastSentWeek ?? null);
        setWeeklyChannelsActive(!!data.channelsActive);
    }, []);

    useEffect(() => {
        loadWeekly().catch(() => undefined);
    }, [loadWeekly]);

    const handleWeeklySave = async () => {
        if (!weekly) return;
        setWeeklySaving(true);
        try {
            const res = await fetch('/api/system/notifications/weekly-report', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(weekly),
            });
            if (!res.ok) throw new Error('save failed');
            const data = await res.json();
            setWeekly(data.config);
            toast.success(t('notifications.weekly_report.saved'));
        } catch {
            toast.error(t('notifications.weekly_report.save_failed'));
        } finally {
            setWeeklySaving(false);
        }
    };

    const handleWeeklyPreview = async () => {
        setWeeklyPreviewing(true);
        try {
            const res = await fetch('/api/system/notifications/weekly-report/preview', { cache: 'no-store' });
            const data = await res.json().catch(() => null);
            if (!res.ok || !data) throw new Error('preview failed');
            setWeeklyPreview(`${data.title}\n${data.message}`);
        } catch {
            toast.error(t('notifications.weekly_report.preview_failed'));
        } finally {
            setWeeklyPreviewing(false);
        }
    };

    const handleWeeklySend = async () => {
        setWeeklySending(true);
        try {
            const res = await fetch('/api/system/notifications/weekly-report/send', { method: 'POST' });
            if (!res.ok) throw new Error('send failed');
            toast.success(t('notifications.weekly_report.sent'));
            await loadWeekly().catch(() => undefined);
        } catch {
            toast.error(t('notifications.weekly_report.send_failed'));
        } finally {
            setWeeklySending(false);
        }
    };

    const dirty =
        !!form &&
        !!config &&
        (JSON.stringify(form) !== JSON.stringify(toForm(config)) ||
            Object.values(secrets).some(value => value !== '') ||
            Object.values(cleared).some(Boolean));

    const update = (patch: Partial<FormState>) => {
        setForm(prev => (prev ? { ...prev, ...patch } : prev));
    };

    const handleSave = async () => {
        if (!form) return;
        setSaving(true);
        try {
            const res = await fetch('/api/system/notifications', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    enabled: form.enabled,
                    language: form.language,
                    events: form.events,
                    protectionPausedHours:
                        form.protectionPausedHours === ''
                            ? ''
                            : Number(form.protectionPausedHours),
                    ntfy: {
                        enabled: form.ntfy.enabled,
                        serverUrl: form.ntfy.serverUrl,
                        topic: form.ntfy.topic,
                        token: cleared.ntfyToken ? null : secrets.ntfyToken || undefined,
                    },
                    telegram: {
                        enabled: form.telegram.enabled,
                        chatId: form.telegram.chatId,
                        botToken: cleared.botToken ? null : secrets.botToken || undefined,
                    },
                    webhook: {
                        enabled: form.webhook.enabled,
                        url: cleared.webhookUrl ? null : secrets.webhookUrl || undefined,
                        secret: cleared.webhookSecret ? null : secrets.webhookSecret || undefined,
                    },
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(errorText(String(data.error ?? ''), t));

            await load();
            toast.success(t('notifications.saved'));
        } catch (error) {
            toast.error(error instanceof Error ? error.message : t('notifications.save_failed'));
        } finally {
            setSaving(false);
        }
    };

    const handleTest = async (channel: Channel) => {
        setTesting(channel);
        try {
            const res = await fetch('/api/system/notifications/test', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ channel }),
            });
            const data = await res.json();
            if (!res.ok) {
                const code = String(data.error ?? '');
                if (code === 'not_configured') {
                    throw new Error(t('notifications.not_configured'));
                }
                throw new Error(t('notifications.test_failed', [code || '?']));
            }
            toast.success(t('notifications.test_success'));
        } catch (error) {
            toast.error(error instanceof Error ? error.message : t('notifications.test_failed', ['?']));
        } finally {
            setTesting(null);
        }
    };

    if (loading) {
        return (
            <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 text-sm text-gray-400">
                {t('notifications.loading')}
            </div>
        );
    }

    if (!form || !config) {
        return (
            <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 text-sm text-red-400">
                {t('notifications.load_failed')}
            </div>
        );
    }

    const testDisabled = dirty || testing !== null;
    const testHint = dirty ? t('notifications.save_first') : undefined;

    const renderDelivery = (channel: Channel) => {
        const status = delivery?.[channel];
        return (
            <div className="mt-3 space-y-0.5 text-xs text-gray-500">
                <p>
                    {t('notifications.last_success')}:{' '}
                    {status?.lastSuccessAt
                        ? formatTimestamp(status.lastSuccessAt)
                        : t('notifications.never')}
                </p>
                {status?.lastError ? (
                    <p className="break-words text-red-400">
                        {t('notifications.last_error')}: {status.lastError}
                        {status.lastErrorAt ? ` (${formatTimestamp(status.lastErrorAt)})` : ''}
                    </p>
                ) : null}
            </div>
        );
    };

    const renderTestButton = (channel: Channel) => (
        <div className="mt-3">
            <Button
                variant="secondary"
                size="sm"
                loading={testing === channel}
                disabled={testDisabled}
                title={testHint}
                icon={<Send size={14} />}
                onClick={() => handleTest(channel)}
            >
                {testing === channel ? t('notifications.testing') : t('notifications.send_test')}
            </Button>
            {dirty && <p className="mt-1 text-xs text-gray-500">{t('notifications.save_first')}</p>}
        </div>
    );

    const renderSecretField = (options: {
        field: keyof SecretState;
        label: string;
        stored: boolean;
        hint?: string;
    }) => (
        <div className="min-w-0">
            <label className="mb-1 block text-sm text-gray-400">{options.label}</label>
            <div className="flex items-end gap-2">
                <div className="min-w-0 flex-1">
                    <Input
                        type="password"
                        autoComplete="new-password"
                        value={secrets[options.field]}
                        onChange={event => {
                            const value = event.target.value;
                            setSecrets(prev => ({ ...prev, [options.field]: value }));
                            // Typing a new value takes precedence over "remove".
                            setCleared(prev =>
                                prev[options.field]
                                    ? { ...prev, [options.field]: false }
                                    : prev
                            );
                        }}
                        placeholder={
                            options.stored && !cleared[options.field]
                                ? t('notifications.secret_stored')
                                : t('notifications.secret_placeholder')
                        }
                        hint={options.hint}
                    />
                </div>
                {options.stored && !cleared[options.field] ? (
                    <Button
                        variant="ghost"
                        size="sm"
                        icon={<Trash2 size={14} />}
                        onClick={() =>
                            setCleared(prev => ({ ...prev, [options.field]: true }))
                        }
                        title={t('notifications.remove_secret')}
                    >
                        {t('notifications.remove_secret')}
                    </Button>
                ) : null}
            </div>
            {cleared[options.field] ? (
                <p className="mt-1 text-xs text-yellow-500">{t('notifications.secret_will_remove')}</p>
            ) : null}
        </div>
    );

    return (
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-xl font-semibold text-white">
                    <Bell className="text-yellow-400" size={24} />
                    {t('notifications.title')}
                </h2>
                <Badge variant={form.enabled ? 'success' : 'neutral'}>
                    {form.enabled ? t('notifications.active') : t('notifications.inactive')}
                </Badge>
            </div>

            <p className="mb-6 text-sm text-gray-400">{t('notifications.description')}</p>

            <div className="space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-gray-800 bg-gray-800/50 p-4">
                    <div className="min-w-0">
                        <p className="font-medium text-white">{t('notifications.enabled')}</p>
                        <p className="text-xs text-gray-500">{t('notifications.enabled_desc')}</p>
                    </div>
                    <Switch
                        checked={form.enabled}
                        onCheckedChange={enabled => update({ enabled })}
                        ariaLabel={t('notifications.enabled')}
                    />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Select
                        label={t('notifications.language')}
                        hint={t('notifications.language_desc')}
                        value={form.language}
                        onChange={event =>
                            update({ language: event.target.value === 'de' ? 'de' : 'en' })
                        }
                    >
                        <option value="en">{t('notifications.language_en')}</option>
                        <option value="de">{t('notifications.language_de')}</option>
                    </Select>
                    <Input
                        label={t('notifications.hours')}
                        hint={t('notifications.hours_desc')}
                        type="number"
                        min={1}
                        max={72}
                        value={form.protectionPausedHours}
                        onChange={event =>
                            update({ protectionPausedHours: event.target.value })
                        }
                    />
                </div>

                <section>
                    <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-400">
                        {t('notifications.events_title')}
                    </h3>
                    <div className="space-y-3">
                        {(
                            [
                                ['newDevice', 'notifications.event_new_device'],
                                ['backendDown', 'notifications.event_backend_down'],
                                ['upstreamDown', 'notifications.event_upstream_down'],
                                ['dyndnsError', 'notifications.event_dyndns_error'],
                                ['protectionPaused', 'notifications.event_protection_paused'],
                                ['securityIncident', 'notifications.event_security_incident'],
                            ] as const
                        ).map(([key, labelKey]) => (
                            <div
                                key={key}
                                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-800 bg-gray-800/40 p-3"
                            >
                                <div className="min-w-0">
                                    <p className="text-sm font-medium text-white">{t(labelKey)}</p>
                                    <p className="text-xs text-gray-500">{t(`${labelKey}_desc`)}</p>
                                </div>
                                <Switch
                                    checked={form.events[key]}
                                    ariaLabel={t(labelKey)}
                                    onCheckedChange={checked =>
                                        update({
                                            events: { ...form.events, [key]: checked },
                                        })
                                    }
                                />
                            </div>
                        ))}
                    </div>
                </section>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-800 bg-gray-800/40 p-3">
                    <p className="text-sm text-gray-300">
                        {t('notifications.pending_count', [pending])}
                    </p>
                    <p className="text-xs text-gray-500">{t('notifications.pending_desc')}</p>
                </div>

                <section className="space-y-4">
                    <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-400">
                        {t('notifications.channels_title')}
                    </h3>

                    {/* ntfy */}
                    <div className="rounded-lg border border-gray-800 bg-gray-800/40 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-medium text-white">{t('notifications.ntfy')}</p>
                            <Switch
                                checked={form.ntfy.enabled}
                                ariaLabel={t('notifications.ntfy')}
                                onCheckedChange={enabled =>
                                    update({ ntfy: { ...form.ntfy, enabled } })
                                }
                            />
                        </div>
                        {form.ntfy.enabled && (
                            <div className="mt-4 space-y-3">
                                <Input
                                    label={t('notifications.server_url')}
                                    value={form.ntfy.serverUrl}
                                    onChange={event =>
                                        update({
                                            ntfy: { ...form.ntfy, serverUrl: event.target.value },
                                        })
                                    }
                                    placeholder="https://ntfy.sh"
                                />
                                <Input
                                    label={t('notifications.topic')}
                                    hint={t('notifications.ntfy_hint')}
                                    value={form.ntfy.topic}
                                    onChange={event =>
                                        update({ ntfy: { ...form.ntfy, topic: event.target.value } })
                                    }
                                    placeholder="my-private-topic"
                                />
                                {renderSecretField({
                                    field: 'ntfyToken',
                                    label: t('notifications.token'),
                                    stored: config.ntfy.hasToken,
                                })}
                                {renderTestButton('ntfy')}
                                {renderDelivery('ntfy')}
                            </div>
                        )}
                    </div>

                    {/* Telegram */}
                    <div className="rounded-lg border border-gray-800 bg-gray-800/40 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-medium text-white">{t('notifications.telegram')}</p>
                            <Switch
                                checked={form.telegram.enabled}
                                ariaLabel={t('notifications.telegram')}
                                onCheckedChange={enabled =>
                                    update({ telegram: { ...form.telegram, enabled } })
                                }
                            />
                        </div>
                        {form.telegram.enabled && (
                            <div className="mt-4 space-y-3">
                                <Input
                                    label={t('notifications.chat_id')}
                                    hint={t('notifications.chat_id_hint')}
                                    value={form.telegram.chatId}
                                    onChange={event =>
                                        update({
                                            telegram: { ...form.telegram, chatId: event.target.value },
                                        })
                                    }
                                    placeholder="123456789"
                                />
                                {renderSecretField({
                                    field: 'botToken',
                                    label: t('notifications.bot_token'),
                                    hint: t('notifications.telegram_hint'),
                                    stored: config.telegram.hasBotToken,
                                })}
                                {renderTestButton('telegram')}
                                {renderDelivery('telegram')}
                            </div>
                        )}
                    </div>

                    {/* Webhook */}
                    <div className="rounded-lg border border-gray-800 bg-gray-800/40 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-medium text-white">{t('notifications.webhook')}</p>
                            <Switch
                                checked={form.webhook.enabled}
                                ariaLabel={t('notifications.webhook')}
                                onCheckedChange={enabled =>
                                    update({ webhook: { enabled } })
                                }
                            />
                        </div>
                        {form.webhook.enabled && (
                            <div className="mt-4 space-y-3">
                                <p className="text-xs text-gray-500">
                                    {config.webhook.hasUrl
                                        ? t('notifications.webhook_stored_at', [
                                              config.webhook.webhookHost,
                                          ])
                                        : t('notifications.webhook_hint')}
                                </p>
                                {renderSecretField({
                                    field: 'webhookUrl',
                                    label: t('notifications.webhook_url'),
                                    stored: config.webhook.hasUrl,
                                })}
                                {renderSecretField({
                                    field: 'webhookSecret',
                                    label: t('notifications.webhook_secret'),
                                    stored: config.webhook.hasSecret,
                                })}
                                <p className="text-xs text-gray-500">
                                    {t('notifications.webhook_signature_hint')}
                                </p>
                                {renderTestButton('webhook')}
                                {renderDelivery('webhook')}
                            </div>
                        )}
                    </div>
                </section>

                {weekly && (
                    <section className="space-y-4 rounded-lg border border-gray-800 bg-gray-800/40 p-4">
                        <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-400">
                            {t('notifications.weekly_report.title')}
                        </h3>
                        <p className="text-sm text-gray-400">{t('notifications.weekly_report.desc')}</p>
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0">
                                <p className="font-medium text-white">{t('notifications.weekly_report.enabled')}</p>
                                <p className="text-xs text-gray-500">{t('notifications.weekly_report.enabled_desc')}</p>
                            </div>
                            <Switch
                                checked={weekly.enabled}
                                onCheckedChange={enabled => setWeekly({ ...weekly, enabled })}
                                ariaLabel={t('notifications.weekly_report.enabled')}
                            />
                        </div>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <Select
                                label={t('notifications.weekly_report.weekday')}
                                value={String(weekly.weekday)}
                                onChange={event => setWeekly({ ...weekly, weekday: Number(event.target.value) })}
                            >
                                {[0, 1, 2, 3, 4, 5, 6].map(day => (
                                    <option key={day} value={day}>
                                        {t(`notifications.weekly_report.weekday_${day}`)}
                                    </option>
                                ))}
                            </Select>
                            <Input
                                label={t('notifications.weekly_report.hour')}
                                hint={t('notifications.weekly_report.hour_desc')}
                                type="number"
                                min={0}
                                max={23}
                                value={weekly.hour}
                                onChange={event => setWeekly({ ...weekly, hour: Number(event.target.value) })}
                            />
                        </div>
                        <p className="text-xs text-gray-500">{t('notifications.weekly_report.timezone')}</p>
                        <p className="text-xs text-gray-500">
                            {weeklyLastSent
                                ? t('notifications.weekly_report.last_sent', [weeklyLastSent])
                                : t('notifications.weekly_report.never_sent')}
                        </p>
                        {!weeklyChannelsActive && (
                            <p className="text-xs text-yellow-500">{t('notifications.weekly_report.no_channels')}</p>
                        )}
                        <div className="flex flex-wrap gap-2">
                            <Button variant="primary" loading={weeklySaving} onClick={() => void handleWeeklySave()}>
                                {weeklySaving ? t('notifications.weekly_report.saving') : t('notifications.weekly_report.save')}
                            </Button>
                            <Button variant="secondary" loading={weeklyPreviewing} onClick={() => void handleWeeklyPreview()}>
                                {weeklyPreviewing ? t('notifications.weekly_report.previewing') : t('notifications.weekly_report.preview')}
                            </Button>
                            <Button variant="secondary" loading={weeklySending} disabled={!weeklyChannelsActive} onClick={() => void handleWeeklySend()}>
                                {weeklySending ? t('notifications.weekly_report.sending') : t('notifications.weekly_report.send_now')}
                            </Button>
                        </div>
                        {weeklyPreview && (
                            <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-gray-800 bg-gray-950 p-3 text-xs text-gray-300">
                                {weeklyPreview}
                            </pre>
                        )}
                    </section>
                )}

                <div className="flex justify-end">
                    <Button
                        variant="primary"
                        loading={saving}
                        disabled={!dirty}
                        onClick={handleSave}
                    >
                        {saving ? t('notifications.saving') : t('notifications.save')}
                    </Button>
                </div>
            </div>
        </div>
    );
}
