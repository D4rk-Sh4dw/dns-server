'use client';

import { useState } from 'react';
import { Check, Cloud } from 'lucide-react';
import Modal from '../components/ui/Modal';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import Checkbox from '../components/ui/Checkbox';
import { useTranslation } from '@/lib/i18n-context';
import { useToast } from '../components/ui/Toast';
import type {
    CloudflareRecord,
    FieldErrorKey,
    FieldErrors,
    RecordFormState,
    ZoneRef,
} from './types';
import { EMPTY_FORM, PROXYABLE_TYPES, RECORD_TYPES, TTL_OPTIONS } from './types';
import {
    absoluteName,
    errorMessage,
    postJson,
    shortName,
    validateRecordForm,
} from './helpers';

interface RecordModalProps {
    zone: ZoneRef;
    editingRecord: CloudflareRecord | null;
    onClose: () => void;
    onSaved: () => Promise<void>;
}

function formFromRecord(rec: CloudflareRecord, zoneName: string): RecordFormState {
    const relative = shortName(rec.name, zoneName);
    return {
        type: rec.type,
        name: relative === '@' ? '@' : relative,
        content: rec.content ?? '',
        ttl: rec.ttl || 1,
        priority: rec.priority ?? rec.data?.priority ?? 10,
        proxied: !!rec.proxied,
        weight: rec.data?.weight ?? 0,
        port: rec.data?.port ?? 0,
        target: rec.data?.target ?? '',
    };
}

