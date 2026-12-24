'use client';

import { useCallback, useEffect, useState } from 'react';

import { Button, Card, Select, Skeleton, Switch, useConfirm, useToast } from '../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import type { StorageResponse } from './types';
import { wazuhErrorText } from './helpers';
import { formatBytes } from '@/lib/format-bytes';
import { formatOldIndexDate } from '@/lib/wazuh-storage';

const FAMILY_KEYS: Record<string, string> = {
    findings: 'wazuh.storage.family_findings',
    events: 'wazuh.storage.family_events',
    inventories: 'wazuh.storage.family_inventories',
    rules: 'wazuh.storage.family_rules',
    old: 'wazuh.storage.family_old',
    other: 'wazuh.storage.family_other',
};

const RETENTION_DAYS = [30, 90, 180, 365] as const;

/** "Speicher": families, old 4.x indices and findings retention. */
export default function StorageCard() {
    const { t } = useTranslation();
    const toast = useToast();
    const askConfirm = useConfirm();
    const [data, setData] = useState<StorageResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [preview, setPreview] = useState<number | null>(null);
    const [previewing, setPreviewing] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetch('/api/wazuh/storage', { cache: 'no-store' });
            const payload = (await res.json().catch(() => null)) as (StorageResponse & { error?: string }) | null;
            if (!res.ok || !payload) {
                setError(wazuhErrorText(String(payload?.error ?? 'invalid_response'), t));
                return;
            }
            setData(payload);
            setError(null);
        } catch {
            setError(t('wazuh.storage.load_failed'));
        } finally {
            setLoading(false);
        }
    }, [t]);

    useEffect(() => {
        void load();
    }, [load]);

    const post = async (body: Record<string, unknown>) => {
        const res = await fetch('/api/wazuh/storage', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        });
        const payload = (await res.json().catch(() => null)) as { error?: string; count?: number } | null;
        return { ok: res.ok, payload };
    };

    const deleteOld = async (index: string, date: string) => {
        let typedDate = '';
        if (
            !(await askConfirm({
                title: t('wazuh.storage.delete_old'),
                confirmLabel: t('wazuh.storage.delete_old'),
                danger: true,
                requireText: date,
                requireTextHint: t('wazuh.storage.delete_type_hint', [date]),
                onConfirmText: value => {
                    typedDate = value;
                },
                message: t('wazuh.storage.delete_confirm', [index, date]),
            }))
        ) {
            return;
        }
        // Send what the user typed; the server compares it with the date in
        // the index name.
        const { ok, payload } = await post({ action: 'delete_old', index, confirm: typedDate });
        if (!ok) {
            toast.error(wazuhErrorText(String(payload?.error ?? 'invalid_response'), t));
            return;
        }
        toast.success(t('wazuh.storage.delete_done'));
        await load();
    };

    const runPreview = async () => {
        if (!data) return;
        setPreviewing(true);
        try {
            const { ok, payload } = await post({ action: 'preview', days: data.retention.days });
            if (ok && typeof payload?.count === 'number') setPreview(payload.count);
            else toast.error(wazuhErrorText(String(payload?.error ?? 'invalid_response'), t));
        } finally {
            setPreviewing(false);
        }
    };

    const saveRetention = async (enabled: boolean, days: number) => {
        // Enabling needs the preview count of the last 15 minutes for the
        // same number of days; the server re-counts before it accepts.
        const confirmCount =
            enabled && data
                ? preview ?? (data.retention.lastPreviewDays === days ? data.retention.lastPreviewCount : null)
                : undefined;
        if (enabled && confirmCount === null) {
            toast.error(t('wazuh.error.count_changed'));
            return;
        }
        const { ok, payload } = await post({
            action: 'retention',
            enabled,
            days,
            ...(enabled ? { confirmCount } : {}),
        });
        if (!ok) {
            toast.error(wazuhErrorText(String(payload?.error ?? 'invalid_response'), t));
            return;
        }
        toast.success(t('wazuh.storage.retention_saved'));
        setPreview(null);
        await load();
    };

    if (loading && !data) return <Skeleton className="h-48 rounded-xl border border-gray-900" />;

    return (
        <Card title={t('wazuh.storage.title')}>
            {error && !data && <p className="text-sm text-gray-400">{error}</p>}
            {data && (
                <div className="space-y-5">
                    <p className="text-sm text-gray-400">{t('wazuh.storage.desc')}</p>

                    <ul className="space-y-2">
                        {data.families.map(family => (
                            <li
                                key={family.family}
                                className="flex flex-wrap items-center justify-between gap-2 text-sm"
                            >
                                <span className="text-gray-300">
                                    {t(FAMILY_KEYS[family.family] ?? 'wazuh.storage.family_other')}
                                </span>
                                <span className="text-gray-200">{formatBytes(family.storeBytes)}</span>
                            </li>
                        ))}
                        <li className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-800 pt-2 text-sm font-medium">
                            <span className="text-white">{t('wazuh.storage.total')}</span>
                            <span className="text-white">{formatBytes(data.totalBytes)}</span>
                        </li>
                    </ul>

                    <div>
                        <h3 className="text-sm font-medium text-white">{t('wazuh.storage.old_title')}</h3>
                        {data.old.indices.length === 0 ? (
                            <p className="mt-1 text-xs text-gray-400">{t('wazuh.storage.old_none')}</p>
                        ) : (
                            <ul className="mt-2 space-y-2">
                                {data.old.indices.map(row => (
                                    <li
                                        key={row.name}
                                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-800 bg-gray-800/40 p-2"
                                    >
                                        <span className="min-w-0">
                                            <span className="block break-all font-mono text-xs text-gray-200">
                                                {row.name}
                                            </span>
                                            <span className="text-xs text-gray-400">
                                                {formatOldIndexDate(row.date)} · {formatBytes(row.storeBytes)}
                                            </span>
                                        </span>
                                        <Button
                                            variant="danger"
                                            size="sm"
                                            onClick={() => void deleteOld(row.name, formatOldIndexDate(row.date))}
                                        >
                                            {t('wazuh.storage.delete_old')}
                                        </Button>
                                    </li>
                                ))}
                                <li className="text-xs text-gray-400">
                                    {t('wazuh.storage.total')}: {formatBytes(data.old.totalBytes)}
                                </li>
                            </ul>
                        )}
                    </div>

                    <div className="space-y-3 rounded-lg border border-gray-800 bg-gray-800/40 p-3">
                        <p className="text-sm font-medium text-white">{t('wazuh.storage.retention_title')}</p>
                        <p className="text-xs text-gray-400">{t('wazuh.storage.retention_desc')}</p>
                        <div className="flex flex-wrap items-end gap-3">
                            <div className="w-40">
                                <Select
                                    label={t('wazuh.storage.retention_days')}
                                    value={String(data.retention.days)}
                                    onChange={event => {
                                        const days = Number(event.target.value);
                                        // Changing the days while running turns it
                                        // off first; a fresh preview is needed.
                                        void saveRetention(false, days);
                                    }}
                                >
                                    {RETENTION_DAYS.map(days => (
                                        <option key={days} value={days}>
                                            {days}
                                        </option>
                                    ))}
                                </Select>
                            </div>
                            <Switch
                                checked={data.retention.enabled}
                                onCheckedChange={checked => void saveRetention(checked, data.retention.days)}
                                ariaLabel={t('wazuh.storage.retention_title')}
                            />
                            <Button
                                variant="secondary"
                                size="sm"
                                loading={previewing}
                                onClick={() => void runPreview()}
                            >
                                {t('wazuh.storage.retention_preview')}
                            </Button>
                        </div>
                        {preview !== null && (
                            <p className="text-sm text-gray-200">
                                {t('wazuh.storage.retention_preview_count', [String(preview)])}
                            </p>
                        )}
                        {data.retention.enabled && data.retention.currentStream && (
                            <p className="text-xs text-gray-400">
                                {t('wazuh.storage.retention_current', [
                                    data.retention.currentStream,
                                    String(data.retention.queue.length),
                                ])}
                            </p>
                        )}
                        {data.retention.currentTaskId &&
                            (data.retention.lastError === 'cancel_failed' || !data.retention.enabled) && (
                                <p className="text-xs text-amber-200">
                                    {t('wazuh.storage.retention_still_running', [
                                        data.retention.currentStream ?? data.retention.currentTaskId,
                                    ])}
                                </p>
                            )}
                        {data.retention.runErrors?.some(entry => entry.error === 'partial') ||
                        data.retention.lastError === 'partial' ? (
                            <p className="text-xs text-amber-200">{t('wazuh.storage.retention_partial')}</p>
                        ) : null}
                        {data.retention.lastError && (
                            <p className="text-xs text-red-300">
                                {t('wazuh.storage.retention_failed', [data.retention.lastError])}
                            </p>
                        )}
                        <p className="text-xs text-gray-500">
                            {data.retention.lastRunAt
                                ? t('wazuh.storage.retention_last_run', [
                                      new Date(data.retention.lastRunAt).toLocaleString(),
                                  ])
                                : t('wazuh.storage.retention_never')}
                        </p>
                        {data.disk.usedPercent !== null && data.disk.usedPercent > 90 ? (
                            <p className="text-xs text-amber-200">
                                {t('wazuh.storage.retention_skipped_disk')}
                            </p>
                        ) : (
                            <p className="text-xs text-gray-500">{t('wazuh.storage.retention_disk_note')}</p>
                        )}
                    </div>
                </div>
            )}
        </Card>
    );
}
