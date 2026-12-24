'use client';

import { useRouter } from 'next/navigation';
import { useTranslation } from '@/lib/i18n-context';

const BAR_CLASSES: Record<string, string> = {
    'text-blue-400': 'bg-blue-400',
    'text-red-400': 'bg-red-400',
    'text-purple-400': 'bg-purple-400',
};

export function TopTable({ title, data, icon: Icon, color, barClass, clientNames, linkTo, statusFilter }: { title: string; data?: unknown[]; icon: React.ComponentType<{ size?: number; className?: string }>; color: string; barClass?: string; clientNames?: Record<string, string>; linkTo?: string; statusFilter?: string }) {
    const { t, language } = useTranslation();
    const router = useRouter();
    const fmt = new Intl.NumberFormat(language);

    if (!data || data.length === 0) {
        return (
            <div className="flex min-h-[300px] flex-col rounded-[12px] border border-gray-700 bg-gray-800 p-5">
                <h3 className="mb-4 text-base font-medium text-white">{title}</h3>
                <div className="flex flex-1 items-center justify-center text-sm italic text-gray-400">{t('dashboard.no_records')}</div>
            </div>
        );
    }

    const normalizedData = data.slice(0, 10).map(item => {
        if (typeof item !== 'object' || item === null) return { key: t('dashboard.unknown'), value: 0, originalKey: '' };
        const record = item as Record<string, unknown>;
        if ('domain' in record && 'count' in record) {
            const key = String(record.domain);
            return { key, value: Number(record.count), originalKey: key };
        }
        if ('host' in record && 'count' in record) {
            const key = String(record.host);
            const resolved = clientNames?.[key];
            return { key: resolved || key, value: Number(record.count), originalKey: resolved ? key : '' };
        }
        const key = Object.keys(record)[0];
        const value = record[key];
        const resolved = clientNames?.[key];
        return { key: resolved || key, value: Number(value) || 0, originalKey: resolved ? key : '' };
    });

    const maxValue = Math.max(...normalizedData.map(d => d.value), 1);

    return (
        <div className="flex flex-col overflow-hidden rounded-[12px] border border-gray-700 bg-gray-800 p-5">
            <div className="mb-6 flex items-center gap-2">
                <Icon size={18} className={color} />
                <h3 className="min-w-0 text-base font-medium text-white">{title}</h3>
            </div>
            <div className="flex-1 space-y-4">
                {normalizedData.map((item, i) => (
                    <div key={i} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-3 text-sm">
                            {linkTo ? (
                                <button
                                    onClick={() => {
                                        const params = new URLSearchParams();
                                        params.set('search', item.originalKey || item.key);
                                        if (statusFilter) params.set('status', statusFilter);
                                        router.push(`${linkTo}?${params.toString()}`);
                                    }}
                                    className="min-w-0 flex-1 break-all text-left font-mono text-gray-300 transition-colors hover:text-blue-400 hover:underline focus-visible:ring-2 focus-visible:ring-blue-500"
                                    title={item.originalKey ? `${item.originalKey} → ${item.key}` : item.key}
                                >
                                    {item.key}
                                </button>
                            ) : (
                                <span className="min-w-0 flex-1 break-all font-mono text-gray-300" title={item.originalKey || item.key}>{item.key}</span>
                            )}
                            <span className="flex-shrink-0 font-medium tabular-nums text-white">{fmt.format(item.value)}</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-900">
                            <div className={`h-full rounded-full opacity-60 ${barClass ?? BAR_CLASSES[color] ?? 'bg-gray-400'}`} style={{ width: `${(item.value / maxValue) * 100}%` }} />
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