/** Add/edit dialog for a Cloudflare DNS record. */
export default function RecordModal({ zone, editingRecord, onClose, onSaved }: RecordModalProps) {
    const toast = useToast();
    const { t } = useTranslation();
    const [recordForm, setRecordForm] = useState<RecordFormState>(() =>
        editingRecord ? formFromRecord(editingRecord, zone.name) : EMPTY_FORM
    );
    const [formErrors, setFormErrors] = useState<FieldErrors>({});
    const [saving, setSaving] = useState(false);

    function updateForm<K extends keyof RecordFormState>(key: K, value: RecordFormState[K]) {
        setRecordForm(prev => ({ ...prev, [key]: value }));
        setFormErrors(prev => {
            if (!(key in prev)) return prev;
            const next = { ...prev };
            delete next[key as FieldErrorKey];
            return next;
        });
    }

    const saveRecord = async () => {
        if (!zone.id) {
            toast.error(t('cloudflare.zone_not_managed'));
            return;
        }
        const validation = validateRecordForm(recordForm, t);
        setFormErrors(validation);
        if (Object.keys(validation).length > 0) return;

        setSaving(true);
        try {
            const fullName = absoluteName(recordForm.name, zone.name);
            const record: Record<string, unknown> = {
                type: recordForm.type,
                name: fullName,
                ttl: recordForm.ttl,
            };

            if (recordForm.type === 'SRV') {
                record.data = {
                    priority: recordForm.priority,
                    weight: recordForm.weight,
                    port: recordForm.port,
                    target: recordForm.target.trim(),
                };
            } else {
                record.content = recordForm.content.trim();
                if (recordForm.type === 'MX') record.priority = recordForm.priority;
            }

            if (PROXYABLE_TYPES.includes(recordForm.type)) {
                record.proxied = recordForm.proxied;
            }

            await postJson('/api/cloudflare/records', {
                action: editingRecord ? 'update' : 'create',
                zoneId: zone.id,
                recordId: editingRecord?.id,
                record,
            });

            await onSaved();
            toast.success(editingRecord ? t('cloudflare.record_updated') : t('cloudflare.record_created'));
            onClose();
        } catch (err) {
            toast.error(errorMessage(err, t('cloudflare.save_record_failed')));
        } finally {
            setSaving(false);
        }
    };

    const contentLabel =
        recordForm.type === 'A'
            ? t('cloudflare.content_ipv4')
            : recordForm.type === 'AAAA'
              ? t('cloudflare.content_ipv6')
              : recordForm.type === 'CNAME'
                ? t('cloudflare.content_target')
                : recordForm.type === 'TXT'
                  ? t('cloudflare.content_text')
                  : recordForm.type === 'MX'
                    ? t('cloudflare.content_mail')
                    : t('cloudflare.content');

    return (
        <Modal
            open
            onClose={onClose}
            size="md"
            title={editingRecord ? t('cloudflare.modal_title_edit') : t('cloudflare.modal_title_add')}
            icon={<Cloud size={18} className="text-orange-400" />}
            footer={
                <>
                    <Button variant="secondary" onClick={onClose}>
                        {t('common.cancel')}
                    </Button>
                    <Button
                        type="submit"
                        form="cloudflare-record-form"
                        loading={saving}
                        icon={<Check size={16} />}
                        className="bg-orange-600 hover:bg-orange-500 focus:ring-orange-500"
                    >
                        {editingRecord ? t('cloudflare.update_record') : t('cloudflare.create_record')}
                    </Button>
                </>
            }
        >
            <form
                id="cloudflare-record-form"
                noValidate
                onSubmit={event => {
                    event.preventDefault();
                    void saveRecord();
                }}
                className="space-y-4"
            >
                <Select
                    label={t('cloudflare.type')}
                    value={recordForm.type}
                    onChange={e => updateForm('type', e.target.value)}
                    disabled={!!editingRecord}
                    className="focus:border-orange-500"
                >
                    {RECORD_TYPES.map(type => (
                        <option key={type} value={type}>
                            {type}
                        </option>
                    ))}
                </Select>

                <Input
                    label={
                        <>
                            {t('cloudflare.name')}{' '}
                            <span className="text-gray-600">{t('cloudflare.use_at_for_root')}</span>
                        </>
                    }
                    value={recordForm.name}
                    onChange={e => updateForm('name', e.target.value)}
                    placeholder={t('cloudflare.name_placeholder')}
                    className="font-mono focus:border-orange-500"
                    hint={
                        <>
                            {t('cloudflare.full_name')}{' '}
                            <span className="font-mono">{absoluteName(recordForm.name, zone.name)}</span>
                        </>
                    }
                />

                {recordForm.type === 'SRV' ? (
                    <>
                        <div className="grid grid-cols-3 gap-3">
                            <Input
                                type="number"
                                label={t('cloudflare.priority')}
                                value={recordForm.priority}
                                onChange={e => updateForm('priority', Number(e.target.value) || 0)}
                                error={formErrors.priority}
                                className={formErrors.priority ? undefined : 'focus:border-orange-500'}
                            />
                            <Input
                                type="number"
                                label={t('cloudflare.weight')}
                                value={recordForm.weight}
                                onChange={e => updateForm('weight', Number(e.target.value) || 0)}
                                className="focus:border-orange-500"
                            />
                            <Input
                                type="number"
                                label={t('cloudflare.port')}
                                value={recordForm.port}
                                onChange={e => updateForm('port', Number(e.target.value) || 0)}
                                error={formErrors.port}
                                className={formErrors.port ? undefined : 'focus:border-orange-500'}
                            />
                        </div>
                        <Input
                            label={t('cloudflare.target_hostname')}
                            value={recordForm.target}
                            onChange={e => updateForm('target', e.target.value)}
                            placeholder={t('cloudflare.example_sip')}
                            error={formErrors.target}
                            className={
                                formErrors.target ? 'font-mono' : 'font-mono focus:border-orange-500'
                            }
                        />
                    </>
                ) : (
                    <Input
                        label={contentLabel}
                        value={recordForm.content}
                        onChange={e => updateForm('content', e.target.value)}
                        error={formErrors.content}
                        className={
                            formErrors.content ? 'font-mono' : 'font-mono focus:border-orange-500'
                        }
                    />
                )}

                {recordForm.type === 'MX' && (
                    <Input
                        type="number"
                        label={t('cloudflare.priority')}
                        value={recordForm.priority}
                        onChange={e => updateForm('priority', Number(e.target.value) || 0)}
                        error={formErrors.priority}
                        className={formErrors.priority ? undefined : 'focus:border-orange-500'}
                    />
                )}

                {PROXYABLE_TYPES.includes(recordForm.type) && (
                    <Checkbox
                        checked={recordForm.proxied}
                        onChange={e => updateForm('proxied', e.target.checked)}
                        label={t('cloudflare.proxied_checkbox')}
                        className="text-orange-500 focus:ring-orange-500"
                    />
                )}

                <Select
                    label={t('cloudflare.ttl')}
                    value={recordForm.ttl}
                    onChange={e => updateForm('ttl', Number(e.target.value))}
                >
                    {TTL_OPTIONS.map(option => (
                        <option key={option.value} value={option.value}>
                            {t(option.labelKey)}
                        </option>
                    ))}
                </Select>
            </form>
        </Modal>
    );
}
