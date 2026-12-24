'use client';

import { useEffect, useState } from 'react';

import { Button, Skeleton } from '../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import type { WazuhSearchHit } from '@/lib/wazuh-search';
import {
    distinguishingField,
    findingContextSearchHref,
    type FindingContextResult,
} from '@/lib/wazuh-finding-context';
import type { WazuhFindingGroup } from '@/lib/wazuh-types';
import { absoluteTime } from '../security/helpers';

interface FindingContextProps {
    group: WazuhFindingGroup;
    /** Group window (last 7 days); falls back to 7 days from now. */
    sinceMs?: number;
    untilMs?: number;
}

const VERDICT_CLASSES: Record<string, string> = {
    harmless: 'text-emerald-300',
    review: 'text-amber-200',
    unclear: 'text-gray-300',
};

const VERDICT_KEYS: Record<string, string> = {
    harmless: 'wazuh.context.assessment_harmless',
    review: 'wazuh.context.assessment_review',
    unclear: 'wazuh.context.assessment_unclear',
};

function SectionTitle({ children }: { children: string }) {
    return (
        <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500">{children}</h4>
    );
}

function Unavailable() {
    const { t } = useTranslation();
    return <p className="break-words text-xs text-gray-500">{t('wazuh.context.unavailable')}</p>;
}

