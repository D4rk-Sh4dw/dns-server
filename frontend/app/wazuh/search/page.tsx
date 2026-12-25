'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Search, ShieldCheck } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';

import PageLayout, { PageHeader } from '../../components/PageLayout';
import { Button, Checkbox, Input, Modal, Select, Skeleton, useConfirm, useToast } from '../../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import { WAZUH_LEVELS, type WazuhLevel } from '@/lib/wazuh-types';
import type { WazuhFindingGroup } from '@/lib/wazuh-types';
import { findingExplanationKeys } from '@/lib/wazuh-explain';
import { distinguishingField } from '@/lib/wazuh-finding-context';
import { absoluteTime, relativeTime } from '../../security/helpers';
import type { WazuhSearchHit } from '@/lib/wazuh-search';
import type { SearchResponse } from '../types';
import LevelBadge from '../LevelBadge';
import { ignoreFolderCandidates, wazuhErrorText } from '../helpers';
import WazuhResponseAction from '../device/WazuhResponseAction';

interface DraftFilters {
    agentId: string;
    range: string;
    from: string;
    to: string;
    levels: WazuhLevel[];
    integration: string;
    ruleTitle: string;
    user: string;
    ip: string;
    filePath: string;
    process: string;
    text: string;
}

type AppliedFilters = DraftFilters;

function draftFromParams(params: URLSearchParams): DraftFilters {
    const levels: WazuhLevel[] = [];
    for (const part of (params.get('level') ?? '').split(',')) {
        if ((WAZUH_LEVELS as readonly string[]).includes(part) && !levels.includes(part as WazuhLevel)) {
            levels.push(part as WazuhLevel);
        }
    }
    const from = Number(params.get('from') ?? '');
    const to = Number(params.get('to') ?? '');
    return {
        agentId: params.get('agent') ?? '',
        range: params.get('range') ?? '24h',
        from: Number.isFinite(from) && from > 0 ? new Date(from).toISOString().slice(0, 16) : '',
        to: Number.isFinite(to) && to > 0 ? new Date(to).toISOString().slice(0, 16) : '',
        levels,
        integration: params.get('integration') ?? '',
        ruleTitle: params.get('ruleTitle') ?? '',
        user: '',
        ip: '',
        filePath: params.get('filePath') ?? '',
        process: params.get('process') ?? '',
        text: '',
    };
}

function folderFromPath(filePath: string | null): string | null {
    if (!filePath || !filePath.startsWith('/')) return null;
    const slash = filePath.lastIndexOf('/');
    const dirname = slash <= 0 ? '/' : filePath.slice(0, slash);
    if (dirname === '/') return '/';
    const segments = dirname.split('/').filter(Boolean);
    return `/${segments.slice(0, 4).join('/')}`;
}

function hitToGroup(hit: WazuhSearchHit): WazuhFindingGroup {
    const folder = folderFromPath(hit.filePath);
    return {
        key: `${hit.agentId}:${hit.ruleId}:${folder ?? ''}`,
        agentId: hit.agentId,
        agentName: hit.agentName,
        ruleId: hit.ruleId,
        title: hit.title,
        level: hit.level,
        techniques: hit.techniques,
        integration: hit.integration,
        folder,
        examplePaths: hit.filePath ? [hit.filePath] : [],
        count: 1,
        firstSeen: hit.time,
        lastSeen: hit.time,
        mutable: hit.level !== 'critical',
        coversSubfolders: false,
    };
}

function buildSearchBody(applied: AppliedFilters, after: [number, string] | null, exportCsv = false) {
    const body: Record<string, unknown> = {
        agentId: applied.agentId || null,
        range: applied.range,
        levels: applied.levels,
        integration: applied.integration.trim() || null,
        ruleTitle: applied.ruleTitle.trim() || null,
        user: applied.user.trim() || null,
        ip: applied.ip.trim() || null,
        filePath: applied.filePath.trim() || null,
        process: applied.process.trim() || null,
        text: applied.text.trim() || null,
        searchAfter: after,
    };
    if (applied.range === 'custom') {
        const from = Date.parse(applied.from);
        const to = Date.parse(applied.to);
        if (Number.isFinite(from)) body.from = from;
        if (Number.isFinite(to)) body.to = to;
    }
    if (exportCsv) body.export = true;
    return body;
}

