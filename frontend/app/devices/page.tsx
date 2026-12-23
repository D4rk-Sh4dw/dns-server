'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
    AlertTriangle,
    CheckCheck,
    MonitorSmartphone,
    RefreshCw,
    RotateCw,
} from 'lucide-react';

import PageLayout, { PageHeader } from '../components/PageLayout';
import {
    Badge,
    Button,
    Card,
    DataTable,
    EmptyState,
    Input,
    Select,
    Skeleton,
    type DataColumn,
} from '../components/ui';
import { useConfirm } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';
import { useTranslation } from '@/lib/i18n-context';
import { DEVICE_TYPES } from '@/lib/device-types';
import type { BlocksResponse, DeviceListResponse, DeviceWithMeta } from './types';
import {
    activeDeviceBlocks,
    countNewDevices,
    deviceDisplayName,
    deviceErrorKey,
    deviceMac,
    filterDevices,
    incidentSummary,
    primaryAddress,
    sortDevices,
    typeLabel,
    type ApprovalFilter,
    type TypeFilter,
} from './helpers';
import DeviceDetailDialog from './DeviceDetailDialog';
import {
    absoluteTime,
    errorMessage,
    getJson,
    postJson,
    relativeTime,
} from '../security/helpers';

const POLL_MS = 30_000;

const WAZUH_LIGHT_CLASSES = {
    red: 'bg-red-500',
    yellow: 'bg-amber-400',
    green: 'bg-emerald-500',
    grey: 'bg-gray-500',
} as const;

export default function DevicesPage() {
    const { t } = useTranslation();

    return (
        <Suspense
            fallback={
                <PageLayout
                    header={
                        <PageHeader
                            icon={<MonitorSmartphone size={22} />}
                            title={t('devices.title')}
                        />
                    }
                >
                    <div className="mx-auto max-w-5xl space-y-3">
                        <Skeleton className="h-10 w-72" />
                        <Skeleton className="h-40 rounded-xl border border-gray-900" />
                    </div>
                </PageLayout>
            }
        >
            <DevicesPageContent />
        </Suspense>
    );
}

