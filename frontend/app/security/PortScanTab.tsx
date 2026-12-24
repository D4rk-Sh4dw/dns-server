'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Radar } from 'lucide-react';

import { Badge, Button, Card, DataTable, EmptyState, Input, Skeleton, Switch, Textarea, useToast, type DataColumn } from '../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import { errorMessage, getJson, relativeTime } from './helpers';

interface PortScanConfig {
    enabled: boolean;
    minPorts: number;
    windowMinutes: number;
    exceptions: string[];
}

interface PortScanEntry {
    id: string;
    ip: string;
    status: 'wouldBlock' | 'limit' | 'protected';
    reason: 'exception' | 'ignored' | 'admin' | 'admins_unavailable' | null;
    ports: number[];
    portCount: number;
    firstSeen: number;
    lastSeen: number;
    decidedAt: number;
    until: number | null;
}

interface PortScanData {
    config: PortScanConfig;
    entries: PortScanEntry[];
    counts: { hour: number; day: number };
    limits: { hour: number; day: number };
    source: 'ok' | 'error' | 'unconfigured';
    monitorEnabled: boolean;
}

interface PortScanForm {
    enabled: boolean;
    minPorts: string;
    windowMinutes: string;
    exceptions: string;
}

const ERROR_KEYS: Readonly<Record<string, string>> = {
    invalid_config: 'security.port_scans.error_invalid_config',
    invalid_enabled: 'security.port_scans.error_invalid_enabled',
    invalid_min_ports: 'security.port_scans.error_invalid_min_ports',
    invalid_window: 'security.port_scans.error_invalid_window',
    invalid_exceptions: 'security.port_scans.error_invalid_exceptions',
    unknown_field: 'security.port_scans.error_unknown_field',
};

function formFromConfig(config: PortScanConfig): PortScanForm {
    return {
        enabled: config.enabled,
        minPorts: String(config.minPorts),
        windowMinutes: String(config.windowMinutes),
        exceptions: config.exceptions.join('\n'),
    };
}

