'use client';

import { useTranslation } from '@/lib/i18n-context';
import type { DevicePort, DeviceResponse } from '../types';
import { portServiceName, SENSITIVE_NETWORK_PORTS } from './helpers';

function PortRow({ port, t }: { port: DevicePort; t: (key: string, args?: (string | number)[]) => string }) {
    return (
        <li className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-gray-900 bg-gray-950/60 px-3 py-2 text-xs">
            <span className="font-mono text-gray-200">
                {port.port}/{port.transport}
            </span>
            <span className="min-w-0 break-words text-gray-300">{portServiceName(port.port, t)}</span>
            {port.process && (
                <span className="min-w-0 break-all font-mono text-gray-500">{port.process}</span>
            )}
        </li>
    );
}

export default function PortsPanel({ device }: { device: DeviceResponse }) {
    const { t } = useTranslation();
    if (device.codes.ports) {
        return (
            <p className="break-words text-xs text-gray-400">{t('wazuh.device.section_error')}</p>
        );
    }
    const network = device.ports.ports.filter(port => port.exposure === 'network' && !port.dynamic);
    const local = device.ports.ports.filter(port => port.exposure === 'local' && !port.dynamic);
    const dynamic = device.ports.ports.filter(port => port.dynamic);
    const sensitive = network.some(port => SENSITIVE_NETWORK_PORTS.has(port.port));
    if (device.ports.ports.length === 0 && device.ports.present) {
        return <p className="break-words text-xs text-gray-500">{t('wazuh.device.ports_empty')}</p>;
    }
    return (
        <div className="space-y-4">
            {sensitive && (
                <p className="break-words rounded-lg border border-amber-900/60 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
                    {t('wazuh.device.ports_db_note')}
                </p>
            )}
            <div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    {t('wazuh.device.ports_network')}
                </h4>
                {network.length === 0 ? (
                    <p className="mt-1 break-words text-xs text-gray-500">{t('wazuh.device.ports_empty')}</p>
                ) : (
                    <ul className="mt-2 space-y-1">
                        {network.map(port => (
                            <PortRow key={`${port.transport}:${port.port}`} port={port} t={t} />
                        ))}
                    </ul>
                )}
            </div>
            <div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    {t('wazuh.device.ports_local')}
                </h4>
                {local.length === 0 ? (
                    <p className="mt-1 break-words text-xs text-gray-500">{t('wazuh.device.ports_empty')}</p>
                ) : (
                    <ul className="mt-2 space-y-1">
                        {local.map(port => (
                            <PortRow key={`${port.transport}:${port.port}`} port={port} t={t} />
                        ))}
                    </ul>
                )}
            </div>
            {dynamic.length > 0 && (
                <details className="rounded-lg border border-gray-900 bg-gray-950/60 px-3 py-2">
                    <summary className="cursor-pointer break-words text-xs font-medium text-gray-300">
                        {t('wazuh.device.ports_dynamic')} ({dynamic.length})
                    </summary>
                    <p className="mt-1 break-words text-xs text-gray-500">
                        {t('wazuh.device.ports_dynamic_note')}
                    </p>
                    <ul className="mt-2 space-y-1">
                        {dynamic.map(port => (
                            <PortRow key={`${port.transport}:${port.port}`} port={port} t={t} />
                        ))}
                    </ul>
                </details>
            )}
        </div>
    );
}
