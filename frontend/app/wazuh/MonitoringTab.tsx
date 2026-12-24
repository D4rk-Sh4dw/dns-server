'use client';

import { useCallback, useEffect, useState } from 'react';
import { Lock } from 'lucide-react';

import { Button, Card, Input, Select, Skeleton, Switch } from '../components/ui';
import { useToast } from '../components/ui/Toast';
import { useTranslation } from '@/lib/i18n-context';
import { WAZUH_FEATURES, type WazuhFeatureSettings } from '@/lib/wazuh-types';
import type { TopFoldersResult } from '@/lib/wazuh-top-folders';
import type { FeaturesResponse } from './types';
import { wazuhErrorText } from './helpers';

/** The six switches, per group. Foreign files are read-only. */
export default function MonitoringTab() {
    const { t } = useTranslation();
    const toast = useToast();

    const [group, setGroup] = useState('default');
    const [features, setFeatures] = useState<FeaturesResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [settings, setSettings] = useState<WazuhFeatureSettings | null>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [ignoreDraft, setIgnoreDraft] = useState('');
    const [topFolders, setTopFolders] = useState<TopFoldersResult | null>(null);
    const [topFoldersLoading, setTopFoldersLoading] = useState(false);
    const [topFoldersError, setTopFoldersError] = useState(false);

    const load = useCallback(async (nextGroup: string) => {
        setLoading(true);
        try {
            const res = await fetch(`/api/wazuh/features?group=${encodeURIComponent(nextGroup)}`, {
                cache: 'no-store',
            });
            const data = (await res.json().catch(() => null)) as (FeaturesResponse & { error?: string }) | null;
            if (res.ok && data) {
                setFeatures(data);
                setSettings({ ...data.settings });
                setGroup(data.group);
            } else {
                setError(wazuhErrorText(String(data?.error ?? 'invalid_response'), t));
            }
        } catch {
            setError(t('wazuh.load_failed'));
        } finally {
            setLoading(false);
        }
    }, [t]);

    useEffect(() => {
        void load('default');
    }, [load]);

    const addIgnorePath = () => {
        const value = ignoreDraft.trim();
        if (!value || !settings) return;
        setIgnoreDraft('');
        setSettings(prev =>
            prev && !prev.ignorePaths.includes(value)
                ? { ...prev, ignorePaths: [...prev.ignorePaths, value] }
                : prev
        );
    };

    const removeIgnorePath = (value: string) => {
        setSettings(prev =>
            prev ? { ...prev, ignorePaths: prev.ignorePaths.filter(path => path !== value) } : prev
        );
    };

    const loadTopFolders = async () => {
        setTopFoldersLoading(true);
        setTopFoldersError(false);
        try {
            const res = await fetch('/api/wazuh/top-folders', { cache: 'no-store' });
            const data = (await res.json().catch(() => null)) as (TopFoldersResult & { error?: string }) | null;
            if (!res.ok || !data || !Array.isArray(data.folders)) {
                setTopFoldersError(true);
                return;
            }
            setTopFolders(data);
        } catch {
            setTopFoldersError(true);
        } finally {
            setTopFoldersLoading(false);
        }
    };

    // One click adds to the unsaved draft only; "Save monitoring" persists it.
    const addTopFolder = (folder: string) => {
        setSettings(prev =>
            prev && !prev.ignorePaths.includes(folder)
                ? { ...prev, ignorePaths: [...prev.ignorePaths, folder] }
                : prev
        );
        toast.success(t('wazuh.features.top_folders_added'));
    };

    if (loading && !features) {
        return <Skeleton className="h-72 rounded-xl border border-gray-900" />;
    }

    if (!features || !settings) {
        return (
            <Card>
                <p className="text-sm text-gray-400">{error ?? t('wazuh.load_failed')}</p>
                <Button variant="secondary" className="mt-3" onClick={() => void load(group)}>
                    {t('wazuh.refresh')}
                </Button>
            </Card>
        );
    }

    const foreign = features.owner === 'foreign';
    const dirty =
        !features.saved || JSON.stringify(settings) !== JSON.stringify(features.settings);

    const save = async () => {
        setSaving(true);
        setError(null);
        try {
            const res = await fetch('/api/wazuh/features', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ group, settings }),
            });
            const data = (await res.json().catch(() => null)) as { error?: string } | null;
            if (!res.ok) {
                setError(wazuhErrorText(String(data?.error ?? 'invalid_response'), t));
                if (data?.error === 'foreign_config') await load(group);
                return;
            }
            toast.success(t('wazuh.features.saved'));
            await load(group);
        } catch {
            setError(t('wazuh.save_failed'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Card title={t('wazuh.features.title')}>
            <div className="space-y-4">
                <p className="text-sm text-gray-400">{t('wazuh.features.desc')}</p>
                <p className="text-xs text-gray-500">{t('wazuh.features.multi_group')}</p>

                <div className="w-full max-w-xs">
                    <Select
                        label={t('wazuh.features.group')}
                        hint={t('wazuh.features.group_hint')}
                        value={group}
                        disabled={saving}
                        onChange={event => void load(event.target.value)}
                    >
                        {(features.groups ?? ['default']).map(name => (
                            <option key={name} value={name}>
                                {name}
                            </option>
                        ))}
                    </Select>
                </div>

                {foreign && (
                    <div className="rounded-lg border border-amber-900/60 bg-amber-950/30 p-4 text-sm text-amber-100">
                        <p className="flex items-center gap-2 font-medium">
                            <Lock size={16} />
                            {t('wazuh.features.foreign_title')}
                        </p>
                        <p className="mt-1 text-xs text-amber-200">{t('wazuh.features.foreign_text')}</p>
                    </div>
                )}

                {!features.saved && (
                    <p className="text-xs text-gray-500">{t('wazuh.features.never_written')}</p>
                )}

                {error && (
                    <p className="rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-2 text-sm text-red-200">
                        {error}
                    </p>
                )}

                <div className="space-y-3">
                    {WAZUH_FEATURES.map(feature => (
                        <div
                            key={feature}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-800 bg-gray-800/40 p-3"
                        >
                            <div className="min-w-0">
                                <p className="text-sm font-medium text-white">
                                    {t(`wazuh.features.${feature}`)}
                                </p>
                                <p className="text-xs text-gray-500">
                                    {t(`wazuh.features.${feature}_desc`)}
                                </p>
                            </div>
                            <Switch
                                checked={settings[feature]}
                                disabled={foreign || saving}
                                onCheckedChange={checked => {
                                    if (foreign) return;
                                    setSettings(prev =>
                                        prev ? { ...prev, [feature]: checked } : prev
                                    );
                                }}
                                ariaLabel={t(`wazuh.features.${feature}`)}
                            />
                        </div>
                    ))}
                </div>

                <div className="space-y-2 rounded-lg border border-gray-800 bg-gray-800/40 p-3">
                    <p className="text-sm font-medium text-white">
                        {t('wazuh.features.ignore_title')}
                    </p>
                    <p className="text-xs text-gray-500">{t('wazuh.features.ignore_hint')}</p>
                    {settings.ignorePaths.length === 0 ? (
                        <p className="text-xs text-gray-500">{t('wazuh.features.ignore_empty')}</p>
                    ) : (
                        <ul className="space-y-1.5">
                            {settings.ignorePaths.map(path => (
                                <li
                                    key={path}
                                    className="flex flex-wrap items-center justify-between gap-2"
                                >
                                    <span className="break-all font-mono text-xs text-gray-300">
                                        {path}
                                    </span>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        disabled={foreign || saving}
                                        onClick={() => removeIgnorePath(path)}
                                    >
                                        {t('wazuh.features.ignore_remove')}
                                    </Button>
                                </li>
                            ))}
                        </ul>
                    )}
                    <div className="flex flex-wrap items-end gap-2">
                        <div className="min-w-0 flex-1">
                            <Input
                                value={ignoreDraft}
                                disabled={foreign || saving}
                                placeholder={t('wazuh.features.ignore_placeholder')}
                                onChange={event => setIgnoreDraft(event.target.value)}
                                onKeyDown={event => {
                                    if (event.key === 'Enter') {
                                        event.preventDefault();
                                        addIgnorePath();
                                    }
                                }}
                            />
                        </div>
                        <Button
                            variant="secondary"
                            size="sm"
                            disabled={foreign || saving || !ignoreDraft.trim()}
                            onClick={addIgnorePath}
                        >
                            {t('wazuh.features.ignore_add')}
                        </Button>
                    </div>
                    <p className="rounded-lg border border-amber-900/60 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
                        {t('wazuh.features.ignore_warning')}
                    </p>
                    <div className="space-y-2">
                        <Button
                            variant="secondary"
                            size="sm"
                            loading={topFoldersLoading}
                            disabled={foreign || saving}
                            onClick={() => void loadTopFolders()}
                        >
                            {t('wazuh.features.top_folders')}
                        </Button>
                        {topFoldersLoading && (
                            <p className="text-xs text-gray-400">{t('wazuh.features.top_folders_loading')}</p>
                        )}
                        {topFoldersError && (
                            <p className="text-xs text-red-300">{t('wazuh.features.top_folders_load_failed')}</p>
                        )}
                        {topFolders && topFolders.folders.length === 0 && (
                            <p className="text-xs text-gray-400">{t('wazuh.features.top_folders_empty')}</p>
                        )}
                        {topFolders && topFolders.folders.length > 0 && (
                            <ul className="space-y-1.5">
                                {topFolders.folders.map(entry => (
                                    <li
                                        key={entry.folder}
                                        className="flex flex-wrap items-center justify-between gap-2"
                                    >
                                        <span className="min-w-0 break-words text-xs text-gray-300">
                                            <span className="break-all font-mono">{entry.folder}</span>
                                            {' · '}
                                            {t('wazuh.groups.count', [entry.count])} · {entry.share} %
                                        </span>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            disabled={foreign || saving || settings.ignorePaths.includes(entry.folder)}
                                            onClick={() => addTopFolder(entry.folder)}
                                        >
                                            {t('wazuh.features.top_folders_add')}
                                        </Button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>

                {foreign && <p className="text-xs text-gray-500">{t('wazuh.features.read_only')}</p>}

                <div className="flex justify-end">
                    <Button
                        variant="primary"
                        loading={saving}
                        disabled={foreign || !dirty || saving}
                        onClick={() => void save()}
                    >
                        {saving ? t('wazuh.saving') : t('wazuh.features.save')}
                    </Button>
                </div>
            </div>
        </Card>
    );
}
