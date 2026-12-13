'use client';

import { useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { CheckCircle2, Globe, RefreshCw, Trash2, XCircle } from 'lucide-react';
import DataTable, { type DataColumn } from '../components/ui/DataTable';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import EmptyState from '../components/ui/EmptyState';
import Switch from '../components/ui/Switch';
import { useTranslation } from '@/lib/i18n-context';
import { useConfirm } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';
import type { DynDnsEntry } from './types';
import {
    errorMessage,
    formatInterval,
    hostnameOf,
    postJson,
    relativeTime,
} from './helpers';

interface DynDnsTabProps {
    entries: DynDnsEntry[];
    setEntries: Dispatch<SetStateAction<DynDnsEntry[]>>;
    loading: boolean;
    search: string;
    reload: () => Promise<void>;
    onOpenZones: () => void;
}

/** Dynamic DNS tab: lists entries, allows checks, toggling and deletion. */
export default function DynDnsTab({
    entries,
    setEntries,
    loading,
    search,
    reload,
    onOpenZones,
}: DynDnsTabProps) {
    const toast = useToast();
    const askConfirm = useConfirm();
    const { t } = useTranslation();
    const [busy, setBusy] = useState<Record<string, boolean>>({});

    const filteredEntries = useMemo(() => {
        if (!search.trim()) return entries;
        const query = search.toLowerCase();
        return entries.filter(
            entry =>
                hostnameOf(entry).toLowerCase().includes(query) ||
                entry.type.toLowerCase().includes(query) ||
                (entry.lastIp ?? '').toLowerCase().includes(query)
        );
    }, [entries, search]);

    const clearBusy = (id: string) => {
        setBusy(prev => {
            const next = { ...prev };
            delete next[id];
            return next;
        });
    };

    const checkEntry = async (entry: DynDnsEntry) => {
        setBusy(prev => ({ ...prev, [entry.id]: true }));
        try {
            const data = (await postJson('/api/system/dyndns', {
                action: 'check',
                id: entry.id,
                force: true,
            })) as { updated?: boolean; ip?: string | null; error?: string };
            if (data.error) {
                toast.error(`${hostnameOf(entry)}: ${data.error}`);
            } else if (data.updated) {
                toast.success(
                    t('cloudflare.dyndns_updated', [
                        hostnameOf(entry),
                        data.ip ?? t('cloudflare.current_public_ip'),
                    ])
                );
            } else {
                toast.info(
                    data.ip
                        ? t('cloudflare.dyndns_already', [hostnameOf(entry), data.ip])
                        : t('cloudflare.dyndns_checked_no_ip', [hostnameOf(entry)])
                );
            }
            await reload();
        } catch (err) {
            toast.error(errorMessage(err, t('cloudflare.dyndns_check_failed')));
        } finally {
            clearBusy(entry.id);
        }
    };

    const toggleEnabled = async (entry: DynDnsEntry) => {
        const enabled = !entry.enabled;
        setEntries(prev => prev.map(item => (item.id === entry.id ? { ...item, enabled } : item)));
        setBusy(prev => ({ ...prev, [entry.id]: true }));
        try {
            await postJson('/api/system/dyndns', {
                action: 'update',
                id: entry.id,
                updates: { enabled },
            });
            toast.success(
                enabled
                    ? t('cloudflare.dyndns_enabled', [hostnameOf(entry)])
                    : t('cloudflare.dyndns_disabled', [hostnameOf(entry)])
            );
        } catch (err) {
            setEntries(prev =>
                prev.map(item => (item.id === entry.id ? { ...item, enabled: entry.enabled } : item))
            );
            toast.error(errorMessage(err, t('cloudflare.dyndns_update_failed')));
        } finally {
            clearBusy(entry.id);
        }
    };

    const deleteEntry = async (entry: DynDnsEntry) => {
        const confirmed = await askConfirm({
            title: t('cloudflare.delete_dyndns_title'),
            message: (
                <>
                    {t('cloudflare.delete_dyndns_message_1')}{' '}
                    <span className="font-mono text-white">{hostnameOf(entry)}</span>{' '}
                    {t('cloudflare.delete_dyndns_message_2')}
                </>
            ),
            confirmLabel: t('cloudflare.delete_entry'),
            danger: true,
        });
        if (!confirmed) return;
        setBusy(prev => ({ ...prev, [entry.id]: true }));
        try {
            await postJson('/api/system/dyndns', { action: 'delete', id: entry.id });
            toast.success(t('cloudflare.dyndns_deleted'));
            await reload();
        } catch (err) {
            toast.error(errorMessage(err, t('cloudflare.dyndns_delete_failed')));
        } finally {
            clearBusy(entry.id);
        }
    };

    const columns: DataColumn<DynDnsEntry>[] = [
        {
            key: 'hostname',
            header: t('cloudflare.hostname'),
            render: entry => (
                <span className="font-mono text-sm text-white" title={hostnameOf(entry)}>
                    {hostnameOf(entry)}
                </span>
            ),
        },
        {
            key: 'type',
            header: t('cloudflare.type'),
            render: entry => <Badge>{entry.type}</Badge>,
        },
        {
            key: 'interval',
            header: t('cloudflare.interval'),
            hideBelow: 'md',
            render: entry => (
                <span className="text-sm text-gray-400">
                    {formatInterval(entry.intervalMinutes)}
                </span>
            ),
        },
        {
            key: 'lastIp',
            header: t('cloudflare.last_ip'),
            className: 'hidden sm:table-cell',
            render: entry => (
                <span className="font-mono text-sm text-gray-300">{entry.lastIp || '—'}</span>
            ),
        },
        {
            key: 'lastChecked',
            header: t('cloudflare.last_checked'),
            hideBelow: 'lg',
            render: entry => (
                <span className="text-sm text-gray-400" title={entry.lastCheckedAt || t('cloudflare.never_checked')}>
                    {relativeTime(entry.lastCheckedAt, t)}
                </span>
            ),
        },
        {
            key: 'status',
            header: t('cloudflare.status'),
            render: entry =>
                entry.lastError ? (
                    <Badge variant="danger" title={entry.lastError}>
                        <XCircle size={12} /> {t('cloudflare.status_error')}
                    </Badge>
                ) : entry.lastIp ? (
                    <Badge variant="success">
                        <CheckCircle2 size={12} /> OK
                    </Badge>
                ) : (
                    <Badge>{t('cloudflare.status_pending')}</Badge>
                ),
        },
        {
            key: 'enabled',
            header: t('cloudflare.enabled'),
            render: entry => {
                const isBusy = !!busy[entry.id];
                return (
                    <Switch
                        checked={entry.enabled}
                        onCheckedChange={() => void toggleEnabled(entry)}
                        disabled={isBusy}
                        activeClassName="bg-orange-600"
                        ariaLabel={
                            entry.enabled
                                ? t('cloudflare.disable_host', [hostnameOf(entry)])
                                : t('cloudflare.enable_host', [hostnameOf(entry)])
                        }
                    />
                );
            },
        },
        {
            key: 'actions',
            header: t('cloudflare.actions'),
            className: 'whitespace-nowrap text-right',
            render: entry => {
                const isBusy = !!busy[entry.id];
                return (
                    <>
                        <button
                            type="button"
                            onClick={() => checkEntry(entry)}
                            disabled={isBusy}
                            className="mr-1 inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-blue-300 transition-colors hover:bg-blue-900/30 disabled:opacity-50"
                        >
                            <RefreshCw size={12} className={isBusy ? 'animate-spin' : ''} />
                            {t('cloudflare.check_now')}
                        </button>
                        <button
                            type="button"
                            onClick={() => deleteEntry(entry)}
                            disabled={isBusy}
                            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-red-300 transition-colors hover:bg-red-900/30 disabled:opacity-50"
                        >
                            <Trash2 size={12} /> {t('common.delete')}
                        </button>
                    </>
                );
            },
        },
    ];

    return (
        <DataTable
            columns={columns}
            rows={filteredEntries}
            rowKey={entry => entry.id}
            loading={loading}
            empty={
                search ? (
                    t('cloudflare.no_dyndns_search')
                ) : (
                    <EmptyState
                        icon={<RefreshCw size={28} />}
                        title={t('cloudflare.no_dyndns')}
                        description={t('cloudflare.no_dyndns_desc')}
                        action={
                            <Button variant="secondary" icon={<Globe size={14} />} onClick={onOpenZones}>
                                {t('cloudflare.open_zones')}
                            </Button>
                        }
                    />
                )
            }
        />
    );
}
