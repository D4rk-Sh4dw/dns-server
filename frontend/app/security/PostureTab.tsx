'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ShieldCheck } from 'lucide-react';

import { Badge, Button, Card, EmptyState, Skeleton } from '../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import type { PostureCheck, PostureStatus } from './types';
import { errorMessage, getJson, sortPosture } from './helpers';

interface PostureTabProps {
    refreshToken: number;
}

function statusVariant(status: PostureStatus): 'success' | 'warning' | 'danger' | 'neutral' {
    if (status === 'ok') return 'success';
    if (status === 'warning') return 'warning';
    if (status === 'critical') return 'danger';
    return 'neutral';
}

export default function PostureTab({ refreshToken }: PostureTabProps) {
    const { t } = useTranslation();

    const [checks, setChecks] = useState<PostureCheck[] | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const data = (await getJson('/api/security/posture')) as {
                checks?: PostureCheck[];
            };
            setChecks(Array.isArray(data?.checks) ? data.checks : []);
            setError(null);
        } catch (err) {
            setError(errorMessage(err, t('security.posture.load_failed')));
        } finally {
            setLoading(false);
        }
    }, [t]);

    useEffect(() => {
        void load();
    }, [load, refreshToken]);

    if (loading && checks === null) {
        return (
            <div className="space-y-2">
                {Array.from({ length: 5 }).map((__, index) => (
                    <Skeleton key={index} className="h-20 rounded-xl border border-gray-900" />
                ))}
            </div>
        );
    }

    if (!checks) {
        return (
            <Card>
                <EmptyState
                    icon={<AlertTriangle size={32} />}
                    title={t('security.posture.load_failed')}
                    description={error ?? t('common.error')}
                    action={
                        <Button variant="secondary" onClick={() => void load()}>
                            {t('common.retry')}
                        </Button>
                    }
                />
            </Card>
        );
    }

    const sorted = sortPosture(checks);
    const problemCount = sorted.filter(check => check.status !== 'ok').length;

    return (
        <div className="space-y-4">
            <p className="text-sm text-gray-400">
                {problemCount === 0
                    ? t('security.posture.all_ok')
                    : t('security.posture.problem_count', [problemCount])}
            </p>

            {sorted.length === 0 ? (
                <Card>
                    <EmptyState
                        icon={<ShieldCheck size={32} />}
                        title={t('security.posture.empty')}
                    />
                </Card>
            ) : (
                <ul className="space-y-2">
                    {sorted.map(check => (
                        <li
                            key={check.id}
                            className="rounded-xl border border-gray-900 bg-gray-950 px-4 py-3"
                        >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="flex min-w-0 items-start gap-2">
                                    {check.status === 'ok' ? (
                                        <CheckCircle2
                                            size={16}
                                            className="mt-0.5 flex-shrink-0 text-green-400"
                                        />
                                    ) : (
                                        <AlertTriangle
                                            size={16}
                                            className="mt-0.5 flex-shrink-0 text-yellow-400"
                                        />
                                    )}
                                    <p className="break-words text-sm font-medium text-white">
                                        {t(`security.posture.check.${check.id}`)}
                                    </p>
                                </div>
                                <Badge variant={statusVariant(check.status)}>
                                    {t(`security.posture.status_${check.status}`)}
                                </Badge>
                            </div>

                            {check.status !== 'ok' && (
                                <div className="mt-2 space-y-1 pl-6">
                                    <p className="break-words text-xs text-gray-400">
                                        {check.status === 'unknown'
                                            ? t('security.posture.unknown_hint')
                                            : t(`security.posture.fix.${check.id}`)}
                                    </p>
                                    {check.id === 'defaultPassword' &&
                                        check.detail?.variable !== undefined && (
                                            <p className="break-all text-xs text-gray-500">
                                                {t('security.posture.variables', [
                                                    String(check.detail.variable),
                                                ])}
                                            </p>
                                        )}
                                    {check.id === 'filterAge' &&
                                        check.detail?.count !== undefined && (
                                            <p className="text-xs text-gray-500">
                                                {t('security.posture.stale_filters', [
                                                    Number(check.detail.count),
                                                ])}
                                            </p>
                                        )}
                                </div>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