function DevicesPageContent() {
    const { t } = useTranslation();
    const toast = useToast();
    const askConfirm = useConfirm();
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();

    const [devices, setDevices] = useState<DeviceWithMeta[] | null>(null);
    const [blocks, setBlocks] = useState<BlocksResponse['blocks']>([]);
    const [internetAvailable, setInternetAvailable] = useState(false);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [approving, setApproving] = useState(false);

    const [search, setSearch] = useState('');
    const [approval, setApproval] = useState<ApprovalFilter>('all');
    const [type, setType] = useState<TypeFilter>('all');

    const loadDevices = useCallback(
        async (silent: boolean) => {
            try {
                const data = (await getJson('/api/devices')) as DeviceListResponse;
                setDevices(Array.isArray(data?.devices) ? data.devices : []);
                if (!silent) setError(null);
            } catch (err) {
                // Keep the rows that are already on screen.
                if (!silent) setError(errorMessage(err, t('devices.load_failed')));
            }
        },
        [t]
    );

    const loadBlocks = useCallback(
        async (silent: boolean) => {
            try {
                const data = (await getJson('/api/blocks')) as BlocksResponse;
                setBlocks(Array.isArray(data?.blocks) ? data.blocks : []);
                setInternetAvailable(data?.capabilities?.internet === true);
                if (!silent) setError(null);
            } catch (err) {
                // The list and the edit dialog stay usable without block data.
                if (!silent) setError(errorMessage(err, t('blocks.load_failed')));
            }
        },
        [t]
    );

    useEffect(() => {
        let cancelled = false;
        void (async () => {
            await Promise.all([loadDevices(false), loadBlocks(false)]);
            if (!cancelled) setLoading(false);
        })();
        return () => {
            cancelled = true;
        };
    }, [loadDevices, loadBlocks]);

    // Silent refresh; pauses while the tab is hidden and never clears a form.
    useEffect(() => {
        const tick = () => {
            if (document.hidden) return;
            void loadDevices(true);
            void loadBlocks(true);
        };
        const timer = window.setInterval(tick, POLL_MS);
        const onVisibility = () => {
            if (!document.hidden) tick();
        };
        document.addEventListener('visibilitychange', onVisibility);
        return () => {
            window.clearInterval(timer);
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, [loadDevices, loadBlocks]);

    const refresh = async () => {
        setRefreshing(true);
        try {
            await Promise.all([loadDevices(false), loadBlocks(false)]);
        } finally {
            setRefreshing(false);
        }
    };

    const reloadDevices = async () => {
        await Promise.all([loadDevices(true), loadBlocks(true)]);
    };

    const filtered = useMemo(
        () => sortDevices(filterDevices(devices ?? [], { search, approval, type })),
        [devices, search, approval, type]
    );

    const newCount = countNewDevices(devices ?? []);
    const selectedKey = searchParams.get('device');
    const selected = devices?.find(device => device.key === selectedKey) ?? null;

    const openDevice = (key: string) => {
        const params = new URLSearchParams(searchParams.toString());
        params.set('device', key);
        router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    };

    const closeDevice = () => {
        const params = new URLSearchParams(searchParams.toString());
        params.delete('device');
        const query = params.toString();
        router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    };

    const approveAll = async () => {
        const confirmed = await askConfirm({
            title: t('devices.approve_all_title'),
            message: t('devices.approve_all_message', [newCount]),
            confirmLabel: t('devices.approve_all'),
        });
        if (!confirmed) return;

        setApproving(true);
        try {
            await postJson('/api/devices', { action: 'approveAll' });
            toast.success(t('devices.approve_all_toast'));
            await loadDevices(true);
        } catch (err) {
            const code = err instanceof Error ? err.message : '';
            toast.error(t(deviceErrorKey(code)));
        } finally {
            setApproving(false);
        }
    };

    const columns: DataColumn<DeviceWithMeta>[] = [
        {
            key: 'name',
            header: t('devices.col_name'),
            className: 'max-w-[16rem]',
            render: device => {
                const name = deviceDisplayName(device);
                return (
                    <div className="min-w-0 space-y-0.5">
                        <button
                            type="button"
                            onClick={() => openDevice(device.key)}
                            className="break-words text-left text-sm font-medium text-white hover:text-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            aria-label={`${t('devices.open_device')}: ${name}`}
                        >
                            {name}
                        </button>
                        <p className="break-words text-xs text-gray-500">
                            {typeLabel(device.type, t)}
                            {device.vendor ? ` · ${device.vendor}` : ''}
                        </p>
                        {device.randomMac && (
                            <span
                                title={t('devices.random_mac_hint')}
                                aria-label={t('devices.random_mac_hint')}
                            >
                                <Badge variant="neutral">{t('devices.private_mac')}</Badge>
                            </span>
                        )}
                    </div>
                );
            },
        },
        {
            key: 'ip',
            header: t('devices.col_ip'),
            sortValue: device => primaryAddress(device) ?? '',
            render: device => (
                <span className="whitespace-nowrap font-mono text-sm text-gray-300">
                    {primaryAddress(device) ?? '—'}
                </span>
            ),
        },
        {
            key: 'lastSeen',
            header: t('devices.col_last_seen'),
            sortValue: device => device.lastSeen,
            render: device => (
                <span
                    className="whitespace-nowrap text-sm text-gray-400"
                    title={device.lastSeen ? absoluteTime(device.lastSeen) : undefined}
                >
                    {device.lastSeen ? relativeTime(device.lastSeen, t) : '—'}
                </span>
            ),
        },
        {
            key: 'wazuh',
            header: t('devices.col_wazuh'),
            render: device =>
                device.wazuhLight ? (
                    <span
                        className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-gray-300"
                        title={t('devices.wazuh_display_only')}
                    >
                        <span
                            className={`h-2.5 w-2.5 rounded-full ${WAZUH_LIGHT_CLASSES[device.wazuhLight]}`}
                        />
                        {t(`wazuh.light.${device.wazuhLight}`)}
                    </span>
                ) : (
                    <span className="text-xs text-gray-500">—</span>
                ),
        },
        {
            key: 'approval',
            header: t('devices.col_approval'),
            sortValue: device => device.approval,
            render: device => (
                <Badge
                    variant={
                        device.approval === 'approved'
                            ? 'success'
                            : device.approval === 'rejected'
                              ? 'danger'
                              : 'warning'
                    }
                >
                    {t(`devices.approval_${device.approval}`)}
                </Badge>
            ),
        },
        {
            key: 'incidents',
            header: t('devices.col_incidents'),
            render: device => (
                <div className="flex flex-wrap items-center gap-1">
                    {device.openIncidents.high > 0 && (
                        <Badge variant="danger">
                            {t('security.severity.high')} {device.openIncidents.high}
                        </Badge>
                    )}
                    {device.openIncidents.medium > 0 && (
                        <Badge variant="warning">
                            {t('security.severity.medium')} {device.openIncidents.medium}
                        </Badge>
                    )}
                    {device.openIncidents.low > 0 && (
                        <Badge variant="neutral">
                            {t('security.severity.low')} {device.openIncidents.low}
                        </Badge>
                    )}
                    {device.openIncidents.high === 0 &&
                        device.openIncidents.medium === 0 &&
                        device.openIncidents.low === 0 && (
                            <span className="text-xs text-gray-500">
                                {t('devices.incidents_none')}
                            </span>
                        )}
                </div>
            ),
        },
        {
            key: 'blocks',
            header: t('security.tab_blocks'),
            render: device => (
                <div className="flex flex-wrap items-center gap-1">
                    {device.blocks.length === 0 ? (
                        <span className="text-xs text-gray-500">—</span>
                    ) : (
                        <>
                            {blocks.some(
                                block =>
                                    block.target === device.key &&
                                    block.kind === 'deviceDns' &&
                                    device.blocks.includes(block.id)
                            ) && <Badge variant="danger">{t('devices.badge_dns')}</Badge>}
                            {blocks.some(
                                block =>
                                    block.target === device.key &&
                                    block.kind === 'deviceInternet' &&
                                    device.blocks.includes(block.id)
                            ) && (
                                <Badge variant="danger">{t('devices.badge_internet')}</Badge>
                            )}
                        </>
                    )}
                </div>
            ),
        },
    ];

    const header = (
        <PageHeader
            icon={<MonitorSmartphone size={22} />}
            title={t('devices.title')}
            subtitle={t('devices.subtitle')}
            wrapSubtitle
            actions={
                <Button
                    variant="secondary"
                    icon={
                        <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
                    }
                    loading={refreshing}
                    onClick={() => void refresh()}
                >
                    {t('common.refresh')}
                </Button>
            }
        />
    );

    if (loading && !devices) {
        return (
            <PageLayout header={header}>
                <div className="mx-auto max-w-5xl space-y-3">
                    <Skeleton className="h-10 rounded-xl border border-gray-900" />
                    <Skeleton className="h-16 rounded-xl border border-gray-900" />
                    {Array.from({ length: 4 }).map((__, index) => (
                        <Skeleton key={index} className="h-24 rounded-xl border border-gray-900" />
                    ))}
                </div>
            </PageLayout>
        );
    }

    if (!devices) {
        return (
            <PageLayout header={header}>
                <div className="mx-auto max-w-5xl">
                    <Card>
                        <EmptyState
                            icon={<AlertTriangle size={32} />}
                            title={t('devices.load_failed')}
                            description={error ?? t('common.error')}
                            action={
                                <Button variant="secondary" onClick={() => void refresh()}>
                                    {t('common.retry')}
                                </Button>
                            }
                        />
                    </Card>
                </div>
            </PageLayout>
        );
    }

    const filtersActive = !!search.trim() || approval !== 'all' || type !== 'all';

    return (
        <PageLayout header={header}>
            <div className="mx-auto max-w-5xl space-y-4">
                {error && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-200">
                        <span className="flex min-w-0 items-start gap-2">
                            <AlertTriangle size={16} className="mt-0.5 flex-shrink-0" />
                            <span className="break-words">{error}</span>
                        </span>
                        <Button
                            variant="secondary"
                            size="sm"
                            icon={<RotateCw size={14} />}
                            onClick={() => void refresh()}
                        >
                            {t('common.retry')}
                        </Button>
                    </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <Input
                        label={t('devices.search')}
                        value={search}
                        onChange={event => setSearch(event.target.value)}
                        placeholder={t('devices.search_placeholder')}
                    />
                    <Select
                        label={t('devices.filter_approval')}
                        value={approval}
                        onChange={event =>
                            setApproval(event.target.value as ApprovalFilter)
                        }
                    >
                        <option value="all">{t('common.all')}</option>
                        <option value="new">{t('devices.approval_new')}</option>
                        <option value="approved">{t('devices.approval_approved')}</option>
                        <option value="rejected">{t('devices.approval_rejected')}</option>
                    </Select>
                    <Select
                        label={t('devices.filter_type')}
                        value={type}
                        onChange={event => setType(event.target.value as TypeFilter)}
                    >
                        <option value="all">{t('common.all')}</option>
                        {DEVICE_TYPES.map(value => (
                            <option key={value} value={value}>
                                {typeLabel(value, t)}
                            </option>
                        ))}
                    </Select>
                    <div className="flex items-end">
                        {newCount > 0 && (
                            <Button
                                variant="secondary"
                                className="w-full"
                                icon={<CheckCheck size={16} />}
                                loading={approving}
                                onClick={() => void approveAll()}
                            >
                                {t('devices.approve_all')}
                            </Button>
                        )}
                    </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm text-gray-400">
                        {t('devices.count', [filtered.length, devices.length])}
                    </p>
                    {newCount > 0 && (
                        <Badge variant="warning">
                            {t('devices.approval_new')}: {newCount}
                        </Badge>
                    )}
                </div>

                <div className="hidden xl:block">
                    <Card padded={false}>
                        <DataTable
                            columns={columns}
                            rows={filtered}
                            rowKey={device => device.key}
                            empty={
                                filtersActive
                                    ? t('devices.empty_filtered')
                                    : t('devices.empty')
                            }
                        />
                    </Card>
                </div>

                <div className="xl:hidden">
                    {filtered.length === 0 ? (
                        <Card>
                            <EmptyState
                                icon={<MonitorSmartphone size={32} />}
                                title={
                                    filtersActive
                                        ? t('devices.empty_filtered')
                                        : t('devices.empty')
                                }
                            />
                        </Card>
                    ) : (
                        <ul className="space-y-3">
                            {filtered.map(device => {
                                const name = deviceDisplayName(device);
                                const ip = primaryAddress(device);
                                const mac = deviceMac(device.key);
                                const dnsBlocked = device.blocks.some(id =>
                                    blocks.some(
                                        block =>
                                            block.id === id &&
                                            block.kind === 'deviceDns' &&
                                            block.target === device.key
                                    )
                                );
                                const internetBlocked = device.blocks.some(id =>
                                    blocks.some(
                                        block =>
                                            block.id === id &&
                                            block.kind === 'deviceInternet' &&
                                            block.target === device.key
                                    )
                                );
                                return (
                                    <li key={device.key}>
                                        <button
                                            type="button"
                                            onClick={() => openDevice(device.key)}
                                            aria-label={`${t('devices.open_device')}: ${name}`}
                                            className="w-full rounded-xl border border-gray-900 bg-gray-950 p-4 text-left transition-colors hover:border-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                        >
                                            <div className="flex flex-wrap items-start justify-between gap-2">
                                                <span className="min-w-0 break-words text-sm font-medium text-white">
                                                    {name}
                                                </span>
                                                <Badge
                                                    variant={
                                                        device.approval === 'approved'
                                                            ? 'success'
                                                            : device.approval === 'rejected'
                                                              ? 'danger'
                                                              : 'warning'
                                                    }
                                                >
                                                    {t(
                                                        `devices.approval_${device.approval}`
                                                    )}
                                                </Badge>
                                            </div>

                                            <p className="mt-1 break-words text-xs text-gray-400">
                                                {typeLabel(device.type, t)}
                                                {device.vendor ? ` · ${device.vendor}` : ''}
                                            </p>
                                            {ip && (
                                                <p className="mt-1 break-all font-mono text-xs text-gray-300">
                                                    {ip}
                                                </p>
                                            )}
                                            {mac && (
                                                <p className="mt-0.5 break-all font-mono text-xs text-gray-500">
                                                    {mac}
                                                </p>
                                            )}
                                            <p className="mt-1 text-xs text-gray-500">
                                                {t('devices.col_last_seen')}:{' '}
                                                {device.lastSeen
                                                    ? relativeTime(device.lastSeen, t)
                                                    : '—'}
                                            </p>

                                            <div className="mt-2 flex flex-wrap items-center gap-1">
                                                {device.wazuhLight && (
                                                    <span
                                                        className="inline-flex items-center gap-1.5 rounded-full border border-gray-800 px-2 py-0.5 text-xs text-gray-300"
                                                        title={t('devices.wazuh_display_only')}
                                                    >
                                                        <span
                                                            className={`h-2.5 w-2.5 rounded-full ${WAZUH_LIGHT_CLASSES[device.wazuhLight]}`}
                                                        />
                                                        {t(`wazuh.light.${device.wazuhLight}`)}
                                                    </span>
                                                )}
                                                {device.openIncidents.high > 0 && (
                                                    <Badge variant="danger">
                                                        {t('security.severity.high')}{' '}
                                                        {device.openIncidents.high}
                                                    </Badge>
                                                )}
                                                {device.openIncidents.medium > 0 && (
                                                    <Badge variant="warning">
                                                        {t('security.severity.medium')}{' '}
                                                        {device.openIncidents.medium}
                                                    </Badge>
                                                )}
                                                {device.openIncidents.low > 0 && (
                                                    <Badge variant="neutral">
                                                        {t('security.severity.low')}{' '}
                                                        {device.openIncidents.low}
                                                    </Badge>
                                                )}
                                                {device.openIncidents.high === 0 &&
                                                    device.openIncidents.medium === 0 &&
                                                    device.openIncidents.low === 0 && (
                                                        <span className="text-xs text-gray-500">
                                                            {incidentSummary(
                                                                device.openIncidents,
                                                                t
                                                            )}
                                                        </span>
                                                    )}
                                                {dnsBlocked && (
                                                    <Badge variant="danger">
                                                        {t('devices.badge_dns')}
                                                    </Badge>
                                                )}
                                                {internetBlocked && (
                                                    <Badge variant="danger">
                                                        {t('devices.badge_internet')}
                                                    </Badge>
                                                )}
                                            </div>

                                            {device.randomMac && (
                                                <div className="mt-1">
                                                    <span
                                                        title={t('devices.random_mac_hint')}
                                                        aria-label={t('devices.random_mac_hint')}
                                                    >
                                                        <Badge variant="neutral">
                                                            {t('devices.private_mac')}
                                                        </Badge>
                                                    </span>
                                                </div>
                                            )}
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            </div>

            {selected && (
                <DeviceDetailDialog
                    key={selected.key}
                    device={selected}
                    blocks={activeDeviceBlocks(blocks, selected.key, Date.now())}
                    internetAvailable={internetAvailable}
                    onClose={closeDevice}
                    onChanged={reloadDevices}
                />
            )}
        </PageLayout>
    );
}
