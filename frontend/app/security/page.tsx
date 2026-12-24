'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
    AlertTriangle,
    Ban,
    Globe,
    History,
    Bot,
    RefreshCw,
    RotateCw,
    Settings,
    Radar,
    ShieldAlert,
    ShieldCheck,
} from 'lucide-react';

import PageLayout, { PageHeader } from '../components/PageLayout';
import { Button, Skeleton } from '../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import IncidentsTab from './IncidentsTab';
import NewDomainsTab from './NewDomainsTab';
import BlocksTab from './BlocksTab';
import AuditTab from './AuditTab';
import PostureTab from './PostureTab';
import AutomationTab from './AutomationTab';
import PortScanTab from './PortScanTab';
import SecuritySettingsTab from './SecuritySettingsTab';
import type { SecurityConfig, SecurityOverview } from './types';
import { errorMessage, getJson } from './helpers';

const TABS = [
    { id: 'incidents', labelKey: 'security.tab_incidents', icon: ShieldAlert },
    { id: 'domains', labelKey: 'security.tab_new_domains', icon: Globe },
    { id: 'blocks', labelKey: 'security.tab_blocks', icon: Ban },
    { id: 'automation', labelKey: 'security.tab_automation', icon: Bot },
    { id: 'portscans', labelKey: 'security.tab_port_scans', icon: Radar },
    { id: 'audit', labelKey: 'security.tab_audit', icon: History },
    { id: 'posture', labelKey: 'security.tab_posture', icon: ShieldCheck },
    { id: 'settings', labelKey: 'security.tab_settings', icon: Settings },
] as const;

type TabKey = (typeof TABS)[number]['id'];

const TAB_KEYS: readonly string[] = TABS.map(tab => tab.id);
const POLL_MS = 30_000;

function parseTab(value: string | null): TabKey {
    return value && TAB_KEYS.includes(value) ? (value as TabKey) : 'incidents';
}

