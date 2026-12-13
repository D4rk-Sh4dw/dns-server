'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowRightLeft, Plus, Trash2 } from 'lucide-react';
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

interface ForwardRule {
    domains: string[];
    servers: string[];
    raw: string;
}

function splitList(value: string): string[] {
    return value
        .split(',')
        .map(part => part.trim())
        .filter(Boolean);
}

export default function ForwardRulesTab() {
    const { t } = useTranslation();
    const toast = useToast();
    const askConfirm = useConfirm();

    const [rules, setRules] = useState<ForwardRule[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [modalOpen, setModalOpen] = useState(false);
    const [domains, setDomains] = useState('');
    const [servers, setServers] = useState('');
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetch('/api/adguard/forward-rules');
            const data = await res.json();
            if (!res.ok) throw new Error(data.error ?? 'Failed to load rules');
            setRules(Array.isArray(data.rules) ? data.rules : []);
        } catch (err) {
            console.error(err);
            toast.error(t('forwarding.rule_failed'));
        } finally {
            setLoading(false);
        }
    }, [t, toast]);

    useEffect(() => {
        void load();
    }, [load]);

    const handleAdd = async () => {
        const domainList = splitList(domains);
        const serverList = splitList(servers);
        if (domainList.length === 0 || serverList.length === 0) return;

        setSaving(true);
        setError(null);
        try {
            const res = await fetch('/api/adguard/forward-rules', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ domains: domainList, servers: serverList }),
            });
            const data = await res.json();
            if (res.status === 409) {
                setError(t('forwarding.rule_exists'));
                return;
            }
            if (!res.ok) throw new Error(data.error ?? 'Failed to add rule');

            toast.success(t('forwarding.rule_added'));
            setModalOpen(false);
            setDomains('');
            setServers('');
            await load();
        } catch (err) {
            console.error(err);
            toast.error(t('forwarding.rule_failed'));
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (rule: ForwardRule) => {
        const confirmed = await askConfirm({
            title: t('forwarding.delete_rule_title'),
            message: t('forwarding.delete_rule_message', [rule.raw]),
            confirmLabel: t('common.delete'),
            danger: true,
        });
        if (!confirmed) return;

        try {
            const res = await fetch('/api/adguard/forward-rules', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ raw: rule.raw }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error ?? 'Failed to delete rule');
            toast.success(t('forwarding.rule_deleted'));
            await load();
        } catch (err) {
            console.error(err);
            toast.error(t('forwarding.rule_failed'));
        }
    };

    const closeModal = () => {
        setModalOpen(false);
        setError(null);
    };

    return (
        <>
            <Card
                title={t('forwarding.tab_rules')}
                actions={
                    <Button
                        size="sm"
                        icon={<Plus size={14} />}
                        onClick={() => {
                            setError(null);
                            setModalOpen(true);
                        }}
                    >
                        {t('forwarding.add_rule')}
                    </Button>
                }
                padded={false}
            >
                <p className="border-b border-gray-900 px-5 py-3 text-sm text-gray-500">
                    {t('forwarding.rules_desc')}
                </p>

                {loading ? (
                    <div className="space-y-2 p-5">
                        <Skeleton className="h-10" />
                        <Skeleton className="h-10" />
                        <Skeleton className="h-10" />
                    </div>
                ) : rules.length === 0 ? (
                    <EmptyState
                        icon={<ArrowRightLeft size={28} />}
                        title={t('forwarding.no_rules')}
                    />
                ) : (
                    <ul className="divide-y divide-gray-900">
                        {rules.map(rule => (
                            <li
                                key={rule.raw}
                                className="flex items-center gap-3 px-5 py-3"
                            >
                                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
                                    {rule.domains.map((domain, index) => (
                                        <Badge
                                            key={`${domain}-${index}`}
                                            variant="info"
                                        >
                                            {domain || t('forwarding.unqualified_names')}
                                        </Badge>
                                    ))}
                                    <span className="px-1 text-xs text-gray-600">→</span>
                                    {rule.servers.length === 0 ? (
                                        <Badge variant="neutral">
                                            {t('forwarding.default_upstream')}
                                        </Badge>
                                    ) : (
                                        rule.servers.map((server, index) => (
                                            <Badge
                                                key={`${server}-${index}`}
                                                variant={
                                                    server === '#'
                                                        ? 'warning'
                                                        : 'neutral'
                                                }
                                            >
                                                {server === '#'
                                                    ? t('forwarding.default_upstream')
                                                    : server}
                                            </Badge>
                                        ))
                                    )}
                                </div>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    aria-label={t('common.delete')}
                                    onClick={() => void handleDelete(rule)}
                                >
                                    <Trash2 size={14} />
                                </Button>
                            </li>
                        ))}
                    </ul>
                )}
            </Card>

            <Modal
                open={modalOpen}
                onClose={closeModal}
                title={t('forwarding.add_rule')}
                icon={<ArrowRightLeft size={18} className="text-blue-400" />}
                footer={
                    <>
                        <Button variant="secondary" onClick={closeModal}>
                            {t('common.cancel')}
                        </Button>
                        <Button
                            loading={saving}
                            disabled={
                                splitList(domains).length === 0 ||
                                splitList(servers).length === 0
                            }
                            onClick={() => void handleAdd()}
                        >
                            {t('forwarding.add_rule')}
                        </Button>
                    </>
                }
            >
                <div className="space-y-4">
                    <Input
                        label={t('forwarding.domains')}
                        value={domains}
                        onChange={event => setDomains(event.target.value)}
                        placeholder="example.com, *.example.com"
                        autoComplete="off"
                        spellCheck={false}
                        hint={t('forwarding.domains_hint')}
                    />
                    <Input
                        label={t('forwarding.servers')}
                        value={servers}
                        onChange={event => setServers(event.target.value)}
                        placeholder="1.1.1.1, dns-technitium:53"
                        autoComplete="off"
                        spellCheck={false}
                        hint={t('forwarding.servers_hint')}
                        error={error ?? undefined}
                    />
                </div>
            </Modal>
        </>
    );
}
