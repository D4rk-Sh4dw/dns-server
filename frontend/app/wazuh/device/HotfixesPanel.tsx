'use client';

import { useState } from 'react';

import { useTranslation } from '@/lib/i18n-context';
import { DeviceListInput, DevicePager, useDebouncedQuery, useDevicePagedList } from './useDevicePagedList';

export default function HotfixesPanel({ agentId }: { agentId: string }) {
    const { t } = useTranslation();
    const [input, setInput] = useState('');
    const { query, page, setPage } = useDebouncedQuery(input);
    const { data, loading, error } = useDevicePagedList(agentId, 'hotfixes', query, page);

    if (error || (data && !data.present)) {
        return <p className="break-words text-xs text-gray-400">{t('wazuh.device.section_error')}</p>;
    }
    const hotfixes = (data?.items ?? []) as string[];
    return (
        <div className="space-y-3">
            <DeviceListInput value={input} onChange={setInput} label={t('wazuh.device.search_placeholder_extra')} />
            {loading && <p className="text-xs text-gray-500">{t('wazuh.device.search_loading')}</p>}
            {!loading && hotfixes.length === 0 && (
                <p className="break-words text-xs text-gray-500">{t('wazuh.device.hotfixes_empty')}</p>
            )}
            <ul className="space-y-1">
                {hotfixes.map(name => (
                    <li key={name} className="min-w-0 break-words rounded-lg border border-gray-900 bg-gray-950/60 px-3 py-2 font-mono text-xs text-gray-200">
                        {name}
                    </li>
                ))}
            </ul>
            {data && <DevicePager page={data.page} pageCount={data.pageCount} onPage={setPage} />}
        </div>
    );
}
