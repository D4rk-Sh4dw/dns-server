'use client';

import { useState } from 'react';

import { Button, Select } from '../../components/ui';
import Modal from '../../components/ui/Modal';
import { useToast } from '../../components/ui/Toast';
import { useTranslation } from '@/lib/i18n-context';

const DURATIONS = [60, 480, 1440] as const;

function isPrivateAddress(address: string): boolean {
    const parts = address.split('.');
    if (parts.length === 4 && parts.every(part => /^\d{1,3}$/.test(part))) {
        const [a, b] = parts.map(Number);
        return (
            a === 10 ||
            (a === 172 && b >= 16 && b <= 31) ||
            (a === 192 && b === 168) ||
            (a === 100 && b >= 64 && b <= 127) ||
            (a === 169 && b === 254) ||
            a === 127
        );
    }
    const text = address.toLowerCase();
    return text === '::' || text === '::1' || /^f[cd]/.test(text) || /^fe[89ab]/.test(text);
}

export default function WazuhResponseAction({
    action,
    findingIndex,
    findingId,
    valueLabel,
}: {
    action: 'blockIp' | 'lockAccount';
    findingIndex: string;
    findingId: string;
    /** Address or user name shown in the confirmation. */
    valueLabel: string;
}) {
    const { t } = useTranslation();
    const toast = useToast();
    const [open, setOpen] = useState(false);
    const [minutes, setMinutes] = useState<number>(60);
    const [confirmPrivate, setConfirmPrivate] = useState(false);
    const [busy, setBusy] = useState(false);

    const isIp = action === 'blockIp';
    const privateAddress = isIp && isPrivateAddress(valueLabel);

    const submit = async () => {
        if (privateAddress && !confirmPrivate) return;
        setBusy(true);
        try {
            const res = await fetch('/api/wazuh/responses', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action,
                    findingIndex,
                    findingId,
                    minutes,
                    confirmPrivate: privateAddress ? confirmPrivate : false,
                }),
            });
            await res.json().catch(() => null);
            if (!res.ok) {
                toast.error(t('wazuh.response.failed'));
                return;
            }
            toast.success(t('wazuh.response.handed_over'));
            setOpen(false);
        } catch {
            toast.error(t('wazuh.response.failed'));
        } finally {
            setBusy(false);
        }
    };

    return (
        <>
            <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
                {t(isIp ? 'wazuh.response.block_ip' : 'wazuh.response.lock_user')}
            </Button>
            <Modal
                open={open}
                onClose={() => setOpen(false)}
                title={t('wazuh.response.confirm_title')}
                size="sm"
                footer={
                    <>
                        <Button variant="ghost" onClick={() => setOpen(false)}>
                            {t('security.automation.form_cancel')}
                        </Button>
                        <Button
                            variant="danger"
                            loading={busy}
                            disabled={privateAddress && !confirmPrivate}
                            onClick={() => void submit()}
                        >
                            {t('wazuh.response.handed_over')}
                        </Button>
                    </>
                }
            >
                <p className="break-words text-sm text-gray-300">
                    {t(
                        isIp ? 'wazuh.response.confirm_block' : 'wazuh.response.confirm_lock',
                        [valueLabel, t(`wazuh.response.duration_${minutes}`)]
                    )}
                </p>
                <label className="mt-4 block text-xs text-gray-400">
                    {t('wazuh.response.duration')}
                    <Select
                        className="mt-1"
                        value={minutes}
                        onChange={event => setMinutes(Number(event.target.value))}
                    >
                        {DURATIONS.map(duration => (
                            <option key={duration} value={duration}>
                                {t(`wazuh.response.duration_${duration}`)}
                            </option>
                        ))}
                    </Select>
                </label>
                {privateAddress && (
                    <div className="mt-4 space-y-2">
                        <p className="break-words rounded-lg border border-amber-900/60 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
                            {t('wazuh.response.private_warning')}
                        </p>
                        <label className="flex items-center gap-2 text-xs text-gray-300">
                            <input
                                type="checkbox"
                                checked={confirmPrivate}
                                onChange={event => setConfirmPrivate(event.target.checked)}
                            />
                            {t('wazuh.response.private_confirm')}
                        </label>
                    </div>
                )}
                <p className="mt-4 break-words text-xs text-gray-500">
                    {t('wazuh.response.note')}
                </p>
            </Modal>
        </>
    );
}
