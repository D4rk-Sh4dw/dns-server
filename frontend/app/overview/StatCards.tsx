'use client';

import { Activity, Shield, Globe, Wifi, type LucideIcon } from 'lucide-react';
import { useTranslation } from '@/lib/i18n-context';
import { Skeleton } from '../components/ui';
import type { AdGuardData, AdGuardStats } from './types';

export function StatCards({ stats, adguard, firstLoading }: { stats?: AdGuardStats; adguard: AdGuardData | null; firstLoading: boolean }) {
    const { t, language } = useTranslation();
    const fmt = (value: number) => new Intl.NumberFormat(language).format(value);
    const fmtPercent = (fraction: number) => new Intl.NumberFormat(language, { style: 'percent', maximumFractionDigits: 1 }).format(fraction);
    const fmtMs = (value: number) => new Intl.NumberFormat(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value);

    const cards: { title: string; value: string; trend: string; icon: LucideIcon; color: string }[] = [
        {
            title: t('dashboard.total_queries'),
            value: stats?.num_dns_queries !== undefined ? fmt(stats.num_dns_queries) : '—',
            trend: t('dashboard.last_24h'),
            icon: Activity,
            color: 'text-gray-300',
        },
        {
            title: t('dashboard.threats_blocked'),
            value: stats?.num_blocked_filtering !== undefined ? fmt(stats.num_blocked_filtering) : '—',
            trend: stats && (stats.num_dns_queries ?? 0) > 0 ? `${fmtPercent((stats.num_blocked_filtering ?? 0) / (stats.num_dns_queries ?? 1))} ${t('dashboard.blocked')}` : '—',
            icon: Shield,
            color: 'text-red-400',
        },
        {
            title: t('dashboard.protection'),
            value: adguard?.status?.protection_enabled ? t('dashboard.active') : adguard?.status ? t('dashboard.disabled') : '—',
            trend: adguard?.status?.protection_enabled ? t('dashboard.status_ok') : adguard?.status ? t('dashboard.status_error') : '—',
            icon: Globe,
            color: adguard?.status?.protection_enabled ? 'text-green-400' : 'text-gray-300',
        },
        {
            title: t('dashboard.performance'),
            value: stats?.avg_processing_time !== undefined ? `${fmtMs(stats.avg_processing_time * 1000)} ms` : '—',
            trend: t('dashboard.avg_time'),
            icon: Wifi,
            color: 'text-blue-400',
        },
    ];

    return (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {cards.map(card => (
                <div key={card.title} className="rounded-[12px] border border-gray-700 bg-gray-800 p-5">
                    <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                            <p className="text-sm font-medium text-gray-400">{card.title}</p>
                            {firstLoading ? (
                                <Skeleton className="mt-2 h-8 w-24" />
                            ) : (
                                <p className="mt-2 text-2xl font-bold tabular-nums text-white md:text-3xl">{card.value}</p>
                            )}
                        </div>
                        <div className={`flex-shrink-0 rounded-lg bg-gray-900 p-3 ${card.color}`}>
                            <card.icon size={22} />
                        </div>
                    </div>
                    <p className="mt-3 text-xs text-gray-400">{card.trend}</p>
                </div>
            ))}
        </div>
    );
}
