'use client';

import { useTranslation } from '@/lib/i18n-context';
import type { DeviceOps } from '../types';
import { formatBytes } from './helpers';

function barClass(usedPercent: number): string {
    if (usedPercent >= 90) return 'bg-red-500';
    if (usedPercent >= 85) return 'bg-amber-500';
    return 'bg-gray-500';
}

export default function StoragePanel({ ops }: { ops: DeviceOps | null }) {
    const { t } = useTranslation();
    if (!ops) {
        return <p className="break-words text-xs text-gray-400">{t('wazuh.ops.unavailable')}</p>;
    }
    if (ops.checkedAt === null) {
        return <p className="break-words text-xs text-gray-500">{t('wazuh.ops.no_data')}</p>;
    }
    const mounts = [...ops.diskMounts].sort((a, b) => b.usedPercent - a.usedPercent);
    if (mounts.length === 0) {
        return <p className="break-words text-xs text-gray-500">{t('wazuh.ops.storage_empty')}</p>;
    }
    return (
        <div className="space-y-3">
            <p className="break-words text-xs text-gray-500">{t('wazuh.ops.checked', [new Date(ops.checkedAt).toLocaleString()])}</p>
            <ul className="space-y-3">
                {mounts.map(mount => (
                    <li key={mount.mount} className="min-w-0 rounded-lg border border-gray-900 px-3 py-2">
                        <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 text-xs">
                            <span className="min-w-0 break-words font-medium text-white">{mount.mount}</span>
                            <span className={`font-medium ${mount.usedPercent >= 90 ? 'text-red-400' : mount.usedPercent >= 85 ? 'text-amber-400' : 'text-gray-300'}`}>
                                {mount.usedPercent} %
                                {mount.usedPercent >= 85 ? ` · ${t('wazuh.ops.storage_warn')}` : ''}
                            </span>
                        </div>
                        <div className="mt-2 h-1.5 overflow-hidden rounded bg-gray-800" role="progressbar" aria-valuenow={mount.usedPercent} aria-valuemin={0} aria-valuemax={100}>
                            <div className={`h-full ${barClass(mount.usedPercent)}`} style={{ width: `${Math.min(100, Math.max(0, mount.usedPercent))}%` }} />
                        </div>
                        <p className="mt-2 break-words text-xs text-gray-400">
                            {mount.device} · {t(mount.kind === 'network' ? 'wazuh.ops.storage_network' : 'wazuh.ops.storage_local')} ·{' '}
                            {formatBytes(mount.usedBytes)} / {formatBytes(mount.totalBytes)}
                        </p>
                        <p className="break-words text-xs text-gray-500">
                            {mount.daysUntilFull !== null
                                ? t('wazuh.ops.days_until_full', [mount.daysUntilFull])
                                : t('wazuh.ops.forecast_unknown')}
                        </p>
                    </li>
                ))}
            </ul>
        </div>
    );
}
