'use client';

import { useCallback, useState } from 'react';
import { AlertTriangle, ChevronDown, Loader2, ShieldOff } from 'lucide-react';

import { Button, Card, Skeleton, useConfirm, useToast } from '../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import type { WazuhFindingGroup } from '@/lib/wazuh-types';
import type {
    AgentDetailResponse,
    DeviceResponse,
    OverviewAgent,
    WazuhOverview,
} from './types';
import {
    LIGHT_DOT_CLASSES,
    LIGHT_TEXT_CLASSES,
    wazuhErrorText,
    type Translate,
} from './helpers';
import { relativeTime } from '../security/helpers';
import GroupsCard from './GroupsCard';
import KnownNoise from './KnownNoise';
import TodosCard from './TodosCard';
import DeviceFile from './device/DeviceFile';

interface OverviewTabProps {
    overview: WazuhOverview | null;
    loading: boolean;
    error: string | null;
    onReload: () => Promise<void>;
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
    muteBusyKey,
}: {
    agent: OverviewAgent;
    detail: DetailState | undefined;
    indexerConfigured: boolean;
    onToggle: () => void;
    onMute: (group: WazuhFindingGroup) => void;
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
export default function OverviewTab({ overview, loading, error, onReload }: OverviewTabProps) {
    const { t } = useTranslation();
    const askConfirm = useConfirm();
    const toast = useToast();
    const [details, setDetails] = useState<Record<string, DetailState>>({});
    const [muteBusyKey, setMuteBusyKey] = useState<string | null>(null);
    const [focusKey, setFocusKey] = useState<string | null>(null);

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

                    <p className="flex items-start gap-2 break-words text-xs text-gray-500">
                        <ShieldOff size={14} className="mt-0.5 flex-shrink-0" />
                        {t('wazuh.overview.block_note')}
                    </p>
                </div>
            </Card>

            <TodosCard overview={overview} onOpenGroup={openGroup} />

            <GroupsCard
                overview={overview}
                focusKey={focusKey}
                onMute={group => void muteGroup(group)}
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
                            muteBusyKey={muteBusyKey}
                        />
                    ))}
                </ul>
            )}
        </div>
    );
}
