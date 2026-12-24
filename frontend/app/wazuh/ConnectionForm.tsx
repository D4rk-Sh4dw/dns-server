'use client';

import { useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';

import { Button, Card, Input, Switch, Textarea } from '../components/ui';
import { useToast } from '../components/ui/Toast';
import { useTranslation } from '@/lib/i18n-context';
import type { PublicConfig, TestResponse, WazuhPart } from './types';
import { wazuhErrorText } from './helpers';

interface ConnectionFormProps {
    initial: PublicConfig;
    mode: 'setup' | 'connection';
    onSaved: (config: PublicConfig) => void;
}

interface FormState {
    apiUrl: string;
    apiUser: string;
    apiPassword: string;
    indexerUrl: string;
    indexerUser: string;
    indexerPassword: string;
    caPem: string;
    skipTlsVerify: boolean;
    agentAddress: string;
    dashboardUrl: string;
}

function toForm(config: PublicConfig): FormState {
    return {
        apiUrl: config.apiUrl,
        apiUser: config.apiUser,
        apiPassword: '',
        indexerUrl: config.indexerUrl,
        indexerUser: config.indexerUser,
        indexerPassword: '',
        caPem: '',
        skipTlsVerify: config.skipTlsVerify,
        agentAddress: config.agentAddress,
        dashboardUrl: config.dashboardUrl ?? '',
    };
}

function PartResult({
    label,
    part,
    skipped,
}: {
    label: string;
    part: WazuhPart;
    skipped?: boolean;
}) {
    const { t } = useTranslation();
    if (part.ok) {
        return (
            <p className="flex items-center gap-2 text-sm text-emerald-300">
                <CheckCircle2 size={16} />
                <span className="break-words">
                    {label}: {t('wazuh.test_ok')}
                    {part.apiVersion ? ` (${part.apiVersion})` : ''}
                </span>
            </p>
        );
    }
    return (
        <p className="flex items-start gap-2 text-sm text-red-300">
            <XCircle size={16} className="mt-0.5 flex-shrink-0" />
            <span className="break-words">
                {label}:{' '}
                {skipped
                    ? t('wazuh.setup.indexer_skipped')
                    : wazuhErrorText(part.code ?? 'invalid_response', t)}
            </span>
        </p>
    );
}

/** Connection fields, connection test and save. Shared by setup and settings. */
export default function ConnectionForm({ initial, mode, onSaved }: ConnectionFormProps) {
    const { t } = useTranslation();
    const toast = useToast();

    const [form, setForm] = useState<FormState>(() => toForm(initial));
    const [testing, setTesting] = useState(false);
    const [saving, setSaving] = useState(false);
    const [result, setResult] = useState<TestResponse | null>(null);
    const [error, setError] = useState<string | null>(null);

    const update = (patch: Partial<FormState>) => {
        setForm(prev => ({ ...prev, ...patch }));
    };

    const payload = () => {
        const body: Record<string, unknown> = {
            apiUrl: form.apiUrl.trim(),
            apiUser: form.apiUser.trim(),
            apiPassword: form.apiPassword,
            indexerUrl: form.indexerUrl.trim(),
            indexerUser: form.indexerUser.trim(),
            indexerPassword: form.indexerPassword,
            skipTlsVerify: form.skipTlsVerify,
            agentAddress: form.agentAddress.trim(),
            dashboardUrl: form.dashboardUrl.trim(),
        };
        if (form.caPem.trim()) body.caPem = form.caPem.trim();
        return body;
    };

    const test = async () => {
        setTesting(true);
        setError(null);
        setResult(null);
        try {
            const res = await fetch('/api/wazuh/test', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload()),
            });
            const data = (await res.json().catch(() => null)) as
                | (TestResponse & { error?: string })
                | null;
            if (!res.ok) {
                setError(wazuhErrorText(String(data?.error ?? ''), t));
                return;
            }
            setResult(data ?? null);
        } catch {
            setError(t('wazuh.save_failed'));
        } finally {
            setTesting(false);
        }
    };

    const save = async () => {
        setSaving(true);
        setError(null);
        try {
            const res = await fetch('/api/wazuh/config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload()),
            });
            const data = (await res.json().catch(() => null)) as
                | (PublicConfig & { error?: string })
                | null;
            if (!res.ok) {
                setError(wazuhErrorText(String(data?.error ?? ''), t));
                return;
            }
            setForm(prev => ({ ...prev, apiPassword: '', indexerPassword: '', caPem: '' }));
            toast.success(t('wazuh.connection.saved'));
            if (data) onSaved(data);
        } catch {
            setError(t('wazuh.save_failed'));
        } finally {
            setSaving(false);
        }
    };

    const managerFields = (
        <>
            <Input
                label={t('wazuh.field.api_url')}
                hint={t('wazuh.field.api_url_hint')}
                value={form.apiUrl}
                placeholder="https://192.168.1.20:55000"
                disabled={saving}
                onChange={event => update({ apiUrl: event.target.value })}
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                    label={t('wazuh.field.api_user')}
                    value={form.apiUser}
                    autoComplete="off"
                    disabled={saving}
                    onChange={event => update({ apiUser: event.target.value })}
                />
                <Input
                    label={t('wazuh.field.api_password')}
                    hint={initial.hasApiPassword ? t('wazuh.field.secret_saved') : undefined}
                    type="password"
                    autoComplete="new-password"
                    value={form.apiPassword}
                    disabled={saving}
                    onChange={event => update({ apiPassword: event.target.value })}
                />
            </div>
        </>
    );

    const tlsFields = (
        <>
            <Textarea
                label={t('wazuh.field.ca_pem')}
                hint={
                    initial.hasCa ? t('wazuh.field.ca_pem_saved') : t('wazuh.field.ca_pem_hint')
                }
                rows={4}
                value={form.caPem}
                placeholder="-----BEGIN CERTIFICATE-----"
                disabled={saving}
                onChange={event => update({ caPem: event.target.value })}
            />
            <p className="text-xs text-gray-500">{t('wazuh.setup.ca_vs_skip')}</p>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-800 bg-gray-800/40 p-3">
                <div className="min-w-0">
                    <p className="text-sm font-medium text-white">{t('wazuh.field.skip_tls')}</p>
                    <p className="text-xs text-gray-500">{t('wazuh.setup.ca_explained')}</p>
                </div>
                <Switch
                    checked={form.skipTlsVerify}
                    disabled={saving}
                    onCheckedChange={checked => update({ skipTlsVerify: checked })}
                    ariaLabel={t('wazuh.field.skip_tls')}
                />
            </div>
            {form.skipTlsVerify && (
                <p className="rounded-lg border border-amber-900/60 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
                    {t('wazuh.setup.skip_tls_warning')}
                </p>
            )}
        </>
    );

    const indexerFields = (
        <>
            <Input
                label={t('wazuh.field.indexer_url')}
                hint={`${t('wazuh.field.indexer_url_hint')} ${t('wazuh.setup.indexer_skip')}`}
                value={form.indexerUrl}
                placeholder="https://192.168.1.20:9200"
                disabled={saving}
                onChange={event => update({ indexerUrl: event.target.value })}
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                    label={t('wazuh.field.indexer_user')}
                    value={form.indexerUser}
                    autoComplete="off"
                    disabled={saving}
                    onChange={event => update({ indexerUser: event.target.value })}
                />
                <Input
                    label={t('wazuh.field.indexer_password')}
                    hint={
                        initial.hasIndexerPassword
                            ? t('wazuh.field.secret_saved')
                            : undefined
                    }
                    type="password"
                    autoComplete="new-password"
                    value={form.indexerPassword}
                    disabled={saving}
                    onChange={event => update({ indexerPassword: event.target.value })}
                />
            </div>
        </>
    );

    const agentAddressField = (
        <Input
            label={t('wazuh.field.agent_address')}
            hint={t('wazuh.field.agent_address_hint')}
            value={form.agentAddress}
            placeholder="192.168.1.20"
            disabled={saving}
            onChange={event => update({ agentAddress: event.target.value })}
        />
    );

    const dashboardUrlField = (
        <Input
            label={t('wazuh.field.dashboard_url')}
            hint={t('wazuh.field.dashboard_url_hint')}
            value={form.dashboardUrl}
            placeholder="https://192.168.1.20:443"
            disabled={saving}
            onChange={event => update({ dashboardUrl: event.target.value })}
        />
    );

    const buttons = (
        <div className="flex flex-wrap items-center justify-end gap-3">
            <Button
                variant="secondary"
                loading={testing}
                disabled={saving}
                onClick={() => void test()}
            >
                {testing ? t('wazuh.testing') : t('wazuh.test')}
            </Button>
            <Button variant="primary" loading={saving} disabled={testing} onClick={() => void save()}>
                {saving
                    ? t('wazuh.saving')
                    : mode === 'setup'
                      ? t('wazuh.setup.finish')
                      : t('wazuh.save')}
            </Button>
        </div>
    );

    return (
        <div className="space-y-5">
            {error && (
                <p className="rounded-lg border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-200">
                    {error}
                </p>
            )}

            {mode === 'setup' ? (
                <>
                    <Card title={t('wazuh.setup.step1_title')}>
                        <div className="space-y-4">
                            <p className="text-sm text-gray-400">
                                {t('wazuh.setup.step1_desc')}
                            </p>
                            {managerFields}
                            {tlsFields}
                            {result && (
                                <PartResult label={t('wazuh.overview.manager')} part={result.manager} />
                            )}
                        </div>
                    </Card>

                    <Card title={t('wazuh.setup.step2_title')}>
                        <div className="space-y-4">
                            <p className="text-sm text-gray-400">
                                {t('wazuh.setup.step2_desc')}
                            </p>
                            {indexerFields}
                            {result && (
                                <PartResult
                                    label={t('wazuh.overview.indexer')}
                                    part={result.indexer}
                                    skipped={!form.indexerUrl.trim()}
                                />
                            )}
                        </div>
                    </Card>

                    <Card title={t('wazuh.setup.step3_title')}>
                        <div className="space-y-4">
                            <p className="text-sm text-gray-400">
                                {t('wazuh.setup.step3_desc')}
                            </p>
                            {agentAddressField}
                            {dashboardUrlField}
                            {buttons}
                        </div>
                    </Card>
                </>
            ) : (
                <Card title={t('wazuh.connection.title')}>
                    <div className="space-y-4">
                        <p className="text-sm text-gray-400">{t('wazuh.connection.desc')}</p>
                        {managerFields}
                        {tlsFields}
                        <div className="border-t border-gray-900 pt-4 space-y-4">
                            {indexerFields}
                        </div>
                        <div className="border-t border-gray-900 pt-4 space-y-4">
                            {agentAddressField}
                        </div>
                        <div className="border-t border-gray-900 pt-4 space-y-4">
                            {dashboardUrlField}
                        </div>
                        {result && (
                            <div className="space-y-1">
                                <PartResult label={t('wazuh.overview.manager')} part={result.manager} />
                                <PartResult label={t('wazuh.overview.indexer')} part={result.indexer} />
                            </div>
                        )}
                        {buttons}
                    </div>
                </Card>
            )}
        </div>
    );
}
