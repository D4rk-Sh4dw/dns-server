'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { BookOpen, RefreshCw, Search, ShieldCheck } from 'lucide-react';

import PageLayout, { PageHeader } from '../components/PageLayout';
import { Button, Skeleton } from '../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import ConnectionForm from './ConnectionForm';
import OverviewTab from './OverviewTab';
import AddDeviceTab from './AddDeviceTab';
import MonitoringTab from './MonitoringTab';
import DevicesTab from './DevicesTab';
import SourcesTab from './SourcesTab';
import VulnerabilitiesCard from './VulnerabilitiesCard';
import StorageCard from './StorageCard';
import type { OverviewResponse, PublicConfig, WazuhOverview } from './types';

const DOCS_URL = 'https://github.com/D4rk-Sh4dw/dns-server/blob/main/docs/wazuh.md';

const TABS = [
    { id: 'overview', labelKey: 'wazuh.tab_overview' },
    { id: 'vulnerabilities', labelKey: 'wazuh.tab_vulnerabilities' },
    { id: 'storage', labelKey: 'wazuh.tab_storage' },
    { id: 'add', labelKey: 'wazuh.tab_add' },
    { id: 'devices', labelKey: 'wazuh.tab_devices' },
    { id: 'monitoring', labelKey: 'wazuh.tab_monitoring' },
    { id: 'sources', labelKey: 'wazuh.tab_sources' },
    { id: 'connection', labelKey: 'wazuh.tab_connection' },
] as const;

type TabKey = (typeof TABS)[number]['id'];

const TAB_KEYS: readonly string[] = TABS.map(tab => tab.id);

function parseTab(value: string | null): TabKey {
    return value && TAB_KEYS.includes(value) ? (value as TabKey) : 'overview';
}

function isConfigured(config: PublicConfig | null): boolean {
    return !!config?.apiUrl && config.hasApiPassword && !!config.agentAddress;
}

export default function WazuhPage() {
    const { t } = useTranslation();
    return (
        <Suspense
            fallback={
                <PageLayout header={<PageHeader icon={<ShieldCheck size={22} />} title={t('wazuh.title')} />}>
                    <div className="mx-auto max-w-5xl space-y-3">
                        <Skeleton className="h-10 w-72" />
                        <Skeleton className="h-40 rounded-xl border border-gray-900" />
                    </div>
                </PageLayout>
            }
        >
            <WazuhPageContent />
        </Suspense>
    );
}

