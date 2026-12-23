'use client';

import { useState } from 'react';
import { Ban, LockOpen, MonitorSmartphone, Save, ShieldAlert, Trash2 } from 'lucide-react';

import { Badge, Button, Input, Modal, Select, Textarea } from '../components/ui';
import { useConfirm } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';
import BlockDialog from '../../components/BlockDialog';
import { useTranslation } from '@/lib/i18n-context';
import { DEVICE_TYPES, type ActiveBlock, type DeviceApproval, type DeviceType } from '@/lib/device-types';
import type { DeviceWithMeta } from './types';
import {
    blockErrorKey,
    blockKindLabel,
    blockState,
    blockStateLabel,
    deviceDisplayName,
    deviceErrorKey,
    deviceMac,
    formatRemaining,
    sourceLabel,
    typeLabel,
} from './helpers';
import { absoluteTime, deleteJson, patchJson, relativeTime } from '../security/helpers';

interface DeviceDetailDialogProps {
    device: DeviceWithMeta;
    /** Visible device blocks of this device. */
    blocks: ActiveBlock[];
    internetAvailable: boolean;
    onClose: () => void;
    onChanged: () => void | Promise<void>;
}

function hasBlock(device: DeviceWithMeta, blocks: ActiveBlock[]): boolean {
    if (device.blocks.length > 0) return true;
    return blocks.some(
        block =>
            (block.kind === 'deviceDns' || block.kind === 'deviceInternet') &&
            block.target === device.key
    );
}

/**
 * Detail dialog. The form is local state, so a poll in the background can
 * never overwrite text that is being edited.
 */
