'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, LockOpen, RotateCw } from 'lucide-react';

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
import { absoluteTime, deleteJson, errorMessage, getJson } from './helpers';

interface BlocksTabProps {
    refreshToken: number;
}

const POLL_MS = 30_000;

const STATE_VARIANTS: Record<BlockState, BadgeVariant> = {
    active: 'success',
    applying: 'warning',
    remove_failed: 'danger',
    awaiting_address: 'info',
    expired: 'neutral',
};

export default function BlocksTab({ refreshToken }: BlocksTabProps) {
    const { t } = useTranslation();
    const toast = useToast();
    const askConfirm = useConfirm();

    const [blocks, setBlocks] = useState<ActiveBlock[] | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState<Record<string, boolean>>({});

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
                <span className="break-words text-sm text-gray-300">{block.createdBy}</span>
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
                                title={t('blocks.empty')}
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
                            title={t('blocks.empty')}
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
        </div>
    );
}
