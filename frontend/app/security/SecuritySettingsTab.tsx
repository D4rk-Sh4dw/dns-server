'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, ShieldCheck } from 'lucide-react';

import { Badge, Button, Card, EmptyState, Input, Select, Skeleton, Switch, Textarea } from '../components/ui';
import { useConfirm } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';
import { useTranslation } from '@/lib/i18n-context';
import type { Detector, SecurityConfig, SecurityOverview, Severity } from './types';
import {
    detectorDescription,
    detectorLabel,
    errorMessage,
    severityLabel,
} from './helpers';

interface SecuritySettingsTabProps {
    config: SecurityConfig | null;
    overview: SecurityOverview | null;
    loading: boolean;
    error: string | null;
    onReload: () => Promise<void>;
}

interface FormState {
    enabled: boolean;
    detectors: Record<Detector, boolean>;
    learningDays: string;
    quietDeviceMaxDomains: string;
    burstThreshold: string;
    retentionDays: string;
    notifyMinSeverity: Severity;
    ignoredIps: string;
}

const DETECTOR_ORDER: readonly Detector[] = [
    'malware',
    'bypass',
    'tunneling',
    'anomaly',
    'newDomains',
    'opnsenseIds',
    'opnsenseFirewall',
];

const ERROR_CODES = [
    'invalid_learning_days',
    'invalid_quiet_limit',
    'invalid_burst_threshold',
    'invalid_retention',
    'invalid_severity',
    'invalid_ip',
];

function toForm(config: SecurityConfig): FormState {
    return {
        enabled: config.enabled,
        detectors: { ...config.detectors },
        learningDays: String(config.learningDays),
        quietDeviceMaxDomains: String(config.quietDeviceMaxDomains),
        burstThreshold: String(config.burstThreshold),
        retentionDays: String(config.retentionDays),
        notifyMinSeverity: config.notifyMinSeverity,
        ignoredIps: config.ignoredIps.join('\n'),
    };
}

function errorText(code: string, t: (key: string, args?: (string | number)[]) => string): string {
    if (ERROR_CODES.includes(code)) return t(`security.settings.error.${code}`);
    return t('security.settings.save_failed');
}

