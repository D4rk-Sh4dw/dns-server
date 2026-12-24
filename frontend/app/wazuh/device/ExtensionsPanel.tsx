'use client';

import { useState } from 'react';

import { Badge } from '../../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import type { DeviceBrowserExtension } from '../types';
import { DeviceListInput, DevicePager, useDebouncedQuery, useDevicePagedList } from './useDevicePagedList';

export default function ExtensionsPanel({ agentId }: { agentId: string }) {
    const { t } = useTranslation();
    const [input, setInput] = useState('');
    const { query, page, setPage } = useDebouncedQuery(input);
    const { data, loading, error } = useDevicePagedList(agentId, 'extensions', query, page);

    if (error || (data && !data.present)) {
        return <p className="break-words text-xs text-gray-400">{t('wazuh.device.section_error')}</p>;
    }
    const extensions = (data?.items ?? []) as DeviceBrowserExtension[];
    return (
        <div className="space-y-3">
            <DeviceListInput value={input} onChange={setInput} label={t('wazuh.device.search_placeholder_extra')} />
            {loading && <p className="text-xs text-gray-500">{t('wazuh.device.search_loading')}</p>}
            {!loading && extensions.length === 0 && (
                <p className="break-words text-xs text-gray-500">{t('wazuh.device.extensions_empty')}</p>
            )}
            <ul className="space-y-1">
                {extensions.map(extension => {
                    const notStore = extension.fromWebstore === false;
                    return (
                        <li
                            key={`${extension.browser}:${extension.name}:${extension.version}`}
                            className={`min-w-0 rounded-lg border px-3 py-2 text-xs ${
                                notStore ? 'border-amber-900/60 bg-amber-950/20' : 'border-gray-900 bg-gray-950/60'
                            }`}
                        >
                            <span className="flex min-w-0 flex-wrap items-center gap-2">
                                <span className="break-words font-medium text-white">{extension.name}</span>
                                {extension.browser && <span className="text-gray-400">{extension.browser}</span>}
                                {extension.version && <span className="font-mono text-gray-500">{extension.version}</span>}
                                {notStore && <Badge variant="warning" size="sm">{t('wazuh.device.extensions_not_store')}</Badge>}
                                {extension.enabled === true && (
                                    <span className="text-gray-400">{t('wazuh.device.extensions_enabled')}</span>
                                )}
                                {extension.enabled === false && (
                                    <span className="text-gray-500">{t('wazuh.device.extensions_disabled')}</span>
                                )}
                            </span>
                            {extension.permissions.length > 0 && (
                                <p className="mt-1 break-words text-gray-500">
                                    {t('wazuh.device.extensions_permissions')}: {extension.permissions.join(', ')}
                                </p>
                            )}
                        </li>
                    );
                })}
            </ul>
            {data && <DevicePager page={data.page} pageCount={data.pageCount} onPage={setPage} />}
        </div>
    );
}
