'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
    AlertTriangle,
    Ban,
    Check,
    ChevronDown,
    Container,
    EyeOff,
    HardDrive,
    MonitorSmartphone,
    MoreHorizontal,
    RotateCcw,
    ShieldCheck,
    Stethoscope,
    Trash2,
} from 'lucide-react';

import { Badge, Button, Card, EmptyState, Input, Select, Skeleton } from '../components/ui';
import { useConfirm } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';
import BlockDialog, { type BlockDialogKind } from '../../components/BlockDialog';
import { useTranslation } from '@/lib/i18n-context';
import { explainIdsSignature } from '@/lib/ids-explain';
import IdsRuleInfo from './IdsRuleInfo';
import type { Incident, SecurityOverview, Severity } from './types';
import {
    blockableIncidentDomain,
    isDomainName,
    isLocalPrivateAddress,
} from '../devices/helpers';
import {
    absoluteTime,
    deleteJson,
    detailLabel,
    getJson,
    detailValue,
    diagnoseHref,
    errorMessage,
    incidentHint,
    incidentTypeLabel,
    monitorTroubled,
    postJson,
    relativeTime,
    severityLabel,
    severityVariant,
    sortIncidents,
} from './helpers';

interface IncidentsTabProps {
    overview: SecurityOverview | null;
    loading: boolean;
    error: string | null;
    /** Keys that exist in the inventory; only those get an open button. */
    deviceKeys: ReadonlySet<string> | null;
    onReload: () => Promise<void>;
    onOpenSettings: () => void;
}

type StatusFilter = 'open' | 'acknowledged' | 'all';

function incidentIcon(type: Incident['type']): React.ReactNode {
    if (type === 'containerLoop') return <Container size={14} aria-hidden />;
    if (type === 'diskSpace') return <HardDrive size={14} aria-hidden />;
    return null;
}

