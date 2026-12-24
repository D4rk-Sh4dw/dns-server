'use client';

import { useCallback, useEffect, useState } from 'react';
import { BookOpen, RefreshCw, ShieldCheck } from 'lucide-react';

import PageLayout, { PageHeader } from '../components/PageLayout';
import { Button, Skeleton } from '../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import ConnectionForm from './ConnectionForm';
import OverviewTab from './OverviewTab';
import AddDeviceTab from './AddDeviceTab';
import MonitoringTab from './MonitoringTab';
import type { FeaturesResponse, OverviewResponse, PublicConfig, WazuhOverview } from './types';

const DOCS_URL = 'https://github.com/D4rk-Sh4dw/dns-server/blob/main/docs/wazuh.md';

const TABS = [
    { id: 'overview', labelKey: 'wazuh.tab_overview' },
    { id: 'add', labelKey: 'wazuh.tab_add' },
    { id: 'monitoring', labelKey: 'wazuh.tab_monitoring' },
    { id: 'connection', labelKey: 'wazuh.tab_connection' },
] as const;

type TabKey = (typeof TABS)[number]['id'];

function isConfigured(config: PublicConfig | null): boolean {
    return !!config?.apiUrl && config.hasApiPassword && !!config.agentAddress;
}

export default function WazuhPage() {
    const { t } = useTranslation();

    const [config, setConfig] = useState<PublicConfig | null>(null);
    const [loaded, setLoaded] = useState(false);
    const [overview, setOverview] = useState<WazuhOverview | null>(null);
    const [overviewLoading, setOverviewLoading] = useState(false);
    const [overviewError, setOverviewError] = useState<string | null>(null);
    const [features, setFeatures] = useState<FeaturesResponse | null>(null);
    const [featuresLoading, setFeaturesLoading] = useState(false);
    const [tab, setTab] = useState<TabKey>('overview');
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

    const loadFeatures = useCallback(async () => {
        setFeaturesLoading(true);
        try {
            const res = await fetch('/api/wazuh/features', { cache: 'no-store' });
            const data = (await res.json().catch(() => null)) as FeaturesResponse | null;
            if (res.ok && data) setFeatures(data);
        } catch {
            // The monitoring tab shows its own empty state.
        } finally {
            setFeaturesLoading(false);
        }
    }, []);

    const loadAll = useCallback(
        async (configValue: PublicConfig | null) => {
            if (!isConfigured(configValue)) return;
            await Promise.all([loadOverview(), loadFeatures()]);
        },
        [loadOverview, loadFeatures]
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

    const onSaved = async (next: PublicConfig) => {
        setConfig(next);
        setTab('overview');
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
                        className="inline-flex items-center gap-1.5 rounded-lg border border-gray-800 px-3 py-2 text-sm text-gray-300 hover:border-gray-700 hover:text-white"
                    >
                        <BookOpen size={16} />
                        <span className="hidden sm:inline">{t('wazuh.docs_link')}</span>
                    </a>
                    {isConfigured(config) && (
                        <Button
                            variant="secondary"
                            icon={
                                <RefreshCw
                                    size={16}
                                    className={refreshing ? 'animate-spin' : ''}
                                />
                            }
                            loading={refreshing}
                            onClick={() => void refresh()}
                        >
                            {t('wazuh.refresh')}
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
                        <div className="flex flex-wrap items-center gap-2 border-b border-gray-800 pb-2">
                            {TABS.map(item => (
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

                        {overviewError && tab === 'overview' && (
                            <p className="rounded-lg border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-200">
                                {overviewError}
                            </p>
                        )}

                        {tab === 'overview' && (
                            <OverviewTab
                                overview={overview}
                                loading={overviewLoading}
                                error={overviewError}
                                onReload={loadOverview}
                            />
                        )}
                        {tab === 'add' && (
                            <AddDeviceTab overview={overview} onReload={refresh} />
                        )}
                        {tab === 'monitoring' && (
                            <MonitoringTab
                                features={features}
                                loading={featuresLoading}
                                onReload={loadFeatures}
                            />
                        )}
                        {tab === 'connection' && config && (
                            <ConnectionForm
                                initial={config}
                                mode="connection"
                                onSaved={next => void onSaved(next)}
                            />
                        )}
                    </>
                )}
            </div>
        </PageLayout>
    );
}
