'use client';

import Link from 'next/link';
import { CheckCircle2, AlertTriangle, HelpCircle } from 'lucide-react';
import { useTranslation } from '@/lib/i18n-context';
import { evaluateOverviewStatus, type OverviewStatusInput } from '@/lib/overview-status';

export function OverviewStatusCard({ input, loading }: { input: OverviewStatusInput; loading: boolean }) {
    const { t, language } = useTranslation();
    const format = (value: number) => new Intl.NumberFormat(language).format(value);

    if (loading) {
        return (
            <section aria-label={t('dashboard.status_card_title')} className="rounded-[12px] border border-gray-700 bg-gray-800 p-5 md:p-6">
                <h2 className="text-base font-semibold text-white md:text-lg">{t('dashboard.status_card_title')}</h2>
                <p className="mt-2 text-sm text-gray-400">{t('common.loading')}</p>
            </section>
        );
    }

    const result = evaluateOverviewStatus(input);
    const problems = result.issues.filter(issue => issue.kind === 'problem');
    const notices = result.issues.filter(issue => issue.kind === 'notice');
    const unknowns = result.issues.filter(issue => issue.kind === 'unknown');

    const labelFor = (id: string, kind: 'problem' | 'notice' | 'unknown', count?: number): string => {
        if (id === 'protection') return t('dashboard.status_protection_off');
        if (id === 'incidents') return count === 1 ? t('dashboard.status_open_incidents_one') : t('dashboard.status_open_incidents', [format(count ?? 0)]);
        if (id === 'mediumIncidents') return count === 1 ? t('dashboard.status_open_medium_incidents_one') : t('dashboard.status_open_medium_incidents', [format(count ?? 0)]);
        if (id === 'devices') return count === 1 ? t('dashboard.status_new_devices_one') : t('dashboard.status_new_devices', [format(count ?? 0)]);
        if (id === 'wazuhDevices') return count === 1 ? t('dashboard.status_wazuh_devices_one') : t('dashboard.status_wazuh_devices', [format(count ?? 0)]);
        if (id === 'wazuhHealth' && kind === 'problem') return t('dashboard.status_wazuh_health_down');
        if (id === 'wazuhHealth') return t('dashboard.status_wazuh_health');
        if (id === 'wazuh' && kind === 'problem') return t('dashboard.status_wazuh_down');
        if (id === 'wazuh') return t('dashboard.status_wazuh');
        if (id === 'technitium') return kind === 'problem' ? t('dashboard.status_technitium_down') : t('dashboard.status_technitium');
        return kind === 'problem' ? t('dashboard.status_adguard_down') : t('dashboard.status_adguard');
    };

    const headline =
        result.state === 'ok'
            ? t('dashboard.status_all_ok')
            : problems.length > 0
              ? problems.length === 1
                ? t('dashboard.status_problems_one')
                : t('dashboard.status_problems', [format(problems.length)])
              : result.state === 'notice'
                ? t('dashboard.status_no_urgent')
                : unknowns.length === 1
                  ? t('dashboard.status_unknown_one')
                  : t('dashboard.status_unknown');

    const tone =
        result.state === 'ok'
            ? { icon: CheckCircle2, className: 'text-green-400', badge: 'bg-green-500/10 text-green-400' }
            : result.state === 'problems'
              ? { icon: AlertTriangle, className: 'text-red-400', badge: 'bg-red-500/10 text-red-400' }
              : { icon: HelpCircle, className: 'text-amber-400', badge: 'bg-amber-500/10 text-amber-400' };
    const Icon = tone.icon;

    return (
        <section aria-label={t('dashboard.status_card_title')} className="rounded-[12px] border border-gray-700 bg-gray-800 p-5 md:p-6">
            <div className="flex flex-wrap items-center gap-3">
                <Icon size={22} className={tone.className} aria-hidden />
                <h2 className="text-base font-semibold text-white md:text-lg">{t('dashboard.status_card_title')}</h2>
                <span className={`rounded-lg px-2 py-1 text-xs font-medium ${tone.badge}`}>
                    {result.state === 'ok' ? t('dashboard.status_all_good') : result.state === 'problems' ? t('dashboard.status_problem_label') : result.state === 'notice' ? t('dashboard.status_notice_label') : t('dashboard.status_unknown_label')}
                </span>
            </div>
            <p className="mt-2 text-sm text-gray-300">{headline}</p>

            {problems.length > 0 && (
                <ul className="mt-4 space-y-2">
                    {problems.map(issue => (
                        <li key={issue.id}>
                            <Link href={issue.href} className="inline-flex min-w-0 items-center gap-2 rounded-lg px-2 py-1 text-sm text-red-300 hover:text-white hover:underline focus-visible:ring-2 focus-visible:ring-blue-500">
                                <AlertTriangle size={14} className="flex-shrink-0 text-red-400" aria-hidden />
                                <span className="min-w-0 break-words">{labelFor(issue.id, 'problem', issue.count)}</span>
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
            {notices.length > 0 && (
                <ul className="mt-4 space-y-2">
                    {notices.map(issue => (
                        <li key={issue.id}>
                            <Link href={issue.href} className="inline-flex min-w-0 items-center gap-2 rounded-lg px-2 py-1 text-sm text-amber-300 hover:text-white hover:underline focus-visible:ring-2 focus-visible:ring-blue-500">
                                <HelpCircle size={14} className="flex-shrink-0 text-amber-400" aria-hidden />
                                <span className="min-w-0 break-words">{labelFor(issue.id, 'notice', issue.count)}</span>
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
            {unknowns.length > 0 && (
                <ul className="mt-2 space-y-2">
                    {unknowns.map(issue => (
                        <li key={issue.id}>
                            <Link href={issue.href} className="inline-flex min-w-0 items-center gap-2 rounded-lg px-2 py-1 text-sm text-amber-300 hover:text-white hover:underline focus-visible:ring-2 focus-visible:ring-blue-500">
                                <HelpCircle size={14} className="flex-shrink-0 text-amber-400" aria-hidden />
                                <span className="min-w-0 break-words">{labelFor(issue.id, 'unknown', issue.count)}</span>
                                <span className="text-xs text-gray-400">({t('dashboard.not_checkable')})</span>
                            </Link>
                        </li>
                    ))}
                </ul>
            )}

            <details className="mt-4 border-t border-gray-700 pt-3">
                <summary className="cursor-pointer text-sm font-medium text-gray-300 hover:text-white focus-visible:ring-2 focus-visible:ring-blue-500">{t('dashboard.status_details')}</summary>
                <ul className="mt-3 space-y-1 text-sm">
                    {result.checks.map(check => {
                        const names: Record<string, string> = {
                            adguard: 'AdGuard Home',
                            protection: t('dashboard.protection'),
                            technitium: 'Technitium DNS',
                            incidents: t('security.tab_incidents'),
                            mediumIncidents: t('security.tab_incidents'),
                            wazuhDevices: t('nav.wazuh'),
                            wazuhHealth: t('nav.wazuh'),
                            devices: t('nav.devices'),
                            wazuh: t('nav.wazuh'),
                        };
                        return (
                        <li key={check.id} className="flex flex-wrap items-center gap-2">
                            <Link href={check.href} className="text-gray-300 hover:text-white hover:underline focus-visible:ring-2 focus-visible:ring-blue-500">
                                {names[check.id] ?? check.id}
                            </Link>
                            <span className="text-xs text-gray-400">
                                {check.state === 'ok' ? t('dashboard.status_ok_label') : check.state === 'problem' ? t('dashboard.status_problem_label') : check.state === 'notice' ? t('dashboard.status_notice_label') : t('dashboard.not_checkable')}
                            </span>
                        </li>
                        );
                    })}
                </ul>
            </details>
        </section>
    );
}
