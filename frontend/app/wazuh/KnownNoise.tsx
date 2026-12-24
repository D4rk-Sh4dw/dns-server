'use client';

import { useEffect, useState } from 'react';
import { ChevronDown, Eye, Play } from 'lucide-react';

import { Button, useToast } from '../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import { noiseKindKey } from '@/lib/wazuh-explain';
import type { WazuhMute, WazuhNoiseCount } from '@/lib/wazuh-types';
import type { WazuhExceptionEntryView, WazuhOverview } from './types';

interface KnownNoiseProps {
    overview: WazuhOverview;
    onReload: () => Promise<void>;
}

function deviceName(overview: WazuhOverview, agentId: string): string {
    return overview.agents.find(agent => agent.id === agentId)?.name || `#${agentId}`;
}

function isFileNoise(kind: WazuhNoiseCount['kind']): boolean {
    return kind === 'docker_files' || kind === 'database_files';
}

/** Known side effects (collapsed) and the mutes the user created. */
export default function KnownNoise({ overview, onReload }: KnownNoiseProps) {
    const { t } = useTranslation();
    const toast = useToast();
    const [busyMute, setBusyMute] = useState<string | null>(null);
    const [exceptions, setExceptions] = useState<WazuhExceptionEntryView[]>([]);
    const [busyException, setBusyException] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        void (async () => {
            try {
                const res = await fetch('/api/wazuh/exceptions', { cache: 'no-store' });
                const data = (await res.json().catch(() => null)) as
                    | { exceptions?: WazuhExceptionEntryView[] }
                    | null;
                if (!cancelled && res.ok && Array.isArray(data?.exceptions)) {
                    setExceptions(data.exceptions);
                }
            } catch {
                // The list is a convenience; the overview stays usable.
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [overview.generatedAt]);

    const recordAgain = async (entry: WazuhExceptionEntryView) => {
        setBusyException(entry.id);
        try {
            const res = await fetch(`/api/wazuh/exceptions?id=${encodeURIComponent(entry.id)}`, {
                method: 'DELETE',
            });
            if (!res.ok) {
                toast.error(t('wazuh.exceptions.failed'));
                return;
            }
            toast.success(t('wazuh.exceptions.removed'));
            setExceptions(prev => prev.filter(candidate => candidate.id !== entry.id));
            await onReload();
        } catch {
            toast.error(t('wazuh.exceptions.failed'));
        } finally {
            setBusyException(null);
        }
    };

    const total = overview.noise.reduce((sum, entry) => sum + entry.count, 0);
    const byAgent = new Map<string, WazuhNoiseCount[]>();
    for (const entry of overview.noise) {
        const list = byAgent.get(entry.agentId);
        if (list) list.push(entry);
        else byAgent.set(entry.agentId, [entry]);
    }

    const unmute = async (mute: WazuhMute) => {
        setBusyMute(mute.id);
        try {
            const res = await fetch(`/api/wazuh/mutes?id=${encodeURIComponent(mute.id)}`, {
                method: 'DELETE',
            });
            if (!res.ok) {
                toast.error(t('wazuh.mutes.failed'));
                return;
            }
            toast.success(t('wazuh.mutes.removed'));
            await onReload();
        } catch {
            toast.error(t('wazuh.mutes.failed'));
        } finally {
            setBusyMute(null);
        }
    };

    return (
        <div className="space-y-3">
            {total > 0 && (
                <details className="group rounded-xl border border-gray-900 bg-gray-950">
                    <summary className="flex cursor-pointer select-none items-center gap-2 px-4 py-3 text-sm font-medium text-gray-300 hover:text-white">
                        <ChevronDown
                            size={14}
                            className="flex-shrink-0 transition-transform group-open:rotate-180"
                        />
                        <span className="min-w-0 break-words">
                            {t('wazuh.noise.title', [total])}
                        </span>
                    </summary>
                    <div className="space-y-4 border-t border-gray-900 px-4 py-3">
                        <p className="break-words text-xs text-gray-500">
                            {t('wazuh.noise.intro')}
                        </p>
                        {[...byAgent.entries()].map(([agentId, entries]) => (
                            <div key={agentId} className="min-w-0 space-y-1.5">
                                <p className="break-words text-sm text-gray-200">
                                    {deviceName(overview, agentId)}
                                </p>
                                <ul className="space-y-1.5">
                                    {entries.map(entry => (
                                        <li
                                            key={`${agentId}:${entry.kind}`}
                                            className="break-words text-xs text-gray-400"
                                        >
                                            <span className="text-gray-300">
                                                {t(noiseKindKey(entry.kind))}
                                            </span>{' '}
                                            <span className="text-gray-500">
                                                ({t('wazuh.noise.count', [entry.count])})
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                                {entries.some(entry => isFileNoise(entry.kind)) && (
                                    <p className="break-words text-xs text-gray-500">
                                        {t('wazuh.noise.file_tip')}
                                    </p>
                                )}
                            </div>
                        ))}
                    </div>
                </details>
            )}

            {overview.mutes.length > 0 && (
                <details className="group rounded-xl border border-gray-900 bg-gray-950">
                    <summary className="flex cursor-pointer select-none items-center gap-2 px-4 py-3 text-sm font-medium text-gray-300 hover:text-white">
                        <ChevronDown
                            size={14}
                            className="flex-shrink-0 transition-transform group-open:rotate-180"
                        />
                        <span className="min-w-0 break-words">
                            {t('wazuh.mutes.title', [overview.mutes.length])}
                        </span>
                    </summary>
                    <ul className="space-y-3 border-t border-gray-900 px-4 py-3">
                        {overview.mutes.map(mute => (
                            <li
                                key={mute.id}
                                className="flex flex-wrap items-start justify-between gap-2"
                            >
                                <div className="min-w-0 flex-1 space-y-0.5">
                                    <p className="break-words text-sm text-gray-200">
                                        <span className="text-gray-300">
                                            {deviceName(overview, mute.agentId)}
                                        </span>
                                        {' · '}
                                        {mute.title || mute.ruleId}
                                    </p>
                                    <p className="break-all font-mono text-xs text-gray-500">
                                        {mute.folder ?? t('wazuh.mutes.whole_rule')}
                                    </p>
                                    <p className="text-xs text-gray-500">
                                        {t('wazuh.mutes.since', [
                                            new Date(mute.createdAt).toLocaleDateString(),
                                        ])}
                                    </p>
                                </div>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    icon={<Eye size={14} />}
                                    loading={busyMute === mute.id}
                                    disabled={busyMute !== null}
                                    onClick={() => void unmute(mute)}
                                >
                                    {t('wazuh.mutes.show_again')}
                                </Button>
                            </li>
                        ))}
                    </ul>
                </details>
            )}

            {exceptions.length > 0 && (
                <details className="group rounded-xl border border-gray-900 bg-gray-950">
                    <summary className="flex cursor-pointer select-none items-center gap-2 px-4 py-3 text-sm font-medium text-gray-300 hover:text-white">
                        <ChevronDown
                            size={14}
                            className="flex-shrink-0 transition-transform group-open:rotate-180"
                        />
                        <span className="min-w-0 break-words">
                            {t('wazuh.exceptions.title', [exceptions.length])}
                        </span>
                    </summary>
                    <ul className="space-y-3 border-t border-gray-900 px-4 py-3">
                        {exceptions.map(entry => (
                            <li
                                key={entry.id}
                                className="flex flex-wrap items-start justify-between gap-2"
                            >
                                <div className="min-w-0 flex-1 space-y-0.5">
                                    <p className="break-words text-sm text-gray-200">
                                        <span className="text-gray-300">
                                            {deviceName(overview, entry.agentId)}
                                        </span>
                                        {' · '}
                                        {entry.title || entry.ruleId}
                                    </p>
                                    <p className="break-all font-mono text-xs text-gray-500">
                                        {entry.fields.folder ??
                                            entry.fields.integration}
                                    </p>
                                    <p className="text-xs text-gray-500">
                                        {t('wazuh.exceptions.since', [
                                            new Date(entry.createdAt).toLocaleDateString(),
                                        ])}
                                    </p>
                                </div>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    icon={<Play size={14} />}
                                    loading={busyException === entry.id}
                                    disabled={busyException !== null}
                                    onClick={() => void recordAgain(entry)}
                                >
                                    {t('wazuh.exceptions.record_again')}
                                </Button>
                            </li>
                        ))}
                    </ul>
                </details>
            )}
        </div>
    );
}
