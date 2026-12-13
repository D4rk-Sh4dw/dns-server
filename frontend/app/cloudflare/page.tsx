'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
    AlertCircle,
    ArrowLeft,
    ArrowRight,
    Cloud,
    Copy,
    Edit2,
    ExternalLink,
    Globe,
    Plus,
    RefreshCw,
    Search,
    Trash2,
} from 'lucide-react';
import PageLayout, { PageHeader } from '../components/PageLayout';
import { useTranslation } from '@/lib/i18n-context';
import { useConfirm } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import DataTable, { type DataColumn } from '../components/ui/DataTable';
import Input from '../components/ui/Input';
import Skeleton from '../components/ui/Skeleton';
import Badge from '../components/ui/Badge';
import RecordModal from './RecordModal';
import DynDnsTab from './DynDnsTab';
import type {
    CloudflareRecord,
    CloudflareStatus,
    CloudflareZone,
    DynDnsEntry,
    ZoneRef,
} from './types';
import { CF_DASHBOARD_URL, PROXYABLE_TYPES } from './types';
import {
    errorMessage,
    formatTtl,
    getJson,
    postJson,
    recordValue,
    shortName,
} from './helpers';

export default function CloudflarePage() {
    const { t } = useTranslation();
    return (
        <Suspense
            fallback={
                <PageLayout
                    header={
                        <PageHeader
                            icon={<Cloud className="text-orange-400" size={22} />}
                            title={t('cloudflare.title')}
                        />
                    }
                >
                    <div className="mx-auto max-w-3xl text-gray-400">{t('cloudflare.loading_config')}</div>
                </PageLayout>
            }
        >
            <CloudflarePageContent />
        </Suspense>
    );
}

