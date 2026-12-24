'use client';

import { useCallback, useEffect, useState } from 'react';

import { Button, Card, Input, Skeleton, useConfirm, useToast } from '../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import type { DevicesResponse, DeviceRow } from './types';
import { wazuhErrorText } from './helpers';

const PAGE_SIZE = 20;

function isUpgradeSupported(platform: string): boolean {
    return ['linux', 'windows', 'darwin', 'macos'].includes(platform.toLowerCase());
}

async function postAction(body: Record<string, unknown>): Promise<{ ok: boolean; error?: string; taskId?: string | null }> {
    const res = await fetch('/api/wazuh/devices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => null)) as { error?: string; taskId?: string | null } | null;
    return { ok: res.ok, error: data?.error, taskId: data?.taskId ?? null };
}

/** "Geräte verwalten": restart, update, remove and group membership. */
export default function DevicesTab() {
    const { t } = useTranslation();
    const toast = useToast();
    const askConfirm = useConfirm();

    const [data, setData] = useState<DevicesResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [offset, setOffset] = useState(0);
    const [newGroup, setNewGroup] = useState('');
    const [busyId, setBusyId] = useState<string | null>(null);
    const [upgradeWaiting, setUpgradeWaiting] = useState<Record<string, number>>({});

    const load = useCallback(async (nextOffset = offset) => {
        setLoading(true);
        try {
            const res = await fetch(
                `/api/wazuh/devices?limit=${PAGE_SIZE}&offset=${nextOffset}`,
                { cache: 'no-store' }
            );
            const payload = (await res.json().catch(() => null)) as (DevicesResponse & { error?: string }) | null;
            if (!res.ok || !payload) {
                setError(wazuhErrorText(String(payload?.error ?? 'invalid_response'), t));
                return;
            }
            setData(payload);
            setError(null);
        } catch {
            setError(t('wazuh.devices.load_failed'));
        } finally {
            setLoading(false);
        }
    }, [offset, t]);

    useEffect(() => {
        void load(0);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Watch an upgrade: re-read until the device is no longer outdated.
    useEffect(() => {
        const ids = Object.keys(upgradeWaiting);
        if (ids.length === 0) return;
        const timer = window.setInterval(() => {
            void (async () => {
                for (const id of ids) {
                    const res = await fetch('/api/wazuh/devices?limit=100&offset=0', { cache: 'no-store' });
                    const payload = (await res.json().catch(() => null)) as DevicesResponse | null;
                    const agent = payload?.agents.find(entry => entry.id === id);
                    if (agent && !agent.outdated) {
                        setUpgradeWaiting(prev => {
                            const next = { ...prev };
                            delete next[id];
                            return next;
                        });
                        toast.success(t('wazuh.devices.upgrade_done'));
                    }
                }
            })();
        }, 15_000);
        return () => window.clearInterval(timer);
    }, [upgradeWaiting, t, toast]);

    const act = async (body: Record<string, unknown>, busy: string | null) => {
        setBusyId(busy);
        try {
            const result = await postAction(body);
            if (!result.ok) {
                toast.error(wazuhErrorText(String(result.error ?? 'invalid_response'), t));
                return null;
            }
            return result;
        } finally {
            setBusyId(null);
        }
    };

    const restart = async (agent: DeviceRow) => {
        if (
            !(await askConfirm({
                title: t('wazuh.devices.restart'),
                confirmLabel: t('wazuh.devices.restart'),
                message: t('wazuh.devices.restart_confirm', [agent.name || `#${agent.id}`]),
            }))
        ) {
            return;
        }
        if (await act({ action: 'restart', agentId: agent.id }, agent.id)) {
            toast.success(t('wazuh.devices.restart_done'));
            await load();
        }
    };

    const upgrade = async (agent: DeviceRow) => {
        if (
            !(await askConfirm({
                title: t('wazuh.devices.upgrade'),
                confirmLabel: t('wazuh.devices.upgrade'),
                message: t('wazuh.devices.upgrade_confirm', [agent.name || `#${agent.id}`]),
            }))
        ) {
            return;
        }
        const result = await act({ action: 'upgrade', agentId: agent.id }, agent.id);
        if (result) {
            toast.success(t('wazuh.devices.upgrade_started'));
            setUpgradeWaiting(prev => ({ ...prev, [agent.id]: Date.now() }));
        }
    };

    const remove = async (agent: DeviceRow) => {
        const name = agent.name || `#${agent.id}`;
        if (
            !(await askConfirm({
                title: t('wazuh.devices.remove'),
                confirmLabel: t('wazuh.devices.remove'),
                danger: true,
                requireText: name,
                requireTextHint: t('wazuh.devices.remove_type_hint', [name]),
                message: (
                    <div className="space-y-2">
                        <p>{t('wazuh.devices.remove_confirm', [name])}</p>
                        <p className="text-xs text-gray-400">{t('wazuh.devices.remove_uninstall')}</p>
                    </div>
                ),
            }))
        ) {
            return;
        }
        if (await act({ action: 'delete', agentId: agent.id, confirmName: name }, agent.id)) {
            toast.success(t('wazuh.devices.remove_done'));
            await load();
        }
    };

    const createGroup = async () => {
        const group = newGroup.trim();
        if (!group) return;
        if (await act({ action: 'create_group', group }, `group:${group}`)) {
            setNewGroup('');
            await load();
        }
    };

    const deleteGroup = async (group: string) => {
        if (
            !(await askConfirm({
                title: t('wazuh.devices.delete_group'),
                confirmLabel: t('wazuh.devices.delete_group'),
                danger: true,
                requireText: group,
                requireTextHint: t('wazuh.devices.delete_group_type_hint', [group]),
                message: t('wazuh.devices.delete_group_confirm', [group]),
            }))
        ) {
            return;
        }
        if (await act({ action: 'delete_group', group, confirmName: group }, `group:${group}`)) {
            await load();
        }
    };

    const move = async (agent: DeviceRow, group: string, add: boolean) => {
        if (
            await act(
                { action: add ? 'add_group' : 'remove_group', agentId: agent.id, group },
                `${agent.id}:${group}`
            )
        ) {
            await load();
        }
    };

    if (loading && !data) return <Skeleton className="h-72 rounded-xl border border-gray-900" />;

    const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));
    const currentPage = Math.floor(offset / PAGE_SIZE) + 1;

    return (
        <div className="space-y-5">
            <Card title={t('wazuh.devices.title')}>
                <div className="space-y-4">
                    <p className="text-sm text-gray-400">{t('wazuh.devices.desc')}</p>
                    {error && <p className="text-sm text-red-300">{error}</p>}
                    {data?.outdatedError && (
                        <p className="text-sm text-gray-400">{t('wazuh.devices.outdated_unavailable')}</p>
                    )}
                    {!data || data.agents.length === 0 ? (
                        <p className="text-sm text-gray-400">{t('wazuh.devices.no_devices')}</p>
                    ) : (
                        <ul className="space-y-3">
                            {data.agents.map(agent => (
                                <li
                                    key={agent.id}
                                    className="rounded-lg border border-gray-800 bg-gray-800/40 p-3"
                                >
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="break-words text-sm font-medium text-white">
                                                {agent.name || `#${agent.id}`}
                                            </p>
                                            <p className="break-all text-xs text-gray-400">
                                                #{agent.id}
                                                {agent.ip ? ` · ${agent.ip}` : ''}
                                                {agent.version ? ` · ${t('wazuh.devices.version')} ${agent.version}` : ''}
                                            </p>
                                            {agent.outdated &&
                                                (isUpgradeSupported(agent.platform) ? (
                                                    <p className="mt-1 text-xs text-amber-200">
                                                        {t('wazuh.devices.outdated')}
                                                    </p>
                                                ) : (
                                                    <p className="mt-1 text-xs text-gray-400">
                                                        {t('wazuh.devices.upgrade_unsupported')}
                                                    </p>
                                                ))}
                                            {upgradeWaiting[agent.id] && (
                                                <p className="mt-1 text-xs text-blue-200">
                                                    {t('wazuh.devices.upgrade_started')} ·{' '}
                                                    {t('wazuh.devices.upgrade_waiting')}
                                                </p>
                                            )}
                                            {agent.groups.length > 1 && (
                                                <p className="mt-1 text-xs text-gray-400">
                                                    {t('wazuh.devices.multi_group_note')}
                                                </p>
                                            )}
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                            <Button
                                                variant="secondary"
                                                size="sm"
                                                loading={busyId === agent.id}
                                                onClick={() => void restart(agent)}
                                            >
                                                {t('wazuh.devices.restart')}
                                            </Button>
                                            {agent.outdated &&
                                                isUpgradeSupported(agent.platform) &&
                                                !upgradeWaiting[agent.id] && (
                                                <Button
                                                    variant="secondary"
                                                    size="sm"
                                                    loading={busyId === agent.id}
                                                    onClick={() => void upgrade(agent)}
                                                >
                                                    {t('wazuh.devices.upgrade')}
                                                </Button>
                                            )}
                                            <Button
                                                variant="danger"
                                                size="sm"
                                                loading={busyId === agent.id}
                                                onClick={() => void remove(agent)}
                                            >
                                                {t('wazuh.devices.remove')}
                                            </Button>
                                        </div>
                                    </div>
                                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                                        <span className="text-gray-500">{t('wazuh.devices.group')}:</span>
                                        {agent.groups.map(group => (
                                            <span
                                                key={group}
                                                className="inline-flex items-center gap-1 rounded-full border border-gray-700 px-2 py-0.5 text-gray-200"
                                            >
                                                {group}
                                                <button
                                                    type="button"
                                                    className="text-gray-400 hover:text-white"
                                                    aria-label={t('wazuh.devices.remove_from_group')}
                                                    disabled={busyId === `${agent.id}:${group}`}
                                                    onClick={() => void move(agent, group, false)}
                                                >
                                                    ×
                                                </button>
                                            </span>
                                        ))}
                                        {data.groups
                                            .filter(group => !agent.groups.includes(group))
                                            .map(group => (
                                                <button
                                                    key={group}
                                                    type="button"
                                                    className="rounded-full border border-dashed border-gray-700 px-2 py-0.5 text-gray-400 hover:text-white"
                                                    disabled={busyId === `${agent.id}:${group}`}
                                                    onClick={() => void move(agent, group, true)}
                                                >
                                                    + {group}
                                                </button>
                                            ))}
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-gray-500">
                            {t('wazuh.devices.page', [String(currentPage), String(totalPages)])}
                        </p>
                        <div className="flex gap-2">
                            <Button
                                variant="secondary"
                                size="sm"
                                disabled={currentPage <= 1}
                                onClick={() => {
                                    const next = Math.max(0, offset - PAGE_SIZE);
                                    setOffset(next);
                                    void load(next);
                                }}
                            >
                                {t('wazuh.devices.prev')}
                            </Button>
                            <Button
                                variant="secondary"
                                size="sm"
                                disabled={currentPage >= totalPages}
                                onClick={() => {
                                    const next = offset + PAGE_SIZE;
                                    setOffset(next);
                                    void load(next);
                                }}
                            >
                                {t('wazuh.devices.next')}
                            </Button>
                        </div>
                    </div>
                </div>
            </Card>

            <Card title={t('wazuh.devices.groups_title')}>
                <div className="space-y-3">
                    <p className="text-sm text-gray-400">{t('wazuh.devices.groups_desc')}</p>
                    {data?.groupsError && (
                        <p className="text-sm text-gray-400">{t('wazuh.devices.groups_unavailable')}</p>
                    )}
                    <div className="flex flex-wrap items-end gap-2">
                        <div className="min-w-0 flex-1">
                            <Input
                                label={t('wazuh.devices.create_group')}
                                hint={t('wazuh.devices.create_group_hint')}
                                value={newGroup}
                                onChange={event => setNewGroup(event.target.value)}
                            />
                        </div>
                        <Button variant="secondary" onClick={() => void createGroup()}>
                            {t('wazuh.devices.create_group')}
                        </Button>
                    </div>
                    <ul className="space-y-1.5">
                        {(data?.groups ?? []).map(group => (
                            <li
                                key={group}
                                className="flex flex-wrap items-center justify-between gap-2 text-sm"
                            >
                                <span className="break-all text-gray-200">{group}</span>
                                {group !== 'default' && (
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => void deleteGroup(group)}
                                    >
                                        {t('wazuh.devices.delete_group')}
                                    </Button>
                                )}
                            </li>
                        ))}
                    </ul>
                </div>
            </Card>
        </div>
    );
}
