'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ExternalLink, PackageCheck, RefreshCw } from 'lucide-react';

import PageLayout, { PageHeader } from '../components/PageLayout';
import { Badge, Button, Card, Modal, Skeleton } from '../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import PatchmonConnectionForm from './ConnectionForm';
import HostDetails from './HostDetails';
import HostHistory from './HostHistory';
import RebootNotice from './RebootNotice';
import { findChangedHosts, sortPatchmonHosts } from '@/lib/patchmon-parse';
import {
    formatLastReport,
    hostDisplayName,
    isRunTerminal,
    isStale,
    patchmonErrorText,
    runStatusText,
} from './helpers';
import type {
    OverviewResponse,
    PatchmonHost,
    PatchmonHostDetails,
    PatchmonHostRun,
    PatchmonPackage,
    PatchmonRun,
    PublicPatchmonConfig,
} from './types';

type TabKey = 'hosts' | 'connection';
type Scope = 'security' | 'all';

interface ConfirmState {
    host: PatchmonHost;
    scope: Scope;
    names: string[];
}

const emptyConfig: PublicPatchmonConfig = {
    url: '',
    apiKey: '',
    hasApiSecret: false,
    username: '',
    hasPassword: false,
    hasCa: false,
    skipTlsVerify: false,
};

export default function PatchmonPage() {
    const { t } = useTranslation();
    const [config, setConfig] = useState<PublicPatchmonConfig | null>(null);
    const [loaded, setLoaded] = useState(false);
    const [overview, setOverview] = useState<OverviewResponse | null>(null);
    const [overviewLoading, setOverviewLoading] = useState(false);
    const [overviewError, setOverviewError] = useState<string | null>(null);
    const [tab, setTab] = useState<TabKey>('hosts');
    const [refreshing, setRefreshing] = useState(false);
    const [expandedId, setExpandedId] = useState<string | null>(null);
    const [packagesByHost, setPackagesByHost] = useState<Record<string, PatchmonPackage[]>>({});
    const [packagesLoading, setPackagesLoading] = useState<Record<string, boolean>>({});
    const [packagesError, setPackagesError] = useState<Record<string, string>>({});
    const [detailsByHost, setDetailsByHost] = useState<Record<string, PatchmonHostDetails>>({});
    const [detailsLoading, setDetailsLoading] = useState<Record<string, boolean>>({});
    const [detailsError, setDetailsError] = useState<Record<string, string>>({});
    const [historyByHost, setHistoryByHost] = useState<Record<string, PatchmonHostRun[]>>({});
    const [historyLoading, setHistoryLoading] = useState<Record<string, boolean>>({});
    const [historyError, setHistoryError] = useState<Record<string, string>>({});
    const [confirm, setConfirm] = useState<ConfirmState | null>(null);
    const [starting, setStarting] = useState(false);
    const [activeRuns, setActiveRuns] = useState<Record<string, string>>({});
    const [runs, setRuns] = useState<Record<string, PatchmonRun>>({});
    const [runErrors, setRunErrors] = useState<Record<string, string>>({});
    // Hosts whose package list was loaded; kept in a ref so loadPackages
    // never closes over a stale packagesByHost snapshot.
    const loadedHostsRef = useRef<Set<string>>(new Set());
    const loadedDetailsRef = useRef<Set<string>>(new Set());
    const loadedHistoryRef = useRef<Set<string>>(new Set());
    // Latest translator + expanded host, kept in refs so the callbacks and
    // timers below stay stable across language switches.
    const tRef = useRef(t);
    const expandedIdRef = useRef<string | null>(null);
    const overviewRequestRef = useRef<Promise<void> | null>(null);
    const postRunTimersRef = useRef<number[]>([]);
    // Last seen lastUpdate per host; a change means a new agent report has
    // arrived, so cached packages/details/history for that host are stale.
    const lastUpdateRef = useRef<Map<string, number | null>>(new Map());
    useEffect(() => {
        tRef.current = t;
    }, [t]);
    useEffect(() => {
        expandedIdRef.current = expandedId;
    }, [expandedId]);

    const loadPackages = useCallback(
        async (hostId: string, force = false) => {
            if (!force && loadedHostsRef.current.has(hostId)) return;
            setPackagesLoading(prev => ({ ...prev, [hostId]: true }));
            setPackagesError(prev => {
                const next = { ...prev };
                delete next[hostId];
                return next;
            });
            try {
                const res = await fetch(`/api/patchmon/hosts/${encodeURIComponent(hostId)}/packages`, {
                    cache: 'no-store',
                });
                const data = (await res.json().catch(() => null)) as
                    | { packages?: PatchmonPackage[]; error?: string }
                    | null;
                if (!res.ok || !data?.packages) {
                    setPackagesError(prev => ({
                        ...prev,
                        [hostId]: String(data?.error ?? 'invalid_response'),
                    }));
                    return;
                }
                loadedHostsRef.current.add(hostId);
                setPackagesByHost(prev => ({ ...prev, [hostId]: data.packages ?? [] }));
            } catch {
                setPackagesError(prev => ({
                    ...prev,
                    [hostId]: 'invalid_response',
                }));
            } finally {
                setPackagesLoading(prev => ({ ...prev, [hostId]: false }));
            }
        },
        []
    );

    const loadDetails = useCallback(async (hostId: string, force = false) => {
        if (!force && loadedDetailsRef.current.has(hostId)) return;
        setDetailsLoading(prev => ({ ...prev, [hostId]: true }));
        setDetailsError(prev => {
            const next = { ...prev };
            delete next[hostId];
            return next;
        });
        try {
            const res = await fetch(`/api/patchmon/hosts/${encodeURIComponent(hostId)}/details`, {
                cache: 'no-store',
            });
            const data = (await res.json().catch(() => null)) as
                | (PatchmonHostDetails & { error?: string })
                | null;
            if (!res.ok || !data || typeof data !== 'object' || 'error' in data || !('disks' in data)) {
                setDetailsError(prev => ({
                    ...prev,
                    [hostId]: String((data as { error?: unknown } | null)?.error ?? 'invalid_response'),
                }));
                return;
            }
            loadedDetailsRef.current.add(hostId);
            setDetailsByHost(prev => ({ ...prev, [hostId]: data as PatchmonHostDetails }));
        } catch {
            setDetailsError(prev => ({ ...prev, [hostId]: 'invalid_response' }));
        } finally {
            setDetailsLoading(prev => ({ ...prev, [hostId]: false }));
        }
    }, []);

    const loadHistory = useCallback(async (hostId: string, force = false) => {
        if (!force && loadedHistoryRef.current.has(hostId)) return;
        setHistoryLoading(prev => ({ ...prev, [hostId]: true }));
        setHistoryError(prev => {
            const next = { ...prev };
            delete next[hostId];
            return next;
        });
        try {
            const res = await fetch(`/api/patchmon/hosts/${encodeURIComponent(hostId)}/runs`, {
                cache: 'no-store',
            });
            const data = (await res.json().catch(() => null)) as
                | { runs?: PatchmonHostRun[]; error?: string }
                | null;
            if (!res.ok || !data || !Array.isArray(data.runs)) {
                setHistoryError(prev => ({
                    ...prev,
                    [hostId]: String(data?.error ?? 'invalid_response'),
                }));
                return;
            }
            loadedHistoryRef.current.add(hostId);
            setHistoryByHost(prev => ({ ...prev, [hostId]: data.runs as PatchmonHostRun[] }));
        } catch {
            setHistoryError(prev => ({ ...prev, [hostId]: 'invalid_response' }));
        } finally {
            setHistoryLoading(prev => ({ ...prev, [hostId]: false }));
        }
    }, []);

    // Background refreshes keep the last good overview: no loading state,
    // no hidden summary tiles, no error overwrite on failure.
    const loadOverview = useCallback(async (options?: { background?: boolean }) => {
        if (overviewRequestRef.current) return overviewRequestRef.current;
        const background = options?.background === true;
        const promise = (async () => {
            if (!background) setOverviewLoading(true);
            try {
                const res = await fetch('/api/patchmon/overview', { cache: 'no-store' });
                const data = (await res.json().catch(() => null)) as OverviewResponse | null;
                if (!data) {
                    if (!background) setOverviewError(tRef.current('patchmon.load_failed'));
                    return;
                }
                if (data.config) setConfig(data.config);
                if (data.error) {
                    if (!background) {
                        setOverviewError(patchmonErrorText(data.error, tRef.current));
                        setOverview(data);
                    }
                    return;
                }
                setOverviewError(null);
                const hosts = data.hosts ?? [];
                const changed = findChangedHosts(lastUpdateRef.current, hosts);
                for (const hostId of changed) {
                    loadedHostsRef.current.delete(hostId);
                    loadedDetailsRef.current.delete(hostId);
                    loadedHistoryRef.current.delete(hostId);
                }
                lastUpdateRef.current = new Map(
                    hosts.map(host => [host.id, host.lastUpdate])
                );
                if (changed.includes(expandedIdRef.current ?? '')) {
                    const hostId = expandedIdRef.current as string;
                    void Promise.all([
                        loadPackages(hostId, true),
                        loadDetails(hostId, true),
                        loadHistory(hostId, true),
                    ]);
                }
                setOverview(data);
            } catch {
                if (!background) setOverviewError(tRef.current('patchmon.load_failed'));
            } finally {
                if (!background) setOverviewLoading(false);
            }
        })();
        overviewRequestRef.current = promise;
        try {
            await promise;
        } finally {
            if (overviewRequestRef.current === promise) overviewRequestRef.current = null;
        }
    }, [loadPackages, loadDetails, loadHistory]);


    useEffect(() => {
        let cancelled = false;
        void (async () => {
            const res = await fetch('/api/patchmon/config', { cache: 'no-store' }).catch(() => null);
            const data = (await res?.json().catch(() => null)) as { config?: PublicPatchmonConfig } | null;
            if (cancelled) return;
            if (data?.config) setConfig(data.config);
            setLoaded(true);
            await loadOverview();
        })();
        return () => {
            cancelled = true;
        };
    }, [loadOverview]);

    const refresh = useCallback(async () => {
        setRefreshing(true);
        setPackagesByHost({});
        loadedHostsRef.current.clear();
        setPackagesError({});
        loadedDetailsRef.current.clear();
        loadedHistoryRef.current.clear();
        setDetailsError({});
        setHistoryError({});
        try {
            await loadOverview();
            if (expandedId) {
                await Promise.all([
                    loadPackages(expandedId, true),
                    loadDetails(expandedId, true),
                    loadHistory(expandedId, true),
                ]);
            }
        } finally {
            setRefreshing(false);
        }
    }, [loadOverview, loadPackages, loadDetails, loadHistory, expandedId]);

    const toggleHost = (host: PatchmonHost) => {
        if (expandedId === host.id) {
            setExpandedId(null);
            expandedIdRef.current = null;
            return;
        }
        setExpandedId(host.id);
        expandedIdRef.current = host.id;
        void loadPackages(host.id);
        void loadDetails(host.id);
        void loadHistory(host.id);
    };

    // The agent reports (and sets needs_reboot) only after the run ends,
    // so reload the overview again at 10 s, 30 s, 60 s and 120 s.
    const schedulePostRunRefresh = useCallback(() => {
        postRunTimersRef.current.forEach(timer => window.clearTimeout(timer));
        postRunTimersRef.current = [10_000, 30_000, 60_000, 120_000].map(delay =>
            window.setTimeout(() => void loadOverview({ background: true }), delay)
        );
    }, [loadOverview]);

    useEffect(
        () => () => {
            postRunTimersRef.current.forEach(timer => window.clearTimeout(timer));
            postRunTimersRef.current = [];
        },
        []
    );

    const pollRun = useCallback(
        async (hostId: string, runId: string) => {
            try {
                const res = await fetch(`/api/patchmon/runs/${encodeURIComponent(runId)}`, {
                    cache: 'no-store',
                });
                const data = (await res.json().catch(() => null)) as
                    | { run?: PatchmonRun; error?: string }
                    | null;
                if (!res.ok || !data?.run) {
                    setRunErrors(prev => ({
                        ...prev,
                        [hostId]: String(data?.error ?? 'invalid_response'),
                    }));
                    return;
                }
                setRunErrors(prev => {
                    const next = { ...prev };
                    delete next[hostId];
                    return next;
                });
                setRuns(prev => ({ ...prev, [hostId]: data.run as PatchmonRun }));
                if (isRunTerminal((data.run as PatchmonRun).status)) {
                    setActiveRuns(prev => {
                        const next = { ...prev };
                        delete next[hostId];
                        return next;
                    });
                    void loadOverview({ background: true });
                    void loadPackages(hostId, true);
                    if (expandedIdRef.current === hostId) {
                        void loadDetails(hostId, true);
                        void loadHistory(hostId, true);
                    }
                    schedulePostRunRefresh();
                }
            } catch {
                // Polling is best effort; the next tick retries.
            }
        },
        [loadOverview, loadPackages, loadDetails, loadHistory, schedulePostRunRefresh]
    );

    const activeKey = JSON.stringify(activeRuns);
    useEffect(() => {
        const entries = Object.entries(activeRuns);
        if (entries.length === 0) return;
        const tick = () => {
            if (document.hidden) return;
            for (const [hostId, runId] of entries) void pollRun(hostId, runId);
        };
        tick();
        const timer = window.setInterval(tick, 3000);
        return () => window.clearInterval(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeKey, pollRun]);

    // Stable on `configured` (a boolean) only, so a language switch cannot
    // multiply the interval.
    const overviewConfigured = !!overview?.configured;
    useEffect(() => {
        if (!overviewConfigured) return;
        const timer = window.setInterval(() => {
            if (document.hidden) return;
            void loadOverview({ background: true });
        }, 60_000);
        return () => window.clearInterval(timer);
    }, [overviewConfigured, loadOverview]);

    const askInstall = (host: PatchmonHost, scope: Scope) => {
        const packages = packagesByHost[host.id] ?? [];
        const names = packages
            .filter(pkg => pkg.needsUpdate && (scope === 'all' || pkg.isSecurityUpdate))
            .map(pkg => pkg.name);
        if (names.length === 0) return;
        setConfirm({ host, scope, names });
    };

    const startUpdate = async () => {
        if (!confirm) return;
        const { host, scope, names } = confirm;
        setStarting(true);
        try {
            const res = await fetch('/api/patchmon/updates', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ hostId: host.id, scope, confirm: true, expected: names }),
            });
            const data = (await res.json().catch(() => null)) as
                | { runId?: string; error?: string }
                | null;
            if (!res.ok) {
                const code = String(data?.error ?? 'unknown_result');
                setRunErrors(prev => ({
                    ...prev,
                    [host.id]: code,
                }));
                if (code === 'packages_changed' || code === 'nothing_to_update') {
                    void loadPackages(host.id, true);
                }
                return;
            }
            if (!data?.runId) {
                setRunErrors(prev => ({
                    ...prev,
                    [host.id]: 'unknown_result',
                }));
                return;
            }
            setRunErrors(prev => {
                const next = { ...prev };
                delete next[host.id];
                return next;
            });
            setActiveRuns(prev => ({ ...prev, [host.id]: data.runId as string }));
            await pollRun(host.id, data.runId as string);
        } catch {
            setRunErrors(prev => ({
                ...prev,
                [host.id]: 'unknown_result',
            }));
        } finally {
            setStarting(false);
            setConfirm(null);
        }
    };

    const hosts = useMemo(() => sortPatchmonHosts(overview?.hosts ?? []), [overview]);

    const header = (
        <PageHeader
            icon={<PackageCheck size={22} />}
            title={t('patchmon.title')}
            subtitle={t('patchmon.subtitle')}
            wrapTitle
            wrapSubtitle
            actions={
                <div className="flex flex-wrap items-center gap-2">
                    {config?.url && (
                        <a
                            href={config.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-800 px-3 py-2 text-sm text-gray-300 hover:border-gray-700 hover:text-white"
                        >
                            <ExternalLink size={16} />
                            <span className="hidden sm:inline">{t('patchmon.open_in_patchmon')}</span>
                        </a>
                    )}
                    {overview?.configured && (
                        <Button
                            variant="secondary"
                            icon={<RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />}
                            loading={refreshing}
                            onClick={() => void refresh()}
                        >
                            {t('patchmon.refresh')}
                        </Button>
                    )}
                </div>
            }
        />
    );

    if (!loaded) {
        return (
            <PageLayout header={header}>
                <div className="mx-auto max-w-5xl space-y-3">
                    <Skeleton className="h-24 rounded-xl border border-gray-900" />
                    <Skeleton className="h-40 rounded-xl border border-gray-900" />
                </div>
            </PageLayout>
        );
    }

    const configured = !!overview?.configured;
    const canUpdate = !!overview?.canUpdate;
    const hostsWithSecurity = hosts.filter(host => host.securityUpdatesCount > 0).length;
    const openSecurity = hosts.reduce((sum, host) => sum + host.securityUpdatesCount, 0);
    const rebootHosts = hosts.filter(host => host.needsReboot).length;

    const summary = [
        { label: t('patchmon.summary.hosts'), value: hosts.length },
        { label: t('patchmon.summary.hosts_security'), value: hostsWithSecurity },
        { label: t('patchmon.summary.open_security'), value: openSecurity },
        { label: t('patchmon.summary.reboot_needed'), value: rebootHosts },
    ];

    return (
        <PageLayout header={header}>
            <div className="mx-auto max-w-5xl space-y-5">
                <div className="flex flex-wrap items-center gap-2 border-b border-gray-800 pb-2">
                    {(
                        [
                            { id: 'hosts', labelKey: 'patchmon.tab_hosts' },
                            { id: 'connection', labelKey: 'patchmon.tab_connection' },
                        ] as const
                    ).map(item => (
                        <button
                            key={item.id}
                            type="button"
                            onClick={() => setTab(item.id)}
                            aria-pressed={tab === item.id}
                            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                                tab === item.id
                                    ? 'bg-gray-800 text-white'
                                    : 'text-gray-400 hover:text-white'
                            }`}
                        >
                            {t(item.labelKey)}
                        </button>
                    ))}
                </div>

                {tab === 'connection' && (
                    <PatchmonConnectionForm
                        initial={config ?? emptyConfig}
                        onSaved={next => {
                            setConfig(next);
                            void loadOverview();
                        }}
                    />
                )}

                {tab === 'hosts' && (
                    <>
                        {!configured && (
                            <Card>
                                <div className="space-y-2">
                                    <h2 className="text-base font-semibold text-white">
                                        {t('patchmon.not_configured_title')}
                                    </h2>
                                    <p className="text-sm text-gray-400">
                                        {t('patchmon.not_configured_desc')}
                                    </p>
                                    <p className="text-sm text-gray-400">{t('patchmon.setup_hint')}</p>
                                </div>
                            </Card>
                        )}

                        {configured && overviewError && (
                            <p className="rounded-lg border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-200">
                                {overviewError}
                            </p>
                        )}

                        {configured && !overviewLoading && (
                            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                                {summary.map(item => (
                                    <div
                                        key={item.label}
                                        className="rounded-[12px] border border-gray-700 bg-gray-800 px-4 py-3"
                                    >
                                        <p className="text-2xl font-semibold text-white tabular-nums">
                                            {item.value}
                                        </p>
                                        <p className="mt-1 text-xs text-gray-400">{item.label}</p>
                                    </div>
                                ))}
                            </div>
                        )}

                        {configured && hosts.length === 0 && !overviewLoading && !overviewError && (
                            <p className="text-sm text-gray-400">{t('patchmon.packages.none')}</p>
                        )}

                        <div className="space-y-3">
                            {hosts.map(host => {
                                const expanded = expandedId === host.id;
                                const packages = packagesByHost[host.id];
                                const run = runs[host.id];
                                const active = !!activeRuns[host.id];
                                return (
                                    <Card key={host.id} padded={false}>
                                        <button
                                            type="button"
                                            onClick={() => toggleHost(host)}
                                            aria-expanded={expanded}
                                            className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 text-left focus-visible:ring-2 focus-visible:ring-blue-500"
                                        >
                                            <span className="min-w-0 flex-1 basis-full sm:basis-0">
                                                <span className="block truncate text-sm font-semibold text-white">
                                                    {hostDisplayName(host)}
                                                </span>
                                                <span className="block text-xs text-gray-400">
                                                    {[host.ip, host.osType, host.osVersion].filter(Boolean).join(' · ')}
                                                </span>
                                            </span>
                                            {host.securityUpdatesCount > 0 && (
                                                <Badge variant="danger">
                                                    {host.securityUpdatesCount} {t('patchmon.host.security_updates')}
                                                </Badge>
                                            )}
                                            {host.updatesCount > 0 && (
                                                <Badge variant="warning">
                                                    {host.updatesCount} {t('patchmon.host.updates')}
                                                </Badge>
                                            )}
                                            {host.totalPackages > 0 && (
                                                <Badge>
                                                    {host.totalPackages} {t('patchmon.host.packages')}
                                                </Badge>
                                            )}
                                            {host.needsReboot && (
                                                <Badge variant="orange">{t('patchmon.host.reboot_badge')}</Badge>
                                            )}
                                            {isStale(host.lastUpdate) && (
                                                <Badge variant="warning">{t('patchmon.host.stale')}</Badge>
                                            )}
                                            <span className="text-xs text-gray-400">
                                                {t('patchmon.host.last_report')}: {formatLastReport(host.lastUpdate, t)}
                                            </span>
                                            <ChevronDown
                                                size={16}
                                                className={`text-gray-400 transition-transform ${expanded ? 'rotate-180' : ''}`}
                                            />
                                        </button>

                                        {expanded && (
                                            <div className="border-t border-gray-700 px-5 py-4">
                                                <RebootNotice
                                                    host={host}
                                                    details={detailsByHost[host.id]}
                                                    configUrl={config?.url ?? null}
                                                />
                                                {packagesLoading[host.id] && !packages && (
                                                    <p className="text-sm text-gray-400">{t('common.loading')}</p>
                                                )}
                                                {packagesError[host.id] && (
                                                    <p className="text-sm text-red-300">{patchmonErrorText(packagesError[host.id], t)}</p>
                                                )}
                                                {packages && packages.length === 0 && !host.needsReboot && (
                                                    <p className="text-sm text-gray-400">{t('patchmon.packages.no_updates')}</p>
                                                )}
                                                {packages && packages.length > 0 && (
                                                    <div className="overflow-x-auto">
                                                        <table className="w-full text-left text-sm">
                                                            <thead>
                                                                <tr className="text-xs text-gray-400">
                                                                    <th className="py-2 pr-4 font-medium">{t('patchmon.packages.col_package')}</th>
                                                                    <th className="py-2 pr-4 font-medium">{t('patchmon.packages.col_installed')}</th>
                                                                    <th className="py-2 pr-4 font-medium">{t('patchmon.packages.col_available')}</th>
                                                                    <th className="py-2 font-medium">{t('patchmon.packages.col_security')}</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody>
                                                                {packages.map(pkg => (
                                                                    <tr key={pkg.name} className="border-t border-gray-800">
                                                                        <td className="py-2 pr-4 font-mono text-xs text-white">{pkg.name}</td>
                                                                        <td className="py-2 pr-4 text-gray-300">{pkg.currentVersion || '—'}</td>
                                                                        <td className="py-2 pr-4 text-gray-300">{pkg.availableVersion || '—'}</td>
                                                                        <td className="py-2">
                                                                            {pkg.isSecurityUpdate ? (
                                                                                <Badge variant="danger">{t('patchmon.packages.security_badge')}</Badge>
                                                                            ) : (
                                                                                <span className="text-gray-500">—</span>
                                                                            )}
                                                                        </td>
                                                                    </tr>
                                                                ))}
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                )}

                                                {!canUpdate && (
                                                    <p className="mt-4 text-sm text-gray-400">
                                                        {t('patchmon.action.update_not_configured')}
                                                    </p>
                                                )}
                                                {active && (
                                                    <p className="mt-4 text-sm text-amber-200">
                                                        {t('patchmon.action.run_active')}
                                                    </p>
                                                )}
                                                <div className="mt-4 flex flex-wrap gap-3">
                                                    <Button
                                                        variant="primary"
                                                        disabled={!canUpdate || active || host.securityUpdatesCount === 0 || !packages}
                                                        onClick={() => askInstall(host, 'security')}
                                                    >
                                                        {t('patchmon.action.install_security')}
                                                    </Button>
                                                    <Button
                                                        variant="secondary"
                                                        disabled={!canUpdate || active || host.updatesCount === 0 || !packages}
                                                        onClick={() => askInstall(host, 'all')}
                                                    >
                                                        {t('patchmon.action.install_all')}
                                                    </Button>
                                                    {config?.url && (
                                                        <a
                                                            href={config.url}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="inline-flex items-center gap-1.5 self-center text-sm text-blue-300 hover:text-blue-200"
                                                        >
                                                            <ExternalLink size={14} />
                                                            {t('patchmon.open_in_patchmon')}
                                                        </a>
                                                    )}
                                                </div>

                                                {runErrors[host.id] && (
                                                    <p className="mt-4 rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-2 text-sm text-red-200">
                                                        {patchmonErrorText(runErrors[host.id], t)}
                                                    </p>
                                                )}

                                                {run && (
                                                    <div className="mt-4 space-y-2">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <Badge variant={isRunTerminal(run.status) ? 'neutral' : 'info'}>
                                                                {runStatusText(run.status, t)}
                                                            </Badge>
                                                            {run.rebootRequired && (
                                                                <Badge variant="orange">{t('patchmon.run.reboot_required')}</Badge>
                                                            )}
                                                        </div>
                                                        {run.errorMessage && (
                                                            <p className="text-sm text-red-300">
                                                                {t('patchmon.run.error')}: {run.errorMessage}
                                                            </p>
                                                        )}
                                                        <p className="text-xs font-medium text-gray-400">{t('patchmon.run.output')}</p>
                                                        <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-gray-700 bg-gray-900 p-3 font-mono text-xs text-gray-200">
                                                            {run.shellOutput || t('patchmon.run.no_output')}
                                                        </pre>
                                                    </div>
                                                )}

                                                <HostDetails
                                                    details={detailsByHost[host.id]}
                                                    loading={!!detailsLoading[host.id]}
                                                    error={detailsError[host.id]}
                                                />
                                                <HostHistory
                                                    runs={historyByHost[host.id]}
                                                    loading={!!historyLoading[host.id]}
                                                    error={historyError[host.id]}
                                                />
                                            </div>
                                        )}
                                    </Card>
                                );
                            })}
                        </div>
                    </>
                )}
            </div>

            <Modal
                open={!!confirm}
                onClose={() => setConfirm(null)}
                size="md"
                title={confirm ? t(confirm.scope === 'security' ? 'patchmon.confirm.title_security' : 'patchmon.confirm.title_all') : undefined}
                footer={
                    <>
                        <Button variant="secondary" disabled={starting} onClick={() => setConfirm(null)}>
                            {t('common.cancel')}
                        </Button>
                        <Button variant="primary" loading={starting} onClick={() => void startUpdate()}>
                            {starting ? t('patchmon.action.starting') : t('patchmon.confirm.start')}
                        </Button>
                    </>
                }
            >
                {confirm && (
                    <div className="space-y-4">
                        <p className="text-sm text-gray-300">
                            {t('patchmon.confirm.host')}:{' '}
                            <span className="font-medium text-white">{hostDisplayName(confirm.host)}</span>
                        </p>
                        <p className="text-sm text-gray-300">
                            {t('patchmon.confirm.count', [confirm.names.length])}
                        </p>
                        <div>
                            <p className="mb-1 text-xs font-medium text-gray-400">
                                {t('patchmon.confirm.package_list')}
                            </p>
                            <ul className="max-h-40 overflow-auto font-mono text-xs text-gray-200">
                                {confirm.names.map(name => (
                                    <li key={name}>{name}</li>
                                ))}
                            </ul>
                        </div>
                        <ul className="list-disc space-y-1 pl-5 text-sm text-gray-300">
                            <li>{t('patchmon.confirm.note_services')}</li>
                            <li>{t('patchmon.confirm.note_dependencies')}</li>
                            <li>{t('patchmon.confirm.note_no_rollback')}</li>
                            <li>{t('patchmon.confirm.note_no_reboot')}</li>
                            <li>{t('patchmon.confirm.note_dns')}</li>
                        </ul>
                    </div>
                )}
            </Modal>
        </PageLayout>
    );
}
