'use client';

import { Activity, Globe, LayoutDashboard, RefreshCw, Shield } from 'lucide-react';
import { useTranslation } from '@/lib/i18n-context';
import PageLayout, { PageHeader } from './components/PageLayout';
import { OverviewStatusCard } from './overview/OverviewStatusCard';
import { StatCards } from './overview/StatCards';
import { QueryChart } from './overview/QueryChart';
import { TopTable } from './overview/TopTable';
import { UpstreamLatency } from './overview/UpstreamLatency';
import { ServicesCard } from './overview/ServicesCard';
import { useOverviewData } from './overview/useOverviewData';

export default function Home() {
    const { t } = useTranslation();
    const { data, refresh } = useOverviewData();
    const stats = data.adguard?.stats;

    return (
        <PageLayout
            header={
                <PageHeader
                    icon={<LayoutDashboard className="text-blue-400" size={22} />}
                    title={t('dashboard.title')}
                    subtitle={t('dashboard.subtitle')}
                    actions={
                        <button
                            type="button"
                            onClick={() => void refresh()}
                            aria-label={t('common.refresh')}
                            className="flex h-10 w-10 items-center justify-center rounded-lg border border-gray-700 bg-gray-800 text-gray-300 transition-colors hover:bg-gray-700 hover:text-white focus-visible:ring-2 focus-visible:ring-blue-500"
                        >
                            <RefreshCw size={20} className={data.loading ? 'animate-spin' : ''} />
                        </button>
                    }
                />
            }
        >
            <div className="space-y-6">
                <OverviewStatusCard input={data.statusInput} loading={data.firstLoading} />

                <StatCards stats={stats} adguard={data.adguard} firstLoading={data.firstLoading} />

                <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
                    <div className="space-y-6 xl:col-span-2">
                        <div className="rounded-[12px] border border-gray-700 bg-gray-800 p-5">
                            <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
                                <h3 className="text-base font-medium text-white">{t('dashboard.dns_traffic')}</h3>
                                <span className="rounded bg-gray-900 px-2 py-1 text-xs text-gray-400">{t('dashboard.queries_per_hour')}</span>
                            </div>
                            <div className="h-72">
                                <QueryChart data={stats?.dns_queries} />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                            <TopTable title={t('dashboard.top_queried')} data={stats?.top_queried_domains} icon={Globe} color="text-blue-400" linkTo="/logs" />
                            <TopTable title={t('dashboard.top_blocked')} data={stats?.top_blocked_domains} icon={Shield} color="text-red-400" linkTo="/logs" statusFilter="blocked" />
                        </div>
                    </div>

                    <div className="space-y-6">
                        <TopTable title={t('dashboard.top_clients')} data={stats?.top_clients} icon={Activity} color="text-purple-400" clientNames={data.adguard?.clientNames} linkTo="/logs" />
                        <UpstreamLatency upstreams={stats?.top_upstreams_avg_time} upstreamResponses={stats?.top_upstreams_responses} />
                        <ServicesCard adguard={data.adguard} technitium={data.technitium} apiOperational={data.apiOperational} />
                    </div>
                </div>
            </div>
        </PageLayout>
    );
}

