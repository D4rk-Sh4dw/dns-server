'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, LockOpen, Power, RotateCw } from 'lucide-react';

import {
    Badge,
    Button,
    Card,
    DataTable,
    EmptyState,
    Skeleton,
    type BadgeVariant,
    type DataColumn,
} from '../components/ui';
import { useConfirm } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';
import { useTranslation } from '@/lib/i18n-context';
import type { ActiveBlock, BlocksResponse } from '../devices/types';
import {
    blockErrorKey,
    blockKindLabel,
    blockState,
    blockStateLabel,
    formatRemaining,
    isBlockVisible,
    type BlockState,
} from '../devices/helpers';
import { absoluteTime, deleteJson, errorMessage, getJson, postJson } from './helpers';

interface BlocksTabProps {
    refreshToken: number;
}

type IdsMode = 'off' | 'detect' | 'prevent' | 'unknown';
type IdsCurrent = 'enabled' | 'disabled' | 'unknown';

interface IdsRuleEntryView {
    sid: string;
    msg: string;
    source: string;
    disabledAt: number;
    disabledBy: string;
    incidentId: string | null;
    reloaded: boolean;
    current: IdsCurrent;
}

const POLL_MS = 30_000;

const STATE_VARIANTS: Record<BlockState, BadgeVariant> = {
    active: 'success',
    applying: 'warning',
    remove_failed: 'danger',
    awaiting_address: 'info',
    expired: 'neutral',
};

interface WazuhResponseView {
    id: string;
    action: 'blockIp' | 'lockAccount';
    agentId: string;
    value: string;
    minutes: number;
    state: 'pending' | 'sent' | 'error' | 'unknown';
    createdAt: number;
    expiresAt: number;
    createdBy: string;
}

function automationLabel(block: ActiveBlock, t: (key: string, args?: (string | number)[]) => string): string | null {
    if (!block.createdBy.startsWith('automation:')) return null;
    return t('blocks.automation_by', [block.createdBy.slice('automation:'.length)]);
}

