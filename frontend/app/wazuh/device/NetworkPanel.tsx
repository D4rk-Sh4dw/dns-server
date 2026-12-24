'use client';

import { useState } from 'react';

import { useTranslation } from '@/lib/i18n-context';
import type { DeviceInterface } from '../types';
import { formatBytes } from './helpers';
import { DeviceListInput, DevicePager, useDebouncedQuery, useDevicePagedList } from './useDevicePagedList';

function num(value: number | null): string {
    return value === null ? '—' : String(value);
}

export default function NetworkPanel({ agentId }: { agentId: string }) {
    const { t } = useTranslation();
    const [input, setInput] = useState('');
    const { query, page, setPage } = useDebouncedQuery(input);
    const { data, loading, error } = useDevicePagedList(agentId, 'interfaces', query, page);

    if (error || (data && !data.present)) {
        return <p className="break-words text-xs text-gray-400">{t('wazuh.device.section_error')}</p>;
    }
    const interfaces = (data?.items ?? []) as DeviceInterface[];
    return (
        <div className="space-y-3">
            <DeviceListInput value={input} onChange={setInput} label={t('wazuh.device.search_placeholder_extra')} />
            {loading && <p className="text-xs text-gray-500">{t('wazuh.device.search_loading')}</p>}
            {!loading && interfaces.length === 0 && (
                <p className="break-words text-xs text-gray-500">{t('wazuh.device.network_empty')}</p>
            )}
            {interfaces.map(iface => (
                <dl
                    key={iface.name}
                    className="min-w-0 space-y-1 rounded-lg border border-gray-900 bg-gray-950/60 px-3 py-2 text-xs"
                >
                    <div className="flex flex-wrap gap-x-2">
                        <dt className="text-gray-500">{t('wazuh.device.network_col_name')}:</dt>
                        <dd className="break-all font-medium text-white">{iface.name}</dd>
                        {iface.state && (
                            <>
                                <dt className="text-gray-500">{t('wazuh.device.network_col_state')}:</dt>
                                <dd className="break-words text-gray-300">{iface.state}</dd>
                            </>
                        )}
                        {iface.type && (
                            <>
                                <dt className="text-gray-500">{t('wazuh.device.network_col_type')}:</dt>
                                <dd className="break-words text-gray-300">{iface.type}</dd>
                            </>
                        )}
                        {iface.mtu !== null && (
                            <>
                                <dt className="text-gray-500">{t('wazuh.device.network_col_mtu')}:</dt>
                                <dd className="text-gray-300">{iface.mtu}</dd>
                            </>
                        )}
                    </div>
                    {iface.mac && (
                        <p className="break-all font-mono text-gray-400">
                            {t('wazuh.device.network_col_mac')}: {iface.mac}
                        </p>
                    )}
                    {iface.ips.length > 0 && (
                        <p className="break-all font-mono text-gray-400">
                            {t('wazuh.device.network_col_ip')}: {iface.ips.join(', ')}
                            {iface.netmask ? ` · ${t('wazuh.device.network_col_netmask')}: ${iface.netmask}` : ''}
                            {iface.networkType ? ` · ${iface.networkType}` : ''}
                        </p>
                    )}
                    <p className="break-words text-gray-400">
                        {t('wazuh.device.network_col_ingress')}: {formatBytes(iface.ingressBytes)} ·{' '}
                        {t('wazuh.device.network_col_egress')}: {formatBytes(iface.egressBytes)} ·{' '}
                        {t('wazuh.device.network_col_errors')}: {num(iface.ingressErrors)}/{num(iface.egressErrors)} ·{' '}
                        {t('wazuh.device.network_col_drops')}: {num(iface.ingressDrops)}/{num(iface.egressDrops)}
                    </p>
                </dl>
            ))}
            {!!data?.dockerCount && (
                <p className="break-words text-xs text-gray-400">{t('wazuh.device.network_docker', [data.dockerCount])}</p>
            )}
            {data && <DevicePager page={data.page} pageCount={data.pageCount} onPage={setPage} />}
        </div>
    );
}
