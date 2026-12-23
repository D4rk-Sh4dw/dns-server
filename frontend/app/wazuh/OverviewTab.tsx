'use client';

import { useState } from 'react';
import { AlertTriangle, ChevronDown, Loader2, ShieldOff } from 'lucide-react';

import { Badge, Button, Card, Skeleton } from '../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import { findingExplanationKeys } from '@/lib/wazuh-explain';
import type { WazuhFinding, WazuhLevel } from '@/lib/wazuh-types';
import type { AgentDetailResponse, OverviewAgent, WazuhOverview } from './types';
import { LIGHT_DOT_CLASSES, LIGHT_TEXT_CLASSES, wazuhErrorText } from './helpers';
import { relativeTime } from '../security/helpers';

interface OverviewTabProps {
    overview: WazuhOverview | null;
    loading: boolean;
    error: string | null;
    onReload: () => Promise<void>;
}

type DetailState = AgentDetailResponse | 'loading' | { error: string };

function LevelBadge({ level }: { level: WazuhLevel }) {
    const { t } = useTranslation();
    const variant =
        level === 'critical' ? 'danger' : level === 'high' ? 'warning' : 'neutral';
    return <Badge variant={variant}>{t(`wazuh.level.${level}`)}</Badge>;
}

function FindingLine({ finding }: { finding: WazuhFinding }) {
    const { t } = useTranslation();
    const explanations = findingExplanationKeys(finding.techniques, finding.level);

    return (
        <li className="rounded-lg border border-gray-900 bg-gray-950/60 p-3">
            <div className="flex flex-wrap items-center gap-2">
                <LevelBadge level={finding.level} />
                <span className="min-w-0 break-words text-sm font-medium text-white">
                    {explanations[0] ? t(explanations[0].title) : t('wazuh.overview.unknown_rule')}
                </span>
            </div>
            {explanations.map((explanation, index) => (
                <div key={index} className="mt-1 space-y-0.5">
                    {index > 0 && (
                        <p className="text-xs text-gray-300">{t(explanation.title)}</p>
                    )}
                    <p className="text-xs text-gray-400">
                        <span className="text-gray-500">{t('wazuh.overview.what_to_do')}: </span>
                        {t(explanation.action)}
                    </p>
                </div>
            ))}

            <details className="mt-2">
                <summary className="cursor-pointer text-xs text-gray-500 hover:text-gray-300">
                    {t('wazuh.overview.technical')}
                </summary>
                <div className="mt-2 space-y-1 text-xs text-gray-400">
                    <p>
                        {t('wazuh.overview.rule')}:{' '}
                        <span className="font-mono">{finding.ruleId || '—'}</span>
                    </p>
                    {finding.category && (
                        <p>
                            {t('wazuh.overview.category')}: {finding.category}
                        </p>
                    )}
                    <p className="break-words">
                        {t('wazuh.overview.original_title')}: {finding.title || '—'}
                    </p>
                    {finding.techniques.length > 0 && (
                        <p className="break-words">
                            {t('wazuh.overview.technique')}:{' '}
                            {finding.techniques.join(', ')}
                        </p>
                    )}
                    <p>
                        {t('wazuh.overview.last_seen')}:{' '}
                        {finding.time ? absoluteTime(finding.time) : '—'}
                    </p>
                </div>
            </details>
        </li>
    );
}

function absoluteTime(ms: number): string {
    return new Date(ms).toLocaleString();
}

