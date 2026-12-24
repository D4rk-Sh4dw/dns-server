'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ChevronDown, Loader2, ShieldOff } from 'lucide-react';

import { Button, Card, Checkbox, Modal, Skeleton, useConfirm, useToast } from '../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import type { WazuhFindingGroup } from '@/lib/wazuh-types';
import type {
    AgentDetailResponse,
    DeviceResponse,
    OverviewAgent,
    WazuhExceptionPreview,
    WazuhOverview,
} from './types';
import {
    LIGHT_DOT_CLASSES,
    LIGHT_TEXT_CLASSES,
    ignoreFolderCandidates,
    wazuhErrorText,
    type Translate,
} from './helpers';
import { relativeTime } from '../security/helpers';
import GroupsCard from './GroupsCard';
import { HealthRows } from './HealthCard';
import KnownNoise from './KnownNoise';
import TodosCard from './TodosCard';
import DeviceFile from './device/DeviceFile';
import type { HealthResponse } from './types';

interface OverviewTabProps {
    overview: WazuhOverview | null;
    loading: boolean;
    error: string | null;
    onReload: () => Promise<void>;
    onOpenTab?: (tab: 'vulnerabilities' | 'storage') => void;
}

interface LoadedDetail {
    detail: AgentDetailResponse;
    device: DeviceResponse | null;
    deviceError: string | null;
}

type DetailState = LoadedDetail | 'loading' | { error: string };

function AgentRow({
    agent,
    detail,
    indexerConfigured,
    onToggle,
    onMute,
    onException,
    onIgnoreFolder,
    muteBusyKey,
}: {
    agent: OverviewAgent;
    detail: DetailState | undefined;
    indexerConfigured: boolean;
    onToggle: () => void;
    onMute: (group: WazuhFindingGroup) => void;
    onException?: (group: WazuhFindingGroup) => void;
    onIgnoreFolder?: (group: WazuhFindingGroup) => void;
    muteBusyKey: string | null;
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
                        <p className="mt-1 break-words text-xs text-gray-500">
                            {t('wazuh.overview.agent')}: {t(`wazuh.status.${agent.status}`)}
                            {' · '}
                            {t('wazuh.overview.last_seen')}:{' '}
                            {agent.lastSeen
                                ? relativeTime(agent.lastSeen, t)
                                : t('wazuh.overview.never')}
                        </p>
                    </div>
                </div>
                <Button
                    variant="secondary"
                    size="sm"
                    aria-expanded={open}
                    icon={<ChevronDown size={14} className={open ? 'rotate-180' : ''} />}
                    onClick={onToggle}
                >
                    {open ? t('wazuh.overview.hide_details') : t('wazuh.overview.details')}
                </Button>
            </div>

            {detail === 'loading' && (
                <p className="mt-2 flex items-center gap-2 text-xs text-gray-400">
                    <Loader2 size={14} className="animate-spin" />
                    {t('wazuh.overview.loading_details')}
                </p>
            )}
            {detail !== undefined && detail !== 'loading' && 'error' in detail && (
                <p className="mt-2 flex items-center gap-2 text-xs text-red-300">
                    <AlertTriangle size={14} />
                    {wazuhErrorText(detail.error, t)}
                </p>
            )}
            {detail !== undefined && detail !== 'loading' && !('error' in detail) && (
                <DeviceFile
                    detail={detail.detail}
                    device={detail.device}
                    deviceError={detail.deviceError}
                    indexerConfigured={indexerConfigured}
                    onMute={onMute}
                    onException={onException}
                    onIgnoreFolder={onIgnoreFolder}
                    muteBusyKey={muteBusyKey}
                />
            )}
        </li>
    );
}

function PartBadge({
    label,
    part,
    t,
}: {
    label: string;
    part: { ok: boolean; code?: string; configured?: boolean; apiVersion?: string };
    t: Translate;
}) {
    const unconfigured = part.configured === false;
    return (
        <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full border border-gray-800 px-2 py-1">
            <span className="text-gray-500">{label}</span>
            {unconfigured ? (
                <span className="break-words text-gray-400">
                    {t('wazuh.overview.indexer_off')}
                </span>
            ) : part.ok ? (
                <span className="break-words text-emerald-300">
                    {t('wazuh.overview.ok')}
                    {part.apiVersion ? ` ${part.apiVersion}` : ''}
                </span>
            ) : (
                <span className="break-words text-red-300">
                    {wazuhErrorText(part.code ?? 'invalid_response', t)}
                </span>
            )}
        </span>
    );
}