export default function SecuritySettingsTab({
    config,
    overview,
    loading,
    error,
    onReload,
}: SecuritySettingsTabProps) {
    const { t } = useTranslation();
    const toast = useToast();
    const askConfirm = useConfirm();

    const [form, setForm] = useState<FormState | null>(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        setForm(config ? toForm(config) : null);
    }, [config]);

    if (loading && !config) {
        return (
            <div className="space-y-3">
                <Skeleton className="h-24 rounded-xl border border-gray-900" />
                <Skeleton className="h-72 rounded-xl border border-gray-900" />
                <Skeleton className="h-48 rounded-xl border border-gray-900" />
            </div>
        );
    }

    if (!config || !form) {
        return (
            <Card>
                <EmptyState
                    icon={<AlertTriangle size={32} />}
                    title={t('security.settings.load_failed')}
                    description={error ?? t('common.error')}
                    action={
                        <Button variant="secondary" onClick={() => void onReload()}>
                            {t('common.retry')}
                        </Button>
                    }
                />
            </Card>
        );
    }

    const update = (patch: Partial<FormState>) => {
        setForm(prev => (prev ? { ...prev, ...patch } : prev));
    };

    const dirty = JSON.stringify(form) !== JSON.stringify(toForm(config));

    const toggleMonitor = async (checked: boolean) => {
        if (!checked) {
            const confirmed = await askConfirm({
                title: t('security.settings.turn_off_title'),
                message: t('security.settings.turn_off_message'),
                confirmLabel: t('security.settings.turn_off_confirm'),
                danger: true,
            });
            if (!confirmed) return;
        }
        update({ enabled: checked });
    };

    const toggleDetector = async (detector: Detector, checked: boolean) => {
        if (!checked && detector === 'newDomains') {
            const confirmed = await askConfirm({
                title: t('security.settings.turn_off_new_domains_title'),
                message: t('security.settings.turn_off_new_domains_message'),
                confirmLabel: t('security.settings.turn_off_confirm'),
                danger: true,
            });
            if (!confirmed) return;
        }
        update({ detectors: { ...form.detectors, [detector]: checked } });
    };

    const handleSave = async () => {
        setSaving(true);
        try {
            const res = await fetch('/api/security/config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    enabled: form.enabled,
                    detectors: form.detectors,
                    learningDays: Number(form.learningDays),
                    quietDeviceMaxDomains: Number(form.quietDeviceMaxDomains),
                    burstThreshold: Number(form.burstThreshold),
                    retentionDays: Number(form.retentionDays),
                    notifyMinSeverity: form.notifyMinSeverity,
                    ignoredIps: form.ignoredIps
                        .split('\n')
                        .map(line => line.trim())
                        .filter(Boolean),
                }),
            });
            const data = (await res.json().catch(() => null)) as { error?: string } | null;
            if (!res.ok) {
                throw new Error(errorText(String(data?.error ?? ''), t));
            }
            await onReload();
            toast.success(t('security.settings.saved'));
        } catch (err) {
            toast.error(errorMessage(err, t('security.settings.save_failed')));
        } finally {
            setSaving(false);
        }
    };

    const opnsenseStatus = (detector: Detector) => {
        if (detector === 'opnsenseIds') return overview?.status.opnsenseIds;
        if (detector === 'opnsenseFirewall') return overview?.status.opnsenseFirewall;
        return undefined;
    };

    return (
        <div className="space-y-5">
            <Card title={t('security.settings.monitor_title')}>
                <div className="space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-gray-800 bg-gray-800/50 p-4">
                        <div className="min-w-0">
                            <p className="font-medium text-white">
                                {t('security.settings.enabled')}
                            </p>
                            <p className="text-xs text-gray-500">
                                {t('security.settings.enabled_desc')}
                            </p>
                        </div>
                        <Switch
                            checked={form.enabled}
                            disabled={saving}
                            onCheckedChange={checked => void toggleMonitor(checked)}
                            ariaLabel={t('security.settings.enabled')}
                        />
                    </div>

                    <div className="space-y-3">
                        <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-400">
                            {t('security.settings.detectors_title')}
                        </h3>
                        {DETECTOR_ORDER.map(detector => {
                            const status = opnsenseStatus(detector);
                            return (
                                <div
                                    key={detector}
                                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-800 bg-gray-800/40 p-3"
                                >
                                    <div className="min-w-0">
                                        <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-white">
                                            {detectorLabel(detector, t)}
                                            {status && (
                                                <Badge
                                                    variant={
                                                        status === 'ok'
                                                            ? 'success'
                                                            : status === 'error'
                                                              ? 'danger'
                                                              : 'neutral'
                                                    }
                                                >
                                                    {t(
                                                        `security.settings.opnsense_${status}`
                                                    )}
                                                </Badge>
                                            )}
                                        </p>
                                        <p className="text-xs text-gray-500">
                                            {detectorDescription(detector, t)}
                                        </p>
                                    </div>
                                    <Switch
                                        checked={form.detectors[detector]}
                                        disabled={saving}
                                        onCheckedChange={checked =>
                                            void toggleDetector(detector, checked)
                                        }
                                        ariaLabel={detectorLabel(detector, t)}
                                    />
                                </div>
                            );
                        })}
                    </div>

                    {(form.detectors.opnsenseIds || form.detectors.opnsenseFirewall) && (
                        <div className="flex items-start gap-2 rounded-lg border border-blue-900/60 bg-blue-950/30 px-4 py-3 text-xs text-blue-200">
                            <ShieldCheck size={16} className="mt-0.5 flex-shrink-0" />
                            <p className="break-words">{t('security.settings.opnsense_hint')}</p>
                        </div>
                    )}
                </div>
            </Card>

            <Card title={t('security.settings.limits_title')}>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Input
                        label={t('security.settings.learning_days')}
                        hint={t('security.settings.learning_days_hint')}
                        type="number"
                        min={1}
                        max={30}
                        value={form.learningDays}
                        disabled={saving}
                        onChange={event => update({ learningDays: event.target.value })}
                    />
                    <Input
                        label={t('security.settings.quiet_limit')}
                        hint={t('security.settings.quiet_limit_hint')}
                        type="number"
                        min={5}
                        max={200}
                        value={form.quietDeviceMaxDomains}
                        disabled={saving}
                        onChange={event =>
                            update({ quietDeviceMaxDomains: event.target.value })
                        }
                    />
                    <Input
                        label={t('security.settings.burst_threshold')}
                        hint={t('security.settings.burst_threshold_hint')}
                        type="number"
                        min={10}
                        max={500}
                        value={form.burstThreshold}
                        disabled={saving}
                        onChange={event => update({ burstThreshold: event.target.value })}
                    />
                    <Input
                        label={t('security.settings.retention_days')}
                        hint={t('security.settings.retention_days_hint')}
                        type="number"
                        min={1}
                        max={365}
                        value={form.retentionDays}
                        disabled={saving}
                        onChange={event => update({ retentionDays: event.target.value })}
                    />
                    <Select
                        label={t('security.settings.notify_severity')}
                        hint={t('security.settings.notify_severity_hint')}
                        value={form.notifyMinSeverity}
                        disabled={saving}
                        onChange={event =>
                            update({ notifyMinSeverity: event.target.value as Severity })
                        }
                    >
                        {(['high', 'medium', 'low'] as const).map(severity => (
                            <option key={severity} value={severity}>
                                {severityLabel(severity, t)}
                            </option>
                        ))}
                    </Select>
                    <div className="sm:col-span-2">
                        <Textarea
                            label={t('security.settings.ignored_ips')}
                            hint={t('security.settings.ignored_ips_hint')}
                            rows={4}
                            value={form.ignoredIps}
                            disabled={saving}
                            placeholder={'192.168.1.2\nfd00::2'}
                            onChange={event => update({ ignoredIps: event.target.value })}
                        />
                    </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
                    <Button
                        variant="primary"
                        loading={saving}
                        disabled={!dirty || saving}
                        onClick={handleSave}
                    >
                        {saving ? t('security.settings.saving') : t('security.settings.save')}
                    </Button>
                </div>
            </Card>
        </div>
    );
}