function WazuhPageContent() {
    const { t } = useTranslation();
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const tab = parseTab(searchParams.get('tab'));
    const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

    const [config, setConfig] = useState<PublicConfig | null>(null);
    const [loaded, setLoaded] = useState(false);
    const [overview, setOverview] = useState<WazuhOverview | null>(null);
    const [overviewLoading, setOverviewLoading] = useState(false);
    const [overviewError, setOverviewError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);

    const loadConfig = useCallback(async () => {
        const res = await fetch('/api/wazuh/config', { cache: 'no-store' });
        const data = (await res.json().catch(() => null)) as PublicConfig | null;
        return res.ok && data ? data : null;
    }, []);

    const loadOverview = useCallback(async () => {
        setOverviewLoading(true);
        try {
            const res = await fetch('/api/wazuh/overview', { cache: 'no-store' });
            const data = (await res.json().catch(() => null)) as OverviewResponse | null;
            if (!res.ok || !data) {
                setOverviewError(t('wazuh.load_failed'));
                return;
            }
            if (!data.configured) {
                setOverview(null);
                return;
            }
            setOverview(data as WazuhOverview);
            setOverviewError(null);
        } catch {
            setOverviewError(t('wazuh.load_failed'));
        } finally {
            setOverviewLoading(false);
        }
    }, [t]);

    const loadAll = useCallback(
        async (configValue: PublicConfig | null) => {
            if (!isConfigured(configValue)) return;
            await loadOverview();
        },
        [loadOverview]
    );

    useEffect(() => {
        let cancelled = false;
        void (async () => {
            const data = await loadConfig().catch(() => null);
            if (cancelled) return;
            setConfig(data);
            setLoaded(true);
            await loadAll(data);
        })();
        return () => {
            cancelled = true;
        };
    }, [loadConfig, loadAll]);

    // Quiet refresh while the overview is visible.
    useEffect(() => {
        if (!isConfigured(config) || tab !== 'overview') return;
        const timer = window.setInterval(() => {
            if (!document.hidden) void loadOverview();
        }, 60_000);
        return () => window.clearInterval(timer);
    }, [config, tab, loadOverview]);

    const refresh = useCallback(async () => {
        setRefreshing(true);
        try {
            const data = await loadConfig().catch(() => null);
            setConfig(data);
            await loadAll(data);
        } finally {
            setRefreshing(false);
        }
    }, [loadConfig, loadAll]);

    const selectTab = useCallback(
        (next: TabKey) => {
            const params = new URLSearchParams(searchParams.toString());
            params.set('tab', next);
            router.replace(`${pathname}?${params.toString()}`, { scroll: false });
        },
        [pathname, router, searchParams]
    );

    useEffect(() => {
        tabRefs.current[tab]?.scrollIntoView({ block: 'nearest', inline: 'center' });
    }, [tab]);

    const onSaved = async (next: PublicConfig) => {
        setConfig(next);
        selectTab('overview');
        await loadAll(next);
    };

    const header = (
        <PageHeader
            icon={<ShieldCheck size={22} />}
            title={t('wazuh.title')}
            subtitle={t('wazuh.subtitle')}
            wrapTitle
            wrapSubtitle
            actions={
                <div className="flex items-center gap-2">
                    <a
                        href={DOCS_URL}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={t('wazuh.docs_link')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-gray-800 px-3 py-2 text-sm text-gray-300 hover:border-gray-700 hover:text-white"
                    >
                        <BookOpen size={16} />
                        <span className="hidden min-[640px]:inline">{t('wazuh.docs_link')}</span>
                    </a>
                    {isConfigured(config) && (
                        <a
                            href="/wazuh/search"
                            aria-label={t('wazuh.search.link')}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-800 px-3 py-2 text-sm text-gray-300 hover:border-gray-700 hover:text-white"
                        >
                            <Search size={16} />
                            <span className="hidden min-[640px]:inline">{t('wazuh.search.link')}</span>
                        </a>
                    )}
                    {isConfigured(config) && (
                        <Button
                            variant="secondary"
                            aria-label={t('wazuh.refresh')}
                            icon={
                                <RefreshCw
                                    size={16}
                                    className={refreshing ? 'animate-spin' : ''}
                                />
                            }
                            loading={refreshing}
                            onClick={() => void refresh()}
                        >
                            <span className="hidden min-[640px]:inline">{t('wazuh.refresh')}</span>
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

    const configured = isConfigured(config);

    return (
        <PageLayout header={header}>
            <div className="mx-auto max-w-5xl space-y-5">
                {!configured && (
                    <>
                        <div className="rounded-xl border border-gray-800 bg-gray-950 p-5">
                            <h2 className="text-base font-semibold text-white">
                                {t('wazuh.intro_title')}
                            </h2>
                            <p className="mt-2 text-sm text-gray-300">
                                {t('wazuh.intro_text')}
                            </p>
                            <p className="mt-3 text-sm text-gray-300">
                                {t('wazuh.requirements')}
                            </p>
                            <p className="mt-1 text-xs text-gray-500">
                                {t('wazuh.requirements_hint')}{' '}
                                <a
                                    href={DOCS_URL}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-blue-300 hover:text-blue-200"
                                >
                                    {t('wazuh.docs_link')}
                                </a>
                            </p>
                        </div>

                        <ConnectionForm
                            initial={
                                config ?? {
                                    apiUrl: '',
                                    apiUser: '',
                                    hasApiPassword: false,
                                    indexerUrl: '',
                                    indexerUser: '',
                                    hasIndexerPassword: false,
                                    hasCa: false,
                                    skipTlsVerify: false,
                                    agentAddress: '',
                                    dashboardUrl: '',
                                }
                            }
                            mode="setup"
                            onSaved={next => void onSaved(next)}
                        />
                    </>
                )}

                {configured && (
                    <>
                        <div className="no-scrollbar -mx-1 overflow-x-auto px-1 pb-1">
                            <div
                                role="tablist"
                                aria-label={t('wazuh.title')}
                                className="inline-flex min-w-max rounded-lg border border-gray-800 bg-gray-950 p-1"
                            >
                                {TABS.map(item => (
                                    <button
                                        key={item.id}
                                        ref={element => {
                                            tabRefs.current[item.id] = element;
                                        }}
                                        type="button"
                                        role="tab"
                                        aria-selected={tab === item.id}
                                        aria-controls="wazuh-tabpanel"
                                        tabIndex={tab === item.id ? 0 : -1}
                                        onClick={() => selectTab(item.id)}
                                        className={`inline-flex items-center whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                                            tab === item.id
                                                ? 'bg-gray-800 text-white'
                                                : 'text-gray-400 hover:text-white'
                                        }`}
                                    >
                                        {t(item.labelKey)}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {overviewError && tab === 'overview' && (
                            <p className="rounded-lg border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-200">
                                {overviewError}
                            </p>
                        )}

                        <div role="tabpanel" id="wazuh-tabpanel">
                        {tab === 'overview' && (
                            <OverviewTab
                                overview={overview}
                                loading={overviewLoading}
                                error={overviewError}
                                onReload={loadOverview}
                                onOpenTab={selectTab}
                            />
                        )}
                        {tab === 'vulnerabilities' && <VulnerabilitiesCard />}
                        {tab === 'storage' && <StorageCard />}
                        {tab === 'add' && (
                            <AddDeviceTab overview={overview} onReload={refresh} />
                        )}
                        {tab === 'devices' && <DevicesTab />}
                        {tab === 'monitoring' && <MonitoringTab />}
                        {tab === 'sources' && <SourcesTab />}
                        {tab === 'connection' && config && (
                            <ConnectionForm
                                initial={config}
                                mode="connection"
                                onSaved={next => void onSaved(next)}
                            />
                        )}
                        </div>
                    </>
                )}
            </div>
        </PageLayout>
    );
}
