'use client';

import { useCallback, useEffect, useState } from 'react';

import { Button, Card, Skeleton } from '../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import type { HealthResponse } from './types';
import { wazuhErrorText } from './helpers';
import { formatBytes } from '@/lib/format-bytes';

const STATE_CLASSES: Record<string, string> = {
    ok: 'text-emerald-300',
    info: 'text-blue-300',
    warn: 'text-amber-200',
    problem: 'text-red-300',
    unknown: 'text-gray-400',
};

function Row({ label, state, children }: { label: string; state: string; children?: React.ReactNode }) {
    const { t } = useTranslation();
    return (
        <li className="flex flex-wrap items-start justify-between gap-2 border-b border-gray-800 py-2 last:border-0">
            <span className="text-sm text-gray-300">{label}</span>
            <span className={`text-right text-sm ${STATE_CLASSES[state] ?? 'text-gray-400'}`}>
                {t(`wazuh.health.state_${state}`)}
                {children ? <span className="block text-xs text-gray-400">{children}</span> : null}
            </span>
        </li>
    );
}

/** The six health rows, without fetching (the overview shows them on demand). */
export function HealthRows({ health }: { health: HealthResponse }) {
    const { t } = useTranslation();
    return (
        <div className="space-y-3">
            <ul>
                <Row label={t('wazuh.health.manager')} state={health.manager.state} />
                <Row label={t('wazuh.health.indexer')} state={health.indexer.state}>
                    {health.indexer.state === 'info' ? t('wazuh.health.yellow_note') : undefined}
                </Row>
                <Row label={t('wazuh.health.disk')} state={health.disk.state}>
                    {health.disk.usedPercent !== null && health.disk.usedBytes !== null && health.disk.totalBytes !== null
                        ? t('wazuh.health.disk_used', [
                              formatBytes(health.disk.usedBytes),
                              formatBytes(health.disk.totalBytes),
                              String(Math.round(health.disk.usedPercent)),
                          ])
                        : t('wazuh.health.unavailable')}
                </Row>
                <Row label={t('wazuh.health.growth')} state={health.growth.available ? 'ok' : 'unknown'}>
                    {health.growth.available
                        ? health.growth.daysUntilFull !== null
                            ? t('wazuh.health.days_until_full', [String(health.growth.daysUntilFull)])
                            : t('wazuh.health.growth_too_few')
                        : t('wazuh.health.growth_too_few')}
                </Row>
                <Row
                    label={t('wazuh.health.last_event')}
                    state={health.quietAgents.length > 0 ? 'info' : 'ok'}
                >
                    {health.quietAgents.length > 0
                        ? t('wazuh.health.quiet_agents', [String(health.quietAgents.length)])
                        : undefined}
                </Row>
                <Row label={t('wazuh.health.rules')} state={health.rules.state}>
                    {health.rules.state === 'problem'
                        ? t('wazuh.health.rules_behind')
                        : health.rules.state === 'ok'
                          ? t('wazuh.health.rules_ok')
                          : t('wazuh.health.unavailable')}
                </Row>
            </ul>
            <p className="text-xs text-gray-500">
                {t('wazuh.health.checked', [new Date(health.generatedAt).toLocaleString()])}
            </p>
        </div>
    );
}

/** "Zustand von Wazuh": one failing part shows as unavailable. */
export default function HealthCard() {
    const { t } = useTranslation();
    const [health, setHealth] = useState<HealthResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetch('/api/wazuh/health', { cache: 'no-store' });
            const data = (await res.json().catch(() => null)) as (HealthResponse & { error?: string }) | null;
            if (!res.ok || !data) {
                setError(wazuhErrorText(String(data?.error ?? 'invalid_response'), t));
                return;
            }
            setHealth(data);
            setError(null);
        } catch {
            setError(t('wazuh.load_failed'));
        } finally {
            setLoading(false);
        }
    }, [t]);

    useEffect(() => {
        void load();
    }, [load]);

    if (loading && !health) return <Skeleton className="h-40 rounded-xl border border-gray-900" />;

    return (
        <Card
            title={t('wazuh.health.title')}
            actions={
                <Button variant="secondary" size="sm" loading={loading} onClick={() => void load()}>
                    {t('wazuh.refresh')}
                </Button>
            }
        >
            {error && !health && <p className="text-sm text-gray-400">{error}</p>}
            {health && <HealthRows health={health} />}
        </Card>
    );
}
