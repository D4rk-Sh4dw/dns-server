'use client';

import { useCallback, useEffect, useState } from 'react';
import { Plus, Siren, Trash2 } from 'lucide-react';

import { Badge, Button, Card, Input, Select, Switch } from '../components/ui';
import Modal from '../components/ui/Modal';
import { useConfirm } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';
import { useTranslation } from '@/lib/i18n-context';
import { INCIDENT_TYPES, type IncidentType, type Severity } from '@/lib/security-types';
import { isAllowedCombination } from '@/lib/response-rules';
import { deviceDisplayName, primaryAddress } from '../devices/helpers';
import {
    automationErrorKey,
    automationLogReasonKey,
    errorMessage,
    getJson,
    incidentTypeLabel,
    severityLabel,
} from './helpers';

interface RuleView {
    id: string;
    name: string;
    mode: 'dryRun' | 'active';
    incidentTypes: IncidentType[];
    minSeverity: Severity;
    deviceKey: string | null;
    subjectContains: string;
    action: 'deviceInternet' | 'deviceDns' | 'remoteIp' | 'wazuhBlockIp';
    minutes: 60 | 480 | 1440;
    createdAt: number;
    activatedAt: number | null;
}

interface LogEntryView {
    id: string;
    incidentId: string;
    ruleId: string;
    ruleName: string;
    action: RuleView['action'];
    minutes: number;
    status: 'started' | 'dryRun' | 'applied' | 'refused' | 'error' | 'limit' | 'unknown';
    value: string | null;
    code: string | null;
    startedAt: number;
    finishedAt: number | null;
}

interface AutomationData {
    config: { version: 1; enabled: boolean; enabledAt: number | null; rules: RuleView[] };
    log: LogEntryView[];
    nextAllowed: { remainingHour: number; remainingDay: number };
    activeAutomaticBlocks: number;
}

interface KnownDevice {
    key: string;
    customName: string;
    observedName: string;
    ips: Array<{ address: string; lastSeen: number }>;
}

/** Allowed incident types, derived from the server's combination rule. */
function allowedTypesFor(action: RuleView['action']): IncidentType[] {
    return INCIDENT_TYPES.filter(type => isAllowedCombination(action, [type], 'medium'));
}

function actionKey(action: RuleView['action']): string {
    return `security.automation.action_${action === 'deviceInternet' ? 'device_internet' : action === 'deviceDns' ? 'device_dns' : action === 'remoteIp' ? 'remote_ip' : 'wazuh_block_ip'}`;
}

function durationLabel(minutes: number, t: (key: string) => string): string {
    return t(`security.automation.duration_${minutes}`);
}

function ruleSentence(rule: RuleView, t: (key: string, args?: (string | number)[]) => string): string {
    const typeText = rule.incidentTypes.map(type => incidentTypeLabel(type, t)).join(', ');
    return t('security.automation.sentence', [
        typeText,
        severityLabel(rule.minSeverity, t),
        t(actionKey(rule.action)),
        durationLabel(rule.minutes, t),
    ]);
}

function logSentence(
    entry: LogEntryView,
    t: (key: string, args?: (string | number)[]) => string
): string {
    const duration = durationLabel(entry.minutes, t);
    switch (entry.status) {
        case 'dryRun':
            return t('security.automation.log_dry_run', [entry.value ?? '', duration, entry.ruleName]);
        case 'applied':
            return t('security.automation.log_applied', [entry.value ?? '', duration, entry.ruleName]);
        case 'refused':
            return t('security.automation.log_refused', [
                entry.value ?? '',
                entry.ruleName,
                t(automationLogReasonKey(entry.code)),
            ]);
        case 'limit':
            return t('security.automation.log_limit', [
                entry.ruleName,
                t(automationLogReasonKey(entry.code)),
            ]);
        case 'unknown':
            return t('security.automation.log_unknown', [entry.ruleName]);
        case 'error':
            return t('security.automation.log_error', [
                entry.ruleName,
                t(automationLogReasonKey(entry.code)),
            ]);
        default:
            return t('security.automation.log_started', [entry.ruleName]);
    }
}