export default function DeviceDetailDialog({
    device,
    blocks,
    internetAvailable,
    onClose,
    onChanged,
}: DeviceDetailDialogProps) {
    const { t } = useTranslation();
    const toast = useToast();
    const askConfirm = useConfirm();

    const [customName, setCustomName] = useState(device.customName);
    const [type, setType] = useState<DeviceType | ''>(device.type ?? '');
    const [owner, setOwner] = useState(device.owner);
    const [notes, setNotes] = useState(device.notes);
    const [approval, setApproval] = useState<DeviceApproval>(device.approval);
    const [busy, setBusy] = useState<'save' | 'delete' | null>(null);
    const [unblocking, setUnblocking] = useState<Record<string, boolean>>({});
    const [error, setError] = useState<string | null>(null);
    const [blockKind, setBlockKind] = useState<'deviceDns' | 'deviceInternet' | null>(null);

    const now = Date.now();
    const name = deviceDisplayName(device);
    const mac = deviceMac(device.key);
    const blocked = hasBlock(device, blocks);

    const save = async () => {
        setBusy('save');
        setError(null);
        try {
            await patchJson('/api/devices', {
                key: device.key,
                customName,
                type: type === '' ? null : type,
                owner,
                notes,
                approval,
            });
            toast.success(t('devices.saved'));
            await onChanged();
        } catch (err) {
            const code = err instanceof Error ? err.message : '';
            setError(t(deviceErrorKey(code)));
        } finally {
            setBusy(null);
        }
    };

    const remove = async () => {
        const confirmed = await askConfirm({
            title: t('devices.delete_title'),
            message: t('devices.delete_message'),
            confirmLabel: t('devices.delete'),
            danger: true,
        });
        if (!confirmed) return;

        setBusy('delete');
        setError(null);
        try {
            await deleteJson('/api/devices', { key: device.key });
            toast.success(t('devices.deleted'));
            await onChanged();
            onClose();
        } catch (err) {
            const code = err instanceof Error ? err.message : '';
            setError(t(deviceErrorKey(code)));
        } finally {
            setBusy(null);
        }
    };

    const unblock = async (block: ActiveBlock) => {
        const confirmed = await askConfirm({
            title: t('blocks.unblock_title'),
            message: t('blocks.unblock_message', [block.label]),
            confirmLabel: t('blocks.unblock'),
            danger: true,
        });
        if (!confirmed) return;

        setUnblocking(prev => ({ ...prev, [block.id]: true }));
        try {
            await deleteJson('/api/blocks', { id: block.id });
            toast.success(t('devices.unblocked'));
            await onChanged();
        } catch (err) {
            toast.error(
                err instanceof Error && err.message
                    ? t(blockErrorKey(err.message))
                    : t('devices.unblock_failed')
            );
        } finally {
            setUnblocking(prev => {
                const next = { ...prev };
                delete next[block.id];
                return next;
            });
        }
    };

    const closeBlockDialog = () => setBlockKind(null);
    const created = async () => {
        await onChanged();
    };

    return (
        <>
            <Modal
                open
                onClose={onClose}
                title={t('devices.detail_title', [name])}
                icon={<MonitorSmartphone size={18} className="flex-shrink-0 text-blue-400" />}
                size="lg"
                footer={
                    <>
                        <Button variant="secondary" onClick={onClose} disabled={busy !== null}>
                            {t('common.cancel')}
                        </Button>
                        {!blocked && (
                            <Button
                                variant="danger"
                                icon={<Trash2 size={16} />}
                                loading={busy === 'delete'}
                                disabled={busy !== null}
                                onClick={() => void remove()}
                            >
                                {t('devices.delete')}
                            </Button>
                        )}
                        <Button
                            icon={<Save size={16} />}
                            loading={busy === 'save'}
                            disabled={busy !== null}
                            onClick={() => void save()}
                        >
                            {t('devices.save')}
                        </Button>
                    </>
                }
            >
                <div className="space-y-5">
                    {error && (
                        <p
                            role="alert"
                            className="break-words rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-2 text-sm text-red-200"
                        >
                            {error}
                        </p>
                    )}

                    {device.randomMac && (
                        <p className="rounded-lg border border-gray-800 bg-gray-900/50 px-3 py-2 text-xs text-gray-400">
                            {t('devices.random_mac_hint')}
                        </p>
                    )}

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <Input
                            label={t('devices.field_custom_name')}
                            value={customName}
                            maxLength={64}
                            onChange={event => setCustomName(event.target.value)}
                            placeholder={device.observedName || name}
                        />
                        <Select
                            label={t('devices.field_type')}
                            value={type}
                            onChange={event => setType(event.target.value as DeviceType | '')}
                        >
                            <option value="">{t('devices.type_none')}</option>
                            {DEVICE_TYPES.map(value => (
                                <option key={value} value={value}>
                                    {typeLabel(value, t)}
                                </option>
                            ))}
                        </Select>
                        <Input
                            label={t('devices.field_owner')}
                            value={owner}
                            maxLength={64}
                            onChange={event => setOwner(event.target.value)}
                        />
                        <Select
                            label={t('devices.field_approval')}
                            value={approval}
                            onChange={event =>
                                setApproval(event.target.value as DeviceApproval)
                            }
                        >
                            <option value="new">{t('devices.approval_new')}</option>
                            <option value="approved">{t('devices.approval_approved')}</option>
                            <option value="rejected">{t('devices.approval_rejected')}</option>
                        </Select>
                    </div>

                    <Textarea
                        label={t('devices.field_notes')}
                        value={notes}
                        maxLength={500}
                        rows={3}
                        onChange={event => setNotes(event.target.value)}
                    />

                    <dl className="grid grid-cols-1 gap-3 border-t border-gray-900 pt-4 text-sm sm:grid-cols-2">
                        <div className="min-w-0">
                            <dt className="text-xs text-gray-500">{t('devices.field_mac')}</dt>
                            <dd className="mt-0.5 break-all font-mono text-gray-300">
                                {mac ?? '—'}
                            </dd>
                        </div>
                        <div className="min-w-0">
                            <dt className="text-xs text-gray-500">{t('devices.field_first_seen')}</dt>
                            <dd className="mt-0.5 text-gray-300">
                                {absoluteTime(device.firstSeen)}
                            </dd>
                        </div>
                        <div className="min-w-0 sm:col-span-2">
                            <dt className="text-xs text-gray-500">
                                {t('devices.field_sources')}
                            </dt>
                            <dd className="mt-0.5 flex flex-wrap gap-1.5">
                                {device.sources.length === 0 ? (
                                    <span className="text-gray-400">
                                        {t('devices.sources_none')}
                                    </span>
                                ) : (
                                    device.sources.map(source => (
                                        <Badge key={source}>{sourceLabel(source, t)}</Badge>
                                    ))
                                )}
                            </dd>
                        </div>
                    </dl>

                    <div className="border-t border-gray-900 pt-4">
                        <h3 className="text-sm font-semibold text-white">
                            {t('devices.field_addresses')}
                        </h3>
                        {device.ips.length === 0 ? (
                            <p className="mt-2 text-sm text-gray-400">
                                {t('devices.address_never')}
                            </p>
                        ) : (
                            <ul className="mt-2 space-y-1.5">
                                {device.ips.map(entry => (
                                    <li
                                        key={entry.address}
                                        className="flex flex-wrap items-center justify-between gap-2 text-sm"
                                    >
                                        <span className="break-all font-mono text-gray-300">
                                            {entry.address}
                                        </span>
                                        <span
                                            className="text-xs text-gray-500"
                                            title={absoluteTime(entry.lastSeen)}
                                        >
                                            {t('devices.address_last_seen', [
                                                relativeTime(entry.lastSeen, t),
                                            ])}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>

                    <div className="border-t border-gray-900 pt-4">
                        <h3 className="text-sm font-semibold text-white">
                            {t('devices.blocks_title')}
                        </h3>
                        {blocks.length === 0 ? (
                            <p className="mt-2 text-sm text-gray-400">
                                {t('devices.blocks_empty')}
                            </p>
                        ) : (
                            <ul className="mt-2 space-y-2">
                                {blocks.map(block => {
                                    const state = blockState(block, now);
                                    return (
                                        <li
                                            key={block.id}
                                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-800 bg-gray-900/50 px-3 py-2"
                                        >
                                            <div className="min-w-0 space-y-1">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <Badge variant="warning">
                                                        {blockKindLabel(block.kind, t)}
                                                    </Badge>
                                                    <span className="text-xs text-gray-400">
                                                        {formatRemaining(block.expiresAt, now, t)}
                                                    </span>
                                                </div>
                                                <p className="text-xs text-gray-500">
                                                    {blockStateLabel(state, t)}
                                                </p>
                                            </div>
                                            <Button
                                                variant="secondary"
                                                size="sm"
                                                icon={<LockOpen size={14} />}
                                                loading={!!unblocking[block.id]}
                                                onClick={() => void unblock(block)}
                                            >
                                                {t('devices.unblock')}
                                            </Button>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                        {blocked && (
                            <p className="mt-2 text-xs text-gray-500">
                                {t('devices.delete_blocked_hint')}
                            </p>
                        )}
                    </div>

                    <div className="flex flex-wrap gap-2 border-t border-gray-900 pt-4">
                        <Button
                            variant="secondary"
                            icon={<Ban size={16} />}
                            onClick={() => setBlockKind('deviceDns')}
                        >
                            {t('blocks.create_dns')}
                        </Button>
                        <Button
                            variant="secondary"
                            icon={<ShieldAlert size={16} />}
                            onClick={() => setBlockKind('deviceInternet')}
                        >
                            {t('blocks.create_internet')}
                        </Button>
                    </div>
                </div>
            </Modal>

            {blockKind && (
                <BlockDialog
                    open
                    kind={blockKind}
                    target={device.key}
                    label={name}
                    internetAvailable={internetAvailable}
                    onClose={closeBlockDialog}
                    onCreated={created}
                />
            )}
        </>
    );
}