export default function SecurityPage() {
    const { t } = useTranslation();

    return (
        <Suspense
            fallback={
                <PageLayout
                    header={
                        <PageHeader
                            icon={<ShieldAlert size={22} />}
                            title={t('security.title')}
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
            <SecurityPageContent />
        </Suspense>
    );
}

function SecurityPageContent() {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const { t } = useTranslation();

    const activeTab = parseTab(searchParams.get('tab'));

    const [overview, setOverview] = useState<SecurityOverview | null>(null);
    const [config, setConfig] = useState<SecurityConfig | null>(null);
    const [deviceKeys, setDeviceKeys] = useState<ReadonlySet<string> | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [refreshToken, setRefreshToken] = useState(0);

    const loadOverview = useCallback(
        async (silent: boolean) => {
            try {
                const data = (await getJson('/api/security')) as SecurityOverview;
                setOverview(data);
                setError(null);
            } catch (err) {
                if (!silent) setError(errorMessage(err, t('security.load_failed')));
            }
        },
        [t]
    );

    const loadConfig = useCallback(async () => {
        try {
            const data = (await getJson('/api/security/config')) as {
                config?: SecurityConfig;
            };
            if (data?.config) setConfig(data.config);
        } catch {
            // The settings tab renders its own error state when config stays null.
        }
    }, []);

    // Only used to offer "open device" when the key really exists.
    const loadDevices = useCallback(async () => {
        try {
            const data = (await getJson('/api/devices')) as { devices?: unknown };
            if (!Array.isArray(data?.devices)) return;
            const keys = new Set<string>();
            for (const entry of data.devices) {
                if (!entry || typeof entry !== 'object') continue;
                const key = (entry as { key?: unknown }).key;
                if (typeof key === 'string' && key) keys.add(key);
            }
            setDeviceKeys(keys);
        } catch {
            // Keep the last known keys; the buttons simply stay as they were.
        }
    }, []);

    useEffect(() => {
        let cancelled = false;
        void (async () => {
            await Promise.all([loadOverview(false), loadConfig(), loadDevices()]);
            if (!cancelled) setLoading(false);
        })();
        return () => {
            cancelled = true;
        };
    }, [loadOverview, loadConfig, loadDevices]);

    // Silent refresh every 30 s. Pauses while the tab is hidden and never
    // shows a loading state, so filters and expanded rows keep their place.
    useEffect(() => {
        const tick = () => {
            if (document.hidden) return;
            void loadOverview(true);
            void loadDevices();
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
    }, [loadOverview, loadDevices]);

    const reloadAll = useCallback(async () => {
        await Promise.all([loadOverview(true), loadConfig(), loadDevices()]);
    }, [loadOverview, loadConfig, loadDevices]);

    const refresh = async () => {
        setRefreshing(true);
        try {
            await Promise.all([loadOverview(false), loadConfig(), loadDevices()]);
            setRefreshToken(value => value + 1);
        } finally {
            setRefreshing(false);
        }
    };

    const selectTab = (tab: TabKey) => {
        const params = new URLSearchParams(searchParams.toString());
        params.set('tab', tab);
        router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    };

    // Keep the active tab visible inside the horizontally scrollable strip.
    useEffect(() => {
        document
            .getElementById(`security-tab-${activeTab}`)
            ?.scrollIntoView({ block: 'nearest', inline: 'center' });
    }, [activeTab]);

    const onTabKeyDown = (
        event: React.KeyboardEvent<HTMLButtonElement>,
        index: number
    ) => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        event.preventDefault();
        const next =
            event.key === 'ArrowRight'
                ? (index + 1) % TABS.length
                : (index - 1 + TABS.length) % TABS.length;
        selectTab(TABS[next].id);
        document.getElementById(`security-tab-${TABS[next].id}`)?.focus();
    };

    return (
        <PageLayout
            header={
                <PageHeader
                    icon={<ShieldAlert size={22} />}
                    title={t('security.title')}
                    subtitle={t('security.subtitle')}
                    wrapSubtitle
                    actions={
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
                            {t('common.refresh')}
                        </Button>
                    }
                />
            }
        >
            <div className="mx-auto max-w-5xl space-y-5">
                <div className="no-scrollbar -mx-1 overflow-x-auto px-1 pb-1">
                    <div
                        role="tablist"
                        aria-label={t('security.title')}
                        className="inline-flex min-w-max rounded-lg border border-gray-800 bg-gray-950 p-1"
                    >
                        {TABS.map((tab, index) => {
                            const active = tab.id === activeTab;
                            const Icon = tab.icon;
                            return (
                                <button
                                    key={tab.id}
                                    id={`security-tab-${tab.id}`}
                                    type="button"
                                    role="tab"
                                    aria-selected={active}
                                    aria-controls="security-tabpanel"
                                    tabIndex={active ? 0 : -1}
                                    onClick={() => selectTab(tab.id)}
                                    onKeyDown={event => onTabKeyDown(event, index)}
                                    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                                        active
                                            ? 'bg-gray-800 text-white'
                                            : 'text-gray-400 hover:text-white'
                                    }`}
                                >
                                    <Icon size={14} />
                                    {t(tab.labelKey)}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {error && overview && (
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

                <div
                    role="tabpanel"
                    id="security-tabpanel"
                    aria-labelledby={`security-tab-${activeTab}`}
                >
                    {activeTab === 'incidents' && (
                        <IncidentsTab
                            overview={overview}
                            loading={loading}
                            error={error}
                            deviceKeys={deviceKeys}
                            onReload={reloadAll}
                            onOpenSettings={() => selectTab('settings')}
                        />
                    )}
                    {activeTab === 'domains' && (
                        <NewDomainsTab
                            overview={overview}
                            config={config}
                            loading={loading}
                            error={error}
                            deviceKeys={deviceKeys}
                            onReload={reloadAll}
                            onOpenSettings={() => selectTab('settings')}
                        />
                    )}
                    {activeTab === 'blocks' && <BlocksTab refreshToken={refreshToken} />}
                    {activeTab === 'automation' && <AutomationTab />}
                    {activeTab === 'portscans' && <PortScanTab refreshToken={refreshToken} />}
                    {activeTab === 'audit' && <AuditTab refreshToken={refreshToken} />}
                    {activeTab === 'posture' && <PostureTab refreshToken={refreshToken} />}
                    {activeTab === 'settings' && (
                        <SecuritySettingsTab
                            config={config}
                            overview={overview}
                            loading={loading}
                            error={error}
                            onReload={reloadAll}
                        />
                    )}
                </div>
            </div>
        </PageLayout>
    );
}