export default function AutomationTab() {
    const { t } = useTranslation();
    const toast = useToast();
    const askConfirm = useConfirm();
    const [data, setData] = useState<AutomationData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [editing, setEditing] = useState<RuleView | 'new' | null>(null);

    const load = useCallback(async () => {
        try {
            const result = (await getJson('/api/security/automation')) as AutomationData;
            setData(result);
            setError(null);
        } catch (err) {
            setError(errorMessage(err, t('security.automation.load_failed')));
        } finally {
            setLoading(false);
        }
    }, [t]);

    useEffect(() => {
        void load();
    }, [load]);

    const save = async (body: Record<string, unknown>): Promise<boolean> => {
        setBusy(true);
        try {
            const res = await fetch('/api/security/automation', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            const result = (await res.json().catch(() => null)) as
                | (AutomationData & { error?: unknown })
                | null;
            if (!res.ok || !result?.config) {
                toast.error(
                    t(automationErrorKey(typeof result?.error === 'string' ? result.error : null))
                );
                return false;
            }
            await load();
            return true;
        } catch {
            toast.error(t('security.automation.save_failed'));
            return false;
        } finally {
            setBusy(false);
        }
    };

    const toggleMaster = async (enable: boolean) => {
        if (!data) return;
        const confirmed = await askConfirm({
            title: enable ? t('security.automation.enable') : t('security.automation.disable'),
            message: t(
                enable ? 'security.automation.enable_confirm' : 'security.automation.disable_confirm'
            ),
            confirmLabel: enable ? t('security.automation.enable') : t('security.automation.disable'),
            danger: !enable,
        });
        if (!confirmed) return;
        await save({
            enabled: enable,
            rules: data.config.rules,
            ...(enable ? { confirmEnable: true } : {}),
        });
    };

    const setRuleMode = async (rule: RuleView, mode: 'dryRun' | 'active') => {
        if (!data) return;
        if (mode === 'active') {
            const confirmed = await askConfirm({
                title: t('security.automation.activate'),
                message: t('security.automation.activate_confirm'),
                confirmLabel: t('security.automation.activate'),
                danger: true,
            });
            if (!confirmed) return;
        }
        await save({
            enabled: data.config.enabled,
            rules: data.config.rules.map(candidate =>
                candidate.id === rule.id ? { ...candidate, mode } : candidate
            ),
            ...(mode === 'active' ? { confirmActivation: true } : {}),
        });
    };

    const deleteRule = async (rule: RuleView) => {
        if (!data) return;
        const confirmed = await askConfirm({
            title: t('security.automation.delete'),
            message: t('security.automation.delete_confirm'),
            confirmLabel: t('security.automation.delete'),
            danger: true,
        });
        if (!confirmed) return;
        await save({
            enabled: data.config.enabled,
            rules: data.config.rules.filter(candidate => candidate.id !== rule.id),
        });
    };

    const emergencyStop = async () => {
        const confirmed = await askConfirm({
            title: t('security.automation.emergency'),
            message: t('security.automation.emergency_confirm'),
            confirmLabel: t('security.automation.emergency'),
            danger: true,
        });
        if (!confirmed) return;
        setBusy(true);
        try {
            const res = await fetch('/api/security/automation', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ emergencyStop: true }),
            });
            const result = (await res.json().catch(() => null)) as {
                removed?: number;
                failed?: number;
            } | null;
            if (!res.ok) {
                toast.error(t('security.automation.save_failed'));
                return;
            }
            const removed = result?.removed ?? 0;
            const failed = result?.failed ?? 0;
            if (failed > 0) {
                toast.error(t('security.automation.emergency_failed', [removed, failed]));
            } else {
                toast.success(t('security.automation.emergency_done', [removed]));
            }
            await load();
        } catch {
            toast.error(t('security.automation.save_failed'));
        } finally {
            setBusy(false);
        }
    };

    if (loading && !data) {
        return <p className="text-sm text-gray-400">{t('security.automation.load_failed')}</p>;
    }
    if (!data) {
        return (
            <Card>
                <p className="break-words text-sm text-gray-400">{error ?? t('security.automation.load_failed')}</p>
            </Card>
        );
    }

    return (
        <div className="space-y-4">
            <Card>
                <p className="text-base font-semibold text-white">
                    {t(data.config.enabled ? 'security.automation.state_on' : 'security.automation.state_off')}
                </p>
                <p className="mt-1 text-xs text-gray-400">
                    {t('security.automation.master_hint')} {t('security.automation.account_lock_note')}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                    <Switch
                        checked={data.config.enabled}
                        disabled={busy}
                        onCheckedChange={checked => void toggleMaster(checked)}
                        ariaLabel={t('security.automation.state_off')}
                    />
                    <Button variant="secondary" size="sm" disabled={busy} onClick={() => void toggleMaster(!data.config.enabled)}>
                        {t(data.config.enabled ? 'security.automation.disable' : 'security.automation.enable')}
                    </Button>
                    <span className="text-xs text-gray-400">
                        {t('security.automation.next_allowed', [
                            data.nextAllowed.remainingHour,
                            data.nextAllowed.remainingDay,
                        ])}
                    </span>
                </div>
            </Card>

            {(data.config.enabled || (data.activeAutomaticBlocks ?? 0) > 0) && (
                <div>
                    <Button
                        variant="danger"
                        icon={<Siren size={14} />}
                        disabled={busy}
                        onClick={() => void emergencyStop()}
                    >
                        {t('security.automation.emergency')}
                    </Button>
                </div>
            )}

            <Card>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-white">{t('security.automation.rules_title')}</h2>
                    <Button
                        variant="secondary"
                        size="sm"
                        icon={<Plus size={14} />}
                        disabled={busy}
                        onClick={() => setEditing('new')}
                    >
                        {t('security.automation.add_rule')}
                    </Button>
                </div>
                {data.config.rules.length === 0 ? (
                    <p className="text-sm text-gray-500">{t('security.automation.no_rules')}</p>
                ) : (
                    <ul className="space-y-2">
                        {data.config.rules.map(rule => (
                            <li
                                key={rule.id}
                                className="rounded-lg border border-gray-900 bg-gray-950/60 p-3"
                            >
                                <div className="flex flex-wrap items-center gap-2">
                                    <Badge variant={rule.mode === 'active' ? 'success' : 'warning'}>
                                        {t(
                                            rule.mode === 'active'
                                                ? 'security.automation.active'
                                                : 'security.automation.dry_run'
                                        )}
                                    </Badge>
                                    <span className="min-w-0 break-words text-sm font-medium text-white">
                                        {rule.name}
                                    </span>
                                </div>
                                <p className="mt-1 break-words text-xs text-gray-400">
                                    {ruleSentence(rule, t)}
                                </p>
                                <div className="mt-2 flex flex-wrap items-center gap-2">
                                    {rule.mode === 'dryRun' ? (
                                        <Button variant="secondary" size="sm" disabled={busy} onClick={() => void setRuleMode(rule, 'active')}>
                                            {t('security.automation.activate')}
                                        </Button>
                                    ) : (
                                        <Button variant="ghost" size="sm" disabled={busy} onClick={() => void setRuleMode(rule, 'dryRun')}>
                                            {t('security.automation.deactivate')}
                                        </Button>
                                    )}
                                    <Button variant="ghost" size="sm" disabled={busy} onClick={() => setEditing(rule)}>
                                        {t('security.automation.edit')}
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        icon={<Trash2 size={14} />}
                                        disabled={busy}
                                        onClick={() => void deleteRule(rule)}
                                    >
                                        {t('security.automation.delete')}
                                    </Button>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </Card>

            <Card>
                <h2 className="mb-2 text-sm font-semibold text-white">
                    {t('security.automation.log_title')}
                </h2>
                {data.log.length === 0 ? (
                    <p className="text-sm text-gray-500">{t('security.automation.log_empty')}</p>
                ) : (
                    <ul className="space-y-1">
                        {data.log.map(entry => (
                            <li key={entry.id} className="break-words text-xs text-gray-400">
                                {logSentence(entry, t)}
                            </li>
                        ))}
                    </ul>
                )}
            </Card>

            {editing && (
                <RuleDialog
                    initial={editing === 'new' ? null : editing}
                    currentRules={data.config.rules}
                    enabled={data.config.enabled}
                    onClose={() => setEditing(null)}
                    onSave={async body => {
                        if (await save(body)) setEditing(null);
                    }}
                />
            )}
        </div>
    );
}

function RuleDialog({
    initial,
    currentRules,
    enabled,
    onClose,
    onSave,
}: {
    initial: RuleView | null;
    currentRules: RuleView[];
    enabled: boolean;
    onClose: () => void;
    onSave: (body: Record<string, unknown>) => Promise<void>;
}) {
    const { t } = useTranslation();
    const [name, setName] = useState(initial?.name ?? '');
    const [action, setAction] = useState<RuleView['action']>(initial?.action ?? 'deviceInternet');
    const [types, setTypes] = useState<IncidentType[]>(initial?.incidentTypes ?? ['ids']);
    const [minSeverity, setMinSeverity] = useState<Severity>(initial?.minSeverity ?? 'high');
    const [deviceKey, setDeviceKey] = useState(initial?.deviceKey ?? '');
    const [subjectContains, setSubjectContains] = useState(initial?.subjectContains ?? '');
    const [minutes, setMinutes] = useState<number>(initial?.minutes ?? 60);
    const [devices, setDevices] = useState<KnownDevice[]>([]);

    useEffect(() => {
        let cancelled = false;
        getJson('/api/devices')
            .then(data => {
                if (cancelled) return;
                const rows = (data as { devices?: unknown } | null)?.devices;
                if (!Array.isArray(rows)) return;
                const parsed: KnownDevice[] = [];
                for (const row of rows) {
                    if (!row || typeof row !== 'object') continue;
                    const entry = row as Record<string, unknown>;
                    if (typeof entry.key !== 'string' || !entry.key) continue;
                    parsed.push({
                        key: entry.key,
                        customName: typeof entry.customName === 'string' ? entry.customName : '',
                        observedName:
                            typeof entry.observedName === 'string' ? entry.observedName : '',
                        ips: Array.isArray(entry.ips)
                            ? entry.ips
                                  .filter(
                                      (ip): ip is { address: string; lastSeen?: unknown } =>
                                          !!ip &&
                                          typeof ip === 'object' &&
                                          typeof (ip as { address?: unknown }).address === 'string'
                                  )
                                  .map(ip => ({
                                      address: ip.address,
                                      lastSeen:
                                          typeof ip.lastSeen === 'number' ? ip.lastSeen : 0,
                                  }))
                            : [],
                    });
                }
                setDevices(parsed);
            })
            .catch(() => {
                // The select then only offers "all devices".
            });
        return () => {
            cancelled = true;
        };
    }, []);

    const allowed = allowedTypesFor(action);
    const effectiveTypes = types.filter(type => allowed.includes(type));

    const handleActionChange = (nextAction: RuleView['action']) => {
        setAction(nextAction);
        // Exactly one allowed type: preselect it. remoteIp never uses 'low'.
        const nextAllowed = allowedTypesFor(nextAction);
        if (nextAllowed.length === 1) setTypes(nextAllowed);
        if (nextAction === 'remoteIp' && minSeverity === 'low') setMinSeverity('high');
    };

    const submit = async () => {
        const rules = currentRules.map(rule =>
            rule.id === initial?.id
                ? { ...rule, name, action, incidentTypes: effectiveTypes, minSeverity, deviceKey: deviceKey || null, subjectContains, minutes }
                : rule
        );
        if (!initial) {
            rules.push({
                name,
                mode: 'dryRun',
                incidentTypes: effectiveTypes,
                minSeverity,
                deviceKey: deviceKey || null,
                subjectContains,
                action,
                minutes,
            } as unknown as RuleView);
        }
        await onSave({ enabled, rules });
    };

    return (
        <Modal
            open
            onClose={onClose}
            title={initial ? t('security.automation.edit') : t('security.automation.add_rule')}
            footer={
                <>
                    <Button variant="ghost" onClick={onClose}>
                        {t('security.automation.form_cancel')}
                    </Button>
                    <Button onClick={() => void submit()}>{t('security.automation.form_save')}</Button>
                </>
            }
        >
            <div className="space-y-3">
                <label className="block text-xs text-gray-400">
                    {t('security.automation.form_name')}
                    <Input className="mt-1" value={name} onChange={event => setName(event.target.value)} />
                </label>
                <label className="block text-xs text-gray-400">
                    {t('security.automation.form_action')}
                    <Select
                        className="mt-1"
                        value={action}
                        onChange={event => handleActionChange(event.target.value as RuleView['action'])}
                    >
                        <option value="deviceInternet">{t('security.automation.action_device_internet')}</option>
                        <option value="deviceDns">{t('security.automation.action_device_dns')}</option>
                        <option value="remoteIp">{t('security.automation.action_remote_ip')}</option>
                        <option value="wazuhBlockIp">{t('security.automation.action_wazuh_block_ip')}</option>
                    </Select>
                </label>
                <fieldset>
                    <legend className="text-xs text-gray-400">{t('security.automation.form_types')}</legend>
                    <div className="mt-1 space-y-1">
                        {allowed.map(type => (
                            <label key={type} className="flex items-center gap-2 text-xs text-gray-300">
                                <input
                                    type="checkbox"
                                    checked={effectiveTypes.includes(type)}
                                    onChange={event =>
                                        setTypes(
                                            event.target.checked
                                                ? [...effectiveTypes, type]
                                                : effectiveTypes.filter(candidate => candidate !== type)
                                        )
                                    }
                                />
                                {incidentTypeLabel(type, t)}
                            </label>
                        ))}
                    </div>
                </fieldset>
                <label className="block text-xs text-gray-400">
                    {t('security.automation.form_severity')}
                    <Select className="mt-1" value={minSeverity} onChange={event => setMinSeverity(event.target.value as Severity)}>
                        {action !== 'remoteIp' && (
                            <option value="low">{t('security.severity.low')}</option>
                        )}
                        <option value="medium">{t('security.severity.medium')}</option>
                        <option value="high">{t('security.severity.high')}</option>
                    </Select>
                </label>
                <label className="block text-xs text-gray-400">
                    {t('security.automation.form_device')}
                    <Select
                        className="mt-1"
                        value={deviceKey}
                        onChange={event => setDeviceKey(event.target.value)}
                    >
                        <option value="">{t('security.automation.all_devices')}</option>
                        {devices.map(device => {
                            const name = deviceDisplayName(device);
                            const address = primaryAddress(device);
                            return (
                                <option key={device.key} value={device.key}>
                                    {address ? `${name} (${address})` : name}
                                </option>
                            );
                        })}
                        {deviceKey && !devices.some(device => device.key === deviceKey) && (
                            <option value={deviceKey}>{deviceKey}</option>
                        )}
                    </Select>
                </label>
                <label className="block text-xs text-gray-400">
                    {t('security.automation.form_subject')}
                    <Input className="mt-1" value={subjectContains} onChange={event => setSubjectContains(event.target.value)} />
                </label>
                <label className="block text-xs text-gray-400">
                    {t('security.automation.form_duration')}
                    <Select className="mt-1" value={minutes} onChange={event => setMinutes(Number(event.target.value))}>
                        {[60, 480, 1440].map(duration => (
                            <option key={duration} value={duration}>
                                {durationLabel(duration, t)}
                            </option>
                        ))}
                    </Select>
                </label>
                <p className="text-xs text-gray-500">
                    {t('security.automation.master_hint')}
                </p>
            </div>
        </Modal>
    );
}