/** Overview: summary, to-dos, groups, known noise and the device list. */
export default function OverviewTab({ overview, loading, error, onReload, onOpenTab }: OverviewTabProps) {
    const { t } = useTranslation();
    const askConfirm = useConfirm();
    const toast = useToast();
    const [health, setHealth] = useState<HealthResponse | null>(null);
    const [healthOpen, setHealthOpen] = useState(false);
    const [details, setDetails] = useState<Record<string, DetailState>>({});
    const [muteBusyKey, setMuteBusyKey] = useState<string | null>(null);
    const [focusKey, setFocusKey] = useState<string | null>(null);
    const [exceptionGroup, setExceptionGroup] = useState<WazuhFindingGroup | null>(null);
    const [exceptionPreview, setExceptionPreview] = useState<WazuhExceptionPreview | null>(null);
    const [exceptionNarrow, setExceptionNarrow] = useState<string[]>([]);
    const [exceptionLoading, setExceptionLoading] = useState(false);
    const [exceptionSaving, setExceptionSaving] = useState(false);
    const [exceptionError, setExceptionError] = useState<string | null>(null);
    const [ignoreGroup, setIgnoreGroup] = useState<WazuhFindingGroup | null>(null);
    const [ignoreChoice, setIgnoreChoice] = useState('');
    const [ignoreSaving, setIgnoreSaving] = useState(false);
    const [ignoreError, setIgnoreError] = useState<string | null>(null);

    // One health fetch for the one-liner in the status card.
    useEffect(() => {
        let cancelled = false;
        void (async () => {
            try {
                const res = await fetch('/api/wazuh/health', { cache: 'no-store' });
                const data = (await res.json().catch(() => null)) as HealthResponse | null;
                if (!cancelled && res.ok && data) setHealth(data);
            } catch {
                // The one-liner simply stays hidden.
            }
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    const openGroup = useCallback((groupKey: string) => {
        setFocusKey(groupKey);
        window.setTimeout(() => {
            setFocusKey(current => (current === groupKey ? null : current));
        }, 1500);
    }, []);

    const muteGroup = useCallback(
        async (group: WazuhFindingGroup) => {
            const device = group.agentName || `#${group.agentId}`;
            const scope =
                group.folder === null
                    ? t('wazuh.mute.scope_rule')
                    : group.coversSubfolders
                      ? t('wazuh.mute.scope_below', [group.folder])
                      : t('wazuh.mute.scope_folder', [group.folder]);

            const confirmed = await askConfirm({
                title: t('wazuh.mute.title'),
                confirmLabel: t('wazuh.mute.confirm'),
                message: (
                    <div className="space-y-2">
                        <p className="break-words">
                            {t('wazuh.mute.intro', [device, group.title || group.ruleId])}
                        </p>
                        <p className="break-all font-mono text-xs text-gray-400">{scope}</p>
                        <p>{t('wazuh.mute.critical_note')}</p>
                        <p>{t('wazuh.mute.undo_note')}</p>
                    </div>
                ),
            });
            if (!confirmed) return;

            setMuteBusyKey(group.key);
            try {
                const res = await fetch('/api/wazuh/mutes', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        agentId: group.agentId,
                        ruleId: group.ruleId,
                        folder: group.folder,
                    }),
                });
                if (!res.ok) {
                    toast.error(t('wazuh.mute.failed'));
                    return;
                }
                toast.success(t('wazuh.mute.saved'));
                setFocusKey(null);
                setDetails({});
                await onReload();
            } catch {
                toast.error(t('wazuh.mute.failed'));
            } finally {
                setMuteBusyKey(null);
            }
        },
        [askConfirm, t, toast, onReload]
    );

    const fetchExceptionPreview = useCallback(
        async (group: WazuhFindingGroup, narrow: string[]) => {
            setExceptionLoading(true);
            setExceptionError(null);
            setExceptionPreview(null);
            try {
                const params = new URLSearchParams({
                    preview: '1',
                    agentId: group.agentId,
                    ruleId: group.ruleId,
                    ...(group.folder ? { folder: group.folder } : {}),
                    ...(narrow.length > 0 ? { narrow: narrow.join(',') } : {}),
                });
                const res = await fetch(`/api/wazuh/exceptions?${params.toString()}`, {
                    cache: 'no-store',
                });
                const data = (await res.json().catch(() => null)) as
                    | { preview?: WazuhExceptionPreview; error?: string }
                    | null;
                if (!res.ok || !data?.preview) {
                    setExceptionError(wazuhErrorText(String(data?.error ?? 'invalid_response'), t));
                    return;
                }
                setExceptionPreview(data.preview);
            } catch {
                setExceptionError(t('wazuh.load_failed'));
            } finally {
                setExceptionLoading(false);
            }
        },
        [t]
    );

    const openException = useCallback(
        (group: WazuhFindingGroup) => {
            setExceptionGroup(group);
            setExceptionNarrow([]);
            void fetchExceptionPreview(group, []);
        },
        [fetchExceptionPreview]
    );

    const confirmException = useCallback(async () => {
        if (!exceptionGroup) return;
        setExceptionSaving(true);
        setExceptionError(null);
        try {
            const res = await fetch('/api/wazuh/exceptions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    agentId: exceptionGroup.agentId,
                    ruleId: exceptionGroup.ruleId,
                    folder: exceptionGroup.folder,
                    narrow: exceptionNarrow,
                }),
            });
            const data = (await res.json().catch(() => null)) as { error?: string } | null;
            if (!res.ok) {
                setExceptionError(wazuhErrorText(String(data?.error ?? 'invalid_response'), t));
                return;
            }
            toast.success(t('wazuh.exception.saved'));
            setExceptionGroup(null);
            setExceptionPreview(null);
            await onReload();
        } catch {
            setExceptionError(t('wazuh.exception.failed'));
        } finally {
            setExceptionSaving(false);
        }
    }, [exceptionGroup, exceptionNarrow, onReload, t, toast]);

    const openIgnoreFolder = useCallback((group: WazuhFindingGroup) => {
        const candidates = ignoreFolderCandidates(group.folder ?? '');
        if (candidates.length === 0) return;
        setIgnoreGroup(group);
        setIgnoreChoice(candidates[0]);
        setIgnoreError(null);
    }, []);

    const confirmIgnoreFolder = useCallback(async () => {
        if (!ignoreGroup || !ignoreChoice) return;
        setIgnoreSaving(true);
        setIgnoreError(null);
        try {
            const current = await fetch('/api/wazuh/features', { cache: 'no-store' });
            const currentData = (await current.json().catch(() => null)) as
                | { settings?: { ignorePaths?: string[] } & Record<string, unknown>; error?: string }
                | null;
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
            const data = (await res.json().catch(() => null)) as { error?: string } | null;
            if (!res.ok) {
                setIgnoreError(wazuhErrorText(String(data?.error ?? 'invalid_response'), t));
                return;
            }
            toast.success(t('wazuh.ignore_folder.saved'));
            setIgnoreGroup(null);
            await onReload();
        } catch {
            setIgnoreError(t('wazuh.ignore_folder.failed'));
        } finally {
            setIgnoreSaving(false);
        }
    }, [ignoreChoice, ignoreGroup, onReload, t, toast]);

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
                <p className="break-words text-sm text-gray-400">
                    {error ?? t('wazuh.load_failed')}
                </p>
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
            // Detail and Geräteakte load once, together, when the row opens.
            const [agentRes, deviceRes] = await Promise.all([
                fetch(`/api/wazuh/agent?id=${encodeURIComponent(agent.id)}`, {
                    cache: 'no-store',
                }),
                fetch(`/api/wazuh/device?id=${encodeURIComponent(agent.id)}`, {
                    cache: 'no-store',
                }),
            ]);
            const data = (await agentRes.json().catch(() => null)) as
                | (AgentDetailResponse & { error?: string })
                | null;
            if (!agentRes.ok || !data) {
                setDetails(prev => ({
                    ...prev,
                    [agent.id]: { error: String(data?.error ?? 'invalid_response') },
                }));
                return;
            }
            const deviceData = (await deviceRes.json().catch(() => null)) as
                | (DeviceResponse & { error?: string })
                | null;
            setDetails(prev => ({
                ...prev,
                [agent.id]: {
                    detail: data,
                    device: deviceRes.ok && deviceData ? deviceData : null,
                    deviceError: deviceRes.ok ? null : String(deviceData?.error ?? 'invalid_response'),
                },
            }));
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
                    <p className="break-words text-base font-medium text-white">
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
                    <p className="break-words text-sm text-gray-400">
                        {t('wazuh.overview.counts', [
                            overview.counts.agents,
                            overview.agents.filter(agent => agent.status === 'active').length,
                        ])}
                    </p>

                    <div className="flex flex-wrap gap-2 text-xs">
                        <PartBadge
                            label={t('wazuh.overview.manager')}
                            part={overview.manager}
                            t={t}
                        />
                        <PartBadge
                            label={t('wazuh.overview.indexer')}
                            part={overview.indexer}
                            t={t}
                        />
                    </div>

                    {health && (
                        <div>
                            <p className="break-words text-sm text-gray-300">
                                {health.problems.length === 0
                                    ? t('wazuh.overview.self_ok')
                                    : t('wazuh.overview.self_problems', [
                                          health.problems
                                              .map(problem => t(`wazuh.health.${problem}`))
                                              .join(', '),
                                      ])}
                            </p>
                            <Button
                                variant="ghost"
                                size="sm"
                                aria-expanded={healthOpen}
                                onClick={() => setHealthOpen(value => !value)}
                            >
                                {t('wazuh.overview.self_details')}
                            </Button>
                            {healthOpen && <HealthRows health={health} />}
                        </div>
                    )}

                    <p className="flex items-start gap-2 break-words text-xs text-gray-500">
                        <ShieldOff size={14} className="mt-0.5 flex-shrink-0" />
                        {t('wazuh.overview.block_note')}
                    </p>
                </div>
            </Card>

            {overview.opsWarnings && overview.opsWarnings.length > 0 && (
                <Card>
                    <ul className="space-y-1">
                        {overview.opsWarnings.slice(0, 20).map((line, index) => (
                            <li key={`${line.kind}:${line.agentId}:${line.mount ?? index}`} className="flex items-start gap-2 break-words text-xs text-amber-200">
                                <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" />
                                {line.kind === 'disk'
                                    ? t('wazuh.ops.overview_disk_line', [line.agentName, line.mount ?? '', line.usedPercent ?? 0])
                                    : line.kind === 'container'
                                      ? t('wazuh.ops.overview_container_line', [line.agentName, line.perHour ?? 0])
                                      : t('wazuh.ops.overview_silent_line', [
                                            line.agentName,
                                            (line.features ?? []).map(feature => t(`wazuh.ops.feature.${feature}`)).join(', '),
                                        ])}
                            </li>
                        ))}
                    </ul>
                </Card>
            )}

            <TodosCard overview={overview} onOpenGroup={openGroup} onOpenTab={onOpenTab} />

            <GroupsCard
                overview={overview}
                focusKey={focusKey}
                onMute={group => void muteGroup(group)}
                onException={openException}
                onIgnoreFolder={openIgnoreFolder}
                muteBusyKey={muteBusyKey}
            />

            <KnownNoise overview={overview} onReload={onReload} />

            {overview.agents.length === 0 ? (
                <Card>
                    <p className="break-words text-sm text-gray-400">
                        {t('wazuh.overview.no_devices')}
                    </p>
                </Card>
            ) : (
                <ul className="space-y-3">
                    {overview.agents.map(agent => (
                        <AgentRow
                            key={agent.id}
                            agent={agent}
                            detail={details[agent.id]}
                            indexerConfigured={overview.indexer.configured === true}
                            onToggle={() => void toggle(agent)}
                            onMute={group => void muteGroup(group)}
                            onException={openException}
                            onIgnoreFolder={openIgnoreFolder}
                            muteBusyKey={muteBusyKey}
                        />
                    ))}
                </ul>
            )}

            <Modal
                open={exceptionGroup !== null}
                onClose={() => setExceptionGroup(null)}
                title={t('wazuh.exception.title')}
                footer={
                    <Button
                        variant="primary"
                        loading={exceptionSaving}
                        disabled={!exceptionPreview || exceptionLoading || exceptionPreview.coversImportant}
                        onClick={() => void confirmException()}
                    >
                        {t('wazuh.exception.confirm')}
                    </Button>
                }
            >
                {exceptionGroup && (
                    <div className="space-y-3 text-sm text-gray-300">
                        <p>{t('wazuh.exception.intro')}</p>
                        {exceptionLoading && <p>{t('wazuh.exception.loading')}</p>}
                        {exceptionError && (
                            <p className="rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-2 text-red-200">
                                {exceptionError}
                            </p>
                        )}
                        {exceptionPreview && (
                            <>
                                <p>{t('wazuh.exception.count_24h', [exceptionPreview.count24h])}</p>
                                {exceptionPreview.coversImportant && (
                                    <p className="rounded-lg border border-amber-900/60 bg-amber-950/30 px-3 py-2 text-amber-200">
                                        {t('wazuh.exception.covers_important')}
                                    </p>
                                )}
                                <div>
                                    <p className="text-gray-400">{t('wazuh.exception.other_rules')}</p>
                                    {exceptionPreview.otherRules.length === 0 ? (
                                        <p className="text-xs text-gray-500">
                                            {t('wazuh.exception.other_rules_none')}
                                        </p>
                                    ) : (
                                        <ul className="mt-1 space-y-0.5 text-xs">
                                            {exceptionPreview.otherRules.map(rule => (
                                                <li key={rule.ruleId} className="break-words">
                                                    {t('wazuh.exception.other_rule', [
                                                        rule.title,
                                                        rule.count,
                                                    ])}
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                                {exceptionPreview.available.process && (
                                    <Checkbox
                                        checked={exceptionNarrow.includes('process')}
                                        onChange={event => {
                                            const next = event.target.checked
                                                ? [...exceptionNarrow, 'process']
                                                : exceptionNarrow.filter(value => value !== 'process');
                                            setExceptionNarrow(next);
                                            void fetchExceptionPreview(exceptionGroup, next);
                                        }}
                                        label={t('wazuh.exception.only_program', [
                                            exceptionPreview.available.process,
                                        ])}
                                    />
                                )}
                                {exceptionPreview.available.user && (
                                    <Checkbox
                                        checked={exceptionNarrow.includes('user')}
                                        onChange={event => {
                                            const next = event.target.checked
                                                ? [...exceptionNarrow, 'user']
                                                : exceptionNarrow.filter(value => value !== 'user');
                                            setExceptionNarrow(next);
                                            void fetchExceptionPreview(exceptionGroup, next);
                                        }}
                                        label={t('wazuh.exception.only_user', [
                                            exceptionPreview.available.user,
                                        ])}
                                    />
                                )}
                                <p className="rounded-lg border border-amber-900/60 bg-amber-950/30 px-3 py-2 text-amber-200">
                                    {t('wazuh.exception.warning')}
                                </p>
                            </>
                        )}
                    </div>
                )}
            </Modal>

            <Modal
                open={ignoreGroup !== null}
                onClose={() => setIgnoreGroup(null)}
                title={t('wazuh.ignore_folder.title')}
                footer={
                    <Button
                        variant="primary"
                        loading={ignoreSaving}
                        disabled={!ignoreChoice}
                        onClick={() => void confirmIgnoreFolder()}
                    >
                        {t('wazuh.ignore_folder.confirm')}
                    </Button>
                }
            >
                {ignoreGroup && (
                    <div className="space-y-3 text-sm text-gray-300">
                        <p>{t('wazuh.ignore_folder.intro')}</p>
                        {ignoreError && (
                            <p className="rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-2 text-red-200">
                                {ignoreError}
                            </p>
                        )}
                        <div className="space-y-1.5">
                            {ignoreFolderCandidates(ignoreGroup.folder ?? '').map(candidate => (
                                <label
                                    key={candidate}
                                    className="flex cursor-pointer items-center gap-2 text-xs"
                                >
                                    <input
                                        type="radio"
                                        name="ignore-folder"
                                        checked={ignoreChoice === candidate}
                                        onChange={() => setIgnoreChoice(candidate)}
                                    />
                                    <span className="break-all font-mono text-gray-200">{candidate}</span>
                                </label>
                            ))}
                        </div>
                        <p className="rounded-lg border border-amber-900/60 bg-amber-950/30 px-3 py-2 text-amber-200">
                            {t('wazuh.ignore_folder.warning')}
                        </p>
                    </div>
                )}
            </Modal>
        </div>
    );
}
