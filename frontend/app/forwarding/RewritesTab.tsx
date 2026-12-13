'use client';

import { useCallback, useEffect, useState } from 'react';
import { Plus, Sparkles, Trash2 } from 'lucide-react';
import { useTranslation } from '@/lib/i18n-context';
import {
    Badge,
    Button,
    Card,
    EmptyState,
    Input,
    Modal,
    Skeleton,
    useConfirm,
    useToast,
} from '../components/ui';

interface Rewrite {
    domain: string;
    answer: string;
    type?: string;
}

/** AdGuard derives the record type from the answer, so we do the same. */
function deriveType(answer: string): 'A' | 'AAAA' | 'CNAME' {
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(answer)) return 'A';
    if (answer.includes(':')) return 'AAAA';
    return 'CNAME';
}

export default function RewritesTab() {
    const { t } = useTranslation();
    const toast = useToast();
    const askConfirm = useConfirm();

    const [rewrites, setRewrites] = useState<Rewrite[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [modalOpen, setModalOpen] = useState(false);
    const [domain, setDomain] = useState('');
    const [answer, setAnswer] = useState('');

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetch('/api/adguard/rewrites');
            const data = await res.json();
            if (!res.ok) throw new Error(data.error ?? 'Failed to load rewrites');
            setRewrites(Array.isArray(data.rewrites) ? data.rewrites : []);
        } catch (error) {
            console.error(error);
            toast.error(t('forwarding.rewrite_failed'));
        } finally {
            setLoading(false);
        }
    }, [t, toast]);

    useEffect(() => {
        void load();
    }, [load]);

    const handleAdd = async () => {
        if (!domain.trim() || !answer.trim()) return;
        setSaving(true);
        try {
            const res = await fetch('/api/adguard/rewrites', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ domain: domain.trim(), answer: answer.trim() }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error ?? 'Failed to add rewrite');
            toast.success(t('forwarding.rewrite_added'));
            setModalOpen(false);
            setDomain('');
            setAnswer('');
            await load();
        } catch (error) {
            console.error(error);
            toast.error(t('forwarding.rewrite_failed'));
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (rewrite: Rewrite) => {
        const confirmed = await askConfirm({
            title: t('forwarding.delete_rewrite_title'),
            message: t('forwarding.delete_rewrite_message', [rewrite.domain]),
            confirmLabel: t('common.delete'),
            danger: true,
        });
        if (!confirmed) return;

        try {
            const res = await fetch('/api/adguard/rewrites', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ domain: rewrite.domain, answer: rewrite.answer }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error ?? 'Failed to delete rewrite');
            toast.success(t('forwarding.rewrite_deleted'));
            await load();
        } catch (error) {
            console.error(error);
            toast.error(t('forwarding.rewrite_failed'));
        }
    };

    const previewType = answer.trim() ? deriveType(answer.trim()) : null;

    return (
        <>
            <Card
                title={t('forwarding.tab_rewrites')}
                actions={
                    <Button
                        size="sm"
                        icon={<Plus size={14} />}
                        onClick={() => setModalOpen(true)}
                    >
                        {t('forwarding.add_rewrite')}
                    </Button>
                }
                padded={false}
            >
                <p className="border-b border-gray-900 px-5 py-3 text-sm text-gray-500">
                    {t('forwarding.rewrites_desc')}
                </p>

                {loading ? (
                    <div className="space-y-2 p-5">
                        <Skeleton className="h-10" />
                        <Skeleton className="h-10" />
                        <Skeleton className="h-10" />
                    </div>
                ) : rewrites.length === 0 ? (
                    <EmptyState
                        icon={<Sparkles size={28} />}
                        title={t('forwarding.no_rewrites')}
                    />
                ) : (
                    <ul className="divide-y divide-gray-900">
                        {rewrites.map(rewrite => {
                            const type = rewrite.type || deriveType(rewrite.answer);
                            return (
                                <li
                                    key={`${rewrite.domain}-${rewrite.answer}`}
                                    className="flex items-center gap-3 px-5 py-3"
                                >
                                    <Badge variant="info">{type}</Badge>
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate font-mono text-sm text-gray-200">
                                            {rewrite.domain}
                                        </p>
                                        <p className="truncate font-mono text-xs text-gray-500">
                                            → {rewrite.answer}
                                        </p>
                                    </div>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        aria-label={t('common.delete')}
                                        onClick={() => void handleDelete(rewrite)}
                                    >
                                        <Trash2 size={14} />
                                    </Button>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </Card>

            <Modal
                open={modalOpen}
                onClose={() => setModalOpen(false)}
                title={t('forwarding.add_rewrite')}
                icon={<Sparkles size={18} className="text-blue-400" />}
                footer={
                    <>
                        <Button variant="secondary" onClick={() => setModalOpen(false)}>
                            {t('common.cancel')}
                        </Button>
                        <Button
                            loading={saving}
                            disabled={!domain.trim() || !answer.trim()}
                            onClick={() => void handleAdd()}
                        >
                            {t('forwarding.add_rewrite')}
                        </Button>
                    </>
                }
            >
                <div className="space-y-4">
                    <Input
                        label={t('forwarding.rewrite_domain')}
                        value={domain}
                        onChange={event => setDomain(event.target.value)}
                        placeholder="example.local"
                        autoComplete="off"
                        spellCheck={false}
                    />
                    <Input
                        label={t('forwarding.rewrite_answer')}
                        value={answer}
                        onChange={event => setAnswer(event.target.value)}
                        placeholder="192.168.1.10"
                        autoComplete="off"
                        spellCheck={false}
                        hint={t('forwarding.rewrite_type_hint')}
                    />
                    {previewType && (
                        <div className="flex items-center gap-2 text-sm text-gray-400">
                            {t('forwarding.rewrite_type')}
                            <Badge variant="info">{previewType}</Badge>
                        </div>
                    )}
                </div>
            </Modal>
        </>
    );
}
