'use client';

import { useCallback, useEffect, useState } from 'react';
import { Copy, ChevronLeft, ChevronRight, Check, ShieldCheck } from 'lucide-react';

import { Button, Card, Modal, Skeleton, Textarea, useConfirm, useToast } from '../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import type { AcceptedRisk, VulnerabilityTask, VulnerabilitiesResponse } from './types';
import LevelBadge from './LevelBadge';

const PAGE_SIZE = 20;

function fixText(task: VulnerabilityTask, t: (key: string, args?: (string | number)[]) => string): string {
    if (task.fix.status === 'fix_available') {
        return task.fix.fixedVersion
            ? t('wazuh.vuln.fix_available', [task.fix.fixedVersion])
            : t('wazuh.vuln.fix_available_no_version');
    }
    if (task.fix.status === 'no_fix') return t('wazuh.vuln.no_fix');
    return t('wazuh.vuln.fix_unknown');
}

function TaskRow({
    task,
    onAccept,
}: {
    task: VulnerabilityTask;
    onAccept: (task: VulnerabilityTask) => void;
}) {
    const { t } = useTranslation();
    const toast = useToast();
    const [copied, setCopied] = useState(false);
    const copy = async () => {
        if (!task.command) return;
        try {
            await navigator.clipboard.writeText(task.command);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
        } catch {
            toast.error(t('wazuh.vuln.copy_failed'));
        }
    };
    const title =
        task.kind === 'kernel_remove'
            ? t('wazuh.vuln.kernel_remove', [task.agentName])
            : task.kind === 'kernel_reboot'
              ? t('wazuh.vuln.kernel_reboot', [task.agentName])
              : task.kind === 'kernel_update'
                ? t('wazuh.vuln.kernel_update', [task.agentName])
                : task.packageName;
    return (
        <li className="rounded-xl border border-gray-900 bg-gray-950 p-4">
            <div className="flex flex-wrap items-start gap-2">
                {task.severity ? (
                    <LevelBadge level={task.severity} />
                ) : (
                    <span className="rounded-full border border-gray-800 px-2 py-0.5 text-xs text-gray-400">
                        {t('wazuh.vuln.unrated')}
                    </span>
                )}
                <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-medium text-white">{title}</p>
                    <p className="mt-1 break-words text-xs text-gray-400">
                        {task.kind === 'package'
                            ? t('wazuh.vuln.on_device', [task.agentName])
                            : ''}{' '}
                        {task.cveIds.length > 0 ? task.cveIds.slice(0, 4).join(', ') : ''}{' '}
                        {task.cveIds.length > 4 ? t('wazuh.vuln.and_more', [task.cveIds.length - 4]) : ''}
                    </p>
                    <p className="mt-1 break-words text-xs text-gray-400">
                        {task.underEvaluation ? t('wazuh.vuln.under_evaluation') : fixText(task, t)}
                        {task.fix.needsPro ? ` · ${t('wazuh.vuln.needs_pro')}` : ''}
                        {task.scoreBase !== null ? ` · ${t('wazuh.vuln.score', [String(task.scoreBase)])}` : ''}
                    </p>
                    {task.steps.length > 0 && (
                        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-gray-400">
                            {task.steps.map((step, index) => (
                                <li key={`${step.code}:${index}`} className="break-words">
                                    {t(`wazuh.vuln.step_${step.code}`, [step.releases.join(', ')])}
                                </li>
                            ))}
                        </ul>
                    )}
                    {task.hint && (
                        <p className="mt-1 break-words text-xs text-gray-500">
                            {t(`wazuh.vuln.hint_${task.hint}`)}
                        </p>
                    )}
                    {task.kind !== 'package' && task.runningKernel && (
                        <p className="mt-1 break-words text-xs text-gray-400">
                            {t('wazuh.vuln.running_kernel', [task.runningKernel])}
                            {task.unusedKernels.length > 0
                                ? ` · ${t('wazuh.vuln.unused_kernels', [task.unusedKernels.join(', ')])}`
                                : ''}
                        </p>
                    )}
                </div>
                {task.kind === 'package' && (
                    <Button variant="secondary" size="sm" onClick={() => onAccept(task)}>
                        {t('wazuh.vuln.accept_risk')}
                    </Button>
                )}
            </div>
            {task.command && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                    <code className="min-w-0 flex-1 break-all rounded-lg border border-gray-800 bg-black/40 px-3 py-2 font-mono text-xs text-gray-200">
                        {task.command}
                    </code>
                    <Button variant="secondary" size="sm" icon={<Copy size={14} />} onClick={() => void copy()}>
                        {copied ? <Check size={14} /> : t('wazuh.vuln.copy')}
                    </Button>
                </div>
            )}
            {!task.command && !task.hint && task.kind !== 'kernel_reboot' && task.fix.status === 'fix_available' && (
                <p className="mt-2 text-xs text-gray-500">{t('wazuh.vuln.no_command')}</p>
            )}
        </li>
    );
}