function AgentDetails({ detail }: { detail: DetailState }) {
    const { t } = useTranslation();

    if (detail === 'loading') {
        return (
            <p className="mt-2 flex items-center gap-2 text-xs text-gray-400">
                <Loader2 size={14} className="animate-spin" />
                {t('wazuh.overview.loading_details')}
            </p>
        );
    }
    if ('error' in detail) {
        return (
            <p className="mt-2 flex items-center gap-2 text-xs text-red-300">
                <AlertTriangle size={14} />
                {wazuhErrorText(detail.error, t)}
            </p>
        );
    }

    return (
        <div className="mt-3 space-y-4">
            {!detail.hasIndexerData && (
                <p className="rounded-lg border border-amber-900/60 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
                    {t('wazuh.sentence.no_indexer_data')}
                </p>
            )}

            <div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    {t('wazuh.overview.findings')}
                </h4>
                {detail.findings.length === 0 ? (
                    <p className="mt-1 text-xs text-gray-500">
                        {detail.findingsCode
                            ? wazuhErrorText(detail.findingsCode, t)
                            : t('wazuh.overview.no_findings')}
                    </p>
                ) : (
                    <ul className="mt-2 space-y-2">
                        {detail.findings.map(finding => (
                            <FindingLine key={finding.id} finding={finding} />
                        ))}
                    </ul>
                )}
            </div>

            <div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    {t('wazuh.overview.vulnerable_packages')}
                </h4>
                {detail.vulnerabilities.length === 0 ? (
                    <p className="mt-1 text-xs text-gray-500">
                        {detail.vulnerabilitiesCode
                            ? wazuhErrorText(detail.vulnerabilitiesCode, t)
                            : t('wazuh.overview.no_vulnerabilities')}
                    </p>
                ) : (
                    <ul className="mt-2 space-y-2">
                        {detail.vulnerabilities.map(pkg => (
                            <li
                                key={`${pkg.packageName}:${pkg.packageVersion}`}
                                className="rounded-lg border border-gray-900 bg-gray-950/60 p-3"
                            >
                                <div className="flex flex-wrap items-center gap-2">
                                    <LevelBadge level={pkg.worst} />
                                    <span className="break-words text-sm text-white">
                                        {pkg.packageName}
                                    </span>
                                    {pkg.packageVersion && (
                                        <span className="font-mono text-xs text-gray-400">
                                            {pkg.packageVersion}
                                        </span>
                                    )}
                                    <span className="text-xs text-gray-500">
                                        {t('wazuh.overview.count')}: {pkg.count}
                                    </span>
                                </div>
                                {pkg.cveIds.length > 0 && (
                                    <p className="mt-1 break-words font-mono text-xs text-gray-400">
                                        {pkg.cveIds.join(', ')}
                                    </p>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            <div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    {t('wazuh.overview.failed_checks')}
                </h4>
                {detail.failedChecks.length === 0 ? (
                    <p className="mt-1 text-xs text-gray-500">
                        {detail.scaCode
                            ? wazuhErrorText(detail.scaCode, t)
                            : t('wazuh.overview.no_checks')}
                    </p>
                ) : (
                    <ul className="mt-2 space-y-1">
                        {detail.failedChecks.map((check, index) => (
                            <li key={`${check.checkId}:${index}`} className="text-xs text-gray-400">
                                <span className="font-mono text-gray-500">
                                    {check.checkId || '—'}
                                </span>{' '}
                                {check.title}
                                {check.remediation && (
                                    <span className="block text-gray-500">
                                        {t('wazuh.overview.what_to_do')}: {check.remediation}
                                    </span>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}

function AgentRow({
    agent,
    detail,
    onToggle,
}: {
    agent: OverviewAgent;
    detail: DetailState | undefined;
    onToggle: () => void;
}) {
    const { t } = useTranslation();
    const open = detail !== undefined;

    return (
        <li className="rounded-xl border border-gray-900 bg-gray-950 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                    <span
                        className={`mt-1.5 h-3 w-3 flex-shrink-0 rounded-full ${LIGHT_DOT_CLASSES[agent.light]}`}
                        aria-hidden
                    />
                    <div className="min-w-0">
                        <p className="break-words text-sm font-medium text-white">
                            {agent.name || `#${agent.id}`}
                        </p>
                        <p className="break-all text-xs text-gray-400">
                            {agent.ip || '—'}
                            {agent.osName ? ` · ${agent.osName}` : ''}
                        </p>
                        <p className={`mt-1 break-words text-xs ${LIGHT_TEXT_CLASSES[agent.light]}`}>
                            {t(agent.sentenceKey, [agent.sentenceCount])}
                        </p>
                        <p className="mt-1 text-xs text-gray-500">
                            {t('wazuh.overview.agent')}: {t(`wazuh.status.${agent.status}`)}
                            {' · '}
                            {t('wazuh.overview.last_seen')}:{' '}
                            {agent.lastSeen ? relativeTime(agent.lastSeen, t) : t('wazuh.overview.never')}
                        </p>
                    </div>
                </div>
                <Button
                    variant="secondary"
                    size="sm"
                    icon={<ChevronDown size={14} className={open ? 'rotate-180' : ''} />}
                    onClick={onToggle}
                >
                    {open ? t('wazuh.overview.hide_details') : t('wazuh.overview.details')}
                </Button>
            </div>

            {detail !== undefined && <AgentDetails detail={detail} />}
        </li>
    );
}

/** Plain summary, one line per device, technical details collapsed. */
export default function OverviewTab({ overview, loading, error, onReload }: OverviewTabProps) {
    const { t } = useTranslation();
    const [details, setDetails] = useState<Record<string, DetailState>>({});

    if (loading && !overview) {
        return (
            <div className="space-y-3">
                <Skeleton className="h-24 rounded-xl border border-gray-900" />
                <Skeleton className="h-40 rounded-xl border border-gray-900" />
            </div>
        );
    }

    if (!overview) {
        return (
            <Card>
                <p className="text-sm text-gray-400">{error ?? t('wazuh.load_failed')}</p>
                <Button variant="secondary" className="mt-3" onClick={() => void onReload()}>
                    {t('wazuh.refresh')}
                </Button>
            </Card>
        );
    }

    const allGreen =
        overview.agents.length > 0 && overview.agents.every(agent => agent.light === 'green');

    const toggle = async (agent: OverviewAgent) => {
        if (details[agent.id] !== undefined) {
            setDetails(prev => {
                const next = { ...prev };
                delete next[agent.id];
                return next;
            });
            return;
        }

        setDetails(prev => ({ ...prev, [agent.id]: 'loading' }));
        try {
            const res = await fetch(
                `/api/wazuh/agent?id=${encodeURIComponent(agent.id)}`,
                { cache: 'no-store' }
            );
            const data = (await res.json().catch(() => null)) as
                | (AgentDetailResponse & { error?: string })
                | null;
            if (!res.ok || !data) {
                setDetails(prev => ({
                    ...prev,
                    [agent.id]: { error: String(data?.error ?? 'invalid_response') },
                }));
                return;
            }
            setDetails(prev => ({ ...prev, [agent.id]: data }));
        } catch {
            setDetails(prev => ({
                ...prev,
                [agent.id]: { error: 'invalid_response' },
            }));
        }
    };

    return (
        <div className="space-y-4">
            <Card>
                <div className="space-y-3">
                    <p className="text-base font-medium text-white">
                        {overview.agents.length === 0
                            ? t('wazuh.overview.no_devices')
                            : allGreen
                              ? t('wazuh.overview.all_good')
                              : t('wazuh.overview.summary', [
                                    overview.counts.red,
                                    overview.counts.yellow,
                                    overview.counts.grey,
                                ])}
                    </p>
                    <p className="text-sm text-gray-400">
                        {t('wazuh.overview.counts', [
                            overview.counts.agents,
                            overview.agents.filter(agent => agent.status === 'active').length,
                        ])}
                    </p>

                    <div className="flex flex-wrap gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-gray-800 px-2 py-1">
                            <span className="text-gray-500">{t('wazuh.overview.manager')}</span>
                            {overview.manager.ok ? (
                                <span className="text-emerald-300">
                                    {t('wazuh.overview.ok')}
                                    {overview.manager.apiVersion
                                        ? ` ${overview.manager.apiVersion}`
                                        : ''}
                                </span>
                            ) : (
                                <span className="text-red-300">
                                    {wazuhErrorText(
                                        overview.manager.code ?? 'invalid_response',
                                        t
                                    )}
                                </span>
                            )}
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-gray-800 px-2 py-1">
                            <span className="text-gray-500">{t('wazuh.overview.indexer')}</span>
                            {!overview.indexer.configured ? (
                                <span className="text-gray-400">
                                    {t('wazuh.overview.indexer_off')}
                                </span>
                            ) : overview.indexer.ok ? (
                                <span className="text-emerald-300">
                                    {t('wazuh.overview.ok')}
                                </span>
                            ) : (
                                <span className="text-red-300">
                                    {wazuhErrorText(
                                        overview.indexer.code ?? 'invalid_response',
                                        t
                                    )}
                                </span>
                            )}
                        </span>
                    </div>

                    <p className="flex items-start gap-2 text-xs text-gray-500">
                        <ShieldOff size={14} className="mt-0.5 flex-shrink-0" />
                        {t('wazuh.overview.block_note')}
                    </p>
                </div>
            </Card>

            {overview.agents.length === 0 ? (
                <Card>
                    <p className="text-sm text-gray-400">{t('wazuh.overview.no_devices')}</p>
                </Card>
            ) : (
                <ul className="space-y-3">
                    {overview.agents.map(agent => (
                        <AgentRow
                            key={agent.id}
                            agent={agent}
                            detail={details[agent.id]}
                            onToggle={() => void toggle(agent)}
                        />
                    ))}
                </ul>
            )}
        </div>
    );
}
