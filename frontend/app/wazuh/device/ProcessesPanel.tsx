'use client';

import { useState } from 'react';

import { useTranslation } from '@/lib/i18n-context';
import { absoluteTime } from '../../security/helpers';
import type { DeviceProcess } from '../types';
import { DeviceListInput, DevicePager, useDebouncedQuery, useDevicePagedList } from './useDevicePagedList';

export default function ProcessesPanel({ agentId }: { agentId: string }) {
    const { t } = useTranslation();
    const [input, setInput] = useState('');
    const { query, page, setPage } = useDebouncedQuery(input);
    const { data, loading, error } = useDevicePagedList(agentId, 'processes', query, page);

    if (error || (data && !data.present)) {
        return <p className="break-words text-xs text-gray-400">{t('wazuh.device.section_error')}</p>;
    }
    const processes = (data?.items ?? []) as DeviceProcess[];
    return (
        <div className="space-y-3">
            <DeviceListInput value={input} onChange={setInput} label={t('wazuh.device.search_placeholder_extra')} />
            <p className="break-words text-xs text-gray-500">{t('wazuh.device.processes_masked')}</p>
            {loading && <p className="text-xs text-gray-500">{t('wazuh.device.search_loading')}</p>}
            {!loading && processes.length === 0 && (
                <p className="break-words text-xs text-gray-500">{t('wazuh.device.processes_empty')}</p>
            )}
            {processes.length > 0 && (
                <ul className="space-y-1">
                    {processes.map(process => (
                        <li
                            key={`${process.name}:${process.pid ?? ''}:${process.commandLine}`}
                            className="min-w-0 rounded-lg border border-gray-900 bg-gray-950/60 px-3 py-2 text-xs"
                        >
                            <span className="break-words font-medium text-white">{process.name}</span>
                            {process.pid !== null && (
                                <span className="ml-2 text-gray-500">
                                    {t('wazuh.device.processes_col_pid')}: {process.pid}
                                </span>
                            )}
                            {process.parentPid !== null && (
                                <span className="ml-2 text-gray-500">
                                    {t('wazuh.device.processes_col_parent')}: {process.parentPid}
                                </span>
                            )}
                            {process.start !== null && process.start > 0 && (
                                <span className="ml-2 text-gray-500">
                                    {t('wazuh.device.processes_col_start')}: {absoluteTime(process.start)}
                                </span>
                            )}
                            {process.commandLine && (
                                <p className="mt-1 break-all font-mono text-gray-400">{process.commandLine}</p>
                            )}
                        </li>
                    ))}
                </ul>
            )}
            {data && <DevicePager page={data.page} pageCount={data.pageCount} onPage={setPage} />}
        </div>
    );
}
