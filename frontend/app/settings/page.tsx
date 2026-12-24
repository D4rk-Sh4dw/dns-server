'use client';

import { useState, useEffect, useCallback } from 'react';
import { Save, RefreshCw, CheckCircle, XCircle, Shield, Server, Database, Wifi, Upload, Cloud, Settings as SettingsIcon, Trash2, ExternalLink } from 'lucide-react';

import { useTranslation } from '@/lib/i18n-context';
import PageLayout, { PageHeader } from '../components/PageLayout';
import { useConfirm } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';
import NotificationSettings from './NotificationSettings';

export default function SettingsPage() {
    const { t } = useTranslation();
    const toast = useToast();
    const askConfirm = useConfirm();
    const [loading, setLoading] = useState(false);
    const [status, setStatus] = useState<{
        adguard: boolean;
        technitium: boolean;
    } | null>(null);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            // Enforce Technitium as DHCP provider
            localStorage.setItem('dhcp_provider', 'technitium');
        }
    }, []);

    const checkConnection = async () => {
        setLoading(true);
        try {
            // We can add a real health check endpoint later
            // For now, let's just create a dummy check or fetch status from existing APIs
            const [adguardRes, techRes] = await Promise.all([
                fetch('/api/adguard'),
                fetch('/api/technitium/zones')
            ]);

            setStatus({
                adguard: adguardRes.ok,
                technitium: techRes.ok
            });
        } catch (e) {
            setStatus({ adguard: false, technitium: false });
        }
        setLoading(false);
    };

    useEffect(() => {
        checkConnection();
    }, []);

    return (
        <PageLayout
            header={
                <PageHeader
                    icon={<SettingsIcon className="text-blue-400" size={22} />}
                    title={t('settings.title')}
                    subtitle={t('settings.subtitle')}
                />
            }
        >
            <div className="space-y-8 max-w-7xl mx-auto">

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* System Status Card */}
                <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
                    <div className="flex justify-between items-center mb-6">
                        <h2 className="text-xl font-semibold text-white flex items-center gap-2">
                            <Server className="text-blue-500" size={24} />
                            {t('settings.system_status')}
                        </h2>
                        <button
                            onClick={checkConnection}
                            className="p-2 text-gray-400 hover:text-white bg-gray-800 rounded-lg hover:bg-gray-700 transition-colors"
                            title={t('settings.refresh')}
                        >
                            <RefreshCw size={18} className={loading ? 'animate-spin' : ''} />
                        </button>
                    </div>

                    <div className="space-y-4">
                        <div className="flex items-center justify-between p-4 bg-gray-800/50 rounded-lg border border-gray-800">
                            <div className="flex items-center gap-3">
                                <Shield className="text-green-500" size={20} />
                                <div>
                                    <div className="font-medium text-white">{t('settings.adguard')}</div>
                                    <div className="text-xs text-gray-500">{t('settings.adguard_desc')}</div>
                                </div>
                            </div>
                            <div>
                                {status?.adguard ? (
                                    <span className="flex items-center gap-1.5 text-green-400 text-sm font-medium bg-green-400/10 px-2 py-1 rounded">
                                        <CheckCircle size={14} /> {t('settings.connected')}
                                    </span>
                                ) : (
                                    <span className="flex items-center gap-1.5 text-red-400 text-sm font-medium bg-red-400/10 px-2 py-1 rounded">
                                        <XCircle size={14} /> {t('settings.error')}
                                    </span>
                                )}
                            </div>
                        </div>

                        <div className="flex items-center justify-between p-4 bg-gray-800/50 rounded-lg border border-gray-800">
                            <div className="flex items-center gap-3">
                                <Database className="text-blue-500" size={20} />
                                <div>
                                    <div className="font-medium text-white">{t('settings.technitium')}</div>
                                    <div className="text-xs text-gray-500">{t('settings.technitium_desc')}</div>
                                </div>
                            </div>
                            <div>
                                {status?.technitium ? (
                                    <span className="flex items-center gap-1.5 text-green-400 text-sm font-medium bg-green-400/10 px-2 py-1 rounded">
                                        <CheckCircle size={14} /> {t('settings.connected')}
                                    </span>
                                ) : (
                                    <span className="flex items-center gap-1.5 text-red-400 text-sm font-medium bg-red-400/10 px-2 py-1 rounded">
                                        <XCircle size={14} /> {t('settings.error')}
                                    </span>
                                )}
                            </div>
                        </div>

                        <div className="flex items-center justify-between p-4 bg-gray-800/50 rounded-lg border border-gray-800">
                            <div className="flex items-center gap-3">
                                <Wifi className="text-purple-500" size={20} />
                                <div>
                                    <div className="font-medium text-white">{t('settings.dhcp')}</div>
                                    <div className="text-xs text-gray-500">{t('settings.dhcp_desc')}</div>
                                </div>
                            </div>
                            <div>
                                {status?.technitium ? (
                                    <span className="flex items-center gap-1.5 text-green-400 text-sm font-medium bg-green-400/10 px-2 py-1 rounded">
                                        <CheckCircle size={14} /> {t('settings.active')}
                                    </span>
                                ) : (
                                    <span className="flex items-center gap-1.5 text-gray-400 text-sm font-medium bg-gray-400/10 px-2 py-1 rounded">
                                        <RefreshCw size={14} /> {t('settings.waiting')}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Configuration Backup & Restore */}
                <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
                    <h2 className="text-xl font-semibold text-white mb-6 flex items-center gap-2">
                        <Save className="text-purple-500" size={24} />
                        {t('settings.backup_restore')}
                    </h2>

                    <div className="space-y-6">
                        <div className="bg-gray-800/50 p-4 rounded-lg border border-gray-800">
                            <h3 className="text-white font-medium mb-2">{t('settings.export_config')}</h3>
                            <p className="text-sm text-gray-400 mb-4">
                                {t('settings.export_desc')}
                            </p>
                            <a
                                href="/api/system/backup"
                                target="_blank"
                                className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
                            >
                                <Save size={18} />
                                {t('settings.download_backup')}
                            </a>
                        </div>

                        <div className="bg-gray-800/50 p-4 rounded-lg border border-gray-800">
                            <h3 className="text-white font-medium mb-2">{t('settings.import_config')}</h3>
                            <p className="text-sm text-gray-400 mb-4">
                                {t('settings.import_desc')}
                                <br />
                                <span className="text-red-400 text-xs">{t('settings.warning')}</span>
                            </p>
                            <label className="inline-flex items-center gap-2 bg-gray-700 hover:bg-gray-600 text-white px-4 py-2 rounded-lg text-sm font-medium cursor-pointer transition-colors">
                                <Database size={18} />
                                {t('settings.select_file')}
                                <input
                                    type="file"
                                    accept=".tar.gz"
                                    className="hidden"
                                    onChange={async (e) => {
                                        const file = e.target.files?.[0];
                                        if (!file) return;
                                        const confirmed = await askConfirm({
                                            title: 'Restore configuration backup?',
                                            message: 'This will overwrite current settings and restart services. Are you sure?',
                                            confirmLabel: 'Restore backup',
                                            danger: true,
                                        });
                                        if (!confirmed) return;

                                        const formData = new FormData();
                                        formData.append('backup', file);

                                        setLoading(true);
                                        try {
                                            const res = await fetch('/api/system/restore', {
                                                method: 'POST',
                                                body: formData
                                            });
                                            if (!res.ok) {
                                                const data = await res.json();
                                                throw new Error(data.error || 'Restore failed');
                                            }
                                            toast.success('Restore successful! Please restart your Docker containers to apply the changes (docker compose down && docker compose up -d).');
                                        } catch (err) {
                                            toast.error('Failed to restore backup: ' + (err instanceof Error ? err.message : 'Unknown error'));
                                        }
                                        setLoading(false);
                                    }}
                                />
                            </label>
                        </div>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <DnsCacheSettings />
                <ReverseDnsSettings />
            </div>

            <AdGuardImport />

            <OpnsenseSettings />

            <CloudflareSettings />

            <NotificationSettings />
        </div>
        </PageLayout>
    );
}

