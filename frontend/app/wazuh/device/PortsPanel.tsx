'use client';

import { useTranslation } from '@/lib/i18n-context';
import type { DevicePort, DeviceResponse } from '../types';
import { portServiceName, SENSITIVE_NETWORK_PORTS } from './helpers';
import { Badge } from '../../components/ui';

type Translate = (key: string, args?: (string | number)[]) => string;

function PortTable({ ports, t, sensitive }: { ports: DevicePort[]; t: Translate; sensitive: boolean }) {
    return (
        <table className="w-full text-left text-xs tabular-nums">
            <thead>
                <tr className="border-b border-gray-700 text-gray-400">
                    <th scope="col" className="px-2 py-1.5 font-medium">{t('wazuh.device.ports_col_port')}</th>
                    <th scope="col" className="px-2 py-1.5 font-medium">{t('wazuh.device.ports_col_service')}</th>
                    <th scope="col" className="px-2 py-1.5 font-medium">{t('wazuh.device.ports_col_process')}</th>
                </tr>
            </thead>
            <tbody>
                {ports.map(port => {
                    const isSensitive = sensitive && SENSITIVE_NETWORK_PORTS.has(port.port);
                    return (
                        <tr key={`${port.transport}:${port.port}`} className="border-b border-gray-700/50 last:border-0">
                            <td className="min-w-0 px-2 py-1.5 font-mono text-gray-200">{port.port}/{port.transport}</td>
                            <td className="min-w-0 px-2 py-1.5">
                                <span className="flex min-w-0 items-center gap-2">
                                    <span className="min-w-0 break-words text-gray-300">{portServiceName(port.port, t)}</span>
                                    {isSensitive && <Badge variant="warning" size="sm">{t('wazuh.device.port_sensitive')}</Badge>}
                                </span>
                            </td>
                            <td className="min-w-0 px-2 py-1.5 font-mono text-gray-400">{port.process ?? ''}</td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
}

export default function PortsPanel({ device }: { device: DeviceResponse }) {
    const { t } = useTranslation();
    if (device.codes.ports) {
        return <p className="break-words text-xs text-gray-400">{t('wazuh.device.section_error')}</p>;
    }
    const network = device.ports.ports.filter(port => port.exposure === 'network' && !port.dynamic);
    const local = device.ports.ports.filter(port => port.exposure === 'local' && !port.dynamic);
    const dynamic = device.ports.ports.filter(port => port.dynamic);
    const sensitive = network.some(port => SENSITIVE_NETWORK_PORTS.has(port.port));
    if (device.ports.ports.length === 0 && device.ports.present) {
        return <p className="break-words text-xs text-gray-400">{t('wazuh.device.ports_empty')}</p>;
    }
    return (
        <div className="space-y-4">
            {sensitive && (
                <p className="break-words rounded-lg border border-amber-900/60 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
                    {t('wazuh.device.ports_db_note')}
                </p>
            )}
            <div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-400">{t('wazuh.device.ports_network')}</h4>
                {network.length === 0 ? (
                    <p className="mt-1 break-words text-xs text-gray-400">{t('wazuh.device.ports_empty')}</p>
                ) : (
                    <div className="mt-2 overflow-x-auto rounded-lg border border-gray-700 bg-gray-900/50">
                        <PortTable ports={network} t={t} sensitive />
                    </div>
                )}
            </div>
            <div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-400">{t('wazuh.device.ports_local')}</h4>
                {local.length === 0 ? (
                    <p className="mt-1 break-words text-xs text-gray-400">{t('wazuh.device.ports_empty')}</p>
                ) : (
                    <div className="mt-2 overflow-x-auto rounded-lg border border-gray-700 bg-gray-900/50">
                        <PortTable ports={local} t={t} sensitive={false} />
                    </div>
                )}
            </div>
            {dynamic.length > 0 && (
                <details className="rounded-lg border border-gray-700 bg-gray-900/50 px-3 py-2">
                    <summary className="cursor-pointer break-words text-xs font-medium text-gray-300">{t('wazuh.device.ports_dynamic')} ({dynamic.length})</summary>
                    <p className="mt-1 break-words text-xs text-gray-400">{t('wazuh.device.ports_dynamic_note')}</p>
                    <div className="mt-2 overflow-x-auto rounded-lg border border-gray-700 bg-gray-900/50">
                        <PortTable ports={dynamic} t={t} sensitive />
                    </div>
                </details>
            )}
        </div>
    );
}
