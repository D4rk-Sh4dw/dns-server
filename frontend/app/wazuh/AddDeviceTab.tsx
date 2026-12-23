'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Loader2 } from 'lucide-react';

import { Button, Card, Input, Select } from '../components/ui';
import { useToast } from '../components/ui/Toast';
import { useTranslation } from '@/lib/i18n-context';
import {
    buildInstallCommands,
    type WazuhInstallPlatform,
    type WazuhInstallErrorCode,
} from '@/lib/wazuh-install';
import type { EnrollResponse, WazuhOverview } from './types';
import { cleanVersion, wazuhErrorText } from './helpers';

const PLATFORMS: readonly WazuhInstallPlatform[] = [
    'windows',
    'debian',
    'fedora',
    'macos',
];

const POLL_MS = 10_000;
const POLL_MAX_MS = 5 * 60 * 1000;

interface AddDeviceTabProps {
    overview: WazuhOverview | null;
    onReload: () => Promise<void>;
}

type PollState = 'idle' | 'waiting' | 'found' | 'timeout';

function installErrorKey(code: WazuhInstallErrorCode): string {
    if (code === 'invalid_version') return 'wazuh.add.version_unknown';
    return 'wazuh.add.error';
}

/** Platform, name, one-time command and the poll until the agent appears. */
export default function AddDeviceTab({ overview, onReload }: AddDeviceTabProps) {
    const { t } = useTranslation();
    const toast = useToast();

    const [platform, setPlatform] = useState<WazuhInstallPlatform>('windows');
    const [name, setName] = useState('');
    const [token, setToken] = useState<EnrollResponse | null>(null);
    const [block, setBlock] = useState<string | null>(null);
    const [language, setLanguage] = useState<'bash' | 'powershell'>('powershell');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [copied, setCopied] = useState(false);
    const [poll, setPoll] = useState<PollState>('idle');
    const watchName = useRef<string | null>(null);

    const version = cleanVersion(overview?.manager.apiVersion);

    const generate = async () => {
        setError(null);
        setBlock(null);
        setToken(null);
        setCopied(false);
        setPoll('idle');

        if (!version) {
            setError(t('wazuh.add.version_unknown'));
            return;
        }

        setBusy(true);
        try {
            const res = await fetch('/api/wazuh/enroll', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: '{}',
            });
            const data = (await res.json().catch(() => null)) as
                | (EnrollResponse & { error?: string })
                | null;
            if (!res.ok || !data?.token) {
                setError(wazuhErrorText(String(data?.error ?? 'invalid_response'), t));
                return;
            }

            const built = buildInstallCommands({
                platform,
                token: data.token,
                name: name.trim(),
                version,
            });
            if ('error' in built) {
                setError(t(installErrorKey(built.error)));
                return;
            }

            setToken(data);
            setBlock(built.commands.block);
            setLanguage(built.commands.language);
            watchName.current = name.trim();
            setPoll('waiting');
        } catch {
            setError(t('wazuh.add.error'));
        } finally {
            setBusy(false);
        }
    };

    // Poll until the named agent shows up, then stop. The server caches the
    // overview for 60 s, so an answer can lag by up to a minute.
    useEffect(() => {
        if (poll !== 'waiting' || !watchName.current) return;
        const started = Date.now();
        let cancelled = false;

        const tick = async () => {
            if (cancelled) return;
            try {
                const res = await fetch('/api/wazuh/overview', { cache: 'no-store' });
                const data = (await res.json().catch(() => null)) as
                    | ({ configured?: boolean; agents?: { name?: unknown }[] })
                    | null;
                const found = Array.isArray(data?.agents)
                    ? data.agents.some(
                          agent =>
                              typeof agent?.name === 'string' &&
                              agent.name === watchName.current
                      )
                    : false;
                if (found) {
                    if (!cancelled) {
                        setPoll('found');
                        await onReload();
                        toast.success(t('wazuh.add.found'));
                    }
                    return;
                }
            } catch {
                // A failed poll simply tries again.
            }
            if (Date.now() - started > POLL_MAX_MS) {
                if (!cancelled) setPoll('timeout');
            }
        };

        void tick();
        const timer = window.setInterval(() => void tick(), POLL_MS);
        return () => {
            cancelled = true;
            window.clearInterval(timer);
        };
    }, [poll, onReload, t, toast]);

    const copy = async () => {
        if (!block) return;
        try {
            await navigator.clipboard.writeText(block);
            setCopied(true);
            toast.success(t('wazuh.add.copied'));
        } catch {
            toast.error(t('wazuh.add.error'));
        }
    };

    return (
        <div className="space-y-5">
            <Card title={t('wazuh.add.title')}>
                <div className="space-y-4">
                    <p className="text-sm text-gray-400">{t('wazuh.add.desc')}</p>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <Select
                            label={t('wazuh.add.platform')}
                            value={platform}
                            disabled={busy}
                            onChange={event => {
                                setPlatform(event.target.value as WazuhInstallPlatform);
                                setBlock(null);
                                setPoll('idle');
                            }}
                        >
                            {PLATFORMS.map(value => (
                                <option key={value} value={value}>
                                    {t(`wazuh.add.platform_${value}`)}
                                </option>
                            ))}
                        </Select>
                        <Input
                            label={t('wazuh.add.name')}
                            hint={t('wazuh.add.name_hint')}
                            value={name}
                            placeholder="wohnzimmer-pc"
                            disabled={busy}
                            onChange={event => setName(event.target.value)}
                        />
                    </div>

                    {platform === 'macos' && (
                        <p className="text-xs text-amber-200">
                            {t('wazuh.add.platform_macos')}
                        </p>
                    )}
                    <p className="text-xs text-gray-500">{t('wazuh.add.unsupported')}</p>

                    {error && (
                        <p className="rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-2 text-sm text-red-200">
                            {error}
                        </p>
                    )}

                    <div className="flex justify-end">
                        <Button variant="primary" loading={busy} onClick={() => void generate()}>
                            {busy ? t('wazuh.add.generating') : t('wazuh.add.generate')}
                        </Button>
                    </div>
                </div>
            </Card>

            {block && (
                <Card title={t('wazuh.add.command_title')}>
                    <div className="space-y-3">
                        {language === 'powershell' && (
                            <p className="text-xs text-gray-400">{t('wazuh.add.admin_shell')}</p>
                        )}
                        <pre className="max-h-96 overflow-auto rounded-lg border border-gray-800 bg-black p-4 text-xs text-gray-200">
                            <code className="whitespace-pre-wrap break-words">{block}</code>
                        </pre>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="min-w-0 space-y-1 text-xs text-gray-400">
                                <p>{t('wazuh.add.token_note')}</p>
                                <p>{t('wazuh.add.token_once')}</p>
                                {token?.expires && (
                                    <p className="break-all text-gray-500">
                                        {token.expires}
                                    </p>
                                )}
                            </div>
                            <Button
                                variant="secondary"
                                icon={copied ? <Check size={16} /> : <Copy size={16} />}
                                onClick={() => void copy()}
                            >
                                {copied ? t('wazuh.add.copied') : t('wazuh.add.copy')}
                            </Button>
                        </div>

                        {poll === 'waiting' && (
                            <p className="flex items-center gap-2 text-sm text-blue-200">
                                <Loader2 size={16} className="animate-spin" />
                                {t('wazuh.add.waiting')}
                            </p>
                        )}
                        {poll === 'found' && (
                            <p className="text-sm text-emerald-300">{t('wazuh.add.found')}</p>
                        )}
                        {poll === 'timeout' && (
                            <div className="space-y-1 text-sm text-amber-200">
                                <p>{t('wazuh.add.timeout')}</p>
                                <p className="text-xs">{t('wazuh.add.not_found')}</p>
                            </div>
                        )}
                    </div>
                </Card>
            )}
        </div>
    );
}