export default function IncidentsTab({
    overview,
    loading,
    error,
    deviceKeys,
    onReload,
    onOpenSettings,
}: IncidentsTabProps) {
    const { t } = useTranslation();
    const toast = useToast();
    const askConfirm = useConfirm();

    const [statusFilter, setStatusFilter] = useState<StatusFilter>('open');
    const [severityFilter, setSeverityFilter] = useState<'all' | Severity>('all');
    const [search, setSearch] = useState('');
    const [busy, setBusy] = useState<Record<string, boolean>>({});
    const [ackAllBusy, setAckAllBusy] = useState(false);
    const [muteBusy, setMuteBusy] = useState<Record<string, boolean>>({});
    const [blockDomain, setBlockDomain] = useState<string | null>(null);
    const [deviceBlock, setDeviceBlock] = useState<{
        kind: Extract<BlockDialogKind, 'deviceDns' | 'deviceInternet'>;
        target: string;
        label: string;
    } | null>(null);
    const [remoteBlock, setRemoteBlock] = useState<Incident | null>(null);
    const [menuOpen, setMenuOpen] = useState<string | null>(null);
    const [idsDetailsOpened, setIdsDetailsOpened] = useState<ReadonlySet<string>>(new Set());
    const [opnsense, setOpnsense] = useState<{
        hasKey: boolean;
        url: string;
        blockAlias: string;
        attackerAlias: string;
    } | null>(null);
    const [opnsenseLoaded, setOpnsenseLoaded] = useState(false);

    useEffect(() => {
        getJson('/api/opnsense/config')
            .then(data => {
                const record = data as Record<string, unknown> | null;
                setOpnsense({
                    hasKey: record?.hasKey === true,
                    url: typeof record?.url === 'string' ? record.url : '',
                    blockAlias: typeof record?.blockAlias === 'string' ? record.blockAlias : '',
                    attackerAlias:
                        typeof record?.attackerAlias === 'string' ? record.attackerAlias : '',
                });
            })
            .catch(() => setOpnsense(null))
            .finally(() => setOpnsenseLoaded(true));
    }, []);

    const opnsenseConfigured = opnsenseLoaded && !!opnsense?.hasKey && !!opnsense.url;
    const internetAvailable = !!opnsense?.blockAlias;
    const attackerAvailable = !!opnsense?.attackerAlias;

    const incidents = useMemo(() => overview?.incidents ?? [], [overview]);

    const filtered = useMemo(() => {
        const query = search.trim().toLowerCase();
        const list = incidents.filter(incident => {
            if (statusFilter !== 'all' && incident.status !== statusFilter) return false;
            if (severityFilter !== 'all' && incident.severity !== severityFilter) return false;
            if (!query) return true;
            const haystack = `${incident.deviceName} ${incident.ip} ${incident.subject}`.toLowerCase();
            return haystack.includes(query);
        });
        return sortIncidents(list);
    }, [incidents, statusFilter, severityFilter, search]);

    const setItemBusy = (id: string, value: boolean) => {
        setBusy(prev => {
            if (value) return { ...prev, [id]: true };
            const next = { ...prev };
            delete next[id];
            return next;
        });
    };

    const runIncidentAction = async (
        id: string,
        body: Record<string, unknown>,
        successKey: string
    ) => {
        setItemBusy(id, true);
        try {
            await postJson('/api/security/incidents', body);
            toast.success(t(successKey));
            await onReload();
        } catch (err) {
            toast.error(errorMessage(err, t('security.incidents.action_failed')));
        } finally {
            setItemBusy(id, false);
        }
    };

    const acknowledge = (incident: Incident) =>
        runIncidentAction(
            incident.id,
            { action: 'acknowledge', id: incident.id },
            'security.incidents.acknowledged_toast'
        );

    const reopen = (incident: Incident) =>
        runIncidentAction(
            incident.id,
            { action: 'reopen', id: incident.id },
            'security.incidents.reopened_toast'
        );

    const mute = (incident: Incident, scope: 'device' | 'everywhere') =>
        runIncidentAction(
            incident.id,
            { action: 'mute', id: incident.id, scope },
            'security.incidents.muted_toast'
        );

    const muteEverywhere = async (incident: Incident) => {
        const confirmed = await askConfirm({
            title: t('security.incidents.mute_everywhere_title'),
            message: t('security.incidents.mute_everywhere_message', [
                incidentTypeLabel(incident.type, t),
            ]),
            confirmLabel: t('security.incidents.mute_everywhere'),
            danger: true,
        });
        if (!confirmed) return;
        await mute(incident, 'everywhere');
    };

    const disableIdsRule = async (incident: Incident) => {
        const rawSid = incident.details.sid;
        const sid =
            typeof rawSid === 'string' ? rawSid : typeof rawSid === 'number' ? String(rawSid) : '';
        if (!/^\d{1,10}$/.test(sid)) {
            toast.error(t('security.incidents.action_failed'));
            return;
        }
        const confirmed = await askConfirm({
            title: t('security.incidents.disable_ids_rule_title', [sid]),
            message: t('security.incidents.disable_ids_rule_message'),
            confirmLabel: t('security.incidents.disable_ids_rule'),
            danger: true,
        });
        if (!confirmed) return;
        setItemBusy(incident.id, true);
        try {
            await postJson('/api/security/ids-rules', { incidentId: incident.id });
            toast.success(t('security.incidents.disable_ids_rule_toast'));
            await onReload();
        } catch (err) {
            toast.error(errorMessage(err, t('security.incidents.action_failed')));
        } finally {
            setItemBusy(incident.id, false);
        }
    };

    const acknowledgeAll = async () => {
        const confirmed = await askConfirm({
            title: t('security.incidents.ack_all_title'),
            message: t('security.incidents.ack_all_message'),
            confirmLabel: t('security.incidents.ack_all'),
        });
        if (!confirmed) return;
        setAckAllBusy(true);
        try {
            await postJson('/api/security/incidents', { action: 'acknowledgeAll' });
            toast.success(t('security.incidents.ack_all_toast'));
            await onReload();
        } catch (err) {
            toast.error(errorMessage(err, t('security.incidents.action_failed')));
        } finally {
            setAckAllBusy(false);
        }
    };

    const removeMute = async (id: string) => {
        setMuteBusy(prev => ({ ...prev, [id]: true }));
        try {
            await deleteJson('/api/security/mutes', { id });
            toast.success(t('security.incidents.mute_removed'));
            await onReload();
        } catch (err) {
            toast.error(errorMessage(err, t('security.incidents.mute_remove_failed')));
        } finally {
            setMuteBusy(prev => {
                const next = { ...prev };
                delete next[id];
                return next;
            });
        }
    };

    if (loading && !overview) {
        return (
            <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {Array.from({ length: 3 }).map((__, index) => (
                        <Skeleton key={index} className="h-24 rounded-xl border border-gray-900" />
                    ))}
                </div>
                <Skeleton className="h-14 rounded-xl border border-gray-900" />
                {Array.from({ length: 3 }).map((__, index) => (
                    <Skeleton key={index} className="h-32 rounded-xl border border-gray-900" />
                ))}
            </div>
        );
    }

    if (!overview) {
        return (
            <Card>
                <EmptyState
                    icon={<AlertTriangle size={32} />}
                    title={t('security.incidents.load_failed')}
                    description={error ?? t('common.error')}
                    action={
                        <Button variant="secondary" onClick={() => void onReload()}>
                            {t('common.retry')}
                        </Button>
                    }
                />
            </Card>
        );
    }

    const troubled = monitorTroubled(overview.status);
    const filtersActive = statusFilter !== 'all' || severityFilter !== 'all' || !!search.trim();
    const openCount =
        overview.counts.openHigh + overview.counts.openMedium + overview.counts.openLow;

    const counters: Array<{ severity: Severity; value: number }> = [
        { severity: 'high', value: overview.counts.openHigh },
        { severity: 'medium', value: overview.counts.openMedium },
        { severity: 'low', value: overview.counts.openLow },
    ];

    return (
        <div className="space-y-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {counters.map(counter => (
                    <div
                        key={counter.severity}
                        className="rounded-xl border border-gray-900 bg-gray-950 px-4 py-3"
                    >
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                                {severityLabel(counter.severity, t)}
                            </span>
                            <Badge variant={severityVariant(counter.severity)}>
                                {t('security.incidents.open')}
                            </Badge>
                        </div>
                        <p className="mt-2 text-2xl font-semibold text-white">{counter.value}</p>
                    </div>
                ))}
            </div>

            {!overview.enabled && (
                <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-gray-700 bg-gray-900/60 px-4 py-3">
                    <div className="flex min-w-0 items-start gap-2">
                        <Ban size={16} className="mt-0.5 flex-shrink-0 text-gray-400" />
                        <div className="min-w-0">
                            <p className="text-sm font-medium text-white">
                                {t('security.incidents.monitor_off_title')}
                            </p>
                            <p className="mt-0.5 text-xs text-gray-400">
                                {t('security.incidents.monitor_off_desc')}
                            </p>
                        </div>
                    </div>
                    <Button variant="secondary" size="sm" onClick={onOpenSettings}>
                        {t('security.incidents.monitor_off_button')}
                    </Button>
                </div>
            )}

            {overview.enabled && troubled && (
                <div className="flex items-start gap-2 rounded-lg border border-yellow-800/60 bg-yellow-950/30 px-4 py-3 text-yellow-200">
                    <AlertTriangle size={16} className="mt-0.5 flex-shrink-0" />
                    <div className="min-w-0 text-sm">
                        <p className="font-medium">{t('security.incidents.not_running')}</p>
                        <p className="mt-0.5 break-words text-xs text-yellow-200/80">
                            {t('security.incidents.not_running_desc')}
                        </p>
                        <p className="mt-1 text-xs text-yellow-200/70">
                            {t('security.incidents.last_success')}:{' '}
                            {overview.status.lastSuccessAt
                                ? absoluteTime(overview.status.lastSuccessAt)
                                : t('security.time.never')}
                            {overview.status.lastError ? (
                                <>
                                    {' · '}
                                    {t('security.incidents.last_error')}:{' '}
                                    <span className="break-words font-mono">
                                        {overview.status.lastError}
                                    </span>
                                </>
                            ) : null}
                        </p>
                    </div>
                </div>
            )}

            {overview.status.truncated && (
                <p className="rounded-lg border border-gray-800 bg-gray-900/50 px-4 py-2 text-xs text-gray-400">
                    {t('security.incidents.truncated')}
                </p>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Select
                    label={t('security.incidents.filter_status')}
                    value={statusFilter}
                    onChange={event =>
                        setStatusFilter(event.target.value as StatusFilter)
                    }
                >
                    <option value="open">{t('security.incidents.status_open')}</option>
                    <option value="acknowledged">
                        {t('security.incidents.status_acknowledged')}
                    </option>
                    <option value="all">{t('security.incidents.status_all')}</option>
                </Select>
                <Select
                    label={t('security.incidents.filter_severity')}
                    value={severityFilter}
                    onChange={event =>
                        setSeverityFilter(event.target.value as 'all' | Severity)
                    }
                >
                    <option value="all">{t('security.incidents.severity_all')}</option>
                    {(['high', 'medium', 'low'] as const).map(severity => (
                        <option key={severity} value={severity}>
                            {severityLabel(severity, t)}
                        </option>
                    ))}
                </Select>
                <Input
                    label={t('security.incidents.filter_search')}
                    value={search}
                    onChange={event => setSearch(event.target.value)}
                    placeholder={t('security.incidents.search_placeholder')}
                />
                <div className="flex items-end">
                    <Button
                        variant="secondary"
                        className="w-full"
                        loading={ackAllBusy}
                        disabled={openCount === 0}
                        onClick={acknowledgeAll}
                    >
                        {t('security.incidents.ack_all')}
                    </Button>
                </div>
            </div>

            {filtered.length === 0 ? (
                <Card>
                    <EmptyState
                        icon={<ShieldCheck size={32} />}
                        title={
                            filtersActive
                                ? t('security.incidents.empty_filtered')
                                : t('security.incidents.empty_open')
                        }
                        description={
                            !overview.enabled || troubled
                                ? t('security.incidents.empty_incomplete')
                                : t('security.incidents.empty_desc')
                        }
                    />
                </Card>
            ) : (
                <ul className="space-y-3">
                    {filtered.map(incident => {
                        const isBusy = !!busy[incident.id];
                        const idsExplanation =
                            incident.type === 'ids'
                                ? explainIdsSignature(incident.subject)
                                : null;
                        const details = Object.entries(incident.details);
                        const domain = blockableIncidentDomain(incident);
                        const canDiagnose = isDomainName(incident.subject);
                        return (
                            <li
                                key={incident.id}
                                className="rounded-xl border border-gray-900 bg-gray-950 p-4"
                            >
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div className="min-w-0 flex-1 space-y-1.5">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <Badge variant={severityVariant(incident.severity)}>
                                                {severityLabel(incident.severity, t)}
                                            </Badge>
                                            <span className="flex items-center gap-1.5 text-sm font-medium text-white">
                                                {incidentIcon(incident.type)}
                                                {incidentTypeLabel(incident.type, t)}
                                            </span>
                                            {idsExplanation && (
                                                <Badge variant="neutral">
                                                    {t(idsExplanation.title)}
                                                </Badge>
                                            )}
                                            {incident.status === 'acknowledged' && (
                                                <Badge variant="info">
                                                    {t('security.incidents.acknowledged')}
                                                </Badge>
                                            )}
                                        </div>
                                        <p className="break-words text-xs text-gray-400">
                                            <span className="text-gray-300">
                                                {incident.deviceName}
                                            </span>
                                            {' · '}
                                            <span className="break-all font-mono">
                                                {incident.ip}
                                            </span>
                                        </p>
                                        {incident.subject && (
                                            <p
                                                className="break-all font-mono text-xs text-gray-300"
                                                title={incident.subject}
                                            >
                                                {incident.subject}
                                            </p>
                                        )}
                                        <p className="break-words text-xs text-gray-500">
                                            {idsExplanation
                                                ? `${t(idsExplanation.meaning)} ${t(idsExplanation.action)}`
                                                : incidentHint(
                                                      incident.type,
                                                      t,
                                                      incident.type === 'containerLoop' && typeof incident.details.perHour === 'number'
                                                          ? [incident.details.perHour]
                                                          : incident.type === 'diskSpace' && typeof incident.details.usedPercent === 'number'
                                                            ? [incident.details.usedPercent]
                                                            : undefined
                                                  )}
                                        </p>
                                    </div>
                                    <div className="flex-shrink-0 text-right text-xs text-gray-500">
                                        <p title={absoluteTime(incident.lastSeen)}>
                                            {t('security.incidents.last_seen', [
                                                relativeTime(incident.lastSeen, t),
                                            ])}
                                        </p>
                                        <p className="mt-0.5">
                                            {t('security.incidents.event_count', [incident.count])}
                                        </p>
                                    </div>
                                </div>

                                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                                    {incident.status === 'open' ? (
                                        <Button
                                            variant="secondary"
                                            size="sm"
                                            icon={<Check size={14} />}
                                            loading={isBusy}
                                            onClick={() => void acknowledge(incident)}
                                        >
                                            {t('security.incidents.acknowledge')}
                                        </Button>
                                    ) : (
                                        <Button
                                            variant="secondary"
                                            size="sm"
                                            icon={<RotateCcw size={14} />}
                                            loading={isBusy}
                                            onClick={() => void reopen(incident)}
                                        >
                                            {t('security.incidents.reopen')}
                                        </Button>
                                    )}
                                    {incident.type === 'ids' ? (
                                        (() => {
                                            const remote =
                                                typeof incident.details.remote === 'string'
                                                    ? incident.details.remote.trim()
                                                    : '';
                                            const privateDevice = isLocalPrivateAddress(incident.ip);
                                            const menuItemClass =
                                                'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-gray-200 transition-colors hover:bg-gray-800 disabled:cursor-not-allowed disabled:text-gray-500 disabled:hover:bg-transparent';
                                            return (
                                                <div className="relative">
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        icon={<MoreHorizontal size={14} />}
                                                        disabled={isBusy}
                                                        onClick={() =>
                                                            setMenuOpen(
                                                                menuOpen === incident.id
                                                                    ? null
                                                                    : incident.id
                                                            )
                                                        }
                                                        aria-expanded={menuOpen === incident.id}
                                                    >
                                                        {t('security.incidents.actions')}
                                                    </Button>
                                                    {menuOpen === incident.id && (
                                                        <div className="absolute left-0 top-full z-20 mt-2 w-64 rounded-xl border border-gray-800 bg-gray-900 p-1 shadow-lg">
                                                            <button
                                                                type="button"
                                                                className={menuItemClass}
                                                                disabled={!opnsenseConfigured || isBusy}
                                                                onClick={() => {
                                                                    setMenuOpen(null);
                                                                    void disableIdsRule(incident);
                                                                }}
                                                            >
                                                                <Ban size={14} />
                                                                {t(
                                                                    'security.incidents.disable_ids_rule'
                                                                )}
                                                            </button>
                                                            {!opnsenseConfigured && (
                                                                <p className="px-3 py-1 text-xs text-gray-500">
                                                                    {t(
                                                                        'security.incidents.opnsense_not_configured_reason'
                                                                    )}
                                                                </p>
                                                            )}
                                                            <button
                                                                type="button"
                                                                className={menuItemClass}
                                                                disabled={
                                                                    !opnsenseConfigured ||
                                                                    !attackerAvailable ||
                                                                    !remote ||
                                                                    isBusy
                                                                }
                                                                onClick={() => {
                                                                    setMenuOpen(null);
                                                                    setRemoteBlock(incident);
                                                                }}
                                                            >
                                                                <Ban size={14} />
                                                                {remote
                                                                    ? `${t('security.incidents.block_remote')} (${remote})`
                                                                    : t(
                                                                          'security.incidents.block_remote'
                                                                      )}
                                                            </button>
                                                            {opnsenseConfigured && !attackerAvailable && (
                                                                <p className="px-3 py-1 text-xs text-gray-500">
                                                                    {t(
                                                                        'security.incidents.attacker_alias_missing_reason'
                                                                    )}
                                                                </p>
                                                            )}
                                                            {privateDevice && (
                                                                <>
                                                                    <button
                                                                        type="button"
                                                                        className={menuItemClass}
                                                                        disabled={isBusy}
                                                                        onClick={() => {
                                                                            setMenuOpen(null);
                                                                            setDeviceBlock({
                                                                                kind: 'deviceDns',
                                                                                target: incident.deviceKey,
                                                                                label:
                                                                                    incident.deviceName ||
                                                                                    incident.ip,
                                                                            });
                                                                        }}
                                                                    >
                                                                        <Ban size={14} />
                                                                        {t(
                                                                            'security.incidents.block_dns'
                                                                        )}
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        className={menuItemClass}
                                                                        disabled={
                                                                            !opnsenseConfigured ||
                                                                            !internetAvailable ||
                                                                            isBusy
                                                                        }
                                                                        onClick={() => {
                                                                            setMenuOpen(null);
                                                                            setDeviceBlock({
                                                                                kind: 'deviceInternet',
                                                                                target: incident.deviceKey,
                                                                                label:
                                                                                    incident.deviceName ||
                                                                                    incident.ip,
                                                                            });
                                                                        }}
                                                                    >
                                                                        <Ban size={14} />
                                                                        {t(
                                                                            'security.incidents.block_internet'
                                                                        )}
                                                                    </button>
                                                                    {!internetAvailable && (
                                                                        <p className="px-3 py-1 text-xs text-gray-500">
                                                                            {t('blocks.internet_off')}
                                                                        </p>
                                                                    )}
                                                                </>
                                                            )}
                                                            <button
                                                                type="button"
                                                                className={menuItemClass}
                                                                disabled={isBusy}
                                                                onClick={() => {
                                                                    setMenuOpen(null);
                                                                    void mute(incident, 'device');
                                                                }}
                                                            >
                                                                <EyeOff size={14} />
                                                                {t('security.incidents.mute_device')}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                className={menuItemClass}
                                                                disabled={isBusy}
                                                                onClick={() => {
                                                                    setMenuOpen(null);
                                                                    void muteEverywhere(incident);
                                                                }}
                                                            >
                                                                <EyeOff size={14} />
                                                                {t(
                                                                    'security.incidents.mute_everywhere'
                                                                )}
                                                            </button>
                                                            {canDiagnose && (
                                                                <Link
                                                                    href={diagnoseHref(incident)}
                                                                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-blue-300 transition-colors hover:bg-blue-900/30"
                                                                    onClick={() => setMenuOpen(null)}
                                                                >
                                                                    <Stethoscope size={14} />
                                                                    {t('security.incidents.diagnose')}
                                                                </Link>
                                                            )}
                                                            {deviceKeys?.has(incident.deviceKey) && (
                                                                <Link
                                                                    href={`/devices?device=${encodeURIComponent(incident.deviceKey)}`}
                                                                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-blue-300 transition-colors hover:bg-blue-900/30"
                                                                    onClick={() => setMenuOpen(null)}
                                                                >
                                                                    <MonitorSmartphone size={14} />
                                                                    {t('devices.open_device')}
                                                                </Link>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })()
                                    ) : (
                                        <>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                icon={<EyeOff size={14} />}
                                                disabled={isBusy}
                                                onClick={() => void mute(incident, 'device')}
                                            >
                                                {t('security.incidents.mute_device')}
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                icon={<EyeOff size={14} />}
                                                disabled={isBusy}
                                                onClick={() => void muteEverywhere(incident)}
                                            >
                                                {t('security.incidents.mute_everywhere')}
                                            </Button>
                                            {canDiagnose && (
                                                <Link
                                                    href={diagnoseHref(incident)}
                                                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-blue-300 transition-colors hover:bg-blue-900/30"
                                                >
                                                    <Stethoscope size={14} />
                                                    {t('security.incidents.diagnose')}
                                                </Link>
                                            )}
                                            {domain && (
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    icon={<Ban size={14} />}
                                                    disabled={isBusy}
                                                    onClick={() => setBlockDomain(domain)}
                                                >
                                                    {t('blocks.create_domain')}
                                                </Button>
                                            )}
                                            {deviceKeys?.has(incident.deviceKey) && (
                                                <Link
                                                    href={`/devices?device=${encodeURIComponent(incident.deviceKey)}`}
                                                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-blue-300 transition-colors hover:bg-blue-900/30"
                                                >
                                                    <MonitorSmartphone size={14} />
                                                    {t('devices.open_device')}
                                                </Link>
                                            )}
                                        </>
                                    )}
                                </div>

                                {details.length > 0 && (
                                    <details
                                        className="group mt-2"
                                        onToggle={event => {
                                            if (event.currentTarget.open) {
                                                setIdsDetailsOpened(prev =>
                                                    prev.has(incident.id)
                                                        ? prev
                                                        : new Set(prev).add(incident.id)
                                                );
                                            }
                                        }}
                                    >
                                        <summary className="inline-flex cursor-pointer select-none items-center gap-1 text-xs font-medium text-blue-300 hover:text-blue-200">
                                            <ChevronDown
                                                size={12}
                                                className="transition-transform group-open:rotate-180"
                                            />
                                            {t('security.incidents.details')}
                                        </summary>
                                        <dl className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 border-t border-gray-900 pt-2 text-xs sm:grid-cols-2">
                                            {details.map(([key, value]) => (
                                                <div
                                                    key={key}
                                                    className="flex min-w-0 justify-between gap-3"
                                                >
                                                    <dt className="flex-shrink-0 text-gray-500">
                                                        {detailLabel(key, t)}
                                                    </dt>
                                                    <dd
                                                        className="min-w-0 break-all text-right font-mono text-gray-300"
                                                        title={detailValue(key, value, t)}
                                                    >
                                                        {detailValue(key, value, t)}
                                                    </dd>
                                                </div>
                                            ))}
                                        </dl>
                                        {incident.type === 'ids' && (
                                            <IdsRuleInfo
                                                incidentId={incident.id}
                                                opened={idsDetailsOpened.has(incident.id)}
                                            />
                                        )}
                                    </details>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}

            {overview.mutes.length > 0 && (
                <details className="rounded-xl border border-gray-900 bg-gray-950">
                    <summary className="flex cursor-pointer select-none items-center gap-2 px-4 py-3 text-sm font-medium text-gray-300 hover:text-white">
                        <ChevronDown size={14} />
                        {t('security.incidents.mutes_title', [overview.mutes.length])}
                    </summary>
                    <ul className="space-y-2 border-t border-gray-900 px-4 py-3">
                        {overview.mutes.map(mute => (
                            <li
                                key={mute.id}
                                className="flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                                <div className="min-w-0 space-y-0.5">
                                    <p className="break-words text-gray-300">
                                        <span className="text-white">
                                            {incidentTypeLabel(mute.type, t)}
                                        </span>
                                        {' · '}
                                        {mute.subject ?? t('security.incidents.mute_any_subject')}
                                    </p>
                                    <p className="break-words text-gray-500">
                                        {mute.deviceKey === null
                                            ? t('security.incidents.mute_scope_everywhere')
                                            : t('security.incidents.mute_scope_device', [
                                                  mute.deviceName,
                                              ])}
                                        {' · '}
                                        {absoluteTime(mute.createdAt)}
                                    </p>
                                </div>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    icon={<Trash2 size={14} />}
                                    loading={!!muteBusy[mute.id]}
                                    onClick={() => void removeMute(mute.id)}
                                >
                                    {t('security.incidents.remove_mute')}
                                </Button>
                            </li>
                        ))}
                    </ul>
                </details>
            )}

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
            {deviceBlock && (
                <BlockDialog
                    open
                    kind={deviceBlock.kind}
                    target={deviceBlock.target}
                    label={deviceBlock.label}
                    internetAvailable={internetAvailable}
                    onClose={() => setDeviceBlock(null)}
                    onCreated={onReload}
                />
            )}
            {remoteBlock && (
                <BlockDialog
                    open
                    kind="remoteIp"
                    target={
                        typeof remoteBlock.details.remote === 'string'
                            ? remoteBlock.details.remote
                            : remoteBlock.ip
                    }
                    label={
                        typeof remoteBlock.details.remote === 'string'
                            ? remoteBlock.details.remote
                            : remoteBlock.ip
                    }
                    internetAvailable={internetAvailable}
                    remoteAvailable={attackerAvailable}
                    incidentId={remoteBlock.id}
                    onClose={() => setRemoteBlock(null)}
                    onCreated={onReload}
                />
            )}
        </div>
    );
}
