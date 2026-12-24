'use client';

import { useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { Ban, Globe, ShieldAlert } from 'lucide-react';

import { Button } from '../app/components/ui';
import Modal from '../app/components/ui/Modal';
import { useToast } from '../app/components/ui/Toast';
import { useTranslation } from '@/lib/i18n-context';
import { postJson } from '../app/security/helpers';
import { blockErrorKey, type Translate } from '../app/devices/helpers';

export type BlockDialogKind = 'domain' | 'deviceDns' | 'deviceInternet' | 'remoteIp';

type DurationChoice = '60' | '480' | '1440' | 'forever';

const ACTIONS: Record<BlockDialogKind, string> = {
    domain: 'blocks.create_domain',
    deviceDns: 'blocks.create_dns',
    deviceInternet: 'blocks.create_internet',
    remoteIp: 'blocks.create_remote',
};

const EXPLANATIONS: Record<BlockDialogKind, string> = {
    domain: 'blocks.explain_domain',
    deviceDns: 'blocks.explain_dns',
    deviceInternet: 'blocks.explain_internet',
    remoteIp: 'blocks.explain_remote',
};

const ICONS: Record<BlockDialogKind, typeof Ban> = {
    domain: Globe,
    deviceDns: Ban,
    deviceInternet: ShieldAlert,
    remoteIp: ShieldAlert,
};

const DURATIONS: Array<{ value: DurationChoice; label: string }> = [
    { value: '60', label: 'blocks.duration_1h' },
    { value: '480', label: 'blocks.duration_8h' },
    { value: '1440', label: 'blocks.duration_24h' },
    { value: 'forever', label: 'blocks.duration_until_lifted' },
];

export interface BlockDialogProps {
    open: boolean;
    kind: BlockDialogKind;
    /** Device key or domain, exactly what the API expects. */
    target: string;
    /** Plain label shown in the dialog; never used as HTML. */
    label: string;
    /** False disables an internet block and explains why. */
    internetAvailable: boolean;
    /** False disables a remoteIp block (no attacker alias configured). */
    remoteAvailable?: boolean;
    /** For remoteIp: the incident the address is taken from, never a typed address. */
    incidentId?: string;
    onClose: () => void;
    /** Called after a successful create, before the dialog closes. */
    onCreated?: () => void | Promise<void>;
}

function actionLabel(kind: BlockDialogKind, t: Translate): string {
    return t(ACTIONS[kind]);
}

/**
 * Shared confirmation dialog for every manual block. Nothing is sent before
 * the user picks a duration and presses the action button.
 */
export default function BlockDialog({
    open,
    kind,
    target,
    label,
    internetAvailable,
    remoteAvailable = true,
    incidentId,
    onClose,
    onCreated,
}: BlockDialogProps) {
    const { t } = useTranslation();
    const toast = useToast();
    const fieldName = useId();

    const [duration, setDuration] = useState<DurationChoice>('60');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Every opening starts fresh; a previous error or choice never leaks in.
    useEffect(() => {
        if (!open) return;
        setDuration('60');
        setBusy(false);
        setError(null);
    }, [open, kind, target]);

    const internetUnavailable =
        (kind === 'deviceInternet' && !internetAvailable) ||
        (kind === 'remoteIp' && !remoteAvailable);
    const Icon = ICONS[kind];
    const durations =
        kind === 'remoteIp' ? DURATIONS.filter(option => option.value !== 'forever') : DURATIONS;

    const submit = async () => {
        setBusy(true);
        setError(null);
        try {
            await postJson(
                '/api/blocks',
                kind === 'remoteIp'
                    ? {
                          kind,
                          incidentId,
                          durationMinutes: duration === 'forever' ? null : Number(duration),
                      }
                    : {
                          kind,
                          target,
                          durationMinutes: duration === 'forever' ? null : Number(duration),
                      }
            );
            toast.success(t('blocks.created', [actionLabel(kind, t)]));
            await onCreated?.();
            onClose();
        } catch (err) {
            const code = err instanceof Error ? err.message : '';
            setError(
                kind === 'remoteIp' && code === 'invalid_target'
                    ? t('blocks.error_invalid_target_remote')
                    : t(blockErrorKey(code))
            );
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal
            open={open}
            onClose={onClose}
            title={actionLabel(kind, t)}
            icon={<Icon size={18} className="flex-shrink-0 text-blue-400" />}
            size="md"
            closeOnBackdrop={!busy}
            footer={
                <>
                    <Button variant="secondary" onClick={onClose} disabled={busy}>
                        {t('common.cancel')}
                    </Button>
                    <Button
                        variant="danger"
                        loading={busy}
                        disabled={internetUnavailable}
                        onClick={() => void submit()}
                    >
                        {actionLabel(kind, t)}
                    </Button>
                </>
            }
        >
            <div className="space-y-4">
                <p className="break-words text-sm text-gray-300">{t(EXPLANATIONS[kind])}</p>

                <div className="rounded-lg border border-gray-800 bg-gray-900/50 px-3 py-2">
                    <p className="text-xs text-gray-500">{t('blocks.target')}</p>
                    <p className="mt-0.5 break-all text-sm text-white">{label}</p>
                </div>

                <fieldset>
                    <legend className="mb-2 text-sm text-gray-400">
                        {t('blocks.duration')}
                    </legend>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {durations.map(option => (
                            <label
                                key={option.value}
                                className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${
                                    duration === option.value
                                        ? 'border-blue-600 bg-blue-950/30 text-white'
                                        : 'border-gray-800 bg-gray-900 text-gray-300 hover:border-gray-700'
                                }`}
                            >
                                <input
                                    type="radio"
                                    name={fieldName}
                                    value={option.value}
                                    checked={duration === option.value}
                                    onChange={() => setDuration(option.value)}
                                    className="h-4 w-4 accent-blue-600"
                                />
                                {t(option.label)}
                            </label>
                        ))}
                    </div>
                </fieldset>

                {internetUnavailable && (
                    <div className="flex items-start gap-2 rounded-lg border border-yellow-800/60 bg-yellow-950/30 px-3 py-2 text-sm text-yellow-200">
                        <ShieldAlert size={16} className="mt-0.5 flex-shrink-0" />
                        <div className="min-w-0 space-y-1">
                            <p className="break-words">
                                {kind === 'remoteIp'
                                    ? t('blocks.remote_off')
                                    : t('blocks.internet_off')}
                            </p>
                            <Link
                                href="/settings"
                                className="inline-block font-medium text-blue-300 underline-offset-2 hover:underline"
                            >
                                {t('blocks.internet_off_link')}
                            </Link>
                        </div>
                    </div>
                )}

                {error && (
                    <p
                        role="alert"
                        className="break-words rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-2 text-sm text-red-200"
                    >
                        {error}
                    </p>
                )}
            </div>
        </Modal>
    );
}
