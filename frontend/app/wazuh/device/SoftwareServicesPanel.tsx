'use client';

import { useEffect, useRef, useState } from 'react';

import { useTranslation } from '@/lib/i18n-context';
import type { DeviceListResponse, DevicePackage, DeviceResponse, DeviceService } from '../types';
import { changeText } from './helpers';

type ListKind = 'software' | 'services';

async function fetchList(agentId: string, list: ListKind, q: string): Promise<DeviceListResponse | null> {
    const res = await fetch(
        `/api/wazuh/device?id=${encodeURIComponent(agentId)}&list=${list}&q=${encodeURIComponent(q)}`,
        { cache: 'no-store' }
    );
    if (!res.ok) return null;
    return (await res.json().catch(() => null)) as DeviceListResponse | null;
}

export default function SoftwareServicesPanel({ device }: { device: DeviceResponse }) {
    const { t } = useTranslation();
    const [input, setInput] = useState('');
    const [query, setQuery] = useState('');
    const [software, setSoftware] = useState<DevicePackage[] | null>(null);
    const [services, setServices] = useState<DeviceService[] | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const requestId = useRef(0);

    // Debounce 300 ms; stale answers are ignored via the request id.
    useEffect(() => {
        const timer = window.setTimeout(() => {
            setLoading(true);
            setQuery(input);
        }, 300);
        return () => window.clearTimeout(timer);
    }, [input]);

    useEffect(() => {
        const myId = ++requestId.current;
        Promise.allSettled([
            fetchList(device.agent.id, 'software', query),
            fetchList(device.agent.id, 'services', query),
        ]).then(([pkgResult, svcResult]) => {
            if (requestId.current !== myId) return;
            setLoading(false);
            if (pkgResult.status === 'fulfilled' && pkgResult.value) {
                setSoftware(pkgResult.value.items as DevicePackage[]);
                setError(false);
            } else {
                setError(true);
            }
            if (svcResult.status === 'fulfilled' && svcResult.value) {
                setServices(svcResult.value.items as DeviceService[]);
            }
        });
    }, [device.agent.id, query]);

    const failedServices = (services ?? []).filter(service => service.state === 'failed');
    const otherServices = (services ?? []).filter(service => service.state !== 'failed');
    const orderedServices = [...failedServices, ...otherServices];

    return (
        <div className="space-y-4">
            <input
                type="search"
                value={input}
                onChange={event => setInput(event.target.value)}
                placeholder={t('wazuh.device.search_placeholder')}
                aria-label={t('wazuh.device.search_placeholder')}
                className="w-full min-w-0 break-words rounded-lg border border-gray-800 bg-gray-950 px-3 py-2 text-sm text-white placeholder:text-gray-500"
            />
            {loading && (
                <p className="text-xs text-gray-500">{t('wazuh.device.search_loading')}</p>
            )}
            {error && (
                <p className="break-words text-xs text-gray-400">{t('wazuh.device.section_error')}</p>
            )}
            <div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    {t('wazuh.device.software_title')} ·{' '}
                    {t(
                        device.software.count === 1
                            ? 'wazuh.device.software_count_one'
                            : 'wazuh.device.software_count',
                        [device.software.count]
                    )}
                </h4>
                {device.software.recent.length > 0 && (
                    <ul className="mt-1 space-y-0.5">
                        {device.software.recent.map((change, index) => (
                            <li key={`${change.at}:${index}`} className="break-words text-xs text-gray-500">
                                {changeText(change, t)}
                            </li>
                        ))}
                    </ul>
                )}
                {software === null ? null : software.length === 0 ? (
                    <p className="mt-1 break-words text-xs text-gray-500">
                        {query ? t('wazuh.device.search_empty') : t('wazuh.device.users_empty')}
                    </p>
                ) : (
                    <ul className="mt-2 max-h-72 space-y-1 overflow-auto">
                        {software.map(pkg => (
                            <li
                                key={`${pkg.name}:${pkg.version}`}
                                className="flex min-w-0 flex-wrap gap-x-2 rounded-lg border border-gray-900 bg-gray-950/60 px-3 py-2 text-xs"
                            >
                                <span className="min-w-0 break-words text-gray-200">{pkg.name}</span>
                                {pkg.version && (
                                    <span className="min-w-0 break-all font-mono text-gray-500">
                                        {pkg.version}
                                    </span>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </div>
            <div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    {t('wazuh.device.services_title')} ·{' '}
                    {t('wazuh.device.summary_running', [device.services.summary.running])} ·{' '}
                    {t('wazuh.device.summary_enabled', [device.services.summary.enabled])}
                    {device.services.summary.failed.length > 0 &&
                        ` · ${t('wazuh.device.summary_failed', [device.services.summary.failed.length])}`}
                </h4>
                {services === null ? null : orderedServices.length === 0 ? (
                    <p className="mt-1 break-words text-xs text-gray-500">
                        {query ? t('wazuh.device.search_empty') : t('wazuh.device.ports_empty')}
                    </p>
                ) : (
                    <ul className="mt-2 max-h-72 space-y-1 overflow-auto">
                        {orderedServices.map(service => (
                            <li
                                key={`${service.id || service.name}:${service.name}`}
                                className={`flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border px-3 py-2 text-xs ${
                                    service.state === 'failed'
                                        ? 'border-red-900/60 bg-red-950/30'
                                        : 'border-gray-900 bg-gray-950/60'
                                }`}
                            >
                                <span className="min-w-0 break-words font-medium text-white">
                                    {service.name || service.id}
                                </span>
                                <span className="text-gray-400">
                                    {t(
                                        service.state === 'running'
                                            ? 'wazuh.device.service_running'
                                            : service.state === 'stopped'
                                              ? 'wazuh.device.service_stopped'
                                              : service.state === 'failed'
                                                ? 'wazuh.device.service_failed'
                                                : 'wazuh.device.service_other'
                                    )}
                                </span>
                                <span className="text-gray-500">
                                    {service.enabled === true
                                        ? t('wazuh.device.service_enabled')
                                        : service.enabled === false
                                          ? t('wazuh.device.service_disabled')
                                          : ''}
                                </span>
                                {service.description && (
                                    <span className="min-w-0 break-words text-gray-500">
                                        {service.description}
                                    </span>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}
