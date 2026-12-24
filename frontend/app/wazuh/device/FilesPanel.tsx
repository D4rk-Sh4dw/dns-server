'use client';

import { useEffect, useRef, useState } from 'react';

import { Button } from '../../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import { absoluteTime } from '../../security/helpers';
import type { DeviceFimFile, DevicePagedListResponse } from '../types';
import { formatBytes } from './helpers';
import { DeviceListInput, DevicePager, useDebouncedQuery, useDevicePagedList } from './useDevicePagedList';

interface HistoryState {
    path: string;
    data: DevicePagedListResponse | null;
    error: boolean;
    page: number;
}

export default function FilesPanel({ agentId }: { agentId: string }) {
    const { t } = useTranslation();
    const [input, setInput] = useState('');
    const { query, page, setPage } = useDebouncedQuery(input);
    const { data, loading, error } = useDevicePagedList(agentId, 'files', query, page);
    const [history, setHistory] = useState<HistoryState | null>(null);
    const historyRequest = useRef(0);

    const loadHistory = async (path: string, historyPage: number) => {
        const myId = ++historyRequest.current;
        setHistory({ path, data: null, error: false, page: historyPage });
        try {
            const res = await fetch('/api/wazuh/device', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: agentId, list: 'file-history', path, page: historyPage }),
                cache: 'no-store',
            });
            const payload = (await res.json().catch(() => null)) as DevicePagedListResponse | null;
            if (historyRequest.current !== myId) return;
            if (!res.ok || !payload) setHistory({ path, data: null, error: true, page: historyPage });
            else setHistory({ path, data: payload, error: false, page: historyPage });
        } catch {
            if (historyRequest.current === myId) setHistory({ path, data: null, error: true, page: historyPage });
        }
    };

    // Clear a stale history when the file filter changes.
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setHistory(null);
    }, [query]);

    if (error || (data && !data.present)) {
        return <p className="break-words text-xs text-gray-400">{t('wazuh.device.section_error')}</p>;
    }
    const files = (data?.items ?? []) as DeviceFimFile[];
    return (
        <div className="space-y-3">
            <DeviceListInput
                value={input}
                onChange={setInput}
                label={t('wazuh.device.files_prefix')}
                hint={t('wazuh.device.files_prefix_hint')}
            />
            {loading && <p className="text-xs text-gray-500">{t('wazuh.device.search_loading')}</p>}
            {!loading && files.length === 0 && (
                <p className="break-words text-xs text-gray-500">{t('wazuh.device.files_empty')}</p>
            )}
            <ul className="space-y-1">
                {files.map(file => (
                    <li key={file.path} className="min-w-0 rounded-lg border border-gray-900 bg-gray-950/60 px-3 py-2 text-xs">
                        <span className="flex min-w-0 flex-wrap items-center gap-2">
                            <span className="min-w-0 break-all font-mono text-gray-200">{file.path}</span>
                            <Button variant="ghost" size="sm" onClick={() => void loadHistory(file.path, 1)}>
                                {t('wazuh.device.files_history_show')}
                            </Button>
                        </span>
                        <p className="mt-1 break-words text-gray-500">
                            {formatBytes(file.size)}
                            {file.owner ? ` · ${t('wazuh.device.files_col_owner')}: ${file.owner}` : ''}
                            {file.permissions ? ` · ${t('wazuh.device.files_col_permissions')}: ${file.permissions}` : ''}
                            {file.mtime !== null && file.mtime > 0 ? ` · ${t('wazuh.device.files_col_mtime')}: ${absoluteTime(file.mtime)}` : ''}
                        </p>
                        {file.hashSha256 && (
                            <p className="mt-1 break-all font-mono text-gray-500">
                                {t('wazuh.device.files_col_hash')}: {file.hashSha256}
                            </p>
                        )}
                    </li>
                ))}
            </ul>
            {data && <DevicePager page={data.page} pageCount={data.pageCount} onPage={setPage} />}

            {history && (
                <div className="space-y-2 rounded-lg border border-gray-800 bg-gray-950/60 p-3">
                    <h4 className="break-words text-xs font-semibold uppercase tracking-wide text-gray-400">
                        {t('wazuh.device.files_history')}: <span className="break-all font-mono normal-case">{history.path}</span>
                    </h4>
                    {history.error && (
                        <p className="break-words text-xs text-gray-400">{t('wazuh.device.section_error')}</p>
                    )}
                    {!history.error && !history.data && (
                        <p className="text-xs text-gray-500">{t('wazuh.device.search_loading')}</p>
                    )}
                    {history.data && (history.data.items as unknown[]).length === 0 && (
                        <p className="break-words text-xs text-gray-500">{t('wazuh.device.files_history_empty')}</p>
                    )}
                    <ul className="space-y-2">
                        {(history.data?.items ?? []).map((entry, index) => {
                            const item = entry as { time: number; action: string; reason: string; userName: string | null; processName: string | null };
                            return (
                                <li key={`${item.time}:${index}`} className="break-words text-xs text-gray-300">
                                    {item.time > 0 ? absoluteTime(item.time) : '—'}
                                    {item.action ? ` · ${t('wazuh.device.files_history_action')}: ${item.action}` : ''}
                                    {item.reason ? (
                                        <span className="block text-gray-400">
                                            {t('wazuh.device.files_history_reason')}: {item.reason}
                                        </span>
                                    ) : null}
                                    {item.userName || item.processName ? (
                                        <span className="block text-gray-500">
                                            {item.userName ? `${t('wazuh.device.files_history_user')}: ${item.userName}` : ''}
                                            {item.userName && item.processName ? ' · ' : ''}
                                            {item.processName ? `${t('wazuh.device.files_history_process')}: ${item.processName}` : ''}
                                        </span>
                                    ) : (
                                        <span className="block text-gray-500">{t('wazuh.device.files_history_unknown_actor')}</span>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                    {history.data && (
                        <DevicePager
                            page={history.data.page}
                            pageCount={history.data.pageCount}
                            onPage={next => void loadHistory(history.path, next)}
                        />
                    )}
                </div>
            )}
        </div>
    );
}
