'use client';

import { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';

import { Button, Card, Skeleton, Switch } from '../components/ui';
import { useToast } from '../components/ui/Toast';
import { useTranslation } from '@/lib/i18n-context';
import { WAZUH_FEATURES, type WazuhFeatureSettings } from '@/lib/wazuh-types';
import type { FeaturesResponse } from './types';
import { wazuhErrorText } from './helpers';

interface MonitoringTabProps {
    features: FeaturesResponse | null;
    loading: boolean;
    onReload: () => Promise<void>;
}

/** The six switches. Foreign files are read-only; nothing is written before save. */
export default function MonitoringTab({ features, loading, onReload }: MonitoringTabProps) {
    const { t } = useTranslation();
    const toast = useToast();

    const [settings, setSettings] = useState<WazuhFeatureSettings | null>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        setSettings(features ? { ...features.settings } : null);
    }, [features]);

    if (loading && !features) {
        return <Skeleton className="h-72 rounded-xl border border-gray-900" />;
    }

    if (!features || !settings) {
        return (
            <Card>
                <p className="text-sm text-gray-400">{t('wazuh.load_failed')}</p>
            </Card>
        );
    }

    const foreign = features.owner === 'foreign';
    // An empty file starts with the defaults but is not saved yet: pressing
    // save writes them once.
    const dirty =
        !features.saved || JSON.stringify(settings) !== JSON.stringify(features.settings);

    const save = async () => {
        setSaving(true);
        setError(null);
        try {
            const res = await fetch('/api/wazuh/features', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ settings }),
            });
            const data = (await res.json().catch(() => null)) as
                | { error?: string }
                | null;
            if (!res.ok) {
                setError(wazuhErrorText(String(data?.error ?? 'invalid_response'), t));
                if (data?.error === 'foreign_config') await onReload();
                return;
            }
            toast.success(t('wazuh.features.saved'));
            await onReload();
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

                {foreign && (
                    <div className="rounded-lg border border-amber-900/60 bg-amber-950/30 p-4 text-sm text-amber-100">
                        <p className="flex items-center gap-2 font-medium">
                            <Lock size={16} />
                            {t('wazuh.features.foreign_title')}
                        </p>
                        <p className="mt-1 text-xs text-amber-200">
                            {t('wazuh.features.foreign_text')}
                        </p>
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
