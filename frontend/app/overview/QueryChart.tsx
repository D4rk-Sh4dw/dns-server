'use client';

import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { useTranslation } from '@/lib/i18n-context';

export function QueryChart({ data }: { data?: number[] }) {
    const { t, language } = useTranslation();

    if (!data || data.length === 0) {
        return (
            <div className="flex h-full items-center justify-center rounded-lg border-2 border-dashed border-gray-700 text-gray-400">
                {t('dashboard.no_records')}
            </div>
        );
    }

    const now = new Date();
    const currentHour = now.getHours();
    const totalPoints = data.length;
    const chartData = data.map((value, index) => {
        const hour = (currentHour - (totalPoints - 1 - index) + 24) % 24;
        return { time: `${hour.toString().padStart(2, '0')}:00`, queries: value };
    });
    const fmt = new Intl.NumberFormat(language);
    const total = chartData.reduce((sum, point) => sum + (typeof point.queries === 'number' ? point.queries : 0), 0);
    const peak = Math.max(...chartData.map(point => (typeof point.queries === 'number' ? point.queries : 0)), 0);

    return (
        <div role="img" className="h-full w-full" aria-label={t('dashboard.chart_summary', [fmt.format(total), fmt.format(chartData.length), fmt.format(peak)])}>
            <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                    <defs>
                        <linearGradient id="colorQueries" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#60a5fa" stopOpacity={0.3} />
                            <stop offset="95%" stopColor="#60a5fa" stopOpacity={0} />
                        </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#2a2f42" vertical={false} />
                    <XAxis dataKey="time" stroke="#9aa0b5" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis stroke="#9aa0b5" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(value: unknown) => fmt.format(Number(value) || 0)} />
                    <Tooltip
                        contentStyle={{ backgroundColor: '#191d29', borderColor: '#2a2f42', color: '#eef0f5' }}
                        itemStyle={{ color: '#60a5fa' }}
                        labelStyle={{ color: '#eef0f5' }}
                        formatter={(value: unknown) => [fmt.format(Number(value) || 0), t('dashboard.queries_per_hour')]}
                    />
                    <Area type="monotone" dataKey="queries" stroke="#60a5fa" fillOpacity={1} fill="url(#colorQueries)" strokeWidth={2} />
                </AreaChart>
            </ResponsiveContainer>
        </div>
    );
}