export default function PortScanTab({ refreshToken }: { refreshToken: number }) {
    const { t } = useTranslation();
    const toast = useToast();
    const [data, setData] = useState<PortScanData | null>(null);
    const [form, setForm] = useState<PortScanForm | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const dirtyRef = useRef(false);

    const load = useCallback(async () => {
        try {
            const result = (await getJson('/api/security/port-scans')) as PortScanData;
            setData(result);
            setError(null);
            // Automatic refresh must not overwrite unsaved form input.
            if (!dirtyRef.current && result?.config) {
                setForm(formFromConfig(result.config));
            }
        } catch (err) {
            setError(errorMessage(err, t('security.port_scans.load_failed')));
        } finally {
            setLoading(false);
        }
    }, [t]);

    useEffect(() => {
        void load();
    }, [load, refreshToken]);

    const updateForm = (patch: Partial<PortScanForm>) => {
        dirtyRef.current = true;
        setForm(current => (current ? { ...current, ...patch } : current));
    };

    const save = async () => {
        if (!form) return;
        setSaving(true);
        setSaveError(null);
        try {
            const res = await fetch('/api/security/port-scans', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    enabled: form.enabled,
                    minPorts: Number(form.minPorts),
                    windowMinutes: Number(form.windowMinutes),
                    exceptions: form.exceptions
                        .split('\n')
                        .map(line => line.trim())
                        .filter(Boolean),
                }),
            });
            const result = (await res.json().catch(() => null)) as
                | { config?: PortScanConfig; error?: unknown }
                | null;
            if (!res.ok || !result?.config) {
                const code = typeof result?.error === 'string' ? result.error : null;
                setSaveError(t(ERROR_KEYS[code ?? ''] ?? 'security.port_scans.save_failed'));
                return;
            }
            dirtyRef.current = false;
            setForm(formFromConfig(result.config));
            toast.success(t('security.port_scans.saved'));
            await load();
        } catch {
            setSaveError(t('security.port_scans.save_failed'));
        } finally {
            setSaving(false);
        }
    };

    const statusBadge = (entry: PortScanEntry) => {
        const label = t(`security.port_scans.status_${entry.status}`);
        const variant =
            entry.status === 'wouldBlock' ? 'warning' : entry.status === 'protected' ? 'success' : 'neutral';
        return (
            <span className="flex flex-col items-start gap-0.5">
                <Badge variant={variant}>{label}</Badge>
                {entry.reason && (
                    <span className="text-xs text-gray-400">
                        {t(`security.port_scans.reason_${entry.reason}`)}
                    </span>
                )}
            </span>
        );
    };

    const columns: DataColumn<PortScanEntry>[] = [
        {
            key: 'address',
            header: t('security.port_scans.col_address'),
            render: entry => (
                <span className="whitespace-nowrap font-mono text-xs text-gray-300" title={entry.ip}>
                    {entry.ip}
                </span>
            ),
        },
        {
            key: 'status',
            header: t('security.port_scans.col_status'),
            render: entry => statusBadge(entry),
        },
        {
            key: 'ports',
            header: t('security.port_scans.col_ports'),
            sortValue: entry => entry.portCount,
            render: entry => (
                <span className="text-sm text-gray-300">
                    {entry.portCount}
                    {entry.ports.length > 0 && (
                        <span className="mt-0.5 block break-words font-mono text-xs text-gray-400">
                            {entry.ports.join(', ')}
                        </span>
                    )}
                </span>
            ),
        },
        {
            key: 'firstSeen',
            header: t('security.port_scans.col_first_seen'),
            hideBelow: 'md',
            sortValue: entry => entry.firstSeen,
            render: entry => (
                <span className="whitespace-nowrap text-sm text-gray-400" title={new Date(entry.firstSeen).toLocaleString()}>
                    {relativeTime(entry.firstSeen, t)}
                </span>
            ),
        },
        {
            key: 'lastSeen',
            header: t('security.port_scans.col_last_seen'),
            sortValue: entry => entry.lastSeen,
            render: entry => (
                <span className="whitespace-nowrap text-sm text-gray-400" title={new Date(entry.lastSeen).toLocaleString()}>
                    {relativeTime(entry.lastSeen, t)}
                </span>
            ),
        },
    ];

    if (error && data === null) {
        return (
            <Card>
                <EmptyState
                    icon={<AlertTriangle size={32} />}
                    title={t('security.port_scans.load_failed')}
                    description={error}
                    action={
                        <Button variant="secondary" onClick={() => void load()}>
                            {t('common.retry')}
                        </Button>
                    }
                />
            </Card>
        );
    }

    return (
        <div className="space-y-4">
            <div className="flex items-start gap-2 rounded-lg border border-yellow-900/60 bg-yellow-950/30 px-4 py-3 text-sm text-yellow-200">
                <Radar size={16} className="mt-0.5 flex-shrink-0" />
                <p className="break-words">{t('security.port_scans.dry_run_banner')}</p>
            </div>

            {!loading && data && !data.monitorEnabled && (
                <div className="rounded-lg border border-gray-800 bg-gray-900/50 px-4 py-3 text-xs text-gray-400">
                    {t('security.port_scans.monitor_off')}
                </div>
            )}
            {!loading && data && data.source !== 'ok' && (
                <div className="rounded-lg border border-gray-800 bg-gray-900/50 px-4 py-3 text-xs text-gray-400">
                    {data.source === 'unconfigured'
                        ? t('security.port_scans.source_unconfigured')
                        : t('security.port_scans.source_error')}
                </div>
            )}
            {!loading && data && !data.config.enabled && (
                <div className="rounded-lg border border-gray-800 bg-gray-900/50 px-4 py-3 text-xs text-gray-400">
                    {t('security.port_scans.config_disabled')}
                </div>
            )}

            {error && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-200">
                    <span className="break-words">{error}</span>
                    <Button variant="secondary" size="sm" onClick={() => void load()}>
                        {t('common.retry')}
                    </Button>
                </div>
            )}

            <Card title={t('security.port_scans.settings_title')}>
                {form ? (
                    <div className="space-y-4">
                        <div className="flex flex-wrap items-center gap-3">
                            <Switch
                                checked={form.enabled}
                                onCheckedChange={checked => updateForm({ enabled: checked })}
                                ariaLabel={t('security.port_scans.enabled')}
                            />
                            <div>
                                <p className="text-sm text-white">{t('security.port_scans.enabled')}</p>
                                <p className="text-xs text-gray-400">{t('security.port_scans.enabled_hint')}</p>
                            </div>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Input
                                label={t('security.port_scans.min_ports')}
                                hint={t('security.port_scans.min_ports_hint')}
                                type="number"
                                min={5}
                                max={100}
                                value={form.minPorts}
                                onChange={event => updateForm({ minPorts: event.target.value })}
                            />
                            <Input
                                label={t('security.port_scans.window_minutes')}
                                hint={t('security.port_scans.window_minutes_hint')}
                                type="number"
                                min={1}
                                max={60}
                                value={form.windowMinutes}
                                onChange={event => updateForm({ windowMinutes: event.target.value })}
                            />
                        </div>
                        <Textarea
                            label={t('security.port_scans.exceptions')}
                            hint={t('security.port_scans.exceptions_hint')}
                            rows={4}
                            value={form.exceptions}
                            onChange={event => updateForm({ exceptions: event.target.value })}
                        />
                        {saveError && <p className="text-sm text-red-400">{saveError}</p>}
                        <div>
                            <Button loading={saving} onClick={() => void save()}>
                                {t('security.port_scans.save')}
                            </Button>
                        </div>
                    </div>
                ) : (
                    <Skeleton className="h-40" />
                )}
            </Card>

            {data && (
                <Card title={t('security.port_scans.counts_title')}>
                    <p className="text-sm text-gray-300">
                        {t('security.port_scans.count_hour', [data.counts.hour, data.limits.hour])}
                    </p>
                    <p className="mt-1 text-sm text-gray-300">
                        {t('security.port_scans.count_day', [data.counts.day, data.limits.day])}
                    </p>
                </Card>
            )}

            <Card padded={false}>
                <DataTable
                    columns={columns}
                    rows={data?.entries ?? []}
                    rowKey={entry => entry.id}
                    loading={loading}
                    empty={t('security.port_scans.empty')}
                />
            </Card>
        </div>
    );
}
