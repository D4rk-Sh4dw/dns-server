'use client';

import { useEffect, useState } from 'react';
import { ExternalLink, Globe, Layers, Shield } from 'lucide-react';
import { useTranslation } from '@/lib/i18n-context';
import PageLayout, { PageHeader } from '../components/PageLayout';

export default function AdvancedPage() {
    const { t } = useTranslation();
    const [activeTab, setActiveTab] = useState<'adguard' | 'technitium'>('adguard');
    const [patchmonUrl, setPatchmonUrl] = useState('');
    const [wazuhUrl, setWazuhUrl] = useState('');

    useEffect(() => {
        let cancelled = false;
        void (async () => {
            const patchmon = await fetch('/api/patchmon/config', { cache: 'no-store' })
                .then(res => res.json().catch(() => null))
                .catch(() => null);
            const wazuh = await fetch('/api/wazuh/config', { cache: 'no-store' })
                .then(res => res.json().catch(() => null))
                .catch(() => null);
            if (cancelled) return;
            setPatchmonUrl(typeof patchmon?.config?.url === 'string' ? patchmon.config.url : '');
            setWazuhUrl(typeof wazuh?.dashboardUrl === 'string' ? wazuh.dashboardUrl : '');
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    const externalLinkClass =
        'inline-flex items-center gap-1.5 rounded-md px-2 py-2 sm:px-4 text-sm font-medium transition-all text-gray-400 hover:text-white hover:bg-gray-800';
    const notSetUpClass =
        'inline-flex items-center gap-1.5 rounded-md px-2 py-2 sm:px-4 text-sm font-medium transition-all text-gray-400 hover:text-white hover:bg-gray-800';

    return (
        <PageLayout
            flush
            noHeaderBorder
            header={
                <PageHeader
                    icon={<Layers className="text-purple-500" size={22} />}
                    title={t('advanced.title')}
                    subtitle={t('advanced.subtitle')}
                    wrapTitle
                    wrapSubtitle
                    actions={
                        <div className="flex max-w-[calc(100vw-2rem)] flex-wrap items-center gap-2 sm:max-w-full sm:justify-end">
                            <div className="flex max-w-full flex-wrap bg-gray-900 p-1 rounded-lg border border-gray-800">
                                <button
                                    onClick={() => setActiveTab('adguard')}
                                    className={`flex items-center gap-2 px-2 py-2 sm:px-4 rounded-md text-sm font-medium transition-all ${activeTab === 'adguard'
                                        ? 'bg-blue-600 text-white shadow-lg'
                                        : 'text-gray-400 hover:text-white hover:bg-gray-800'
                                        }`}
                                >
                                    <Shield size={16} />
                                    {t('advanced.adguard')}
                                </button>
                                <button
                                    onClick={() => setActiveTab('technitium')}
                                    className={`flex items-center gap-2 px-2 py-2 sm:px-4 rounded-md text-sm font-medium transition-all ${activeTab === 'technitium'
                                        ? 'bg-orange-600 text-white shadow-lg'
                                        : 'text-gray-400 hover:text-white hover:bg-gray-800'
                                        }`}
                                >
                                    <Globe size={16} />
                                    {t('advanced.technitium')}
                                </button>
                            </div>
                            {patchmonUrl ? (
                                <a
                                    href={patchmonUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={externalLinkClass}
                                    title={t('advanced.patchmon')}
                                >
                                    <ExternalLink size={16} />
                                    {t('advanced.patchmon')}
                                </a>
                            ) : (
                                <a
                                    href="/patchmon"
                                    className={notSetUpClass}
                                    title={t('advanced.not_set_up')}
                                >
                                    <ExternalLink size={16} />
                                    {t('advanced.patchmon')} ({t('advanced.not_set_up')})
                                </a>
                            )}
                            {wazuhUrl ? (
                                <a
                                    href={wazuhUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={externalLinkClass}
                                    title={t('advanced.wazuh_link')}
                                >
                                    <ExternalLink size={16} />
                                    {t('advanced.wazuh_link')}
                                </a>
                            ) : (
                                <a
                                    href="/wazuh"
                                    className={notSetUpClass}
                                    title={t('advanced.not_set_up')}
                                >
                                    <ExternalLink size={16} />
                                    {t('advanced.wazuh_link')} ({t('advanced.not_set_up')})
                                </a>
                            )}
                        </div>
                    }
                />
            }
        >
            <div className="relative w-full h-full min-h-[70dvh] lg:min-h-0 bg-white">
                {activeTab === 'adguard' && (
                    <iframe
                        src="/adguard/"
                        title={t('advanced.adguard')}
                        className="absolute inset-0 w-full h-full border-0"
                        allow="clipboard-write"
                    />
                )}

                {activeTab === 'technitium' && (
                    <iframe
                        src="/technitium/"
                        title={t('advanced.technitium')}
                        className="absolute inset-0 w-full h-full border-0"
                        allow="clipboard-write"
                    />
                )}
            </div>
        </PageLayout>
    );
}
