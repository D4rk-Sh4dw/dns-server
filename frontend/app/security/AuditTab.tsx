'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, History } from 'lucide-react';

import { Badge, Button, Card, DataTable, EmptyState, type DataColumn } from '../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import type { AuditEntry } from './types';
import { absoluteTime, errorMessage, getJson, relativeTime, truncate } from './helpers';

interface AuditTabProps {
    refreshToken: number;
}

const SUMMARY_KEYS: ReadonlySet<string> = new Set([
    'action',
    'setting',
    'enabled',
    'domain',
    'name',
    'zone',
    'type',
    'ip',
    'mac',
    'hostname',
    'answer',
    'rule',
    'url',
    'whitelist',
    'protection',
    'duration',
    'durationMinutes',
    'filterUrl',
    'interval',
    'id',
    'scope',
    'incidentId',
    'sid',
    'attackerAlias',
    'otherFields',
]);

export default function AuditTab({ refreshToken }: AuditTabProps) {
    const { t } = useTranslation();

    const [entries, setEntries] = useState<AuditEntry[] | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const data = (await getJson('/api/security/audit?limit=200')) as {
                entries?: AuditEntry[];
            };
            setEntries(Array.isArray(data?.entries) ? data.entries : []);
            setError(null);
        } catch (err) {
            setError(errorMessage(err, t('security.audit.load_failed')));
        } finally {
            setLoading(false);
        }
    }, [t]);

    useEffect(() => {
        void load();
    }, [load, refreshToken]);

    const actionLabel = (action: string): string => {
        const key = `security.audit.action.${action}`;
        const translated = t(key);
        return translated === key ? action : translated;
    };

    const summaryLabel = (key: string): string => {
        if (!SUMMARY_KEYS.has(key)) return key;
        return t(`security.audit.summary.${key}`);
    };

    const summaryValue = (value: string | number | boolean): string => {
        if (typeof value === 'boolean') {
            return value ? t('security.value.yes') : t('security.value.no');
        }
        return truncate(String(value), 120);
    };

    const columns: DataColumn<AuditEntry>[] = [
        {
            key: 'time',
            header: t('security.audit.col_time'),
            sortValue: entry => entry.time,
            render: entry => (
                <span
                    className="whitespace-nowrap text-sm text-gray-400"
                    title={absoluteTime(entry.time)}
                >
                    {relativeTime(entry.time, t)}
                </span>
            ),
        },
        {
            key: 'user',
            header: t('security.audit.col_user'),
            render: entry => (
                <span className="break-all text-sm text-gray-300" title={entry.user}>
                    {truncate(entry.user, 40)}
                </span>
            ),
        },
        {
            key: 'ip',
            header: t('security.audit.col_ip'),
            hideBelow: 'md',
            render: entry => (
                <span className="whitespace-nowrap font-mono text-xs text-gray-400" title={entry.ip}>
                    {entry.ip}
                </span>
            ),
        },
        {
            key: 'action',
            header: t('security.audit.col_action'),
            render: entry => (
                <span className="break-words text-sm text-white" title={entry.action}>
                    {actionLabel(entry.action)}
                </span>
            ),
        },
        {
            key: 'result',
            header: t('security.audit.col_result'),
            render: entry =>
                entry.ok ? (
                    <Badge variant="success">{t('security.audit.result_ok')}</Badge>
                ) : (
                    <Badge variant="danger" title={String(entry.status)}>
                        {t('security.audit.result_failed')}
                    </Badge>
                ),
        },
        {
            key: 'summary',
            header: t('security.audit.col_summary'),
            hideBelow: 'lg',
            className: 'max-w-[18rem]',
            render: entry => {
                const parts = Object.entries(entry.summary ?? {});
                if (parts.length === 0) {
                    return <span className="text-xs text-gray-600">—</span>;
                }
                return (
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
                        {parts.map(([key, value]) => (
                            <span key={key} className="break-all text-gray-400">
                                <span className="text-gray-500">{summaryLabel(key)}:</span>{' '}
                                <span className="text-gray-300">{summaryValue(value)}</span>
                            </span>
                        ))}
                    </div>
                );
            },
        },
    ];

    if (error && entries === null) {
        return (
            <Card>
                <EmptyState
                    icon={<AlertTriangle size={32} />}
                    title={t('security.audit.load_failed')}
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
            <div className="flex items-start gap-2 rounded-lg border border-gray-800 bg-gray-900/50 px-4 py-3 text-xs text-gray-400">
                <History size={16} className="mt-0.5 flex-shrink-0 text-gray-500" />
                <p className="break-words">{t('security.audit.note')}</p>
            </div>

            {error && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-200">
                    <span className="break-words">{error}</span>
                    <Button variant="secondary" size="sm" onClick={() => void load()}>
                        {t('common.retry')}
                    </Button>
                </div>
            )}

            <Card padded={false}>
                <DataTable
                    columns={columns}
                    rows={entries ?? []}
                    rowKey={entry => entry.id}
                    loading={loading}
                    empty={t('security.audit.empty')}
                />
            </Card>
        </div>
    );
}
