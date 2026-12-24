'use client';

import { useMemo } from 'react';
import { useTranslation } from '@/lib/i18n-context';

export function UpstreamLatency({ upstreams, upstreamResponses }: { upstreams?: { name: string; count: number }[]; upstreamResponses?: { name: string; count: number }[] }) {
    const { t, language } = useTranslation();
    const fmt = new Intl.NumberFormat(language);

    const normalizedUpstreams = useMemo(() => {
        if (!upstreams || !Array.isArray(upstreams) || upstreams.length === 0) return [];
        return upstreams
            .filter(u => u && typeof u.name === 'string')
            .map(u => ({ name: u.name, avgTime: typeof u.count === 'number' ? u.count : 0 }));
    }, [upstreams]);

    if (normalizedUpstreams.length === 0) {
        return (
            <div className="flex min-h-[200px] flex-col rounded-[12px] border border-gray-700 bg-gray-800 p-5">
                <h3 className="mb-4 text-base font-medium text-white">{t('dashboard.upstream_response_times')}</h3>
                <div className="flex flex-1 items-center justify-center text-sm italic text-gray-400">{t('dashboard.no_records')}</div>
            </div>
        );
    }

    const responseMap = new Map<string, number>();
    if (upstreamResponses && Array.isArray(upstreamResponses)) {
        for (const item of upstreamResponses) {
            if (item && typeof item.name === 'string') responseMap.set(item.name, typeof item.count === 'number' ? item.count : 0);
        }
    }

    const formatUpstream = (name: string) =>
        name.replace(/^https?:\/\//, '').replace(/^tls:\/\//, '').replace(/^quic:\/\//, '').replace(/^h3:\/\//, '').replace(/:443$/, '').replace(/:853$/, '').replace(/:53$/, '');
    const getLatencyColor = (ms: number) => (ms < 20 ? 'text-green-400' : ms < 50 ? 'text-amber-400' : ms < 100 ? 'text-orange-400' : 'text-red-400');
    const getBarColor = (ms: number) => (ms < 20 ? 'bg-green-500' : ms < 50 ? 'bg-amber-500' : ms < 100 ? 'bg-orange-500' : 'bg-red-500');
    const maxTime = Math.max(...normalizedUpstreams.map(u => u.avgTime), 0.001);

    return (
        <div className="rounded-[12px] border border-gray-700 bg-gray-800 p-5">
            <h3 className="mb-4 text-base font-medium text-white">{t('dashboard.upstream_response_times')}</h3>
            <div className="space-y-3">
                {normalizedUpstreams.slice(0, 8).map((upstream, i) => {
                    const ms = upstream.avgTime * 1000;
                    const queries = responseMap.get(upstream.name) || 0;
                    return (
                        <div key={i} className="space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                                <span className="min-w-0 flex-1 break-all font-mono text-gray-300" title={upstream.name}>{formatUpstream(upstream.name)}</span>
                                <div className="flex flex-shrink-0 items-center gap-3">
                                    {queries > 0 && <span className="text-xs tabular-nums text-gray-400">{fmt.format(queries)} {t('dashboard.upstream_queries')}</span>}
                                    <span className={`font-medium tabular-nums ${getLatencyColor(ms)}`}>{ms < 1 ? `${ms.toFixed(2)} ${t('dashboard.ms')}` : `${ms.toFixed(1)} ${t('dashboard.ms')}`}</span>
                                </div>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-900">
                                <div className={`h-full rounded-full opacity-60 ${getBarColor(ms)}`} style={{ width: `${Math.min((ms / maxTime) * 100, 100)}%` }} />
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