function CloudflarePageContent() {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const zoneParam = searchParams.get('zone') ?? '';
    const activeTab: 'zones' | 'dyndns' = searchParams.get('tab') === 'dyndns' ? 'dyndns' : 'zones';

    const toast = useToast();
    const askConfirm = useConfirm();
    const { t } = useTranslation();

    const [status, setStatus] = useState<CloudflareStatus | null>(null);
    const [statusLoaded, setStatusLoaded] = useState(false);
    const [zones, setZones] = useState<CloudflareZone[]>([]);
    const [zonesLoaded, setZonesLoaded] = useState(false);
    const [records, setRecords] = useState<CloudflareRecord[]>([]);
    const [loadingZones, setLoadingZones] = useState(false);
    const [loadingRecords, setLoadingRecords] = useState(false);
    const [search, setSearch] = useState('');
    const [typeFilter, setTypeFilter] = useState('all');

    const [showRecordModal, setShowRecordModal] = useState(false);
    const [editingRecord, setEditingRecord] = useState<CloudflareRecord | null>(null);
    const [proxyBusy, setProxyBusy] = useState<Record<string, boolean>>({});

    const [dynDns, setDynDns] = useState<DynDnsEntry[]>([]);
    const [loadingDynDns, setLoadingDynDns] = useState(false);

    // Load "configured" state from the server. Secrets stay server-side.
    useEffect(() => {
        localStorage.removeItem('cloudflare_config');
        fetch('/api/system/cloudflare-config')
            .then(r => r.json())
            .then(data => {
                if (!data || data.error) {
                    setStatus(null);
                    return;
                }
                setStatus({
                    configured: !!data.configured,
                    authType: data.authType === 'key' ? 'key' : 'token',
                    email: data.email || '',
                    hasApiToken: !!data.hasApiToken,
                    hasApiKey: !!data.hasApiKey,
                });
            })
            .catch(() => setStatus(null))
            .finally(() => setStatusLoaded(true));
    }, []);

    const loadZones = useCallback(async () => {
        setLoadingZones(true);
        try {
            const data = await getJson('/api/cloudflare/zones');
            setZones(Array.isArray(data) ? (data as CloudflareZone[]) : []);
        } catch (err) {
            toast.error(errorMessage(err, t('cloudflare.fetch_zones_failed')));
        } finally {
            setLoadingZones(false);
            setZonesLoaded(true);
        }
    }, [toast, t]);

    const loadRecords = useCallback(
        async (zone: ZoneRef) => {
            setLoadingRecords(true);
            try {
                const query = zone.id
                    ? `zoneId=${encodeURIComponent(zone.id)}`
                    : `zoneName=${encodeURIComponent(zone.name)}`;
                const data = await getJson(`/api/cloudflare/records?${query}`);
                setRecords(Array.isArray(data) ? (data as CloudflareRecord[]) : []);
            } catch (err) {
                toast.error(errorMessage(err, t('cloudflare.fetch_records_failed')));
            } finally {
                setLoadingRecords(false);
            }
        },
        [toast, t]
    );

    const loadDynDns = useCallback(async () => {
        setLoadingDynDns(true);
        try {
            const data = (await getJson('/api/system/dyndns')) as { records?: DynDnsEntry[] };
            setDynDns(Array.isArray(data?.records) ? (data.records as DynDnsEntry[]) : []);
        } catch (err) {
            toast.error(errorMessage(err, t('cloudflare.fetch_dyndns_failed')));
        } finally {
            setLoadingDynDns(false);
        }
    }, [toast, t]);

    useEffect(() => {
        if (status?.configured) void loadZones();
    }, [status?.configured, loadZones]);

    const selectedZone = useMemo<ZoneRef | null>(() => {
        if (!zoneParam) return null;
        return zones.find(zone => zone.name === zoneParam) ?? { name: zoneParam };
    }, [zones, zoneParam]);

    useEffect(() => {
        if (!status?.configured || !zonesLoaded) return;
        if (!selectedZone) {
            setRecords([]);
            return;
        }
        void loadRecords(selectedZone);
    }, [status?.configured, zonesLoaded, selectedZone, loadRecords]);

    useEffect(() => {
        if (status?.configured && activeTab === 'dyndns') void loadDynDns();
    }, [status?.configured, activeTab, loadDynDns]);

    const updateParams = useCallback(
        (updates: Record<string, string | null>) => {
            const params = new URLSearchParams(searchParams.toString());
            for (const [key, value] of Object.entries(updates)) {
                if (value === null || value === '') params.delete(key);
                else params.set(key, value);
            }
            const query = params.toString();
            router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
        },
        [router, pathname, searchParams]
    );

    const selectZone = (zone: CloudflareZone | null) => {
        setRecords([]);
        setLoadingRecords(!!zone);
        setSearch('');
        setTypeFilter('all');
        updateParams({ zone: zone?.name ?? null, tab: null });
    };

    const recordTypes = useMemo(() => Array.from(new Set(records.map(r => r.type))).sort(), [records]);
    const effectiveType = recordTypes.includes(typeFilter) ? typeFilter : 'all';

    const filteredZones = useMemo(() => {
        if (!search.trim()) return zones;
        const query = search.toLowerCase();
        return zones.filter(zone => zone.name.toLowerCase().includes(query));
    }, [zones, search]);

    const filteredRecords = useMemo(() => {
        let list = records;
        if (effectiveType !== 'all') list = list.filter(r => r.type === effectiveType);
        if (search.trim()) {
            const query = search.toLowerCase();
            list = list.filter(
                r =>
                    r.name.toLowerCase().includes(query) ||
                    r.type.toLowerCase().includes(query) ||
                    recordValue(r).toLowerCase().includes(query)
            );
        }
        return list;
    }, [records, effectiveType, search]);

    const copyToClipboard = async (value: string, label: string) => {
        try {
            await navigator.clipboard.writeText(value);
            toast.success(t('cloudflare.copied_to_clipboard', [label]));
        } catch {
            toast.error(t('cloudflare.copy_failed'));
        }
    };

    const handleDeleteZone = async (zone: CloudflareZone) => {
        const confirmed = await askConfirm({
            title: t('cloudflare.delete_zone_title', [zone.name]),
            message: (
                <>
                    {t('cloudflare.delete_zone_message_1')}{' '}
                    <span className="font-mono text-white">{zone.name}</span>{' '}
                    {t('cloudflare.delete_zone_message_2')}
                </>
            ),
            confirmLabel: t('cloudflare.delete_zone'),
            danger: true,
            requireText: zone.name,
            requireTextHint: t('cloudflare.type_zone_to_confirm', [zone.name]),
        });
        if (!confirmed) return;
        try {
            await postJson('/api/cloudflare/zones', { action: 'delete', zone: zone.name });
            toast.success(t('cloudflare.zone_deleted', [zone.name]));
            if (selectedZone?.name === zone.name) updateParams({ zone: null });
            await loadZones();
        } catch (err) {
            toast.error(errorMessage(err, t('cloudflare.delete_zone_failed')));
        }
    };

    const openAddRecord = () => {
        setEditingRecord(null);
        setShowRecordModal(true);
    };

    const closeRecordModal = () => {
        setShowRecordModal(false);
        setEditingRecord(null);
    };

    const openEditRecord = (rec: CloudflareRecord) => {
        if (!selectedZone) return;
        setEditingRecord(rec);
        setShowRecordModal(true);
    };

    const deleteRecord = async (rec: CloudflareRecord) => {
        if (!selectedZone?.id) return;
        const confirmed = await askConfirm({
            title: t('cloudflare.delete_record_title'),
            message: (
                <>
                    {t('cloudflare.delete_record_message_1', [rec.type])}{' '}
                    <span className="font-mono text-white">{rec.name}</span>{' '}
                    {t('cloudflare.delete_record_message_2')}
                </>
            ),
            confirmLabel: t('cloudflare.delete_record'),
            danger: true,
        });
        if (!confirmed) return;
        try {
            await postJson('/api/cloudflare/records', {
                action: 'delete',
                zoneId: selectedZone.id,
                recordId: rec.id,
            });
            toast.success(t('cloudflare.record_deleted'));
            await loadRecords(selectedZone);
        } catch (err) {
            toast.error(errorMessage(err, t('cloudflare.delete_record_failed')));
        }
    };

    const toggleProxied = async (rec: CloudflareRecord) => {
        if (!selectedZone?.id) return;
        const next = !rec.proxied;
        setRecords(prev => prev.map(r => (r.id === rec.id ? { ...r, proxied: next } : r)));
        setProxyBusy(prev => ({ ...prev, [rec.id]: true }));
        try {
            await postJson('/api/cloudflare/records', {
                action: 'update',
                zoneId: selectedZone.id,
                recordId: rec.id,
                record: { proxied: next },
            });
            toast.success(next ? t('cloudflare.proxy_enabled') : t('cloudflare.proxy_disabled'));
        } catch (err) {
            setRecords(prev => prev.map(r => (r.id === rec.id ? { ...r, proxied: rec.proxied } : r)));
            toast.error(errorMessage(err, t('cloudflare.proxy_update_failed')));
        } finally {
            setProxyBusy(prev => {
                const nextBusy = { ...prev };
                delete nextBusy[rec.id];
                return nextBusy;
            });
        }
    };

    const zoneColumns: DataColumn<CloudflareZone>[] = [
        {
            key: 'name',
            header: t('cloudflare.zone'),
            render: zone => (
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => selectZone(zone)}
                        className="font-medium text-white transition-colors hover:text-orange-400"
                    >
                        {zone.name}
                    </button>
                    <a
                        href={CF_DASHBOARD_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={t('cloudflare.open_in_dashboard', [zone.name])}
                        className="rounded p-1 text-gray-600 transition-colors hover:bg-gray-800 hover:text-orange-400"
                    >
                        <ExternalLink size={12} />
                    </a>
                </div>
            ),
        },
        {
            key: 'status',
            header: t('cloudflare.status'),
            render: zone => (
                <Badge
                    variant={zone.status === 'active' ? 'success' : 'warning'}
                    className={
                        zone.status === 'active'
                            ? 'bg-green-900/50 text-green-300'
                            : 'bg-yellow-900/50 text-yellow-300'
                    }
                >
                    {zone.status}
                </Badge>
            ),
        },
        {
            key: 'plan',
            header: t('cloudflare.plan'),
            hideBelow: 'md',
            render: zone => <span className="text-gray-400">{zone.plan?.name || '-'}</span>,
        },
        {
            key: 'nameservers',
            header: t('cloudflare.nameservers'),
            hideBelow: 'lg',
            render: zone => (
                <span className="text-xs text-gray-400">{zone.name_servers?.join(', ') || '-'}</span>
            ),
        },
        {
            key: 'actions',
            header: t('cloudflare.actions'),
            className: 'whitespace-nowrap text-right',
            render: zone => (
                <>
                    <button
                        type="button"
                        onClick={() => selectZone(zone)}
                        className="mr-1 inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-blue-300 transition-colors hover:bg-blue-900/30"
                    >
                        <ExternalLink size={12} /> {t('cloudflare.manage')}
                    </button>
                    <button
                        type="button"
                        onClick={() => handleDeleteZone(zone)}
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-red-300 transition-colors hover:bg-red-900/30"
                    >
                        <Trash2 size={12} /> {t('common.delete')}
                    </button>
                </>
            ),
        },
    ];

    const recordColumns: DataColumn<CloudflareRecord>[] = [
        {
            key: 'name',
            header: t('cloudflare.name'),
            sortValue: rec => (selectedZone ? shortName(rec.name, selectedZone.name) : rec.name),
            render: rec => (
                <span className="font-mono text-sm text-white" title={rec.name}>
                    {shortName(rec.name, selectedZone?.name ?? '')}
                </span>
            ),
        },
        {
            key: 'type',
            header: t('cloudflare.type'),
            sortValue: rec => rec.type,
            render: rec => <Badge>{rec.type}</Badge>,
        },
        {
            key: 'content',
            header: t('cloudflare.content'),
            className: 'max-w-[16rem] md:max-w-md',
            render: rec => {
                const value = recordValue(rec);
                return (
                    <div className="flex items-center gap-1.5">
                        <span
                            className="min-w-0 flex-1 truncate font-mono text-sm text-gray-300"
                            title={value}
                        >
                            {value}
                        </span>
                        {value && (
                            <button
                                type="button"
                                onClick={() => copyToClipboard(value, t('cloudflare.content'))}
                                title={t('cloudflare.copy_content')}
                                aria-label={t('cloudflare.copy_content')}
                                className="flex-shrink-0 rounded p-1 text-gray-500 transition-colors hover:bg-gray-800 hover:text-white"
                            >
                                <Copy size={12} />
                            </button>
                        )}
                    </div>
                );
            },
        },
        {
            key: 'ttl',
            header: t('cloudflare.ttl'),
            hideBelow: 'md',
            render: rec => (
                <span className="text-sm text-gray-400" title={t('cloudflare.ttl_seconds', [rec.ttl])}>
                    {formatTtl(rec.ttl, t)}
                </span>
            ),
        },
        {
            key: 'proxied',
            header: t('cloudflare.proxy'),
            render: rec => {
                const busy = !!proxyBusy[rec.id];
                if (PROXYABLE_TYPES.includes(rec.type) && selectedZone?.id) {
                    return (
                        <button
                            type="button"
                            onClick={() => toggleProxied(rec)}
                            disabled={busy}
                            aria-pressed={!!rec.proxied}
                            title={
                                rec.proxied
                                    ? t('cloudflare.proxy_on_hint')
                                    : t('cloudflare.proxy_off_hint')
                            }
                            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs transition-colors disabled:opacity-50 ${
                                rec.proxied
                                    ? 'bg-orange-900/50 text-orange-300 hover:bg-orange-900/70'
                                    : 'bg-gray-800 text-gray-400 hover:bg-gray-700 hover:text-white'
                            }`}
                        >
                            <Cloud size={12} />
                            {rec.proxied ? t('cloudflare.proxied') : t('cloudflare.dns_only')}
                        </button>
                    );
                }
                if (PROXYABLE_TYPES.includes(rec.type)) {
                    return (
                        <span
                            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs ${
                                rec.proxied
                                    ? 'bg-orange-900/50 text-orange-300'
                                    : 'bg-gray-800 text-gray-400'
                            }`}
                        >
                            <Cloud size={12} />
                            {rec.proxied ? t('cloudflare.proxied') : t('cloudflare.dns_only')}
                        </span>
                    );
                }
                return <span className="text-xs text-gray-600">-</span>;
            },
        },
        {
            key: 'actions',
            header: t('cloudflare.actions'),
            className: 'whitespace-nowrap text-right',
            render: rec => (
                <>
                    <button
                        type="button"
                        onClick={() => openEditRecord(rec)}
                        disabled={!selectedZone?.id}
                        className="mr-1 inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-blue-300 transition-colors hover:bg-blue-900/30 disabled:opacity-40"
                    >
                        <Edit2 size={12} /> {t('common.edit')}
                    </button>
                    <button
                        type="button"
                        onClick={() => deleteRecord(rec)}
                        disabled={!selectedZone?.id}
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-red-300 transition-colors hover:bg-red-900/30 disabled:opacity-40"
                    >
                        <Trash2 size={12} /> {t('common.delete')}
                    </button>
                </>
            ),
        },
    ];

    const refreshing = loadingZones || loadingRecords || loadingDynDns;
    const zoneKnown = !zoneParam || zones.some(z => z.name === zoneParam);

    if (!statusLoaded) {
        return (
            <PageLayout
                header={
                    <PageHeader
                        icon={<Cloud className="text-orange-400" size={22} />}
                        title={t('cloudflare.title')}
                    />
                }
            >
                <div className="mx-auto max-w-3xl space-y-3">
                    <Skeleton className="h-5 w-64" />
                    <Skeleton className="h-24 rounded-xl border border-gray-900" />
                </div>
            </PageLayout>
        );
    }

    if (!status?.configured) {
        return (
            <PageLayout
                header={
                    <PageHeader
                        icon={<Cloud className="text-orange-400" size={22} />}
                        title={t('cloudflare.title')}
                    />
                }
            >
                <div className="mx-auto max-w-2xl">
                    <Card className="border-gray-800" bodyClassName="p-6">
                        <div className="flex items-start gap-4">
                            <div className="flex-shrink-0 rounded-lg bg-orange-500/10 p-3">
                                <Cloud className="text-orange-400" size={24} />
                            </div>
                            <div className="min-w-0 flex-1">
                                <h2 className="text-lg font-semibold text-white">{t('cloudflare.not_configured_title')}</h2>
                                <p className="mt-1 text-sm text-gray-400">
                                    {t('cloudflare.not_configured_desc')}
                                </p>
                                <Link
                                    href="/settings"
                                    className="mt-4 inline-flex items-center gap-2 rounded-lg bg-orange-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-orange-500"
                                >
                                    {t('cloudflare.open_settings')} <ArrowRight size={16} />
                                </Link>
                            </div>
                        </div>
                    </Card>
                </div>
            </PageLayout>
        );
    }

    return (
        <PageLayout
            header={
                <PageHeader
                    icon={<Cloud className="text-orange-400" size={22} />}
                    title={t('cloudflare.title')}
                    subtitle={t('cloudflare.subtitle')}
                    actions={
                        <Button
                            variant="secondary"
                            icon={<RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />}
                            onClick={() => {
                                if (activeTab === 'dyndns') void loadDynDns();
                                else if (selectedZone) void loadRecords(selectedZone);
                                else void loadZones();
                            }}
                        >
                            {t('common.refresh')}
                        </Button>
                    }
                />
            }
        >
            <div className="mx-auto max-w-7xl space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex rounded-lg border border-gray-800 bg-gray-950 p-1">
                        <button
                            type="button"
                            onClick={() => updateParams({ tab: null })}
                            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                                activeTab === 'zones'
                                    ? 'bg-gray-800 text-white'
                                    : 'text-gray-400 hover:text-white'
                            }`}
                        >
                            <Globe size={14} /> {t('cloudflare.tab_zones')}
                        </button>
                        <button
                            type="button"
                            onClick={() => updateParams({ tab: 'dyndns' })}
                            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                                activeTab === 'dyndns'
                                    ? 'bg-gray-800 text-white'
                                    : 'text-gray-400 hover:text-white'
                            }`}
                        >
                            <RefreshCw size={14} /> DynDNS
                        </button>
                    </div>

                    <div className="relative w-full sm:w-72">
                        <Search
                            size={16}
                            className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-gray-500"
                        />
                        <Input
                            type="text"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder={
                                activeTab === 'dyndns'
                                    ? t('cloudflare.search_dyndns')
                                    : selectedZone
                                      ? t('cloudflare.search_records')
                                      : t('cloudflare.search_zones')
                            }
                            className="pl-9 focus:border-orange-500"
                        />
                    </div>
                </div>

                {activeTab === 'dyndns' ? (
                    <Card padded={false}>
                        <DynDnsTab
                            entries={dynDns}
                            setEntries={setDynDns}
                            loading={loadingDynDns}
                            search={search}
                            reload={loadDynDns}
                            onOpenZones={() => updateParams({ tab: null })}
                        />
                    </Card>
                ) : selectedZone ? (
                    <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                                type="button"
                                onClick={() => selectZone(null)}
                                className="inline-flex items-center gap-2 text-sm text-gray-400 transition-colors hover:text-white"
                            >
                                <ArrowLeft size={16} /> {t('cloudflare.back_to_zones')}
                            </button>
                            <div className="flex items-center gap-2">
                                <span className="font-mono text-sm text-gray-300">{selectedZone.name}</span>
                                <a
                                    href={CF_DASHBOARD_URL}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={t('cloudflare.open_in_dashboard', [selectedZone.name])}
                                    className="rounded p-1 text-gray-500 transition-colors hover:bg-gray-800 hover:text-orange-400"
                                >
                                    <ExternalLink size={14} />
                                </a>
                                <Button
                                    icon={<Plus size={16} />}
                                    onClick={openAddRecord}
                                    disabled={!selectedZone.id}
                                    title={selectedZone.id ? t('cloudflare.add_record_hint') : t('cloudflare.zone_not_found_cf')}
                                    className="bg-orange-600 hover:bg-orange-500 focus:ring-orange-500"
                                >
                                    {t('cloudflare.add_record')}
                                </Button>
                            </div>
                        </div>

                        {!zoneKnown && (
                            <div className="flex items-start gap-2 rounded-lg border border-yellow-800/60 bg-yellow-950/30 px-4 py-3 text-sm text-yellow-200">
                                <AlertCircle size={16} className="mt-0.5 flex-shrink-0" />
                                <span>
                                    {t('cloudflare.zone_not_in_account')}
                                </span>
                            </div>
                        )}

                        {(records.length > 0 || loadingRecords) && (
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="mr-1 text-xs uppercase tracking-wide text-gray-500">{t('cloudflare.type')}</span>
                                    {['all', ...recordTypes].map(type => {
                                        const active = effectiveType === type;
                                        return (
                                            <button
                                                key={type}
                                                type="button"
                                                onClick={() => setTypeFilter(type)}
                                                className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                                                    active
                                                        ? 'border-orange-500/50 bg-orange-500/15 text-orange-300'
                                                        : 'border-gray-800 bg-gray-950 text-gray-400 hover:border-gray-700 hover:text-white'
                                                }`}
                                            >
                                                {type === 'all' ? t('common.all') : type}
                                            </button>
                                        );
                                    })}
                                </div>
                                <span className="text-xs text-gray-500">
                                    {t('cloudflare.record_count', [filteredRecords.length, records.length])}
                                </span>
                            </div>
                        )}

                        <Card padded={false}>
                            <DataTable
                                key={selectedZone.name}
                                columns={recordColumns}
                                rows={filteredRecords}
                                rowKey={rec => rec.id}
                                loading={!zonesLoaded || loadingRecords}
                                empty={
                                    records.length === 0
                                        ? t('cloudflare.no_records')
                                        : t('cloudflare.no_records_filtered')
                                }
                            />
                        </Card>
                    </div>
                ) : (
                    <Card padded={false}>
                        <DataTable
                            columns={zoneColumns}
                            rows={filteredZones}
                            rowKey={zone => zone.id}
                            loading={loadingZones}
                            empty={
                                search
                                    ? t('cloudflare.no_zones_search')
                                    : t('cloudflare.no_zones')
                            }
                        />
                    </Card>
                )}

                {showRecordModal && selectedZone && (
                    <RecordModal
                        zone={selectedZone}
                        editingRecord={editingRecord}
                        onClose={closeRecordModal}
                        onSaved={() => loadRecords(selectedZone)}
                    />
                )}
            </div>
        </PageLayout>
    );
}