function searchErrorText(error: string | undefined, t: (key: string) => string): string {
    if (error === 'text_too_short') return t('wazuh.search.text_too_short');
    if (error === 'text_range_too_large') return t('wazuh.search.text_range_too_large');
    if (error === 'invalid_filters') return t('wazuh.search.invalid');
    return t('wazuh.search.load_failed');
}

function draftRangeMs(draft: DraftFilters): number {
    if (draft.range === 'custom') {
        const from = Date.parse(draft.from);
        const to = Date.parse(draft.to);
        return Number.isFinite(from) && Number.isFinite(to) ? to - from : 0;
    }
    return { '1h': 60 * 60 * 1000, '24h': 24 * 60 * 60 * 1000, '7d': 7 * 24 * 60 * 60 * 1000, '30d': 30 * 24 * 60 * 60 * 1000 }[draft.range] ?? 0;
}

function WazuhSearchPage() {
    const { t } = useTranslation();
    const router = useRouter();
    const searchParams = useSearchParams();
    const toast = useToast();
    const askConfirm = useConfirm();

    const [draft, setDraft] = useState<DraftFilters>(() => draftFromParams(searchParams));
    const [applied, setApplied] = useState<AppliedFilters>(() => draftFromParams(searchParams));
    const [after, setAfter] = useState<[number, string] | null>(null);
    const [seq, setSeq] = useState(0);
    const [data, setData] = useState<SearchResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [agents, setAgents] = useState<Array<{ id: string; name: string }>>([]);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [detail, setDetail] = useState<WazuhSearchHit | null>(null);
    const [detailError, setDetailError] = useState<string | null>(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [exporting, setExporting] = useState(false);
    const [moreFiltersOpen, setMoreFiltersOpen] = useState(() =>
        Boolean(
            draft.integration.trim() ||
                draft.ruleTitle.trim() ||
                draft.user.trim() ||
                draft.ip.trim() ||
                draft.filePath.trim() ||
                draft.process.trim()
        )
    );

    const exportCsv = useCallback(async () => {
        setExporting(true);
        try {
            const res = await fetch('/api/wazuh/search', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(buildSearchBody(applied, null, true)),
                cache: 'no-store',
            });
            if (!res.ok) {
                const payload = (await res.json().catch(() => null)) as { error?: string } | null;
                setError(searchErrorText(payload?.error, t));
                return;
            }
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = 'wazuh-search.csv';
            anchor.click();
            URL.revokeObjectURL(url);
        } catch {
            setError(t('wazuh.search.load_failed'));
        } finally {
            setExporting(false);
        }
    }, [applied, t]);

    useEffect(() => {
        void (async () => {
            try {
                const res = await fetch('/api/wazuh/devices?limit=100&offset=0', { cache: 'no-store' });
                if (!res.ok) return;
                const payload = (await res.json().catch(() => null)) as { agents?: Array<{ id: string; name: string }> } | null;
                if (payload?.agents) setAgents(payload.agents.map(agent => ({ id: agent.id, name: agent.name })));
            } catch {
                // The agent list is a convenience; the search works without it.
            }
        })();
    }, []);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        void (async () => {
            try {
                const res = await fetch('/api/wazuh/search', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(buildSearchBody(applied, after)),
                    cache: 'no-store',
                });
                const payload = (await res.json().catch(() => null)) as (SearchResponse & { error?: string }) | null;
                if (cancelled) return;
                if (!res.ok || !payload) {
                    setError(searchErrorText(payload?.error, t));
                    setData(null);
                } else {
                    setData(payload);
                    setError(null);
                }
            } catch {
                if (!cancelled) {
                    setError(t('wazuh.search.load_failed'));
                    setData(null);
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [applied, after, seq, t]);

    const apply = useCallback(() => {
        const urlParams = new URLSearchParams();
        if (draft.agentId) urlParams.set('agent', draft.agentId);
        urlParams.set('range', draft.range);
        if (draft.range === 'custom') {
            const from = Date.parse(draft.from);
            const to = Date.parse(draft.to);
            if (Number.isFinite(from)) urlParams.set('from', String(from));
            if (Number.isFinite(to)) urlParams.set('to', String(to));
        }
        if (draft.levels.length > 0) urlParams.set('level', draft.levels.join(','));
        if (draft.integration.trim()) urlParams.set('integration', draft.integration.trim());
        if (draft.ruleTitle.trim()) urlParams.set('ruleTitle', draft.ruleTitle.trim());
        if (draft.filePath.trim()) urlParams.set('filePath', draft.filePath.trim());
        if (draft.process.trim()) urlParams.set('process', draft.process.trim());
        // user, ip and text stay in page state only.
        router.replace(urlParams.size ? `/wazuh/search?${urlParams.toString()}` : '/wazuh/search', { scroll: false });
        setApplied({ ...draft });
        setAfter(null);
        setSelectedId(null);
        setSeq(value => value + 1);
    }, [draft, router]);

    const reset = useCallback(() => {
        const next: DraftFilters = {
            agentId: '', range: '24h', from: '', to: '', levels: [], integration: '', ruleTitle: '',
            user: '', ip: '', filePath: '', process: '', text: '',
        };
        setDraft(next);
        setApplied(next);
        setAfter(null);
        setSelectedId(null);
        setMoreFiltersOpen(false);
        router.replace('/wazuh/search', { scroll: false });
        setSeq(value => value + 1);
    }, [router]);

    const openDetail = useCallback(async (hit: WazuhSearchHit) => {
        setSelectedId(`${hit.index}:${hit.id}`);
        setDetail(null);
        setDetailError(null);
        setDetailLoading(true);
        try {
            const res = await fetch('/api/wazuh/search/detail', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ index: hit.index, id: hit.id }),
                cache: 'no-store',
            });
            const payload = (await res.json().catch(() => null)) as { hit?: WazuhSearchHit; error?: string } | null;
            if (!res.ok || !payload?.hit) {
                setDetailError(payload?.error === 'unknown_finding' ? t('wazuh.search.not_found') : t('wazuh.search.detail_load_failed'));
            } else {
                setDetail(payload.hit);
            }
        } catch {
            setDetailError(t('wazuh.search.detail_load_failed'));
        } finally {
            setDetailLoading(false);
        }
    }, [t]);

    const muteGroup = useCallback(async (group: WazuhFindingGroup) => {
        const scope =
            group.folder === null
                ? t('wazuh.mute.scope_rule')
                : group.coversSubfolders
                  ? t('wazuh.mute.scope_below', [group.folder])
                  : t('wazuh.mute.scope_folder', [group.folder]);
        if (!(await askConfirm({
            title: t('wazuh.mute.title'),
            confirmLabel: t('wazuh.mute.confirm'),
            message: (
                <div className="space-y-2">
                    <p className="break-words">{t('wazuh.mute.intro', [group.agentName || `#${group.agentId}`, group.title || group.ruleId])}</p>
                    <p className="break-all font-mono text-xs text-gray-400">{scope}</p>
                    <p>{t('wazuh.mute.critical_note')}</p>
                    <p>{t('wazuh.mute.undo_note')}</p>
                </div>
            ),
        }))) return;
        try {
            const res = await fetch('/api/wazuh/mutes', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ agentId: group.agentId, ruleId: group.ruleId, folder: group.folder }),
            });
            if (!res.ok) {
                toast.error(t('wazuh.mute.failed'));
                return;
            }
            toast.success(t('wazuh.mute.saved'));
            setSelectedId(null);
            setSeq(value => value + 1);
        } catch {
            toast.error(t('wazuh.mute.failed'));
        }
    }, [askConfirm, t, toast]);

    const [exceptionGroup, setExceptionGroup] = useState<WazuhFindingGroup | null>(null);
    const [exceptionPreview, setExceptionPreview] = useState<{ count24h: number; coversImportant: boolean; available: { process: string | null; user: string | null }; otherRules: Array<{ ruleId: string; title: string; count: number }> } | null>(null);
    const [exceptionNarrow, setExceptionNarrow] = useState<string[]>([]);
    const [exceptionLoading, setExceptionLoading] = useState(false);
    const [exceptionSaving, setExceptionSaving] = useState(false);
    const [exceptionError, setExceptionError] = useState<string | null>(null);

    const fetchExceptionPreview = useCallback(async (group: WazuhFindingGroup, narrow: string[]) => {
        setExceptionLoading(true);
        setExceptionError(null);
        setExceptionPreview(null);
        try {
            const params = new URLSearchParams({ preview: '1', agentId: group.agentId, ruleId: group.ruleId, narrow: narrow.join(',') });
            if (group.folder) params.set('folder', group.folder);
            const res = await fetch(`/api/wazuh/exceptions?${params.toString()}`, { cache: 'no-store' });
            const payload = (await res.json().catch(() => null)) as { preview?: typeof exceptionPreview; error?: string } | null;
            if (!res.ok || !payload?.preview) {
                setExceptionError(wazuhErrorText(String(payload?.error ?? 'invalid_response'), t));
                return;
            }
            setExceptionPreview(payload.preview);
        } catch {
            setExceptionError(t('wazuh.load_failed'));
        } finally {
            setExceptionLoading(false);
        }
    }, [t]);

    const confirmException = useCallback(async () => {
        if (!exceptionGroup) return;
        setExceptionSaving(true);
        setExceptionError(null);
        try {
            const res = await fetch('/api/wazuh/exceptions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ agentId: exceptionGroup.agentId, ruleId: exceptionGroup.ruleId, folder: exceptionGroup.folder, narrow: exceptionNarrow }),
            });
            if (!res.ok) {
                setExceptionError(wazuhErrorText('invalid_response', t));
                return;
            }
            toast.success(t('wazuh.exception.saved'));
            setExceptionGroup(null);
            setSelectedId(null);
        } catch {
            setExceptionError(t('wazuh.exception.failed'));
        } finally {
            setExceptionSaving(false);
        }
    }, [exceptionGroup, exceptionNarrow, t, toast]);

    const [ignoreGroup, setIgnoreGroup] = useState<WazuhFindingGroup | null>(null);
    const [ignoreChoice, setIgnoreChoice] = useState('');
    const [ignoreSaving, setIgnoreSaving] = useState(false);
    const [ignoreError, setIgnoreError] = useState<string | null>(null);

    const confirmIgnoreFolder = useCallback(async () => {
        if (!ignoreGroup || !ignoreChoice) return;
        setIgnoreSaving(true);
        setIgnoreError(null);
        try {
            const current = await fetch('/api/wazuh/features', { cache: 'no-store' });
            const currentData = (await current.json().catch(() => null)) as { settings?: { ignorePaths?: string[] } & Record<string, unknown>; error?: string } | null;
            if (!current.ok || !currentData?.settings) {
                setIgnoreError(wazuhErrorText(String(currentData?.error ?? 'invalid_response'), t));
                return;
            }
            const settings = currentData.settings;
            const ignorePaths = [...(settings.ignorePaths ?? [])];
            if (!ignorePaths.includes(ignoreChoice)) ignorePaths.push(ignoreChoice);
            const res = await fetch('/api/wazuh/features', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ settings: { ...settings, ignorePaths } }),
            });
            if (!res.ok) {
                setIgnoreError(wazuhErrorText('invalid_response', t));
                return;
            }
            toast.success(t('wazuh.ignore_folder.saved'));
            setIgnoreGroup(null);
        } catch {
            setIgnoreError(t('wazuh.ignore_folder.failed'));
        } finally {
            setIgnoreSaving(false);
        }
    }, [ignoreGroup, ignoreChoice, t, toast]);

    const header = (
        <PageHeader
            icon={<ShieldCheck size={22} />}
            title={t('wazuh.search.title')}
            subtitle={t('wazuh.search.subtitle')}
            wrapTitle
            wrapSubtitle
            actions={
                <a href="/wazuh" className="inline-flex items-center gap-1.5 rounded-lg border border-gray-800 px-3 py-2 text-sm text-gray-300 hover:border-gray-700 hover:text-white">
                    <ArrowLeft size={16} />
                    {t('wazuh.search.to_wazuh')}
                </a>
            }
        />
    );

    const histogramMax = Math.max(1, ...(data?.histogram ?? []).map(bucket => bucket.count));
    const explanations = detail ? findingExplanationKeys(detail.techniques, detail.level, detail) : [];

    return (
        <PageLayout header={header}>
            <div className="mx-auto max-w-5xl space-y-5">
                <p className="break-words text-sm text-gray-400">{t('wazuh.search.desc')}</p>

                <form
                    className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
                    onSubmit={event => {
                        event.preventDefault();
                        apply();
                    }}
                >
                    <Select label={t('wazuh.search.agent')} value={draft.agentId} onChange={event => setDraft(prev => ({ ...prev, agentId: event.target.value }))}>
                        <option value="">{t('wazuh.search.agent_all')}</option>
                        {agents.map(agent => (
                            <option key={agent.id} value={agent.id}>{agent.name || `#${agent.id}`}</option>
                        ))}
                    </Select>
                    <Select label={t('wazuh.search.range')} value={draft.range} onChange={event => setDraft(prev => ({ ...prev, range: event.target.value }))}>
                        <option value="1h">{t('wazuh.search.range_1h')}</option>
                        <option value="24h">{t('wazuh.search.range_24h')}</option>
                        <option value="7d">{t('wazuh.search.range_7d')}</option>
                        <option value="30d">{t('wazuh.search.range_30d')}</option>
                        <option value="custom">{t('wazuh.search.range_custom')}</option>
                    </Select>
                    {draft.range === 'custom' && (
                        <>
                            <Input label={t('wazuh.search.from')} type="datetime-local" value={draft.from} onChange={event => setDraft(prev => ({ ...prev, from: event.target.value }))} />
                            <Input label={t('wazuh.search.to')} type="datetime-local" value={draft.to} onChange={event => setDraft(prev => ({ ...prev, to: event.target.value }))} />
                            <p className="text-xs text-gray-500">{t('wazuh.search.range_hint')}</p>
                        </>
                    )}
                    <div>
                        <Input label={t('wazuh.search.text')} value={draft.text} onChange={event => setDraft(prev => ({ ...prev, text: event.target.value }))} hint={draft.text.trim() && draftRangeMs(draft) > 7 * 24 * 60 * 60 * 1000 ? t('wazuh.search.text_range_too_large') : t('wazuh.search.text_hint')} />
                    </div>
                    <fieldset className="min-w-0">
                        <legend className="mb-1 text-sm text-gray-400">{t('wazuh.search.level')}</legend>
                        <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={() => setDraft(prev => ({ ...prev, levels: [] }))} className={`rounded-full border px-2 py-1 text-xs ${draft.levels.length === 0 ? 'border-blue-500 text-white' : 'border-gray-700 text-gray-400'}`}>
                                {t('wazuh.search.level_all')}
                            </button>
                            {WAZUH_LEVELS.map(level => (
                                <button
                                    key={level}
                                    type="button"
                                    aria-pressed={draft.levels.includes(level)}
                                    onClick={() => setDraft(prev => ({ ...prev, levels: prev.levels.includes(level) ? prev.levels.filter(item => item !== level) : [...prev.levels, level] }))}
                                    className={`rounded-full border px-2 py-1 text-xs ${draft.levels.includes(level) ? 'border-blue-500 text-white' : 'border-gray-700 text-gray-400'}`}
                                >
                                    {t(`wazuh.level.${level}`)}
                                </button>
                            ))}
                        </div>
                    </fieldset>
                    <div className={moreFiltersOpen ? 'contents' : 'hidden'}>
                        <Input label={t('wazuh.search.integration')} value={draft.integration} onChange={event => setDraft(prev => ({ ...prev, integration: event.target.value }))} />
                        <Input label={t('wazuh.search.rule_title')} value={draft.ruleTitle} onChange={event => setDraft(prev => ({ ...prev, ruleTitle: event.target.value }))} />
                        <Input label={t('wazuh.search.file_path')} value={draft.filePath} onChange={event => setDraft(prev => ({ ...prev, filePath: event.target.value }))} />
                        <Input label={t('wazuh.search.process')} value={draft.process} onChange={event => setDraft(prev => ({ ...prev, process: event.target.value }))} />
                        <Input label={t('wazuh.search.user')} value={draft.user} onChange={event => setDraft(prev => ({ ...prev, user: event.target.value }))} hint={t('wazuh.search.user_hint')} />
                        <Input label={t('wazuh.search.ip')} value={draft.ip} onChange={event => setDraft(prev => ({ ...prev, ip: event.target.value }))} hint={t('wazuh.search.ip_hint')} />
                    </div>
                    <div className="flex flex-wrap items-end gap-2">
                        <Button type="button" variant="secondary" aria-expanded={moreFiltersOpen} onClick={() => setMoreFiltersOpen(value => !value)}>
                            {moreFiltersOpen ? t('wazuh.search.fewer_filters') : t('wazuh.search.more_filters')}
                        </Button>
                        <Button type="submit" variant="primary" icon={<Search size={16} />}>{t('wazuh.search.apply')}</Button>
                        <Button type="button" variant="secondary" onClick={reset}>{t('wazuh.search.reset')}</Button>
                    </div>
                </form>

                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="break-words text-sm text-gray-300">
                        {data
                            ? data.totalCapped
                                ? t('wazuh.search.over_total', [data.total])
                                : t('wazuh.search.results', [data.total])
                            : ''}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs text-gray-500">{t('wazuh.search.export_note')}</p>
                        <button
                            type="button"
                            disabled={exporting}
                            onClick={() => void exportCsv()}
                            className="rounded-lg border border-gray-800 px-3 py-2 text-sm text-gray-300 hover:border-gray-700 hover:text-white disabled:opacity-50"
                        >
                            {t('wazuh.search.export')}
                        </button>
                    </div>
                </div>

                {data && data.histogramError && (
                    <p className="break-words text-xs text-gray-400">{t('wazuh.search.chart_unavailable')}</p>
                )}
                {data && !data.histogramError && data.histogram.length > 0 && (
                    <div>
                        <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500">{t('wazuh.search.chart_title')}</h2>
                        <div className="mt-2 flex h-24 min-w-0 items-end gap-px" role="img" aria-label={t('wazuh.search.chart_title')}>
                            {data.histogram.map(bucket => (
                                <div
                                    key={bucket.keyMs}
                                    title={`${absoluteTime(bucket.keyMs)}: ${bucket.count}`}
                                    className="min-w-0 flex-1 bg-gray-600"
                                    style={{ height: `${Math.max(4, (bucket.count / histogramMax) * 100)}%` }}
                                />
                            ))}
                        </div>
                    </div>
                )}

                {loading && <Skeleton className="h-40 rounded-xl border border-gray-900" />}
                {error && !loading && <p className="break-words text-sm text-red-300">{error}</p>}
                {!loading && !error && data && data.hits.length === 0 && (
                    <p className="break-words text-sm text-gray-400">{t('wazuh.search.empty')}</p>
                )}

                {!selectedId && data && data.hits.length > 0 && (
                    <ul className="space-y-2">
                        {data.hits.map(hit => {
                            const distinguishing = distinguishingField(hit);
                            return (
                            <li key={`${hit.index}:${hit.id}`}>
                                <button
                                    type="button"
                                    onClick={() => void openDetail(hit)}
                                    className="block w-full min-w-0 rounded-lg border border-gray-900 bg-gray-950/60 p-3 text-left hover:border-gray-700"
                                >
                                    <span className="flex min-w-0 flex-wrap items-center gap-2">
                                        <LevelBadge level={hit.level} />
                                        <span className="min-w-0 break-words text-sm font-medium text-white">{hit.title || hit.ruleId}</span>
                                    </span>
                                    <span className="mt-1 block break-words text-xs text-gray-400">
                                        {hit.agentName || hit.agentId} · {hit.time > 0 ? relativeTime(hit.time, t) : '—'}
                                        {hit.integration ? ` · ${hit.integration}` : ''}
                                    </span>
                                    {distinguishing && (
                                        <span className="mt-1 block break-all font-mono text-xs text-gray-500">
                                            {distinguishing.value}
                                        </span>
                                    )}
                                    {hit.filePath && distinguishing?.key !== 'file.path' && (
                                        <span className="mt-1 block break-all font-mono text-xs text-gray-500">{hit.filePath}</span>
                                    )}
                                </button>
                            </li>
                            );
                        })}
                    </ul>
                )}

                {!selectedId && data?.nextSearchAfter && (
                    <div className="flex justify-end">
                        <Button variant="secondary" onClick={() => setAfter(data.nextSearchAfter)}>{t('wazuh.search.next')}</Button>
                    </div>
                )}

                {selectedId && (
                    <div className="space-y-4 rounded-xl border border-gray-800 bg-gray-950 p-4">
                        <Button variant="ghost" size="sm" onClick={() => { setSelectedId(null); setDetail(null); }}>
                            ← {t('wazuh.search.back')}
                        </Button>
                        {detailLoading && <Skeleton className="h-32 rounded-xl border border-gray-900" />}
                        {detailError && <p className="break-words text-sm text-red-300">{detailError}</p>}
                        {detail && (
                            <>
                                <div className="flex min-w-0 flex-wrap items-center gap-2">
                                    <LevelBadge level={detail.level} />
                                    <h2 className="min-w-0 break-words text-base font-semibold text-white">{detail.title || detail.ruleId}</h2>
                                </div>
                                {explanations.map(explanation => (
                                    explanation.known ? (
                                        <p key={explanation.title} className="break-words text-sm text-gray-300">
                                            {t(explanation.title)} <span className="text-gray-500">{t('wazuh.overview.what_to_do')}:</span> {t(explanation.action)}
                                        </p>
                                    ) : (
                                        <p key={explanation.title} className="break-words text-xs text-gray-500">
                                            {t(explanation.title)} <span>{t('wazuh.overview.what_to_do')}:</span> {t(explanation.action)}
                                        </p>
                                    )
                                ))}
                                <p className="break-words text-xs text-gray-400">
                                    {detail.agentName || detail.agentId} · {detail.time > 0 ? absoluteTime(detail.time) : '—'}
                                    {detail.ruleId ? ` · ${detail.ruleId}` : ''}
                                    {detail.integration ? ` · ${detail.integration}` : ''}
                                </p>
                                <div className="flex flex-wrap gap-2">
                                    {detail.level !== 'critical' && (
                                        <Button variant="secondary" size="sm" onClick={() => void muteGroup(hitToGroup(detail))}>
                                            {t('wazuh.groups.is_normal')}
                                        </Button>
                                    )}
                                    {detail.level !== 'critical' && detail.level !== 'high' && (
                                        <Button variant="secondary" size="sm" onClick={() => { const group = hitToGroup(detail); setExceptionGroup(group); setExceptionNarrow([]); void fetchExceptionPreview(group, []); }}>
                                            {t('wazuh.groups.stop_recording')}
                                        </Button>
                                    )}
                                    {detail.integration === 'wazuh-fim' && detail.filePath && (() => {
                                        const candidates = ignoreFolderCandidates(folderFromPath(detail.filePath) ?? '');
                                        return candidates.length > 0 ? (
                                            <Button variant="secondary" size="sm" onClick={() => { const group = hitToGroup(detail); setIgnoreGroup(group); setIgnoreChoice(candidates[0]); setIgnoreError(null); }}>
                                                {t('wazuh.groups.stop_monitoring_folder')}
                                            </Button>
                                        ) : null;
                                    })()}
                                    {detail.sourceIp && detail.index && (
                                        <WazuhResponseAction action="blockIp" findingIndex={detail.index} findingId={detail.id} valueLabel={detail.sourceIp} />
                                    )}
                                    {detail.userName && detail.index && (
                                        <WazuhResponseAction action="lockAccount" findingIndex={detail.index} findingId={detail.id} valueLabel={detail.userName} />
                                    )}
                                </div>
                                {(detail.reason || detail.message) && (
                                    <div>
                                        <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">{t('wazuh.search.detail_wazuh_says')}</h3>
                                        {detail.reason && <p className="mt-1 break-words text-sm text-gray-300">{detail.reason}</p>}
                                        {detail.message && <p className="mt-1 break-words text-sm text-gray-300">{detail.message}</p>}
                                    </div>
                                )}
                                {detail.original && (
                                    <div>
                                        <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">{t('wazuh.search.detail_original')}</h3>
                                        <pre className="mt-1 max-h-72 min-w-0 overflow-auto break-words whitespace-pre-wrap rounded-lg border border-gray-800 bg-gray-900/60 p-3 font-mono text-xs text-gray-300">{detail.original}</pre>
                                    </div>
                                )}
                                <div>
                                    <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">{t('wazuh.search.detail_fields')}</h3>
                                    {detail.fields.length === 0 ? (
                                        <p className="mt-1 text-xs text-gray-500">{t('wazuh.search.detail_no_fields')}</p>
                                    ) : (
                                        <dl className="mt-2 space-y-1">
                                            {detail.fields.map(field => (
                                                <div key={field.key} className="flex min-w-0 flex-wrap gap-x-2 text-xs">
                                                    <dt className="break-all font-mono text-gray-500">{field.key}:</dt>
                                                    <dd className="min-w-0 break-words text-gray-300">{field.value || '—'}</dd>
                                                </div>
                                            ))}
                                        </dl>
                                    )}
                                </div>
                            </>
                        )}
                    </div>
                )}

                <Modal open={exceptionGroup !== null} onClose={() => setExceptionGroup(null)} title={t('wazuh.exception.title')} footer={
                    <Button variant="primary" loading={exceptionSaving} disabled={!exceptionPreview || exceptionLoading || exceptionPreview.coversImportant} onClick={() => void confirmException()}>
                        {t('wazuh.exception.confirm')}
                    </Button>
                }>
                    {exceptionGroup && (
                        <div className="space-y-3 text-sm text-gray-300">
                            <p>{t('wazuh.exception.intro')}</p>
                            {exceptionLoading && <p>{t('wazuh.exception.loading')}</p>}
                            {exceptionError && <p className="rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-2 text-red-200">{exceptionError}</p>}
                            {exceptionPreview && (
                                <>
                                    <p>{t('wazuh.exception.count_24h', [exceptionPreview.count24h])}</p>
                                    {exceptionPreview.coversImportant && <p className="rounded-lg border border-amber-900/60 bg-amber-950/30 px-3 py-2 text-amber-200">{t('wazuh.exception.covers_important')}</p>}
                                    <p className="text-gray-400">{t('wazuh.exception.other_rules')}</p>
                                    {exceptionPreview.otherRules.length === 0
                                        ? <p className="text-xs text-gray-500">{t('wazuh.exception.other_rules_none')}</p>
                                        : <ul className="space-y-0.5 text-xs">{exceptionPreview.otherRules.map(rule => <li key={rule.ruleId}>{t('wazuh.exception.other_rule', [rule.title, rule.count])}</li>)}</ul>}
                                    {exceptionPreview.available.process && (
                                        <Checkbox checked={exceptionNarrow.includes('process')} onChange={event => { const next = event.target.checked ? [...exceptionNarrow, 'process'] : exceptionNarrow.filter(value => value !== 'process'); setExceptionNarrow(next); void fetchExceptionPreview(exceptionGroup, next); }} label={t('wazuh.exception.only_program', [exceptionPreview.available.process])} />
                                    )}
                                    {exceptionPreview.available.user && (
                                        <Checkbox checked={exceptionNarrow.includes('user')} onChange={event => { const next = event.target.checked ? [...exceptionNarrow, 'user'] : exceptionNarrow.filter(value => value !== 'user'); setExceptionNarrow(next); void fetchExceptionPreview(exceptionGroup, next); }} label={t('wazuh.exception.only_user', [exceptionPreview.available.user])} />
                                    )}
                                    <p className="rounded-lg border border-amber-900/60 bg-amber-950/30 px-3 py-2 text-amber-200">{t('wazuh.exception.warning')}</p>
                                </>
                            )}
                        </div>
                    )}
                </Modal>

                <Modal open={ignoreGroup !== null} onClose={() => setIgnoreGroup(null)} title={t('wazuh.ignore_folder.title')} footer={
                    <Button variant="primary" loading={ignoreSaving} disabled={!ignoreChoice} onClick={() => void confirmIgnoreFolder()}>
                        {t('wazuh.ignore_folder.confirm')}
                    </Button>
                }>
                    {ignoreGroup && (
                        <div className="space-y-3 text-sm text-gray-300">
                            <p>{t('wazuh.ignore_folder.intro')}</p>
                            {ignoreError && <p className="rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-2 text-red-200">{ignoreError}</p>}
                            <div className="space-y-1.5">
                                {ignoreFolderCandidates(ignoreGroup.folder ?? '').map(candidate => (
                                    <label key={candidate} className="flex cursor-pointer items-center gap-2 text-xs">
                                        <input type="radio" name="ignore-folder" checked={ignoreChoice === candidate} onChange={() => setIgnoreChoice(candidate)} />
                                        <span className="break-all font-mono text-gray-200">{candidate}</span>
                                    </label>
                                ))}
                            </div>
                            <p className="rounded-lg border border-amber-900/60 bg-amber-950/30 px-3 py-2 text-amber-200">{t('wazuh.ignore_folder.warning')}</p>
                        </div>
                    )}
                </Modal>
            </div>
        </PageLayout>
    );
}

export default function WazuhSearchPageWrapper() {
    return (
        <Suspense fallback={<div className="p-8 text-gray-400">Loading…</div>}>
            <WazuhSearchPage />
        </Suspense>
    );
}
