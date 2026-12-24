'use client';

import { useTranslation } from '@/lib/i18n-context';
import type { AdGuardData, TechnitiumData } from './types';

function ServiceStatus({ name, status, version, isOperational }: { name: string; status: string; version?: string; isOperational: boolean }) {
    return (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-gray-900 p-3">
            <div className="flex min-w-0 items-center gap-3">
                <div className={`h-2 w-2 flex-shrink-0 rounded-full ${isOperational ? 'bg-green-500' : 'bg-amber-500'}`} aria-hidden />
                <div className="min-w-0">
                    <p className="text-sm font-medium text-white">{name}</p>
                    {version && <p className="break-words text-xs text-gray-400">{version}</p>}
                </div>
            </div>
            <span className={`rounded px-2 py-1 text-xs font-medium ${isOperational ? 'bg-green-500/10 text-green-400' : 'bg-amber-500/10 text-amber-400'}`}>{status}</span>
        </div>
    );
}

export function ServicesCard({ adguard, technitium, apiOperational }: { adguard: AdGuardData | null; technitium: TechnitiumData | null; apiOperational: boolean }) {
    const { t } = useTranslation();
    return (
        <div className="rounded-[12px] border border-gray-700 bg-gray-800 p-5">
            <h3 className="mb-4 text-base font-medium text-white">{t('dashboard.infra_status')}</h3>
            <div className="space-y-4">
                <ServiceStatus
                    name="AdGuard Home"
                    status={adguard?.status ? t('dashboard.operational') : t('dashboard.disconnected')}
                    isOperational={!!adguard?.status}
                    version={adguard?.status?.version || t('dashboard.primary_dns')}
                />
                <ServiceStatus
                    name="Technitium DNS"
                    status={technitium?.summary ? t('dashboard.operational') : t('dashboard.disconnected')}
                    isOperational={!!technitium?.summary}
                    version={technitium?.summary?.version || t('dashboard.recursive_resolver')}
                />
                <ServiceStatus
                    name="Dashboard API"
                    status={apiOperational ? t('dashboard.operational') : t('dashboard.disconnected')}
                    isOperational={apiOperational}
                    version={t('dashboard.dashboard_api')}
                />
            </div>
        </div>
    );
}
