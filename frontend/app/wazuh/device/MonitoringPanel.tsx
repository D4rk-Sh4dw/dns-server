'use client';

import { useState } from 'react';

import { Button, useConfirm, useToast } from '../../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import type { DeviceOps, DeviceSilentCheckRow } from '../types';
import { DOCKER_PYTHON_MODULE_COMMAND } from '@/lib/wazuh-ops-checks';

function statusClass(status: DeviceSilentCheckRow['status']): string {
    if (status === 'delivering') return 'text-green-400';
    if (status === 'silent') return 'text-amber-400';
    if (status === 'not_applicable') return 'text-gray-400';
    return 'text-gray-400';
}

export default function MonitoringPanel({ ops }: { ops: DeviceOps | null }) {
    const { t } = useTranslation();
    const toast = useToast();
    const askConfirm = useConfirm();
    const [busy, setBusy] = useState(false);

    if (!ops) {
        return <p className="break-words text-xs text-gray-400">{t('wazuh.ops.unavailable')}</p>;
    }
    if (ops.checkedAt === null) {
        return <p className="break-words text-xs text-gray-500">{t('wazuh.ops.no_data')}</p>;
    }

    const copy = async (text: string) => {
        try {
            await navigator.clipboard.writeText(text);
            toast.success(t('wazuh.ops.copy'));
        } catch {
            toast.error(t('wazuh.ops.unavailable'));
        }
    };

    const enableDockerSource = async (check: DeviceSilentCheckRow) => {
        if (!check.dockerIntegrationId) return;
        if (!(await askConfirm({ title: t('wazuh.ops.enable_docker_source'), message: t('wazuh.ops.enable_docker_source_confirm') }))) {
            return;
        }
        setBusy(true);
        try {
            const res = await fetch('/api/wazuh/sources', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: check.dockerIntegrationId, enabled: true, confirmProtected: false }),
            });
            if (!res.ok) {
                toast.error(t('wazuh.ops.enable_docker_source_failed'));
                return;
            }
            toast.success(t('wazuh.ops.enable_docker_source_done'));
        } catch {
            toast.error(t('wazuh.ops.enable_docker_source_failed'));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="space-y-3">
            {ops.containerLoop?.active && (
                <div className="min-w-0 rounded-lg border border-amber-900/60 bg-amber-950/30 px-3 py-2">
                    <p className="break-words text-xs font-medium text-amber-200">{t('wazuh.ops.container_active')}</p>
                    <p className="mt-1 break-words text-xs text-amber-100/80">
                        {t('wazuh.ops.container_per_hour', [ops.containerLoop.peakPerHour])}
                    </p>
                    <p className="mt-2 break-words text-xs text-gray-300">{t('wazuh.ops.container_find_intro')}</p>
                    <div className="mt-2 flex min-w-0 flex-wrap items-center gap-2">
                        <code className="min-w-0 break-all rounded bg-gray-900 px-2 py-1 font-mono text-xs text-gray-200">docker ps -a</code>
                        <Button variant="secondary" onClick={() => void copy('docker ps -a')}>
                            {t('wazuh.ops.copy_command')}
                        </Button>
                    </div>
                    <div className="mt-2 flex min-w-0 flex-wrap items-center gap-2">
                        <code className="min-w-0 break-all rounded bg-gray-900 px-2 py-1 font-mono text-xs text-gray-200">docker events</code>
                        <Button variant="secondary" onClick={() => void copy('docker events')}>
                            {t('wazuh.ops.copy_command')}
                        </Button>
                    </div>
                </div>
            )}
            <p className="break-words text-xs text-gray-500">{t('wazuh.ops.monitoring_intro')}</p>
            {ops.silentChecks.length === 0 ? (
                <p className="break-words text-xs text-gray-500">{t('wazuh.ops.no_data')}</p>
            ) : (
                <ul className="space-y-3">
                    {ops.silentChecks.map(check => (
                        <li key={check.feature} className="min-w-0 rounded-lg border border-gray-900 px-3 py-2">
                            <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 text-xs">
                                <span className="min-w-0 break-words font-medium text-white">
                                    {t(`wazuh.ops.feature.${check.feature}`)}
                                </span>
                                <span className={`font-medium ${statusClass(check.status)}`}>
                                    {t(`wazuh.ops.status.${check.status}`)}
                                </span>
                            </div>
                            {check.status === 'silent' && (
                                <div className="mt-2 space-y-2">
                                    <p className="break-words text-xs text-gray-300">{t(`wazuh.ops.reason.${check.reason}`)}</p>
                                    <p className="break-words text-xs text-gray-400">{t(`wazuh.ops.next.${check.reason}`)}</p>
                                    {check.feature === 'docker' && check.reason === 'source_off' && check.dockerIntegrationId && (
                                        <Button variant="secondary" loading={busy} onClick={() => void enableDockerSource(check)}>
                                            {t('wazuh.ops.enable_docker_source')}
                                        </Button>
                                    )}
                                    {check.feature === 'docker' && check.reason === 'python_module_missing' && (
                                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                                            <code className="min-w-0 break-all rounded bg-gray-900 px-2 py-1 font-mono text-xs text-gray-200">
                                                {DOCKER_PYTHON_MODULE_COMMAND}
                                            </code>
                                            <Button variant="secondary" onClick={() => void copy(DOCKER_PYTHON_MODULE_COMMAND)}>
                                                {t('wazuh.ops.copy_command')}
                                            </Button>
                                        </div>
                                    )}
                                </div>
                            )}
                            {check.status === 'unknown' && (
                                <p className="mt-2 break-words text-xs text-gray-400">
                                    {check.reason !== 'none' ? t(`wazuh.ops.reason.${check.reason}`) : t('wazuh.ops.reason.check_unavailable')}
                                </p>
                            )}
                            {/* not_applicable: status line only ("No Docker on this device"), no hint. */}
                        </li>
                    ))}
                </ul>
            )}
            <p className="break-words text-xs text-gray-500">{t('wazuh.ops.checked', [new Date(ops.checkedAt).toLocaleString()])}</p>
        </div>
    );
}
