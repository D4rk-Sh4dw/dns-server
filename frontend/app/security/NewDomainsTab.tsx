'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Ban, Globe, MonitorSmartphone, Stethoscope } from 'lucide-react';

import { Badge, Button, Card, DataTable, EmptyState, Input, Skeleton, type DataColumn } from '../components/ui';
import BlockDialog from '../../components/BlockDialog';
import { useTranslation } from '@/lib/i18n-context';
import type { NewDomainEntry, SecurityConfig, SecurityOverview } from './types';
import { absoluteTime, relativeTime, truncate } from './helpers';

interface NewDomainsTabProps {
    overview: SecurityOverview | null;
    config: SecurityConfig | null;
    loading: boolean;
    error: string | null;
    /** Keys that exist in the inventory; only those get an open button. */
    deviceKeys: ReadonlySet<string> | null;
    onReload: () => Promise<void>;
    onOpenSettings: () => void;
}

export default function NewDomainsTab({
    overview,
    config,
    loading,
    error,
    deviceKeys,
    onReload,
    onOpenSettings,
}: NewDomainsTabProps) {
    const { t } = useTranslation();
    const [search, setSearch] = useState('');
    const [blockDomain, setBlockDomain] = useState<string | null>(null);

    const domains = useMemo(() => overview?.newDomains ?? [], [overview]);

    const filtered = useMemo(() => {
        const query = search.trim().toLowerCase();
        if (!query) return domains;
        return domains.filter(
            entry =>
                entry.domain.toLowerCase().includes(query) ||
                entry.deviceName.toLowerCase().includes(query)
        );
    }, [domains, search]);

    const detectorEnabled = !!config?.detectors.newDomains;
    const enabled = !!overview?.enabled && detectorEnabled;

    const columns: DataColumn<NewDomainEntry>[] = [
        {
            key: 'domain',
            header: t('security.domains.col_domain'),
            className: 'max-w-[14rem] md:max-w-md',
            render: entry => (
                <span
                    className="inline-block min-w-40 break-all font-mono text-sm text-white"
                    title={entry.domain}
                >
                    {truncate(entry.domain, 80)}
                </span>
            ),
        },
        {
            key: 'device',
            header: t('security.domains.col_device'),
            className: 'max-w-[12rem]',
            render: entry => (
                <span className="break-words text-sm text-gray-300" title={entry.deviceName}>
                    {truncate(entry.deviceName, 40)}
                </span>
            ),
        },
        {
            key: 'firstSeen',
            header: t('security.domains.col_first_seen'),
            sortValue: entry => entry.firstSeen,
            render: entry => (
                <span className="whitespace-nowrap text-sm text-gray-400" title={absoluteTime(entry.firstSeen)}>
                    {relativeTime(entry.firstSeen, t)}
                </span>
            ),
        },
        {
            key: 'actions',
            header: t('security.domains.col_actions'),
            className: 'whitespace-nowrap text-right',
            render: entry => (
                <div className="flex flex-wrap items-center justify-end gap-1">
                    <Button
                        variant="ghost"
                        size="sm"
                        icon={<Ban size={12} />}
                        onClick={() => setBlockDomain(entry.domain)}
                    >
                        {t('blocks.create_domain')}
                    </Button>
                    <Link
                        href={`/diagnose?domain=${encodeURIComponent(entry.domain)}`}
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-blue-300 transition-colors hover:bg-blue-900/30"
                    >
                        <Stethoscope size={12} />
                        {t('security.incidents.diagnose')}
                    </Link>
                    {deviceKeys?.has(entry.deviceKey) && (
                        <Link
                            href={`/devices?device=${encodeURIComponent(entry.deviceKey)}`}
                            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-blue-300 transition-colors hover:bg-blue-900/30"
                        >
                            <MonitorSmartphone size={12} />
                            {t('devices.open_device')}
                        </Link>
                    )}
                </div>
            ),
        },
    ];

    if (loading && !overview) {
        return (
            <div className="space-y-3">
                <Skeleton className="h-16 rounded-xl border border-gray-900" />
                <Skeleton className="h-64 rounded-xl border border-gray-900" />
            </div>
        );
    }

    if (!overview) {
        return (
            <Card>
                <EmptyState
                    icon={<AlertTriangle size={32} />}
                    title={t('security.domains.load_failed')}
                    description={error ?? t('common.error')}
                />
            </Card>
        );
    }

    return (
        <div className="space-y-4">
            {overview.learning?.active && enabled && (
                <div className="flex items-start gap-2 rounded-lg border border-blue-900/60 bg-blue-950/30 px-4 py-3 text-sm text-blue-200">
                    <Globe size={16} className="mt-0.5 flex-shrink-0" />
                    <p className="break-words">
                        {t('security.domains.learning', [
                            absoluteTime(overview.learning.until),
                        ])}
                    </p>
                </div>
            )}

            {!enabled && (
                <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-gray-700 bg-gray-900/60 px-4 py-3">
                    <div className="flex min-w-0 items-start gap-2">
                        <AlertTriangle size={16} className="mt-0.5 flex-shrink-0 text-gray-400" />
                        <div className="min-w-0">
                            <p className="text-sm font-medium text-white">
                                {overview.enabled
                                    ? t('security.domains.off_title')
                                    : t('security.domains.monitor_off_title')}
                            </p>
                            <p className="mt-0.5 text-xs text-gray-400">
                                {overview.enabled
                                    ? t('security.domains.off_desc')
                                    : t('security.domains.monitor_off_desc')}
                            </p>
                        </div>
                    </div>
                    <Button variant="secondary" size="sm" onClick={onOpenSettings}>
                        {t('security.domains.open_settings')}
                    </Button>
                </div>
            )}

            <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="w-full sm:w-72">
                    <Input
                        value={search}
                        onChange={event => setSearch(event.target.value)}
                        placeholder={t('security.domains.search')}
                        aria-label={t('security.domains.search')}
                    />
                </div>
                <Badge>
                    {t('security.domains.count', [filtered.length, domains.length])}
                </Badge>
            </div>

            <Card padded={false}>
                <DataTable
                    columns={columns}
                    rows={filtered}
                    rowKey={entry => `${entry.deviceKey}:${entry.domain}`}
                    empty={
                        domains.length === 0
                            ? t('security.domains.empty')
                            : t('security.domains.empty_filtered')
                    }
                />
            </Card>

            {blockDomain && (
                <BlockDialog
                    open
                    kind="domain"
                    target={blockDomain}
                    label={blockDomain}
                    internetAvailable
                    onClose={() => setBlockDomain(null)}
                    onCreated={onReload}
                />
            )}
        </div>
    );
}