interface CloudflareStatus {
    configured: boolean;
    authType: 'token' | 'key';
    email: string;
    hasApiToken: boolean;
    hasApiKey: boolean;
}

function CloudflareSettings() {
    const { t } = useTranslation();
    const toast = useToast();
    const askConfirm = useConfirm();
    const [status, setStatus] = useState<CloudflareStatus | null>(null);
    const [authType, setAuthType] = useState<'token' | 'key'>('token');
    const [email, setEmail] = useState('');
    const [apiToken, setApiToken] = useState('');
    const [apiKey, setApiKey] = useState('');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [testing, setTesting] = useState(false);
    const [removing, setRemoving] = useState(false);

    const loadStatus = useCallback(async () => {
        const res = await fetch('/api/system/cloudflare-config');
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || t('cloudflare.load_settings_failed'));
        const next: CloudflareStatus = {
            configured: !!data.configured,
            authType: data.authType === 'key' ? 'key' : 'token',
            email: data.email || '',
            hasApiToken: !!data.hasApiToken,
            hasApiKey: !!data.hasApiKey,
        };
        setStatus(next);
        setAuthType(next.authType);
        setEmail(next.email);
        // Secrets are never sent to the browser - inputs always start empty.
        setApiToken('');
        setApiKey('');
    }, [t]);

    useEffect(() => {
        // Older versions kept the credentials in localStorage. Remove them once.
        localStorage.removeItem('cloudflare_config');
        loadStatus()
            .catch(() => setStatus(null))
            .finally(() => setLoading(false));
    }, [loadStatus]);

    const handleSave = async () => {
        setSaving(true);
        try {
            const res = await fetch('/api/system/cloudflare-config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    authType,
                    email,
                    // Empty secret fields keep the currently stored value.
                    apiToken: apiToken || undefined,
                    apiKey: apiKey || undefined,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || t('cloudflare.server_error'));
            await loadStatus();
            toast.success(t('cloudflare.settings_saved'));
        } catch (err) {
            toast.error(err instanceof Error ? err.message : t('cloudflare.settings_save_failed'));
        } finally {
            setSaving(false);
        }
    };

    const handleTest = async () => {
        setTesting(true);
        try {
            // The only request that may carry credentials directly is this test.
            const res = await fetch('/api/cloudflare/zones', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'test',
                    authType,
                    email: authType === 'key' ? email : undefined,
                    apiToken: apiToken || undefined,
                    apiKey: apiKey || undefined,
                }),
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || t('cloudflare.request_failed_http', [res.status]));
            }
            if (data.connected) {
                toast.success(t('cloudflare.connect_success'));
            } else {
                toast.error(
                    data.error
                        ? t('cloudflare.connect_failed_detail', [data.error])
                        : t('cloudflare.connect_failed')
                );
            }
        } catch (err) {
            toast.error(
                t('cloudflare.connect_failed_detail', [
                    err instanceof Error ? err.message : t('cloudflare.request_failed'),
                ])
            );
        } finally {
            setTesting(false);
        }
    };

    const handleRemove = async () => {
        const confirmed = await askConfirm({
            title: t('cloudflare.remove_title'),
            message: t('cloudflare.remove_message'),
            confirmLabel: t('cloudflare.remove_credentials'),
            danger: true,
        });
        if (!confirmed) return;

        setRemoving(true);
        try {
            const res = await fetch('/api/system/cloudflare-config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ clearSecrets: true }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || t('cloudflare.remove_failed'));
            await loadStatus();
            toast.success(t('cloudflare.credentials_removed'));
        } catch (err) {
            toast.error(err instanceof Error ? err.message : t('cloudflare.remove_failed'));
        } finally {
            setRemoving(false);
        }
    };

    if (loading) return <div className="text-white p-6">{t('cloudflare.settings_loading')}</div>;

    const configured = !!status?.configured;
    const tokenPlaceholder = status?.hasApiToken
        ? t('cloudflare.token_placeholder_stored')
        : t('cloudflare.token_placeholder');
    const keyPlaceholder = status?.hasApiKey
        ? t('cloudflare.key_placeholder_stored')
        : t('cloudflare.key_placeholder');

    return (
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-semibold text-white flex items-center gap-2">
                    <Cloud className="text-orange-400" size={24} />
                    {t('cloudflare.integration_title')}
                </h2>
                <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                        configured
                            ? 'border-green-500/30 bg-green-500/10 text-green-400'
                            : 'border-gray-700 bg-gray-800 text-gray-400'
                    }`}
                    title={
                        configured
                            ? t(authType === 'key' ? 'cloudflare.stored_key' : 'cloudflare.stored_token')
                            : t('cloudflare.no_credentials')
                    }
                >
                    {configured ? <CheckCircle size={12} /> : <XCircle size={12} />}
                    {configured ? t('cloudflare.configured') : t('cloudflare.not_configured')}
                </span>
            </div>

            <p className="text-gray-400 text-sm mb-6">
                {t('cloudflare.settings_desc')}
            </p>

            <div className="space-y-6">
                {/* Auth Type Selection */}
                <div className="flex gap-4">
                    <label className="flex items-center gap-2 cursor-pointer">
                        <input
                            type="radio"
                            name="authType"
                            value="token"
                            checked={authType === 'token'}
                            onChange={() => setAuthType('token')}
                            className="w-4 h-4 text-orange-500 bg-gray-800 border-gray-700 focus:ring-orange-500"
                        />
                        <span className="text-white">{t('cloudflare.zone_api_token')}</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                        <input
                            type="radio"
                            name="authType"
                            value="key"
                            checked={authType === 'key'}
                            onChange={() => setAuthType('key')}
                            className="w-4 h-4 text-orange-500 bg-gray-800 border-gray-700 focus:ring-orange-500"
                        />
                        <span className="text-white">{t('cloudflare.global_api_key')}</span>
                    </label>
                </div>

                {/* Email (only for Global API Key) */}
                {authType === 'key' && (
                    <div>
                        <label className="block text-sm font-medium text-gray-400 mb-1">{t('cloudflare.email')}</label>
                        <input
                            type="email"
                            value={email}
                            onChange={e => setEmail(e.target.value)}
                            placeholder={t('cloudflare.email_placeholder')}
                            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
                        />
                    </div>
                )}

                {/* API Token (Zone Token) */}
                {authType === 'token' && (
                    <div>
                        <label className="block text-sm font-medium text-gray-400 mb-1">{t('cloudflare.zone_api_token')}</label>
                        <input
                            type="password"
                            value={apiToken}
                            onChange={e => setApiToken(e.target.value)}
                            placeholder={tokenPlaceholder}
                            autoComplete="new-password"
                            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
                        />
                        <p className="text-xs text-gray-500 mt-1">
                            {t('cloudflare.create_token_prefix')}{' '}
                            <a
                                href="https://dash.cloudflare.com/profile/api-tokens"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 text-orange-400 hover:underline"
                            >
                                {t('cloudflare.cloudflare_api_tokens')} <ExternalLink size={10} />
                            </a>{' '}
                            {t('cloudflare.create_token_mid')}{' '}
                            <code className="rounded bg-gray-800 px-1">Zone:Read</code>{' '}
                            {t('cloudflare.create_token_and')}{' '}
                            <code className="rounded bg-gray-800 px-1">DNS:Edit</code>{' '}
                            {t('cloudflare.create_token_suffix')}
                        </p>
                    </div>
                )}

                {/* Global API Key */}
                {authType === 'key' && (
                    <div>
                        <label className="block text-sm font-medium text-gray-400 mb-1">{t('cloudflare.global_api_key')}</label>
                        <input
                            type="password"
                            value={apiKey}
                            onChange={e => setApiKey(e.target.value)}
                            placeholder={keyPlaceholder}
                            autoComplete="new-password"
                            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
                        />
                        <p className="text-xs text-gray-500 mt-1">
                            {t('cloudflare.find_api_key')}
                        </p>
                    </div>
                )}

                {/* Test Connection */}
                <div>
                    <button
                        onClick={handleTest}
                        disabled={testing}
                        className="flex items-center gap-2 bg-gray-800 hover:bg-gray-700 text-white px-4 py-2 rounded-lg font-medium transition-colors disabled:opacity-50"
                    >
                        <RefreshCw size={18} className={testing ? 'animate-spin' : ''} />
                        {testing ? t('cloudflare.testing') : t('cloudflare.test_connection')}
                    </button>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <button
                        type="button"
                        onClick={handleRemove}
                        disabled={removing || !configured}
                        title={configured ? t('cloudflare.delete_credentials_hint') : t('cloudflare.no_credentials')}
                        className="flex items-center gap-2 rounded-lg border border-red-800/60 bg-red-950/30 px-4 py-2 text-sm font-medium text-red-300 transition-colors hover:bg-red-900/40 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <Trash2 size={18} />
                        {removing ? t('cloudflare.removing') : t('cloudflare.remove_credentials')}
                    </button>
                    <button
                        onClick={handleSave}
                        disabled={saving}
                        className="flex items-center gap-2 bg-orange-600 hover:bg-orange-500 text-white px-4 py-2 rounded-lg font-medium transition-colors disabled:opacity-50"
                    >
                        <Save size={18} />
                        {saving ? t('cloudflare.saving') : t('cloudflare.save_config')}
                    </button>
                </div>
            </div>

            <p className="text-xs text-gray-500 mt-4">
                {t('cloudflare.credentials_note')}
            </p>
        </div>
    );
}

function AdGuardImport() {
    const toast = useToast();
    const [file, setFile] = useState<File | null>(null);
    const [preview, setPreview] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState<any>(null);

    const handlePreview = async () => {
        if (!file) return;
        setLoading(true);
        const formData = new FormData();
        formData.append('file', file);
        formData.append('action', 'preview');

        try {
            const res = await fetch('/api/import/adguard', { method: 'POST', body: formData });
            const data = await res.json();
            setPreview(data);
        } catch {
            toast.error('Failed to parse file');
        }
        setLoading(false);
    };

    const handleImport = async () => {
        if (!file) return;
        setLoading(true);
        const formData = new FormData();
        formData.append('file', file);
        formData.append('action', 'import');

        try {
            const res = await fetch('/api/import/adguard', { method: 'POST', body: formData });
            const data = await res.json();
            setResult(data);
        } catch {
            toast.error('Import failed');
        }
        setLoading(false);
    };

    return (
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
            <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                <Upload size={20} className="text-green-400" />
                Import AdGuard Config
            </h2>
            <p className="text-gray-400 text-sm mb-4">
                Upload your <code className="bg-gray-800 px-1 rounded">AdGuardHome.yaml</code> to import blocklists, whitelists, clients, and DNS rewrites.
            </p>

            <div className="space-y-4">
                <input
                    type="file"
                    accept=".yaml,.yml"
                    onChange={(e) => { setFile(e.target.files?.[0] || null); setPreview(null); setResult(null); }}
                    className="block w-full text-sm text-gray-400 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-blue-600 file:text-white hover:file:bg-blue-500"
                />

                {file && !preview && (
                    <button onClick={handlePreview} disabled={loading} className="bg-gray-700 hover:bg-gray-600 text-white px-4 py-2 rounded-lg text-sm">
                        {loading ? 'Parsing...' : 'Preview'}
                    </button>
                )}

                {preview && (
                    <div className="bg-gray-800 rounded-lg p-4 text-sm space-y-2">
                        <p className="text-white font-medium">Found:</p>
                        <ul className="text-gray-400 list-disc list-inside">
                            <li>{preview.zones?.length || 0} DNS zones ({preview.zones?.reduce((a: number, z: any) => a + z.records.length, 0) || 0} records) → Technitium</li>
                            <li>{preview.blocklists?.length || 0} blocklists → AdGuard</li>
                            <li>{preview.whitelists?.length || 0} whitelists → AdGuard</li>
                            <li>{preview.userRules?.length || 0} custom rules → AdGuard</li>
                            <li>{preview.clients?.length || 0} clients → AdGuard</li>
                        </ul>
                        <button onClick={handleImport} disabled={loading} className="mt-3 bg-green-600 hover:bg-green-500 text-white px-4 py-2 rounded-lg text-sm font-medium">
                            {loading ? 'Importing...' : 'Import All'}
                        </button>
                    </div>
                )}

                {result && (
                    <div className="bg-green-900/20 border border-green-700 rounded-lg p-4 text-sm">
                        <p className="text-green-400 font-medium">Import Complete!</p>
                        <ul className="text-gray-300 list-disc list-inside mt-2">
                            <li>{result.zonesCreated} zones created</li>
                            <li>{result.recordsCreated} records created</li>
                            <li>{result.blocklistsAdded} blocklists added</li>
                            <li>{result.whitelistsAdded} whitelists added</li>
                            <li>{result.clientsAdded} clients added</li>
                        </ul>
                        {result.errors?.length > 0 && (
                            <p className="text-red-400 mt-2">Errors: {result.errors.join(', ')}</p>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}

interface OpnsensePublicConfig {
    url: string;
    backend: 'kea' | 'dnsmasq';
    skip_ssl_verify: boolean;
    blockAlias: string;
    attackerAlias: string;
    hasKey: boolean;
    hasSecret: boolean;
}

function opnsenseErrorText(
    code: string,
    t: (key: string, args?: (string | number)[]) => string
): string | null {
    const known = [
        'invalid_url',
        'invalid_backend',
        'invalid_alias',
        'alias_conflict',
        'opnsense_not_configured',
        'opnsense_unreachable',
    ];
    return known.includes(code) ? t(`settings.opnsense_error.${code}`) : null;
}

function OpnsenseSettings() {
    const { t } = useTranslation();
    const toast = useToast();
    const [config, setConfig] = useState<OpnsensePublicConfig | null>(null);
    const [apiKey, setApiKey] = useState('');
    const [apiSecret, setApiSecret] = useState('');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [testing, setTesting] = useState(false);

    useEffect(() => {
        // Older versions kept the API secret in localStorage: remove it once.
        try {
            localStorage.removeItem('opnsense_config');
        } catch {
            // Storage may be unavailable; there is nothing to clean up then.
        }

        fetch('/api/opnsense/config', { cache: 'no-store' })
            .then(async res => {
                const data = await res.json();
                if (!res.ok) throw new Error('load failed');
                return data as OpnsensePublicConfig;
            })
            .then(data => setConfig(data))
            .catch(error => {
                console.error('Failed to load OPNsense config', error);
                setConfig(null);
            })
            .finally(() => setLoading(false));
    }, []);

    // Secrets start empty: an empty field means "keep what the server has".
    const input = config
        ? {
              url: config.url,
              backend: config.backend,
              skip_ssl_verify: config.skip_ssl_verify,
              blockAlias: config.blockAlias,
              attackerAlias: config.attackerAlias ?? '',
              ...(apiKey.trim() ? { key: apiKey.trim() } : {}),
              ...(apiSecret.trim() ? { secret: apiSecret.trim() } : {}),
          }
        : null;

    const handleSave = async () => {
        if (!input) return;
        setSaving(true);
        try {
            const res = await fetch('/api/opnsense/config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(input),
            });
            const data = await res.json();
            if (!res.ok) {
                const code = String(data.error ?? '');
                throw new Error(
                    opnsenseErrorText(code, t) ?? t('settings.opnsense_save_failed')
                );
            }

            setConfig(data as OpnsensePublicConfig);
            setApiKey('');
            setApiSecret('');
            toast.success(t('settings.opnsense_saved'));
        } catch (error) {
            toast.error(
                error instanceof Error ? error.message : t('settings.opnsense_save_failed')
            );
        } finally {
            setSaving(false);
        }
    };

    const handleTest = async () => {
        if (!input) return;
        setTesting(true);
        try {
            const res = await fetch('/api/opnsense/leases', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(input),
            });
            const data = await res.json();
            if (!res.ok) {
                const code = String(data.error ?? '');
                throw new Error(
                    opnsenseErrorText(code, t) ?? t('settings.opnsense_test_failed', [code || '?'])
                );
            }

            const count = Array.isArray(data.leases) ? data.leases.length : 0;
            toast.success(t('settings.opnsense_test_success', [count]));
        } catch (error) {
            toast.error(
                error instanceof Error
                    ? error.message
                    : t('settings.opnsense_test_failed', ['?'])
            );
        } finally {
            setTesting(false);
        }
    };

    if (loading) {
        return (
            <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 text-sm text-gray-400">
                {t('settings.opnsense_loading')}
            </div>
        );
    }

    if (!config || !input) {
        return (
            <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 text-sm text-red-400">
                {t('settings.opnsense_load_failed')}
            </div>
        );
    }

    return (
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
            <h2 className="text-xl font-semibold text-white mb-2 flex items-center gap-2">
                <Wifi className="text-red-500" size={24} />
                {t('settings.opnsense_title')}
            </h2>
            <p className="text-xs text-gray-500 mb-6">{t('settings.opnsense_hint')}</p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-400 mb-1">
                            {t('settings.opnsense_url')}
                        </label>
                        <input
                            type="text"
                            value={config.url}
                            onChange={e => setConfig({ ...config, url: e.target.value })}
                            placeholder={t('settings.opnsense_url_placeholder')}
                            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-400 mb-1">
                            {t('settings.opnsense_backend')}
                        </label>
                        <select
                            value={config.backend}
                            onChange={e =>
                                setConfig({
                                    ...config,
                                    backend: e.target.value === 'dnsmasq' ? 'dnsmasq' : 'kea',
                                })
                            }
                            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
                        >
                            <option value="kea">{t('settings.opnsense_backend_kea')}</option>
                            <option value="dnsmasq">{t('settings.opnsense_backend_dnsmasq')}</option>
                        </select>
                    </div>
                    <div className="flex items-center gap-3">
                        <input
                            type="checkbox"
                            id="skip_ssl_verify"
                            checked={config.skip_ssl_verify}
                            onChange={e => setConfig({ ...config, skip_ssl_verify: e.target.checked })}
                            className="w-4 h-4 bg-gray-800 border-gray-700 rounded text-red-600 focus:ring-red-500"
                        />
                        <label htmlFor="skip_ssl_verify" className="text-sm font-medium text-gray-400 cursor-pointer">
                            {t('settings.opnsense_skip_ssl')}
                        </label>
                    </div>
                </div>

                <div className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-400 mb-1">
                            {t('settings.opnsense_api_key')}
                        </label>
                        <input
                            type="password"
                            value={apiKey}
                            onChange={e => setApiKey(e.target.value)}
                            placeholder={config.hasKey ? t('settings.opnsense_secret_saved') : ''}
                            autoComplete="new-password"
                            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-400 mb-1">
                            {t('settings.opnsense_api_secret')}
                        </label>
                        <input
                            type="password"
                            value={apiSecret}
                            onChange={e => setApiSecret(e.target.value)}
                            placeholder={config.hasSecret ? t('settings.opnsense_secret_saved') : ''}
                            autoComplete="new-password"
                            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-400 mb-1">
                            {t('settings.opnsense_alias')}
                        </label>
                        <input
                            type="text"
                            value={config.blockAlias}
                            onChange={e => setConfig({ ...config, blockAlias: e.target.value })}
                            placeholder={t('settings.opnsense_alias_placeholder')}
                            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
                        />
                        <p className="text-xs text-gray-500 mt-2">
                            {t('settings.opnsense_alias_hint')}
                        </p>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-400 mb-1">
                            {t('settings.opnsense_attacker_alias')}
                        </label>
                        <input
                            type="text"
                            value={config.attackerAlias ?? ''}
                            onChange={e => setConfig({ ...config, attackerAlias: e.target.value })}
                            placeholder={t('settings.opnsense_attacker_alias_placeholder')}
                            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
                        />
                        <p className="text-xs text-gray-500 mt-2">
                            {t('settings.opnsense_attacker_alias_hint')}
                        </p>
                    </div>
                </div>
            </div>

            <div className="mt-6 flex justify-end gap-3">
                <button
                    onClick={handleTest}
                    disabled={testing}
                    className="flex items-center gap-2 bg-gray-800 hover:bg-gray-700 text-white px-4 py-2 rounded-lg font-medium transition-colors disabled:opacity-50"
                >
                    <RefreshCw size={18} className={testing ? 'animate-spin' : ''} />
                    {testing ? t('settings.opnsense_testing') : t('settings.opnsense_test')}
                </button>
                <button
                    onClick={handleSave}
                    disabled={saving}
                    className="flex items-center gap-2 bg-red-600 hover:bg-red-500 text-white px-4 py-2 rounded-lg font-medium transition-colors disabled:opacity-50"
                >
                    <Save size={18} />
                    {saving ? t('settings.opnsense_saving') : t('settings.opnsense_save')}
                </button>
            </div>
            <p className="text-xs text-gray-500 mt-4">{t('settings.opnsense_note')}</p>
        </div>
    );
}

function ReverseDnsSettings() {
    const toast = useToast();
    const [config, setConfig] = useState<any>(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        fetch('/api/adguard/config')
            .then(res => res.json())
            .then(data => setConfig(data))
            .catch(err => console.error(err));
    }, []);

    const handleSave = async () => {
        if (config.use_private_ptr_resolvers && (!config.local_ptr_upstreams || config.local_ptr_upstreams.length === 0 || (Array.isArray(config.local_ptr_upstreams) && config.local_ptr_upstreams.join('').trim() === ''))) {
            toast.error('Please specify at least one Private Reverse DNS Server.');
            return;
        }

        setSaving(true);
        try {
            await fetch('/api/adguard/config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    use_private_ptr_resolvers: config.use_private_ptr_resolvers,
                    resolve_clients: config.resolve_clients,
                    local_ptr_upstreams: config.local_ptr_upstreams
                })
            });
            toast.success('Reverse DNS settings saved!');
        } catch {
            toast.error('Failed to save settings');
        }
        setSaving(false);
    };

    if (!config) return null;

    return (
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
            <h2 className="text-xl font-semibold text-white mb-6 flex items-center gap-2">
                <Server className="text-orange-500" size={24} />
                Reverse DNS & Client Resolution
            </h2>

            <div className="space-y-6">
                <div className="flex items-center justify-between">
                    <div>
                        <label className="text-white font-medium block">Resolve Client Hostnames</label>
                        <p className="text-xs text-gray-500">Attempt to resolve IPs to hostnames for dashboard clients</p>
                    </div>
                    <input
                        type="checkbox"
                        checked={config.resolve_clients}
                        onChange={e => setConfig({ ...config, resolve_clients: e.target.checked })}
                        className="w-5 h-5 rounded bg-gray-800 border-gray-700 text-blue-600 focus:ring-blue-500"
                    />
                </div>

                <div className="flex items-center justify-between">
                    <div>
                        <label className="text-white font-medium block">Use Private Reverse DNS</label>
                        <p className="text-xs text-gray-500">Use local upstream servers for reverse lookups (PTR)</p>
                    </div>
                    <input
                        type="checkbox"
                        checked={config.use_private_ptr_resolvers}
                        onChange={e => {
                            const checked = e.target.checked;
                            let newUpstreams = config.local_ptr_upstreams;
                            // Pre-fill default if enabling and empty
                            if (checked && (!newUpstreams || newUpstreams.length === 0)) {
                                newUpstreams = ['172.25.0.101'];
                            }
                            setConfig({ ...config, use_private_ptr_resolvers: checked, local_ptr_upstreams: newUpstreams })
                        }}
                        className="w-5 h-5 rounded bg-gray-800 border-gray-700 text-blue-600 focus:ring-blue-500"
                    />
                </div>

                {config.use_private_ptr_resolvers && (
                    <div className="animate-in fade-in slide-in-from-top-2 duration-200">
                        <label className="block text-sm font-medium text-white mb-2">
                            Private Reverse DNS Servers <span className="text-red-500">*</span>
                        </label>
                        <div className="p-4 bg-gray-800/50 rounded-lg border border-gray-700">
                            <textarea
                                value={Array.isArray(config.local_ptr_upstreams) ? config.local_ptr_upstreams.join('\n') : config.local_ptr_upstreams || ''}
                                onChange={e => setConfig({ ...config, local_ptr_upstreams: e.target.value.split('\n') })}
                                rows={3}
                                placeholder="172.25.0.101"
                                className="w-full bg-gray-900 border border-gray-600 rounded-lg px-3 py-2 text-white font-mono text-sm focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none"
                            />
                            <p className="text-xs text-gray-400 mt-2">
                                Enter the IP addresses of your private DNS servers (e.g., Technitium) that handle reverse lookups for your local network.
                                <br />Default Technitium IP: <span className="font-mono text-orange-400">172.25.0.101</span>
                            </p>
                        </div>
                    </div>
                )}

                <div className="flex justify-end pt-2">
                    <button
                        onClick={handleSave}
                        disabled={saving}
                        className="flex items-center gap-2 bg-orange-600 hover:bg-orange-500 text-white px-4 py-2 rounded-lg font-medium transition-colors disabled:opacity-50"
                    >
                        <Save size={18} />
                        {saving ? 'Saving...' : 'Save Reverse DNS'}
                    </button>
                </div>
            </div>
        </div>
    );
}

function DnsCacheSettings() {
    const toast = useToast();
    const [config, setConfig] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        fetch('/api/adguard/config')
            .then(res => res.json())
            .then(data => setConfig(data))
            .catch(err => console.error(err));
    }, []);

    const handleSave = async () => {
        setSaving(true);
        try {
            await fetch('/api/adguard/config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    cache_enabled: config.cache_enabled,
                    cache_size: parseInt(config.cache_size),
                    cache_ttl_min: parseInt(config.cache_ttl_min),
                    cache_ttl_max: parseInt(config.cache_ttl_max),
                    cache_optimistic: config.cache_optimistic
                })
            });
            toast.success('Settings saved!');
        } catch {
            toast.error('Failed to save settings');
        }
        setSaving(false);
    };

    if (!config) return null;

    return (
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-6">
            <h2 className="text-xl font-semibold text-white mb-6 flex items-center gap-2">
                <Database className="text-green-500" size={24} />
                DNS Cache Settings (AdGuard)
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                    <label className="block text-sm font-medium text-gray-400 mb-1">Cache Size (bytes)</label>
                    <input
                        type="number"
                        value={config.cache_size}
                        onChange={e => setConfig({ ...config, cache_size: e.target.value })}
                        className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
                    />
                    <p className="text-xs text-gray-500 mt-1">Memory cache size (default: 4194304 = 4MB)</p>
                </div>
                <div>
                    <label className="block text-sm font-medium text-gray-400 mb-1">Generic TTL (seconds)</label>
                    <div className="flex gap-2">
                        <div className="flex-1">
                            <span className="text-xs text-gray-500 block mb-1">Min</span>
                            <input
                                type="number"
                                value={config.cache_ttl_min}
                                onChange={e => setConfig({ ...config, cache_ttl_min: e.target.value })}
                                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
                            />
                        </div>
                        <div className="flex-1">
                            <span className="text-xs text-gray-500 block mb-1">Max</span>
                            <input
                                type="number"
                                value={config.cache_ttl_max}
                                onChange={e => setConfig({ ...config, cache_ttl_max: e.target.value })}
                                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white"
                            />
                        </div>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <input
                        type="checkbox"
                        id="cache_enabled"
                        checked={config.cache_enabled}
                        onChange={e => setConfig({ ...config, cache_enabled: e.target.checked })}
                        className="w-4 h-4 rounded bg-gray-800 border-gray-700"
                    />
                    <label htmlFor="cache_enabled" className="text-white">DNS Cache aktivieren</label>
                </div>
                <div className="flex items-center gap-3">
                    <input
                        type="checkbox"
                        id="optimistic"
                        checked={config.cache_optimistic}
                        onChange={e => setConfig({ ...config, cache_optimistic: e.target.checked })}
                        className="w-4 h-4 rounded bg-gray-800 border-gray-700"
                    />
                    <label htmlFor="optimistic" className="text-white">Optimistic Caching</label>
                </div>
            </div>

            <div className="mt-6 flex justify-end">
                <button
                    onClick={handleSave}
                    disabled={saving}
                    className="flex items-center gap-2 bg-green-600 hover:bg-green-500 text-white px-4 py-2 rounded-lg font-medium transition-colors disabled:opacity-50"
                >
                    <Save size={18} />
                    {saving ? 'Saving...' : 'Save Cache Settings'}
                </button>
            </div>
        </div>
    );
}