export default function FindingContext({ group, sinceMs, untilMs }: FindingContextProps) {
    const { t } = useTranslation();
    const [range] = useState(() => {
        const until = untilMs && untilMs > 0 ? untilMs : Date.now();
        const since = sinceMs && sinceMs > 0 && sinceMs < until ? sinceMs : until - 7 * 24 * 60 * 60 * 1000;
        return { sinceMs: since, untilMs: until };
    });
    const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
    const [data, setData] = useState<FindingContextResult | null>(null);
    const [extraHits, setExtraHits] = useState<WazuhSearchHit[]>([]);
    const [nextAfter, setNextAfter] = useState<[number, string] | null>(null);
    const [loadingMore, setLoadingMore] = useState(false);
    const [loadMoreError, setLoadMoreError] = useState(false);
    const [selected, setSelected] = useState<WazuhSearchHit | null>(null);
    const [detail, setDetail] = useState<WazuhSearchHit | null>(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [detailError, setDetailError] = useState(false);

    const requestBody = (searchAfter: [number, string] | null) => ({
        agentId: group.agentId,
        ruleId: group.ruleId,
        folder: group.folder,
        sinceMs: range.sinceMs,
        untilMs: range.untilMs,
        searchAfter,
    });

    useEffect(() => {
        let cancelled = false;
        void (async () => {
            try {
                const res = await fetch('/api/wazuh/findings/context', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(requestBody(null)),
                    cache: 'no-store',
                });
                const payload = (await res.json().catch(() => null)) as (FindingContextResult & { error?: string }) | null;
                if (cancelled) return;
                if (!res.ok || !payload || !payload.input) {
                    setStatus('error');
                    return;
                }
                setData(payload);
                setNextAfter(payload.items.nextSearchAfter);
                setStatus('ready');
            } catch {
                if (!cancelled) setStatus('error');
            }
        })();
        return () => {
            cancelled = true;
        };
        // Fetch once when the row opens; the component unmounts when it closes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const loadMore = async () => {
        if (!nextAfter) return;
        setLoadingMore(true);
        setLoadMoreError(false);
        try {
            const res = await fetch('/api/wazuh/findings/context', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(requestBody(nextAfter)),
                cache: 'no-store',
            });
            const payload = (await res.json().catch(() => null)) as FindingContextResult | null;
            if (!res.ok || !payload || !payload.items.available) {
                setLoadMoreError(true);
                return;
            }
            setExtraHits(prev => {
                const seen = new Set(prev.map(hit => `${hit.index}:${hit.id}`));
                const fresh = payload.items.hits.filter(hit => !seen.has(`${hit.index}:${hit.id}`));
                return [...prev, ...fresh];
            });
            setNextAfter(payload.items.nextSearchAfter);
        } catch {
            setLoadMoreError(true);
        } finally {
            setLoadingMore(false);
        }
    };

    const openDetail = async (hit: WazuhSearchHit) => {
        setSelected(hit);
        setDetail(null);
        setDetailError(false);
        setDetailLoading(true);
        try {
            const res = await fetch('/api/wazuh/search/detail', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ index: hit.index, id: hit.id }),
                cache: 'no-store',
            });
            const payload = (await res.json().catch(() => null)) as { hit?: WazuhSearchHit } | null;
            if (!res.ok || !payload?.hit) setDetailError(true);
            else setDetail(payload.hit);
        } catch {
            setDetailError(true);
        } finally {
            setDetailLoading(false);
        }
    };

    if (status === 'loading') {
        return (
            <div className="mt-2 space-y-2 border-t border-gray-900 pt-2">
                <Skeleton className="h-16 rounded-lg border border-gray-900" />
                <Skeleton className="h-10 rounded-lg border border-gray-900" />
            </div>
        );
    }
    if (status === 'error' || !data) {
        return (
            <div className="mt-2 border-t border-gray-900 pt-2">
                <Unavailable />
            </div>
        );
    }

    const occurrence = data.latest.occurrence;
    const rows: Array<{ label: string; value: React.ReactNode }> = [];
    if (occurrence) {
        if (occurrence.program) {
            const program = occurrence.program;
            rows.push({
                label: t('wazuh.context.program'),
                value: (
                    <span className="block min-w-0 break-words">
                        <span className="text-gray-200">{program.name || program.executable || '—'}</span>
                        {program.fromSystem && (
                            <span className="text-gray-500"> ({t('wazuh.context.program_from_system')})</span>
                        )}
                        {program.executable && program.executable !== program.name && (
                            <span className="block break-all font-mono text-xs text-gray-400">{program.executable}</span>
                        )}
                        {program.pid !== null && (
                            <span className="block text-xs text-gray-400">
                                {t('wazuh.context.process_number')}: {program.pid}
                            </span>
                        )}
                        {program.parentName && (
                            <span className="block text-xs text-gray-400">
                                {t('wazuh.context.started_by')}: {program.parentName}
                            </span>
                        )}
                        {!program.parentName && program.parentPid !== null && (
                            <span className="block text-xs text-gray-400">
                                {t('wazuh.context.started_by_number', [program.parentPid])}
                            </span>
                        )}
                        {program.commandLine && (
                            <span className="block break-words font-mono text-xs text-gray-400">{program.commandLine}</span>
                        )}
                    </span>
                ),
            });
        }
        if (occurrence.user) rows.push({ label: t('wazuh.context.user'), value: occurrence.user });
        if (occurrence.interfaceName) rows.push({ label: t('wazuh.context.interface'), value: occurrence.interfaceName });
        if (occurrence.filePath) rows.push({ label: t('wazuh.context.file'), value: <span className="break-all font-mono">{occurrence.filePath}</span> });
        if (occurrence.sourceIp) rows.push({ label: t('wazuh.context.address'), value: <span className="break-all font-mono">{occurrence.sourceIp}</span> });
        if (occurrence.destinationIp) rows.push({ label: t('wazuh.context.address'), value: <span className="break-all font-mono">{occurrence.destinationIp}</span> });
        if (occurrence.outcome) rows.push({ label: t('wazuh.context.outcome'), value: occurrence.outcome });
        if (occurrence.action) rows.push({ label: t('wazuh.context.action'), value: occurrence.action });
        if (occurrence.reason) rows.push({ label: t('wazuh.context.wazuh_says'), value: occurrence.reason });
    }

    const allHits = [...data.items.hits, ...extraHits];
    const chartMax = Math.max(1, ...data.stats.buckets.map(bucket => bucket.count));
    const searchHref = findingContextSearchHref(
        { agentId: group.agentId, ruleId: group.ruleId, folder: group.folder, sinceMs: range.sinceMs, untilMs: range.untilMs },
        { level: group.level, integration: group.integration || undefined, title: group.title || undefined }
    );

    return (
        <div className="mt-2 space-y-3 border-t border-gray-900 pt-2">
            <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                <section className="min-w-0 space-y-1.5" aria-label={t('wazuh.context.what_happened')}>
                    <SectionTitle>{t('wazuh.context.what_happened')}</SectionTitle>
                    {!data.latest.available || !occurrence ? (
                        <Unavailable />
                    ) : (
                        <>
                            <p className="break-words text-gray-400">
                                {occurrence.time > 0 ? absoluteTime(occurrence.time) : '—'}
                            </p>
                            {rows.length === 0 ? (
                                <p className="break-words text-gray-500">{t('wazuh.context.no_details')}</p>
                            ) : (
                                <dl className="space-y-1">
                                    {rows.map((row, index) => (
                                        <div key={`${row.label}:${index}`} className="flex min-w-0 flex-wrap gap-x-2 text-xs">
                                            <dt className="text-gray-500">{row.label}:</dt>
                                            <dd className="min-w-0 break-words text-gray-300">{row.value}</dd>
                                        </div>
                                    ))}
                                </dl>
                            )}
                        </>
                    )}
                </section>
                <section className="min-w-0 space-y-1.5" aria-label={t('wazuh.context.assessment')}>
                    <SectionTitle>{t('wazuh.context.assessment')}</SectionTitle>
                    {!data.assessment.available || !data.assessment.verdict || !data.assessment.reasonKey ? (
                        <Unavailable />
                    ) : (
                        <>
                            <p className={`break-words text-sm font-medium ${VERDICT_CLASSES[data.assessment.verdict] ?? 'text-gray-300'}`}>
                                {t(VERDICT_KEYS[data.assessment.verdict] ?? 'wazuh.context.assessment_unclear')}
                            </p>
                            <p className="break-words text-xs text-gray-400">{t(data.assessment.reasonKey)}</p>
                            <p className="break-words text-xs text-gray-500">{t('wazuh.context.assessment_note')}</p>
                        </>
                    )}
                </section>
            </div>

            <section className="min-w-0 space-y-1.5" aria-label={t('wazuh.context.how_often')}>
                <SectionTitle>{t('wazuh.context.how_often')}</SectionTitle>
                {!data.stats.available ? (
                    <Unavailable />
                ) : (
                    <>
                        <p className="break-words text-xs text-gray-300">{t('wazuh.groups.count', [data.stats.count])}</p>
                        {data.stats.firstSeen > 0 && (
                            <p className="break-words text-xs text-gray-400">
                                {t('wazuh.context.first_seen')}: {absoluteTime(data.stats.firstSeen)}
                            </p>
                        )}
                        {data.stats.lastSeen > 0 && (
                            <p className="break-words text-xs text-gray-400">
                                {t('wazuh.context.last_seen')}: {absoluteTime(data.stats.lastSeen)}
                            </p>
                        )}
                        {data.stats.buckets.length > 0 && (
                            <div>
                                <p className="text-xs text-gray-500">{t('wazuh.context.chart_title')}</p>
                                <div className="mt-1 flex h-16 min-w-0 items-end gap-px" role="img" aria-label={t('wazuh.context.chart_title')}>
                                    {data.stats.buckets.map(bucket => (
                                        <div
                                            key={bucket.keyMs}
                                            title={`${absoluteTime(bucket.keyMs)}: ${bucket.count}`}
                                            className="min-w-0 flex-1 bg-gray-600"
                                            style={{ height: `${Math.max(4, (bucket.count / chartMax) * 100)}%` }}
                                        />
                                    ))}
                                </div>
                            </div>
                        )}
                        <div>
                            <p className="text-xs text-gray-500">{t('wazuh.context.other_devices')}</p>
                            {!data.otherDevices.available ? (
                                <Unavailable />
                            ) : data.otherDevices.devices.length === 0 ? (
                                <p className="break-words text-xs text-gray-400">{t('wazuh.context.other_devices_none')}</p>
                            ) : (
                                <ul className="mt-0.5 space-y-0.5">
                                    {data.otherDevices.devices.map(device => (
                                        <li key={device.agentId} className="break-words text-xs text-gray-300">
                                            {device.agentName || `#${device.agentId}`} ({device.count})
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                        {!data.hiddenNoise.available ? (
                            <Unavailable />
                        ) : data.hiddenNoise.count > 0 ? (
                            <p className="break-words text-xs text-gray-500">
                                {t(
                                    data.hiddenNoise.capped
                                        ? 'wazuh.context.hidden_noise_capped'
                                        : data.hiddenNoise.count === 1
                                          ? 'wazuh.context.hidden_noise_one'
                                          : 'wazuh.context.hidden_noise',
                                    [data.hiddenNoise.count]
                                )}
                            </p>
                        ) : null}
                    </>
                )}
            </section>

            <section className="min-w-0 space-y-1.5" aria-label={t('wazuh.context.single_messages')}>
                <SectionTitle>{t('wazuh.context.single_messages')}</SectionTitle>
                {selected ? (
                    <div className="space-y-2 rounded-lg border border-gray-800 bg-gray-950 p-3">
                        <Button variant="ghost" size="sm" onClick={() => setSelected(null)}>
                            ← {t('wazuh.search.back')}
                        </Button>
                        {detailLoading && <p className="text-xs text-gray-400">{t('wazuh.context.detail_loading')}</p>}
                        {detailError && <p className="break-words text-xs text-red-300">{t('wazuh.context.detail_unavailable')}</p>}
                        {detail && (
                            <>
                                <p className="break-words text-sm font-medium text-white">{detail.title || detail.ruleId}</p>
                                {(detail.reason || detail.message) && (
                                    <div>
                                        <p className="text-xs text-gray-500">{t('wazuh.context.wazuh_says')}</p>
                                        {detail.reason && <p className="break-words text-xs text-gray-300">{detail.reason}</p>}
                                        {detail.message && <p className="break-words text-xs text-gray-300">{detail.message}</p>}
                                    </div>
                                )}
                                {detail.original && (
                                    <pre className="max-h-72 min-w-0 overflow-auto break-words whitespace-pre-wrap rounded-lg border border-gray-800 bg-gray-900/60 p-3 font-mono text-xs text-gray-300">
                                        {detail.original}
                                    </pre>
                                )}
                                <dl className="space-y-1">
                                    {detail.fields.map(field => (
                                        <div key={field.key} className="flex min-w-0 flex-wrap gap-x-2 text-xs">
                                            <dt className="break-all font-mono text-gray-500">{field.key}:</dt>
                                            <dd className="min-w-0 break-words text-gray-300">{field.value || '—'}</dd>
                                        </div>
                                    ))}
                                </dl>
                            </>
                        )}
                    </div>
                ) : !data.items.available ? (
                    <Unavailable />
                ) : allHits.length === 0 ? (
                    <p className="break-words text-xs text-gray-500">{t('wazuh.context.no_single')}</p>
                ) : (
                    <>
                        <ul className="space-y-1">
                            {allHits.map(hit => {
                                const distinguishing = distinguishingField(hit);
                                return (
                                    <li key={`${hit.index}:${hit.id}`}>
                                        <button
                                            type="button"
                                            onClick={() => void openDetail(hit)}
                                            className="block w-full min-w-0 rounded-lg border border-gray-900 px-2 py-1.5 text-left text-xs hover:border-gray-700"
                                        >
                                            <span className="break-words text-gray-300">
                                                {hit.time > 0 ? absoluteTime(hit.time) : '—'}
                                            </span>
                                            {distinguishing && (
                                                <span className="block min-w-0 break-words font-mono text-gray-400">
                                                    {distinguishing.value}
                                                </span>
                                            )}
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                        {nextAfter ? (
                            <Button variant="secondary" size="sm" loading={loadingMore} disabled={loadingMore} onClick={() => void loadMore()}>
                                {t('wazuh.context.load_more')}
                            </Button>
                        ) : (
                            <p className="text-xs text-gray-500">{t('wazuh.context.no_more')}</p>
                        )}
                        {loadMoreError && <Unavailable />}
                    </>
                )}
            </section>

            <section className="min-w-0 space-y-1.5" aria-label={t('wazuh.context.surrounding')}>
                <SectionTitle>{t('wazuh.context.surrounding')}</SectionTitle>
                {data.surrounding.anchorMs === null ? (
                    <Unavailable />
                ) : (
                    <>
                        {!data.surrounding.available ? (
                            <Unavailable />
                        ) : data.surrounding.items.length === 0 ? (
                            <p className="break-words text-xs text-gray-500">{t('wazuh.context.surrounding_none')}</p>
                        ) : (
                            <ul className="space-y-0.5">
                                {data.surrounding.items.map(item => (
                                    <li key={item.title} className="break-words text-xs text-gray-300">
                                        {item.title} ({item.count})
                                    </li>
                                ))}
                            </ul>
                        )}
                        <p className="text-xs text-gray-500">{t('wazuh.context.logins')}</p>
                        {!data.surrounding.loginsAvailable ? (
                            <Unavailable />
                        ) : data.surrounding.logins.length === 0 ? (
                            <p className="break-words text-xs text-gray-500">{t('wazuh.context.logins_none')}</p>
                        ) : (
                            <ul className="space-y-0.5">
                                {data.surrounding.logins.map((login, index) => (
                                    <li key={`${login.time}:${login.user}:${index}`} className="break-words text-xs text-gray-300">
                                        {login.time > 0 ? absoluteTime(login.time) : '—'} · {login.user} ·{' '}
                                        {t(login.outcome === 'success' ? 'wazuh.context.outcome_success' : 'wazuh.context.outcome_failure')}
                                        {' · '}
                                        <span className="break-all font-mono text-gray-400">{login.source ?? t('wazuh.context.local')}</span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </>
                )}
            </section>

            <div className="flex flex-wrap gap-2">
                <a
                    href={searchHref}
                    className="inline-flex items-center rounded-lg border border-gray-700 px-3 py-1.5 text-xs text-gray-200 hover:border-gray-500 hover:text-white"
                >
                    {t('wazuh.context.open_search')}
                </a>
                <a
                    href="/wazuh"
                    className="inline-flex items-center rounded-lg border border-gray-700 px-3 py-1.5 text-xs text-gray-200 hover:border-gray-500 hover:text-white"
                >
                    {t('wazuh.context.open_device')}
                </a>
            </div>
        </div>
    );
}
