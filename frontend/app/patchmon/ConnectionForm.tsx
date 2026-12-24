'use client';

import { useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';

import { Button, Card, Input, Switch, Textarea } from '../components/ui';
import { useToast } from '../components/ui/Toast';
import { useTranslation } from '@/lib/i18n-context';
import { patchmonErrorText } from './helpers';
import type { PatchmonPart, PublicPatchmonConfig, TestResponse } from './types';

interface FormState {
    url: string;
    apiKey: string;
    apiSecret: string;
    username: string;
    password: string;
    caPem: string;
    skipTlsVerify: boolean;
}

function toForm(config: PublicPatchmonConfig): FormState {
    return {
        url: config.url,
        apiKey: config.apiKey,
        apiSecret: '',
        username: config.username,
        password: '',
        caPem: '',
        skipTlsVerify: config.skipTlsVerify,
    };
}

function PartResult({ label, part }: { label: string; part: PatchmonPart }) {
    const { t } = useTranslation();
    if (part.ok) {
        return (
            <p className="flex items-center gap-2 text-sm text-emerald-300">
                <CheckCircle2 size={16} />
                <span className="break-words">
                    {label}: {t('patchmon.test_ok')}
                </span>
            </p>
        );
    }
    return (
        <p className="flex items-start gap-2 text-sm text-red-300">
            <XCircle size={16} className="mt-0.5 flex-shrink-0" />
            <span className="break-words">
                {label}:{' '}
                {part.configured === false && part.code === 'update_not_configured'
                    ? t('patchmon.error.update_not_configured')
                    : patchmonErrorText(part.code ?? 'invalid_response', t)}
            </span>
        </p>
    );
}

export default function PatchmonConnectionForm({
    initial,
    onSaved,
}: {
    initial: PublicPatchmonConfig;
    onSaved: (config: PublicPatchmonConfig) => void;
}) {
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
            url: form.url.trim(),
            apiKey: form.apiKey.trim(),
            apiSecret: form.apiSecret,
            username: form.username.trim(),
            password: form.password,
            skipTlsVerify: form.skipTlsVerify,
        };
        if (form.caPem.trim()) body.caPem = form.caPem.trim();
        return body;
    };

    const test = async () => {
        setTesting(true);
        setError(null);
        setResult(null);
        try {
            const res = await fetch('/api/patchmon/test', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload()),
            });
            const data = (await res.json().catch(() => null)) as
                | (TestResponse & { error?: string })
                | null;
            if (!res.ok) {
                setError(patchmonErrorText(String(data?.error ?? ''), t));
                return;
            }
            setResult(data ?? null);
        } catch {
            setError(t('patchmon.save_failed'));
        } finally {
            setTesting(false);
        }
    };

    const save = async () => {
        setSaving(true);
        setError(null);
        try {
            const res = await fetch('/api/patchmon/config', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload()),
            });
            const data = (await res.json().catch(() => null)) as
                | { config?: PublicPatchmonConfig; error?: string }
                | null;
            if (!res.ok) {
                setError(patchmonErrorText(String(data?.error ?? ''), t));
                return;
            }
            setForm(prev => ({ ...prev, apiSecret: '', password: '', caPem: '' }));
            toast.success(t('patchmon.saved'));
            if (data?.config) onSaved(data.config);
        } catch {
            setError(t('patchmon.save_failed'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Card title={t('patchmon.tab_connection')}>
            <div className="space-y-4">
                {error && (
                    <p className="rounded-lg border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-200">
                        {error}
                    </p>
                )}
                <p className="text-sm text-gray-400">{t('patchmon.connection.desc')}</p>
                <p className="text-sm text-gray-400">{t('patchmon.connection.api_key_desc')}</p>
                <p className="text-sm text-gray-400">{t('patchmon.connection.user_desc')}</p>
                <p className="text-sm text-gray-400">{t('patchmon.connection.user_role')}</p>
                <p className="text-sm text-gray-400">{t('patchmon.connection.no_2fa')}</p>

                <Input
                    label={t('patchmon.field.url')}
                    hint={t('patchmon.field.url_hint')}
                    value={form.url}
                    placeholder="https://192.168.1.20:8443"
                    disabled={saving}
                    onChange={event => update({ url: event.target.value })}
                />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Input
                        label={t('patchmon.field.api_key')}
                        hint={t('patchmon.field.api_key_hint')}
                        value={form.apiKey}
                        autoComplete="off"
                        disabled={saving}
                        onChange={event => update({ apiKey: event.target.value })}
                    />
                    <Input
                        label={t('patchmon.field.api_secret')}
                        hint={initial.hasApiSecret ? t('patchmon.field.secret_saved') : undefined}
                        type="password"
                        autoComplete="new-password"
                        value={form.apiSecret}
                        disabled={saving}
                        onChange={event => update({ apiSecret: event.target.value })}
                    />
                </div>

                <div className="border-t border-gray-900 pt-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <Input
                            label={t('patchmon.field.username')}
                            hint={t('patchmon.field.username_hint')}
                            value={form.username}
                            autoComplete="off"
                            disabled={saving}
                            onChange={event => update({ username: event.target.value })}
                        />
                        <Input
                            label={t('patchmon.field.password')}
                            hint={initial.hasPassword ? t('patchmon.field.secret_saved') : undefined}
                            type="password"
                            autoComplete="new-password"
                            value={form.password}
                            disabled={saving}
                            onChange={event => update({ password: event.target.value })}
                        />
                    </div>
                </div>

                <Textarea
                    label={t('patchmon.field.ca_pem')}
                    hint={initial.hasCa ? t('patchmon.field.ca_pem_saved') : t('patchmon.field.ca_pem_hint')}
                    rows={4}
                    value={form.caPem}
                    placeholder="-----BEGIN CERTIFICATE-----"
                    disabled={saving}
                    onChange={event => update({ caPem: event.target.value })}
                />
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-800 bg-gray-800/40 p-3">
                    <p className="text-sm font-medium text-white">{t('patchmon.field.skip_tls')}</p>
                    <Switch
                        checked={form.skipTlsVerify}
                        disabled={saving}
                        onCheckedChange={checked => update({ skipTlsVerify: checked })}
                        ariaLabel={t('patchmon.field.skip_tls')}
                    />
                </div>

                {result && (
                    <div className="space-y-1">
                        <PartResult label={t('patchmon.connection.read_label')} part={result.read} />
                        <PartResult label={t('patchmon.connection.login_label')} part={result.login} />
                    </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-3">
                    <Button
                        variant="secondary"
                        loading={testing}
                        disabled={saving}
                        onClick={() => void test()}
                    >
                        {testing ? t('patchmon.testing') : t('patchmon.test')}
                    </Button>
                    <Button variant="primary" loading={saving} disabled={testing} onClick={() => void save()}>
                        {saving ? t('patchmon.saving') : t('patchmon.save')}
                    </Button>
                </div>
            </div>
        </Card>
    );
}
