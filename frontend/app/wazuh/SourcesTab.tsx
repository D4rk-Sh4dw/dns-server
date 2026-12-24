'use client';

import { useCallback, useEffect, useState } from 'react';
import { BookOpen, Lock } from 'lucide-react';

import { Card, Input, Skeleton, Switch, useConfirm, useToast } from '../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import type { IntegrationRow, SourcesResponse } from './types';
import { wazuhErrorText } from './helpers';

const DOCS_URL =
    'https://github.com/D4rk-Sh4dw/dns-server/blob/main/docs/wazuh.md#9-logquellen-einschalten';

function isLocked(title: string): boolean {
    return title.startsWith('wazuh-') || title.startsWith('normalized-');
}

function isProtected(title: string): boolean {
    const lower = title.trim().toLowerCase();
    return (
        lower === 'linux' ||
        lower === 'system-auth' ||
        lower === 'macos' ||
        lower === 'auditd' ||
        lower === 'cloud-detection' ||
        lower.startsWith('windows')
    );
}

/** "Quellen": suggested sources first, the rest behind a search. */
export default function SourcesTab() {
    const { t } = useTranslation();
    const toast = useToast();
    const askConfirm = useConfirm();
    const [data, setData] = useState<SourcesResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [query, setQuery] = useState('');
    const [debouncedQuery, setDebouncedQuery] = useState('');
    const [busyId, setBusyId] = useState<string | null>(null);

    useEffect(() => {
        const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 300);
        return () => window.clearTimeout(timer);
    }, [query]);

    const load = useCallback(async (q: string) => {
        setLoading(true);
        try {
            const params = q ? `?q=${encodeURIComponent(q)}` : '';
            const res = await fetch(`/api/wazuh/sources${params}`, { cache: 'no-store' });
            const payload = (await res.json().catch(() => null)) as (SourcesResponse & { error?: string }) | null;
            if (!res.ok || !payload) {
                setError(wazuhErrorText(String(payload?.error ?? 'invalid_response'), t));
                return;
            }
            setData(payload);
            setError(null);
        } catch {
            setError(t('wazuh.sources.load_failed'));
        } finally {
            setLoading(false);
        }
    }, [t]);

    useEffect(() => {
        void load(debouncedQuery);
    }, [load, debouncedQuery]);

    const toggle = async (integration: IntegrationRow) => {
        const nextEnabled = !integration.enabled;
        let confirmProtected = false;
        if (!nextEnabled && isProtected(integration.title)) {
            if (
                !(await askConfirm({
                    title: integration.title,
                    confirmLabel: t('wazuh.sources.disabled'),
                    danger: true,
                    message: t('wazuh.sources.protected_warning', [integration.title]),
                }))
            ) {
                return;
            }
            confirmProtected = true;
        }
        setBusyId(integration.id);
        try {
            const res = await fetch('/api/wazuh/sources', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    id: integration.id,
                    enabled: nextEnabled,
                    confirmProtected,
                }),
            });
            if (res.status === 202) {
                toast.info(t('wazuh.sources.pending'));
                await load(debouncedQuery);
                return;
            }
            if (!res.ok) {
                const payload = (await res.json().catch(() => null)) as { error?: string } | null;
                toast.error(wazuhErrorText(String(payload?.error ?? 'invalid_response'), t));
                return;
            }
            await load(debouncedQuery);
        } catch {
            toast.error(t('wazuh.sources.toggle_failed'));
        } finally {
            setBusyId(null);
        }
    };

    if (loading && !data) return <Skeleton className="h-72 rounded-xl border border-gray-900" />;

    const rows = data?.integrations ?? [];
    const suggested = rows.filter(row => (data?.suggested ?? []).includes(row.title));
    const searching = debouncedQuery.length > 0;

    return (
        <Card title={t('wazuh.sources.title')}>
            <div className="space-y-4">
                <p className="text-sm text-gray-400">{t('wazuh.sources.desc')}</p>
                <p className="text-sm">
                    <a
                        href={DOCS_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-blue-300 hover:text-blue-200"
                    >
                        <BookOpen size={15} />
                        {t('wazuh.sources.docs_link')}
                    </a>
                </p>
                <Input
                    placeholder={t('wazuh.sources.search_placeholder')}
                    value={query}
                    onChange={event => setQuery(event.target.value)}
                />
                {!searching && <p className="text-xs text-gray-500">{t('wazuh.sources.search_hint')}</p>}
                {error && <p className="text-sm text-red-300">{error}</p>}

                {searching && rows.length === 0 && !loading && (
                    <p className="text-sm text-gray-400">{t('wazuh.sources.no_results')}</p>
                )}

                {!searching && suggested.length > 0 && (
                    <div>
                        <h3 className="mb-2 text-sm font-medium text-white">{t('wazuh.sources.suggested')}</h3>
                        <ul className="space-y-2">
                            {suggested.map(row => (
                                <li key={row.id}>
                                    <SourceRow row={row} busy={busyId === row.id} onToggle={() => void toggle(row)} t={t} />
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                {searching && rows.length > 0 && (
                    <ul className="space-y-2">
                        {rows.map(row => (
                            <li key={row.id}>
                                <SourceRow row={row} busy={busyId === row.id} onToggle={() => void toggle(row)} t={t} />
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </Card>
    );
}

function SourceRow({
    row,
    busy,
    onToggle,
    t,
}: {
    row: IntegrationRow;
    busy: boolean;
    onToggle: () => void;
    t: (key: string, args?: (string | number)[]) => string;
}) {
    const locked = isLocked(row.title);
    return (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-800 bg-gray-800/40 p-3">
            <div className="min-w-0">
                <p className="break-words text-sm font-medium text-white">
                    {row.title || row.id}
                </p>
                <p className="break-all font-mono text-xs text-gray-400">
                    {row.id}
                    {row.category ? ` · ${t('wazuh.sources.category')}: ${row.category}` : ''}
                </p>
                {locked ? (
                    <p className="mt-1 flex items-center gap-1 text-xs text-gray-400">
                        <Lock size={13} /> {t('wazuh.sources.locked')}
                    </p>
                ) : (
                    <p className="mt-1 text-xs text-gray-400">{t('wazuh.sources.needs_localfile')}</p>
                )}
            </div>
            <span className="flex items-center gap-2">
                <span className="text-xs text-gray-400">
                    {row.enabled ? t('wazuh.sources.enabled') : t('wazuh.sources.disabled')}
                </span>
                <Switch
                    checked={row.enabled}
                    disabled={locked || busy}
                    onCheckedChange={() => onToggle()}
                    ariaLabel={row.id}
                />
            </span>
        </div>
    );
}