export default function BlocksTab({ refreshToken }: BlocksTabProps) {
    const { t } = useTranslation();
    const toast = useToast();
    const askConfirm = useConfirm();

    const [blocks, setBlocks] = useState<ActiveBlock[] | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [automationEnabled, setAutomationEnabled] = useState(false);
    const [busy, setBusy] = useState<Record<string, boolean>>({});
    const [wazuhResponses, setWazuhResponses] = useState<WazuhResponseView[] | null>(null);

    const loadWazuhResponses = useCallback(async () => {
        try {
            const data = (await getJson('/api/wazuh/responses')) as {
                responses?: WazuhResponseView[];
            };
            if (Array.isArray(data?.responses)) setWazuhResponses(data.responses);
        } catch {
            // Wazuh not set up yet: the card simply stays hidden.
            setWazuhResponses(null);
        }
    }, []);

    useEffect(() => {
        void loadWazuhResponses();
    }, [loadWazuhResponses, refreshToken]);

    const loadAutomation = useCallback(async () => {
        try {
            const data = (await getJson('/api/security/automation')) as {
                config?: { enabled?: unknown };
            };
            setAutomationEnabled(data?.config?.enabled === true);
        } catch {
            setAutomationEnabled(false);
        }
    }, []);

    useEffect(() => {
        void loadAutomation();
    }, [loadAutomation, refreshToken]);

    const [idsRules, setIdsRules] = useState<{ mode: IdsMode; rules: IdsRuleEntryView[] } | null>(
        null
    );
    const [idsBusy, setIdsBusy] = useState<Record<string, boolean>>({});

    const loadIdsRules = useCallback(async () => {
        try {
            const data = (await getJson('/api/security/ids-rules')) as {
                mode?: string;
                rules?: unknown;
            };
            if (
                data &&
                (data.mode === 'off' ||
                    data.mode === 'detect' ||
                    data.mode === 'prevent' ||
                    data.mode === 'unknown') &&
                Array.isArray(data.rules)
            ) {
                setIdsRules({ mode: data.mode, rules: data.rules as IdsRuleEntryView[] });
            } else {
                setIdsRules(null);
            }
        } catch {
            // OPNsense not set up yet: the card simply stays hidden.
            setIdsRules(null);
        }
    }, []);

    useEffect(() => {
        void loadIdsRules();
    }, [loadIdsRules, refreshToken]);

    const reenableIdsRule = async (entry: IdsRuleEntryView) => {
        const confirmed = await askConfirm({
            title: t('security.ids_rules.reenable'),
            message: t('security.incidents.disable_ids_rule_title', [entry.sid]),
            confirmLabel: t('security.ids_rules.reenable'),
        });
        if (!confirmed) return;
        setIdsBusy(prev => ({ ...prev, [entry.sid]: true }));
        try {
            const res = await fetch(
                `/api/security/ids-rules?sid=${encodeURIComponent(entry.sid)}`,
                { method: 'DELETE' }
            );
            const data = (await res.json().catch(() => null)) as { error?: string } | null;
            if (!res.ok) throw new Error(data?.error ?? `HTTP ${res.status}`);
            toast.success(t('security.ids_rules.reenabled_toast'));
            await loadIdsRules();
        } catch (err) {
            toast.error(errorMessage(err, t('security.ids_rules.action_failed')));
        } finally {
            setIdsBusy(prev => {
                const next = { ...prev };
                delete next[entry.sid];
                return next;
            });
        }
    };

    const reapplyIdsRules = async (entry: IdsRuleEntryView) => {
        setIdsBusy(prev => ({ ...prev, [entry.sid]: true }));
        try {
            await postJson('/api/security/ids-rules', { action: 'reload' });
            toast.success(t('security.ids_rules.reapplied_toast'));
            await loadIdsRules();
        } catch (err) {
            toast.error(errorMessage(err, t('security.ids_rules.action_failed')));
        } finally {
            setIdsBusy(prev => {
                const next = { ...prev };
                delete next[entry.sid];
                return next;
            });
        }
    };

    const load = useCallback(
        async (silent: boolean) => {
            if (!silent) setLoading(true);
            try {
                const data = (await getJson('/api/blocks')) as BlocksResponse;
                setBlocks(Array.isArray(data?.blocks) ? data.blocks : []);
                if (!silent) setError(null);
            } catch (err) {
                // A poll error keeps the rows that are already on screen.
                if (!silent) setError(errorMessage(err, t('blocks.load_failed')));
            } finally {
                if (!silent) setLoading(false);
            }
        },
        [t]
    );

    useEffect(() => {
        void load(false);
    }, [load, refreshToken]);

    // Silent refresh; pauses while the tab is hidden and never clears rows.
    useEffect(() => {
        const tick = () => {
            if (!document.hidden) void load(true);
        };
        const timer = window.setInterval(tick, POLL_MS);
        const onVisibility = () => {
            if (!document.hidden) tick();
        };
        document.addEventListener('visibilitychange', onVisibility);
        return () => {
            window.clearInterval(timer);
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, [load]);

    const unblock = async (block: ActiveBlock) => {
        const confirmed = await askConfirm({
            title: t('blocks.unblock_title'),
            message: t('blocks.unblock_message', [block.label]),
            confirmLabel: t('blocks.unblock'),
            danger: true,
        });
        if (!confirmed) return;

        setBusy(prev => ({ ...prev, [block.id]: true }));
        try {
            await deleteJson('/api/blocks', { id: block.id });
            toast.success(t('blocks.unblocked'));
            await load(true);
        } catch (err) {
            const code = err instanceof Error ? err.message : '';
            toast.error(t(blockErrorKey(code)));
        } finally {
            setBusy(prev => {
                const next = { ...prev };
                delete next[block.id];
                return next;
            });
        }
    };

    if (loading && !blocks) {
        return (
            <div className="space-y-3">
                <Skeleton className="h-16 rounded-xl border border-gray-900" />
                <Skeleton className="h-64 rounded-xl border border-gray-900" />
            </div>
        );
    }

    if (!blocks) {
        return (
            <Card>
                <EmptyState
                    icon={<AlertTriangle size={32} />}
                    title={t('blocks.load_failed')}
                    description={error ?? t('common.error')}
                    action={
                        <Button variant="secondary" onClick={() => void load(false)}>
                            {t('common.retry')}
                        </Button>
                    }
                />
            </Card>
        );
    }

    const now = Date.now();
    const visible = blocks
        .filter(block => isBlockVisible(block, now))
        .sort((a, b) => b.createdAt - a.createdAt);

    const columns: DataColumn<ActiveBlock>[] = [
        {
            key: 'kind',
            header: t('blocks.col_kind'),
            render: block => (
                <Badge variant={block.kind === 'domain' ? 'info' : 'warning'}>
                    {blockKindLabel(block.kind, t)}
                </Badge>
            ),
        },
        {
            key: 'target',
            header: t('blocks.col_target'),
            className: 'min-w-[10rem] max-w-[16rem]',
            render: block => (
                <span className="break-words text-sm text-white" title={block.label}>
                    {block.label}
                </span>
            ),
        },
        {
            key: 'createdBy',
            header: t('blocks.col_created_by'),
            hideBelow: 'md',
            render: block => (
                <span className="break-words text-sm text-gray-300">
                    {automationLabel(block, t) ?? block.createdBy}
                </span>
            ),
        },
        {
            key: 'createdAt',
            header: t('blocks.col_since'),
            sortValue: block => block.createdAt,
            hideBelow: 'md',
            render: block => (
                <span className="whitespace-nowrap text-sm text-gray-400">
                    {absoluteTime(block.createdAt)}
                </span>
            ),
        },
        {
            key: 'remaining',
            header: t('blocks.col_remaining'),
            render: block => (
                <span className="whitespace-nowrap text-sm text-gray-300">
                    {formatRemaining(block.expiresAt, now, t)}
                </span>
            ),
        },
        {
            key: 'state',
            header: t('blocks.col_state'),
            render: block => {
                const state = blockState(block, now);
                return (
                    <Badge variant={STATE_VARIANTS[state]}>{blockStateLabel(state, t)}</Badge>
                );
            },
        },
        {
            key: 'actions',
            header: t('blocks.unblock'),
            className: 'min-w-[7rem] whitespace-nowrap text-right',
            render: block => (
                <Button
                    variant="secondary"
                    size="sm"
                    icon={<LockOpen size={14} />}
                    loading={!!busy[block.id]}
                    onClick={() => void unblock(block)}
                >
                    {t('blocks.unblock')}
                </Button>
            ),
        },
    ];

    return (
        <div className="space-y-4">
            {error && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-200">
                    <span className="flex min-w-0 items-start gap-2">
                        <AlertTriangle size={16} className="mt-0.5 flex-shrink-0" />
                        <span className="break-words">{error}</span>
                    </span>
                    <Button
                        variant="secondary"
                        size="sm"
                        icon={<RotateCw size={14} />}
                        onClick={() => void load(false)}
                    >
                        {t('common.retry')}
                    </Button>
                </div>
            )}

            <p className="text-sm text-gray-400">
                {t('blocks.count', [visible.length])}
            </p>

            <div className="hidden xl:block">
                <Card padded={false}>
                    <DataTable
                        columns={columns}
                        rows={visible}
                        rowKey={block => block.id}
                        empty={
                            <EmptyState
                                icon={<LockOpen size={32} />}
                                title={t(
                                    automationEnabled
                                        ? 'blocks.empty_automation_on'
                                        : 'blocks.empty'
                                )}
                            />
                        }
                    />
                </Card>
            </div>

            <div className="xl:hidden">
                {visible.length === 0 ? (
                    <Card>
                        <EmptyState
                            icon={<LockOpen size={32} />}
                            title={t(
                                automationEnabled
                                    ? 'blocks.empty_automation_on'
                                    : 'blocks.empty'
                            )}
                        />
                    </Card>
                ) : (
                    <ul className="space-y-3">
                        {visible.map(block => {
                            const state = blockState(block, now);
                            return (
                                <li
                                    key={block.id}
                                    className="rounded-xl border border-gray-900 bg-gray-950 p-4"
                                >
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                        <div className="min-w-0 space-y-1">
                                            <Badge
                                                variant={
                                                    block.kind === 'domain'
                                                        ? 'info'
                                                        : 'warning'
                                                }
                                            >
                                                {blockKindLabel(block.kind, t)}
                                            </Badge>
                                            <p className="min-w-[10rem] break-words text-sm text-white">
                                                {block.label}
                                            </p>
                                            {automationLabel(block, t) && (
                                                <p className="break-words text-xs text-gray-400">
                                                    {automationLabel(block, t)}
                                                </p>
                                            )}
                                        </div>
                                        <Badge variant={STATE_VARIANTS[state]}>
                                            {blockStateLabel(state, t)}
                                        </Badge>
                                    </div>
                                    <p className="mt-2 text-xs text-gray-400">
                                        {t('blocks.col_remaining')}:{' '}
                                        {formatRemaining(block.expiresAt, now, t)}
                                    </p>
                                    <div className="mt-3 flex justify-end">
                                        <Button
                                            variant="secondary"
                                            size="sm"
                                            icon={<LockOpen size={14} />}
                                            loading={!!busy[block.id]}
                                            onClick={() => void unblock(block)}
                                        >
                                            {t('blocks.unblock')}
                                        </Button>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>

            {wazuhResponses && (
                <Card>
                    <h2 className="mb-1 text-sm font-semibold text-white">
                        {t('security.blocks.wazuh_title')}
                    </h2>
                    <p className="mb-3 text-xs text-gray-400">
                        {t('security.blocks.wazuh_note')}
                    </p>
                    {wazuhResponses.length === 0 ? (
                        <p className="text-sm text-gray-500">
                            {t('security.blocks.wazuh_empty')}
                        </p>
                    ) : (
                        <ul className="space-y-2">
                            {[...wazuhResponses]
                                .filter(response => response.expiresAt > now)
                                .sort((a, b) => b.createdAt - a.createdAt)
                                .map(response => (
                                    <li
                                        key={response.id}
                                        className="flex flex-wrap items-center gap-2 rounded-lg border border-gray-900 bg-gray-950/60 px-3 py-2 text-xs"
                                    >
                                        <Badge
                                            variant={
                                                response.action === 'blockIp' ? 'warning' : 'danger'
                                            }
                                        >
                                            {t(
                                                response.action === 'blockIp'
                                                    ? 'security.blocks.wazuh_block_ip'
                                                    : 'security.blocks.wazuh_lock'
                                            )}
                                        </Badge>
                                        <span className="min-w-0 break-all text-white">
                                            {response.value}
                                        </span>
                                        <span className="text-gray-400">
                                            {t('security.blocks.wazuh_remaining', [
                                                formatRemaining(response.expiresAt, now, t),
                                            ])}
                                        </span>
                                        <Badge
                                            variant={
                                                response.state === 'sent'
                                                    ? 'success'
                                                    : response.state === 'pending' ||
                                                        response.state === 'unknown'
                                                      ? 'warning'
                                                      : 'danger'
                                            }
                                        >
                                            {t(
                                                response.state === 'sent'
                                                    ? 'security.blocks.wazuh_sent'
                                                    : response.state === 'pending'
                                                      ? 'security.blocks.wazuh_pending'
                                                      : response.state === 'unknown'
                                                        ? 'security.blocks.wazuh_unknown'
                                                        : 'security.blocks.wazuh_error'
                                            )}
                                        </Badge>
                                    </li>
                                ))}
                        </ul>
                    )}
                </Card>
            )}

            {idsRules && (
                <Card>
                    <h2 className="mb-1 text-sm font-semibold text-white">
                        {t('security.ids_rules.title')}
                    </h2>
                    <p className="mb-3 text-xs text-gray-400">
                        {t(`security.ids_rules.mode_${idsRules.mode}`)}
                    </p>
                    {idsRules.rules.length === 0 ? (
                        <p className="text-sm text-gray-400">{t('security.ids_rules.empty')}</p>
                    ) : (
                        <ul className="space-y-3">
                            {idsRules.rules.map(entry => (
                                <li
                                    key={entry.sid}
                                    className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-gray-900 bg-gray-950 p-3"
                                >
                                    <div className="min-w-0 space-y-1">
                                        <p className="flex flex-wrap items-center gap-2">
                                            <span className="font-mono text-sm text-white">
                                                SID {entry.sid}
                                            </span>
                                            <Badge
                                                variant={
                                                    entry.current === 'disabled'
                                                        ? 'warning'
                                                        : entry.current === 'enabled'
                                                          ? 'success'
                                                          : 'neutral'
                                                }
                                            >
                                                {t(`security.ids_rules.current_${entry.current}`)}
                                            </Badge>
                                        </p>
                                        {entry.msg && (
                                            <p className="break-words font-mono text-xs text-gray-300">
                                                {entry.msg}
                                            </p>
                                        )}
                                        <p className="text-xs text-gray-500">
                                            {entry.source ? `${entry.source} · ` : ''}
                                            {absoluteTime(entry.disabledAt)} ·{' '}
                                            {t('security.ids_rules.disabled_by', [entry.disabledBy])}
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {!entry.reloaded && (
                                            <Button
                                                variant="secondary"
                                                size="sm"
                                                icon={<RotateCw size={14} />}
                                                loading={!!idsBusy[entry.sid]}
                                                onClick={() => void reapplyIdsRules(entry)}
                                            >
                                                {t('security.ids_rules.reapply')}
                                            </Button>
                                        )}
                                        <Button
                                            variant="secondary"
                                            size="sm"
                                            icon={<Power size={14} />}
                                            loading={!!idsBusy[entry.sid]}
                                            onClick={() => void reenableIdsRule(entry)}
                                        >
                                            {t('security.ids_rules.reenable')}
                                        </Button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </Card>
            )}
        </div>
    );
}
