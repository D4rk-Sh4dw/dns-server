'use client';

import { useEffect, useRef, useState } from 'react';

import { Button } from '../../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import type { DevicePagedListResponse } from '../types';

export type ExtraListKind = 'processes' | 'interfaces' | 'extensions' | 'hotfixes' | 'files';

export function useDevicePagedList(
    agentId: string,
    list: ExtraListKind,
    query: string,
    page: number
): { data: DevicePagedListResponse | null; loading: boolean; error: boolean } {
    const [data, setData] = useState<DevicePagedListResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const requestId = useRef(0);

    useEffect(() => {
        const myId = ++requestId.current;
        setLoading(true);
        void (async () => {
            try {
                // 'files' is POST-only: the path prefix stays out of the URL.
                const res =
                    list === 'files'
                        ? await fetch('/api/wazuh/device', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ id: agentId, list, q: query, page }),
                              cache: 'no-store',
                          })
                        : await fetch(
                              `/api/wazuh/device?id=${encodeURIComponent(agentId)}&list=${list}&q=${encodeURIComponent(query)}&page=${page}`,
                              { cache: 'no-store' }
                          );
                const payload = (await res.json().catch(() => null)) as DevicePagedListResponse | null;
                if (requestId.current !== myId) return;
                if (!res.ok || !payload) {
                    setError(true);
                    setData(null);
                } else {
                    setError(false);
                    setData(payload);
                }
            } catch {
                if (requestId.current !== myId) return;
                setError(true);
                setData(null);
            } finally {
                if (requestId.current === myId) setLoading(false);
            }
        })();
    }, [agentId, list, query, page]);

    return { data, loading, error };
}

/** Debounces an input and resets the page when the text changes. */
export function useDebouncedQuery(
    input: string
): { query: string; page: number; setPage: (page: number) => void } {
    const [query, setQuery] = useState('');
    const [page, setPage] = useState(1);
    useEffect(() => {
        const timer = window.setTimeout(() => {
            setQuery(input);
            setPage(1);
        }, 300);
        return () => window.clearTimeout(timer);
    }, [input]);
    return { query, page, setPage };
}

export function DevicePager({
    page,
    pageCount,
    onPage,
}: {
    page: number;
    pageCount: number;
    onPage: (page: number) => void;
}) {
    const { t } = useTranslation();
    if (pageCount <= 1) return null;
    return (
        <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-gray-500">
                {t('wazuh.device.page', [String(page), String(pageCount)])}
            </p>
            <div className="flex gap-2">
                <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
                    {t('wazuh.device.prev')}
                </Button>
                <Button variant="secondary" size="sm" disabled={page >= pageCount} onClick={() => onPage(page + 1)}>
                    {t('wazuh.device.next')}
                </Button>
            </div>
        </div>
    );
}

export function DeviceListInput({
    value,
    onChange,
    label,
    hint,
}: {
    value: string;
    onChange: (value: string) => void;
    label: string;
    hint?: string;
}) {
    return (
        <div className="space-y-1">
            <input
                type="search"
                value={value}
                onChange={event => onChange(event.target.value)}
                placeholder={label}
                aria-label={label}
                className="w-full min-w-0 break-words rounded-lg border border-gray-800 bg-gray-950 px-3 py-2 text-sm text-white placeholder:text-gray-500"
            />
            {hint && <p className="text-xs text-gray-500">{hint}</p>}
        </div>
    );
}