export default function VulnerabilitiesCard() {
    const { t } = useTranslation();
    const askConfirm = useConfirm();
    const toast = useToast();
    const [data, setData] = useState<VulnerabilitiesResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [page, setPage] = useState(1);
    const [acceptTask, setAcceptTask] = useState<VulnerabilityTask | null>(null);
    const [reason, setReason] = useState('');
    const [days, setDays] = useState<number>(90);
    const [saving, setSaving] = useState(false);

    const load = useCallback(async (targetPage: number) => {
        setLoading(true);
        try {
            const res = await fetch(
                `/api/wazuh/vulnerabilities?page=${targetPage}&pageSize=${PAGE_SIZE}`,
                { cache: 'no-store' }
            );
            const json = (await res.json().catch(() => null)) as VulnerabilitiesResponse | null;
            if (res.ok && json && json.configured !== false) {
                setData(json);
                setPage(json.page ?? targetPage);
            }
        } catch {
            // The unavailable state below covers a failed load.
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load(1);
    }, [load]);

    const submitAccept = async () => {
        if (!acceptTask) return;
        const confirmed = await askConfirm({
            title: t('wazuh.vuln.accept_title'),
            confirmLabel: t('wazuh.vuln.accept_confirm'),
            message: (
                <div className="space-y-2">
                    <p className="break-words">
                        {t('wazuh.vuln.accept_intro', [acceptTask.packageName, acceptTask.agentName])}
                    </p>
                    <p>{t('wazuh.vuln.accept_consequence')}</p>
                    <p>{t('wazuh.vuln.accept_new_cve')}</p>
                </div>
            ),
        });
        if (!confirmed) return;
        setSaving(true);
        try {
            const res = await fetch('/api/wazuh/vulnerabilities', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    agentId: acceptTask.agentId,
                    packageName: acceptTask.packageName,
                    reason,
                    days,
                }),
            });
            if (!res.ok) {
                toast.error(t('wazuh.vuln.accept_failed'));
                return;
            }
            toast.success(t('wazuh.vuln.accept_saved'));
            setAcceptTask(null);
            setReason('');
            await load(page);
        } catch {
            toast.error(t('wazuh.vuln.accept_failed'));
        } finally {
            setSaving(false);
        }
    };

    const removeRisk = async (risk: AcceptedRisk) => {
        const confirmed = await askConfirm({
            title: t('wazuh.vuln.accept_remove_title'),
            confirmLabel: t('wazuh.vuln.accept_remove_confirm'),
            message: t('wazuh.vuln.accept_remove_intro', [risk.packageName]),
        });
        if (!confirmed) return;
        try {
            const res = await fetch(`/api/wazuh/vulnerabilities?id=${encodeURIComponent(risk.id)}`, {
                method: 'DELETE',
            });
            if (!res.ok) {
                toast.error(t('wazuh.vuln.accept_failed'));
                return;
            }
            toast.success(t('wazuh.vuln.accept_removed'));
            await load(page);
        } catch {
            toast.error(t('wazuh.vuln.accept_failed'));
        }
    };

    if (loading && !data) return <Skeleton className="h-40 rounded-xl border border-gray-900" />;

    return (
        <Card
            title={t('wazuh.vuln.title')}
            actions={
                <Button variant="secondary" size="sm" loading={loading} onClick={() => void load(page)}>
                    {t('wazuh.refresh')}
                </Button>
            }
        >
            {!data || data.available === false ? (
                <p className="break-words text-sm text-gray-400">{t('wazuh.vuln.unavailable')}</p>
            ) : data.taskCount === 0 && (data.accepted?.length ?? 0) === 0 ? (
                <p className="break-words text-sm text-gray-400">{t('wazuh.vuln.empty')}</p>
            ) : (
                <div className="space-y-4">
                    <p className="break-words text-sm text-gray-300">
                        {t('wazuh.vuln.total', [String(data.total), String(data.taskCount)])}
                        {data.incomplete ? ` · ${t('wazuh.vuln.incomplete')}` : ''}
                    </p>
                    {data.tasks.length === 0 ? (
                        <p className="text-sm text-gray-400">{t('wazuh.vuln.empty_tasks')}</p>
                    ) : (
                        <ul className="space-y-3">
                            {data.tasks.map(task => (
                                <TaskRow key={task.key} task={task} onAccept={setAcceptTask} />
                            ))}
                        </ul>
                    )}
                    {data.pageCount > 1 && (
                        <div className="flex items-center justify-between gap-2">
                            <Button
                                variant="secondary"
                                size="sm"
                                icon={<ChevronLeft size={14} />}
                                disabled={page <= 1}
                                onClick={() => void load(page - 1)}
                            >
                                {t('wazuh.vuln.previous')}
                            </Button>
                            <span className="text-xs text-gray-400">
                                {t('wazuh.vuln.page', [String(page), String(data.pageCount)])}
                            </span>
                            <Button
                                variant="secondary"
                                size="sm"
                                disabled={page >= data.pageCount}
                                onClick={() => void load(page + 1)}
                            >
                                {t('wazuh.vuln.next')}
                                <ChevronRight size={14} />
                            </Button>
                        </div>
                    )}
                    {(data.criticalAcceptedTasks?.length ?? 0) > 0 && (
                        <div>
                            <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-red-300">
                                <ShieldCheck size={15} />
                                {t('wazuh.vuln.critical_accepted_title')}
                            </h3>
                            <ul className="space-y-1">
                                {(data.criticalAcceptedTasks ?? []).map(task => (
                                    <li key={task.key} className="break-words text-xs text-gray-300">
                                        {task.packageName} · {task.agentName} · {task.cveIds.join(', ')}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                    {(data.accepted?.length ?? 0) > 0 && (
                        <div>
                            <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-white">
                                <ShieldCheck size={15} />
                                {t('wazuh.vuln.accepted_title')}
                            </h3>
                            <ul className="space-y-2">
                                {data.accepted.map(risk => (
                                    <li
                                        key={risk.id}
                                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-900 bg-gray-950 px-3 py-2"
                                    >
                                        <span className="min-w-0 break-words text-xs text-gray-300">
                                            {risk.packageName} · {t('wazuh.vuln.accepted_until', [
                                                new Date(risk.expiresAt).toLocaleDateString(),
                                            ])}{' '}
                                            · {risk.reason}
                                        </span>
                                        <Button
                                            variant="secondary"
                                            size="sm"
                                            onClick={() => void removeRisk(risk)}
                                        >
                                            {t('wazuh.vuln.accept_remove')}
                                        </Button>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                    {(data.completed?.length ?? 0) > 0 && (
                        <div>
                            <h3 className="mb-2 text-sm font-semibold text-white">
                                {t('wazuh.vuln.completed_title')}
                            </h3>
                            <ul className="space-y-1">
                                {data.completed.slice(0, 20).map(entry => (
                                    <li key={entry.key} className="flex items-center gap-2 text-xs text-gray-400">
                                        <Check size={13} className="text-emerald-300" />
                                        <span className="break-words">
                                            {entry.packageName} ·{' '}
                                            {t('wazuh.vuln.completed_on', [
                                                new Date(entry.resolvedAt).toLocaleDateString(),
                                            ])}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>
            )}

            <Modal
                open={acceptTask !== null}
                onClose={() => setAcceptTask(null)}
                title={t('wazuh.vuln.accept_title')}
                footer={
                    <Button
                        variant="primary"
                        loading={saving}
                        disabled={!reason.trim()}
                        onClick={() => void submitAccept()}
                    >
                        {t('wazuh.vuln.accept_confirm')}
                    </Button>
                }
            >
                {acceptTask && (
                    <div className="space-y-3 text-sm text-gray-300">
                        <p className="break-words">
                            {t('wazuh.vuln.accept_intro', [acceptTask.packageName, acceptTask.agentName])}
                        </p>
                        <p>{t('wazuh.vuln.accept_consequence')}</p>
                        <label className="block text-xs text-gray-400">
                            {t('wazuh.vuln.accept_reason')}
                            <Textarea
                                value={reason}
                                onChange={event => setReason(event.target.value)}
                                maxLength={200}
                            />
                        </label>
                        <label className="block text-xs text-gray-400">
                            {t('wazuh.vuln.accept_days')}
                            <select
                                value={days}
                                onChange={event => setDays(Number(event.target.value))}
                                className="mt-1 w-full rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-sm text-white"
                            >
                                <option value={30}>{t('wazuh.vuln.days_30')}</option>
                                <option value={90}>{t('wazuh.vuln.days_90')}</option>
                                <option value={180}>{t('wazuh.vuln.days_180')}</option>
                            </select>
                        </label>
                    </div>
                )}
            </Modal>
        </Card>
    );
}
