'use client';

import { useCallback, useEffect, useState, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Plus, RefreshCw, Trash2, Check, AlertCircle, Edit2, Search, Cloud, Globe } from 'lucide-react';
import Link from 'next/link';
import PageLayout, { PageHeader } from '../../components/PageLayout';
import { useTranslation } from '@/lib/i18n-context';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';
import Checkbox from '../../components/ui/Checkbox';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';

interface DnsRecord {
    name: string;
    type: string;
    ttl: number;
    rData: {
        ipAddress?: string;
        cname?: string;
        text?: string;
        exchange?: string;
        preference?: number;
        target?: string;
        priority?: number;
        weight?: number;
        port?: number;
        value?: string;
    };
    disabled: boolean;
}

interface CfRecord {
    id: string;
    name: string;
    type: string;
    content?: string;
    ttl?: number;
    proxied?: boolean;
    priority?: number;
    data?: { priority?: number; weight?: number; port?: number; target?: string };
}

interface DynDnsEntry {
    id: string;
    zone: string;
    name: string;
    type: 'A' | 'AAAA';
    intervalMinutes: number;
    lastIp?: string;
    lastError?: string;
    enabled: boolean;
}

const RECORD_TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'SRV', 'NS', 'CAA', 'PTR'];

export default function ZoneDetailPage() {
    const params = useParams();
    const router = useRouter();
    const zone = decodeURIComponent(params.zone as string);
    const toast = useToast();
    const askConfirm = useConfirm();
    const { t } = useTranslation();

    const [records, setRecords] = useState<DnsRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [showAddModal, setShowAddModal] = useState(false);
    interface NewRecordState {
        name: string;
        type: string;
        value: string;
        ttl: number;
        priority: number;
        weight: number;
        port: number;
        pushToCloudflare: boolean;
        cloudflareValue: string;
        cloudflareDynDns: boolean;
        cloudflareDynDnsInterval: number;
    }

    const [newRecord, setNewRecord] = useState<NewRecordState>({
        name: '',
        type: 'A',
        value: '',
        ttl: 3600,
        priority: 10,
        weight: 0,
        port: 0,
        // Cloudflare sync fields
        pushToCloudflare: false,
        cloudflareValue: '', // Separate value for Cloudflare (IP, hostname, TXT, etc.)
        cloudflareDynDns: false, // Use dynamic public IP for A/AAAA records
        cloudflareDynDnsInterval: 5, // Check interval in minutes
    });

    useEffect(() => {
        if (zone.endsWith('.in-addr.arpa')) {
            setNewRecord(prev => ({ ...prev, type: 'PTR' }));
        }
    }, [zone]);
    const [isEditing, setIsEditing] = useState(false);
    const [originalRecord, setOriginalRecord] = useState<DnsRecord | null>(null);

    // A/AAAA records pushed to Cloudflare without DynDNS need an explicit public IP.
    const requiresPublicIp =
        newRecord.pushToCloudflare &&
        (newRecord.type === 'A' || newRecord.type === 'AAAA') &&
        !newRecord.cloudflareDynDns &&
        !newRecord.cloudflareValue.trim();

    const [searchQuery, setSearchQuery] = useState('');

    // Cloudflare / DynDNS state
    const [cfConfigured, setCfConfigured] = useState(false);
    const [cfRecords, setCfRecords] = useState<CfRecord[]>([]);
    const [dynDnsRecords, setDynDnsRecords] = useState<DynDnsEntry[]>([]);

    // "Configured" comes from the server - credentials never reach the browser.
    useEffect(() => {
        localStorage.removeItem('cloudflare_config');
        fetch('/api/system/cloudflare-config')
            .then(r => r.json())
            .then(data => setCfConfigured(!!data?.configured))
            .catch(() => setCfConfigured(false));
    }, []);

    const fetchCfRecords = useCallback(async () => {
        try {
            const res = await fetch(`/api/cloudflare/records?zoneName=${encodeURIComponent(zone)}`);
            if (!res.ok) {
                setCfRecords([]);
                return;
            }
            const data = await res.json();
            setCfRecords(Array.isArray(data) ? data : []);
        } catch {
            setCfRecords([]);
        }
    }, [zone]);

    const fetchDynDnsRecords = useCallback(async () => {
        try {
            const res = await fetch('/api/system/dyndns');
            const data = await res.json();
            setDynDnsRecords(Array.isArray(data.records) ? data.records : []);
        } catch {
            setDynDnsRecords([]);
        }
    }, []);

    useEffect(() => {
        if (cfConfigured) {
            void fetchCfRecords();
        } else {
            setCfRecords([]);
        }
        void fetchDynDnsRecords();
    }, [cfConfigured, fetchCfRecords, fetchDynDnsRecords]);

    // Name comparison is case-insensitive and ignores a trailing dot.
    const shortNameOf = (fullName: string): string => {
        const z = zone.replace(/\.$/, '');
        const n = (fullName || '').replace(/\.$/, '');
        if (!n || n.toLowerCase() === z.toLowerCase()) return '@';
        if (n.toLowerCase().endsWith(`.${z.toLowerCase()}`)) return n.slice(0, -(z.length + 1));
        return n;
    };

    const shortNameOfDyn = (name: string): string => {
        const n = (name || '').replace(/\.$/, '');
        return n === '' ? '@' : n.toLowerCase();
    };

    const recordFullName = (record: DnsRecord): string => {
        const z = zone.replace(/\.$/, '');
        const n = (record.name || '').replace(/\.$/, '');
        if (!n || n === '@') return z;
        const lower = n.toLowerCase();
        if (lower === z.toLowerCase()) return z;
        if (lower.endsWith(`.${z.toLowerCase()}`)) return n;
        return `${n}.${z}`;
    };

    // Find the matching Cloudflare record for a Technitium record.
    const findCfRecord = (record: DnsRecord): CfRecord | null => {
        const shortName = shortNameOf(record.name).toLowerCase();
        return (
            cfRecords.find(r => r.type === record.type && shortNameOf(r.name).toLowerCase() === shortName) ?? null
        );
    };

    const getDynDnsRecord = (record: DnsRecord): DynDnsEntry | null => {
        const shortName = shortNameOf(record.name).toLowerCase();
        return (
            dynDnsRecords.find(
                r => r.zone === zone && r.type === record.type && shortNameOfDyn(r.name) === shortName
            ) ?? null
        );
    };

    const postJson = async (url: string, body: unknown): Promise<{ error?: string } | null> => {
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        });
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        if (!res.ok) {
            throw new Error(data?.error || t('zone_detail.request_failed', [res.status]));
        }
        return data;
    };

    const buildCloudflareInput = () => {
        const fullName = newRecord.name === '@' || !newRecord.name ? zone : `${newRecord.name}.${zone}`;
        const value = newRecord.cloudflareValue || newRecord.value;
        const input: Record<string, unknown> = { type: newRecord.type, name: fullName, ttl: newRecord.ttl };

        if (newRecord.type === 'SRV') {
            input.data = {
                priority: newRecord.priority,
                weight: newRecord.weight,
                port: newRecord.port,
                target: value,
            };
        } else {
            input.content = value;
            if (newRecord.type === 'MX') input.priority = newRecord.priority;
        }
        return input;
    };

    const getRecordValue = (record: DnsRecord): string => {
        const rd = record.rData;
        if (!rd) return '';
        if (rd.ipAddress) return rd.ipAddress;
        if (rd.cname) return rd.cname;
        if (rd.text) return `"${rd.text}"`;
        if (rd.exchange) return `${rd.preference} ${rd.exchange}`;
        if (rd.target) return `${rd.priority} ${rd.weight} ${rd.port} ${rd.target}`;
        return JSON.stringify(rd);
    };

    const filteredRecords = useMemo(() => {
        if (!searchQuery.trim()) return records;
        const lowerQuery = searchQuery.toLowerCase();
        return records.filter(record => {
            const val = getRecordValue(record);
            return (
                (record.name && record.name.toLowerCase().includes(lowerQuery)) ||
                (record.type && record.type.toLowerCase().includes(lowerQuery)) ||
                (val && String(val).toLowerCase().includes(lowerQuery))
            );
        });
    }, [records, searchQuery]);

    const fetchRecords = async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await fetch(`/api/technitium/records?zone=${encodeURIComponent(zone)}`);
            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.error || t('zone_detail.fetch_records_failed'));
            }

            console.log('Fetched records:', data);
            setRecords(data.records || []);
        } catch (err) {
            console.error('Failed to fetch records:', err);
            setError(err instanceof Error ? err.message : t('zone_detail.fetch_records_failed'));
        }
        setLoading(false);
    };

    useEffect(() => { fetchRecords(); }, [zone]);

    const [error, setError] = useState<string | null>(null); // New state for errors

    const handleAddRecord = async () => {
        const domain = (newRecord.name === '@' || !newRecord.name) ? zone : `${newRecord.name}.${zone}`;
        setError(null); // Clear previous errors

        // Never push an empty or internal value to Cloudflare.
        if (requiresPublicIp) {
            return;
        }

        const editing = isEditing && !!originalRecord;
        const originalCf = editing && originalRecord ? findCfRecord(originalRecord) : null;
        const originalDyn = editing && originalRecord ? getDynDnsRecord(originalRecord) : null;
        const originalFullName = editing && originalRecord ? recordFullName(originalRecord) : null;

        // If editing, delete the original Technitium record first.
        // skipConfirm means: do not touch Cloudflare here - the sync below decides.
        if (editing && originalRecord) {
            try {
                await handleDeleteRecord(originalRecord, true);
            } catch {
                setError(t('zone_detail.update_original_delete_failed'));
                return;
            }
        }

        const options: Record<string, string> = {};
        if (newRecord.type === 'MX') options.preference = newRecord.priority.toString();
        if (newRecord.type === 'SRV') {
            options.priority = newRecord.priority.toString();
            options.weight = newRecord.weight.toString();
            options.port = newRecord.port.toString();
        }

        try {
            const res = await fetch('/api/technitium/records', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'add',
                    domain,
                    type: newRecord.type,
                    value: newRecord.value,
                    ttl: newRecord.ttl,
                    options,
                }),
            });

            const data = await res.json();

            if (!res.ok || data.error) {
                throw new Error(data.error || t('zone_detail.add_record_failed'));
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : t('zone_detail.error_generic'));
            return;
        }

        // The Technitium change is done from here on - Cloudflare issues become warnings.
        let cfWarning: string | null = null;
        const isAddressRecord = newRecord.type === 'A' || newRecord.type === 'AAAA';
        const useDynDns = newRecord.pushToCloudflare && isAddressRecord && newRecord.cloudflareDynDns;

        try {
            if (useDynDns) {
                // DynDNS registration - no credentials in the request body.
                const dynName = newRecord.name === '@' || !newRecord.name ? '@' : newRecord.name;
                const dynIdentityChanged = !!originalDyn
                    && (originalDyn.type !== newRecord.type || shortNameOfDyn(originalDyn.name) !== shortNameOfDyn(dynName));
                if (originalDyn && dynIdentityChanged) {
                    await postJson('/api/system/dyndns', { action: 'delete', id: originalDyn.id });
                }
                if (originalDyn && !dynIdentityChanged) {
                    await postJson('/api/system/dyndns', {
                        action: 'update',
                        id: originalDyn.id,
                        updates: {
                            intervalMinutes: newRecord.cloudflareDynDnsInterval,
                            enabled: true,
                        },
                    });
                } else {
                    await postJson('/api/system/dyndns', {
                        action: 'create',
                        zone,
                        name: dynName,
                        type: newRecord.type,
                        intervalMinutes: newRecord.cloudflareDynDnsInterval,
                    });
                }
            } else {
                // DynDNS was switched off while editing.
                if (originalDyn) {
                    await postJson('/api/system/dyndns', { action: 'delete', id: originalDyn.id });
                }

                if (newRecord.pushToCloudflare && isAddressRecord && !newRecord.cloudflareValue.trim()) {
                    // Never fall back to the internal IP: it would leak into public DNS.
                    throw new Error(t('zone_detail.no_public_ip_error'));
                } else if (newRecord.pushToCloudflare) {
                    await postJson('/api/cloudflare/records', {
                        action: 'upsert',
                        zoneName: zone,
                        record: buildCloudflareInput(),
                        match: originalCf && originalFullName
                            ? {
                                type: originalCf.type,
                                name: originalFullName,
                                content: originalCf.content,
                            }
                            : undefined,
                    });
                } else if (originalCf && originalFullName) {
                    // Push was switched off while editing.
                    await postJson('/api/cloudflare/records', {
                        action: 'deleteByName',
                        zoneName: zone,
                        type: originalCf.type,
                        name: originalFullName,
                        content: originalCf.content,
                    });
                }
            }
        } catch (cfErr) {
            cfWarning = cfErr instanceof Error ? cfErr.message : t('zone_detail.unknown_cf_error');
        }

        setNewRecord({ name: '', type: 'A', value: '', ttl: 3600, priority: 10, weight: 0, port: 0, pushToCloudflare: false, cloudflareValue: '', cloudflareDynDns: false, cloudflareDynDnsInterval: 5 });
        setShowAddModal(false);
        setIsEditing(false);
        setOriginalRecord(null);
        await fetchRecords();
        await fetchDynDnsRecords();
        await fetchCfRecords();

        toast.success(editing ? t('zone_detail.record_updated') : t('zone_detail.record_added'));
        // Technitium succeeded, so Cloudflare sync problems are warnings only.
        if (cfWarning) {
            toast.error(t('zone_detail.cf_sync_failed', [cfWarning]));
        }
    };

    const handleEditRecord = (record: DnsRecord) => {
        setOriginalRecord(record);
        setIsEditing(true);

        // Parse values from record
        const rd = record.rData;
        let value = '';
        if (rd.ipAddress) value = rd.ipAddress;
        else if (rd.cname) value = rd.cname;
        else if (rd.text) value = rd.text;
        else if (rd.exchange) value = rd.exchange;
        else if (rd.target) value = rd.target;

        const cfRec = findCfRecord(record);
        const dynRec = getDynDnsRecord(record);

        setNewRecord({
            name: shortNameOf(record.name),
            type: record.type,
            value,
            ttl: record.ttl,
            priority: rd.preference || rd.priority || 10,
            weight: rd.weight || 0,
            port: rd.port || 0,
            pushToCloudflare: !!cfRec || !!dynRec,
            cloudflareValue: cfRec?.content ?? '',
            cloudflareDynDns: !!dynRec,
            cloudflareDynDnsInterval: dynRec?.intervalMinutes || 5,
        });

        setShowAddModal(true);
    };

    const handleDeleteRecord = async (record: DnsRecord, skipConfirm = false) => {
        // Snapshot before anything is deleted so the sync targets the right record.
        const cfRecord = findCfRecord(record);
        const fullName = recordFullName(record);
        const dynRec = getDynDnsRecord(record);

        if (!skipConfirm) {
            const confirmed = await askConfirm({
                title: t('zone_detail.delete_record_title', [record.type]),
                message: cfRecord
                    ? t('zone_detail.delete_record_message_cf', [record.type, record.name])
                    : t('zone_detail.delete_record_message', [record.type, record.name]),
                confirmLabel: t('zone_detail.delete_record'),
                danger: true,
            });
            if (!confirmed) return;
        }

        let value = '';
        const rd = record.rData;
        if (rd.ipAddress) value = rd.ipAddress;
        else if (rd.cname) value = rd.cname;
        else if (rd.text) value = rd.text;
        else if (rd.exchange) value = rd.exchange;
        else if (rd.target) value = rd.target;

        const options: Record<string, string> = {};
        if (record.type === 'MX') options.preference = (rd.preference || 0).toString();
        if (record.type === 'SRV') {
            options.priority = (rd.priority || 0).toString();
            options.weight = (rd.weight || 0).toString();
            options.port = (rd.port || 0).toString();
        }

        const res = await fetch('/api/technitium/records', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                action: 'delete',
                domain: record.name,
                type: record.type,
                value,
                options,
            }),
        });

        if (!res.ok) {
            const data = (await res.json().catch(() => null)) as { error?: string } | null;
            throw new Error(data?.error || t('zone_detail.delete_record_failed'));
        }

        // The skipConfirm path is used while editing - it must not touch Cloudflare
        // or the DynDNS registration; handleAddRecord syncs both afterwards.
        if (skipConfirm) return;

        // Also remove the DynDNS registration if present
        if (dynRec) {
            await postJson('/api/system/dyndns', { action: 'delete', id: dynRec.id });
        }

        let cfWarning: string | null = null;
        if (cfRecord) {
            try {
                await postJson('/api/cloudflare/records', {
                    action: 'deleteByName',
                    zoneName: zone,
                    type: cfRecord.type,
                    name: fullName,
                    content: cfRecord.content,
                });
            } catch (cfErr) {
                cfWarning = cfErr instanceof Error ? cfErr.message : t('zone_detail.unknown_cf_error');
            }
        }

        await fetchRecords();
        await fetchDynDnsRecords();
        await fetchCfRecords();

        toast.success(t('zone_detail.record_deleted', [record.type, record.name]));
        if (cfWarning) {
            toast.error(t('zone_detail.cf_sync_failed_delete', [cfWarning]));
        }
    };

    const closeAddModal = useCallback(() => {
        setShowAddModal(false);
        setIsEditing(false);
        setOriginalRecord(null);
        setNewRecord({ name: '', type: 'A', value: '', ttl: 3600, priority: 10, weight: 0, port: 0, pushToCloudflare: false, cloudflareValue: '', cloudflareDynDns: false, cloudflareDynDnsInterval: 5 });
    }, []);


    return (
        <PageLayout
            header={
                <PageHeader
                    icon={<Globe className="text-blue-400" size={22} />}
                    title={zone}
                    subtitle={t('zone_detail.subtitle')}
                    actions={
                        <>
                            <Link href="/zones" className="p-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-400 hover:text-white" title={t('zone_detail.back_to_zones')}>
                                <ArrowLeft size={20} />
                            </Link>
                            <div className="relative hidden sm:block sm:w-64">
                                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-gray-500" />
                                <Input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder={t('zone_detail.search_placeholder')}
                                    className="pl-10"
                                />
                            </div>
                            <Button
                                variant="secondary"
                                icon={<RefreshCw size={20} className={loading ? 'animate-spin' : ''} />}
                                className="px-2"
                                aria-label={t('zone_detail.refresh_records')}
                                title={t('zone_detail.refresh_records')}
                                onClick={fetchRecords}
                            />
                            <Button
                                icon={<Plus size={18} />}
                                className="whitespace-nowrap"
                                onClick={() => setShowAddModal(true)}
                            >
                                {t('zone_detail.add_record')}
                            </Button>
                        </>
                    }
                />
            }
        >
            <div className="space-y-6 md:space-y-8">

            {error && !showAddModal && (
                <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4 flex items-start gap-3">
                    <AlertCircle className="text-red-400 flex-shrink-0 mt-0.5" size={18} />
                    <p className="text-red-400 text-sm">{error}</p>
                </div>
            )}

            {/* Mobile search */}
            <div className="sm:hidden relative">
                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-gray-500" />
                <Input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t('zone_detail.search_placeholder')}
                    className="pl-10"
                />            </div>

            <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-x-auto">
                <table className="w-full text-left">
                    <thead className="text-xs text-gray-500 uppercase bg-gray-950/50">
                        <tr>
                            <th className="px-6 py-4">{t('zone_detail.col_name')}</th>
                            <th className="px-6 py-4">{t('zone_detail.col_type')}</th>
                            <th className="px-6 py-4">{t('zone_detail.col_value')}</th>
                            <th className="px-6 py-4">{t('zone_detail.col_ttl')}</th>
                            <th className="px-6 py-4 text-center">{t('zone_detail.col_cloudflare')}</th>
                            <th className="px-6 py-4 text-right">{t('zone_detail.col_actions')}</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-800">
                        {filteredRecords.map((record, idx) => {
                            const dyn = getDynDnsRecord(record);
                            const synced = findCfRecord(record);
                            const cfTitle = synced
                                ? synced.proxied
                                    ? t('zone_detail.cf_content_tooltip_proxied', [synced.content ?? '-'])
                                    : t('zone_detail.cf_content_tooltip', [synced.content ?? '-'])
                                : '';
                            const dynTitle = dyn
                                ? t('zone_detail.dyndns_tooltip', [dyn.lastIp || t('zone_detail.unknown')]) +
                                  (dyn.lastError ? `\n${t('zone_detail.dyndns_last_error', [dyn.lastError])}` : '')
                                : '';
                            return (
                            <tr key={idx} className="group hover:bg-gray-800/50 transition-colors">
                                <td className="px-6 py-4 text-white font-mono text-sm">{record.name}</td>
                                <td className="px-6 py-4">
                                    <Badge
                                        size="md"
                                        className={
                                            record.type === 'A' ? 'bg-blue-500/20 text-blue-400' :
                                                record.type === 'AAAA' ? 'bg-purple-500/20 text-purple-400' :
                                                    record.type === 'CNAME' ? 'bg-green-500/20 text-green-400' :
                                                        record.type === 'MX' ? 'bg-orange-500/20 text-orange-400' :
                                                            record.type === 'TXT' ? 'bg-yellow-500/20 text-yellow-400' :
                                                                'bg-gray-500/20 text-gray-400'
                                        }
                                    >
                                        {record.type}
                                    </Badge>
                                </td>
                                <td className="px-6 py-4 text-gray-400 font-mono text-sm truncate max-w-md">
                                    {getRecordValue(record)}
                                </td>
                                <td className="px-6 py-4 text-gray-500 text-sm">{record.ttl}s</td>
                                <td className="px-6 py-4 text-center">
                                    {dyn ? (
                                        <Badge
                                            size="md"
                                            variant={dyn.lastError ? 'danger' : 'neutral'}
                                            className={dyn.lastError ? undefined : 'bg-purple-500/20 text-purple-400'}
                                            title={dynTitle}
                                        >
                                            <Cloud size={12} /> DynDNS
                                        </Badge>
                                    ) : synced ? (
                                        <Badge
                                            size="md"
                                            variant="orange"
                                            className="bg-orange-500/20 text-orange-400"
                                            title={cfTitle}
                                        >
                                            <Cloud size={12} /> {t('zone_detail.synced')}
                                        </Badge>
                                    ) : (
                                        <span className="text-xs text-gray-600">{t('zone_detail.internal_only')}</span>
                                    )}
                                </td>
                                <td className="px-6 py-4 text-right flex justify-end gap-2">
                                    <button
                                        onClick={() => handleEditRecord(record)}
                                        className="text-blue-400 hover:text-blue-300 opacity-0 group-hover:opacity-100 transition-opacity"
                                    >
                                        <Edit2 size={16} />
                                    </button>
                                    <button
                                        onClick={() => {
                                            handleDeleteRecord(record).catch(err =>
                                                setError(err instanceof Error ? err.message : t('zone_detail.delete_record_failed'))
                                            );
                                        }}
                                        className="text-red-400 hover:text-red-300 opacity-0 group-hover:opacity-100 transition-opacity"
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                </td>
                            </tr>
                            );
                        })}
                        {!filteredRecords.length && !loading && (
                            <tr>
                                <td colSpan={6} className="px-6 py-12 text-center text-gray-500">
                                    {searchQuery ? t('zone_detail.no_records_search') : t('zone_detail.no_records')}
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {/* Add/Edit Record Modal */}
            <Modal
                open={showAddModal}
                onClose={closeAddModal}
                size="lg"
                title={isEditing ? t('zone_detail.modal_title_edit') : t('zone_detail.modal_title_add')}
                icon={<Globe size={18} className="text-blue-400" />}
                footer={
                    <>
                        <Button variant="secondary" onClick={closeAddModal}>
                            {t('common.cancel')}
                        </Button>
                        <Button
                            type="submit"
                            form="zone-record-form"
                            disabled={requiresPublicIp}
                            title={requiresPublicIp ? t('zone_detail.enter_public_ip_first') : undefined}
                            icon={<Check size={18} />}
                        >
                            {isEditing ? t('common.save_changes') : t('zone_detail.add_record')}
                        </Button>
                    </>
                }
            >
                <form
                    id="zone-record-form"
                    onSubmit={(event) => {
                        event.preventDefault();
                        void handleAddRecord();
                    }}
                >
                    {error && (
                        <div className="mb-4 bg-red-500/10 border border-red-500/20 rounded-lg p-3 flex items-start gap-2">
                            <AlertCircle className="text-red-400 flex-shrink-0 mt-0.5" size={16} />
                            <p className="text-red-400 text-sm">{error}</p>
                        </div>
                    )}

                    {/* Technitium Section */}
                    <div className="bg-blue-900/10 border border-blue-800/50 rounded-lg p-4 mb-4">
                        <div className="flex items-center gap-2 mb-4">
                            <div className="w-2 h-2 rounded-full bg-blue-500"></div>
                            <h4 className="text-blue-400 font-medium">{t('zone_detail.technitium_internal')}</h4>
                        </div>

                        <div className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <Input
                                    label={zone.endsWith('.in-addr.arpa') ? t('zone_detail.last_ip_octet') : t('zone_detail.name_subdomain')}
                                    type="text"
                                    value={newRecord.name}
                                    onChange={(e) => setNewRecord(prev => ({ ...prev, name: e.target.value }))}
                                    placeholder={zone.endsWith('.in-addr.arpa') ? t('zone_detail.last_ip_octet_placeholder') : t('zone_detail.name_placeholder')}
                                />
                                <Select
                                    label={t('zone_detail.type')}
                                    value={newRecord.type}
                                    onChange={(e) => setNewRecord(prev => ({ ...prev, type: e.target.value }))}
                                    disabled={isEditing}
                                >
                                    {RECORD_TYPES.map(type => <option key={type} value={type}>{type}</option>)}
                                </Select>
                            </div>
                            <Input
                                label={
                                    newRecord.type === 'A' || newRecord.type === 'AAAA' ? t('zone_detail.ip_address') :
                                        newRecord.type === 'CNAME' || newRecord.type === 'NS' ? t('zone_detail.target') :
                                            newRecord.type === 'MX' ? t('zone_detail.mail_server') :
                                                newRecord.type === 'TXT' ? t('zone_detail.text_value') :
                                                    newRecord.type === 'SRV' ? t('zone_detail.target_host') : t('zone_detail.value')
                                }
                                type="text"
                                value={newRecord.value}
                                onChange={(e) => setNewRecord(prev => ({ ...prev, value: e.target.value }))}
                                placeholder={
                                    newRecord.type === 'A' ? '192.168.1.100' :
                                        newRecord.type === 'AAAA' ? '2001:db8::1' :
                                            newRecord.type === 'CNAME' ? 'target.example.com' :
                                                newRecord.type === 'MX' ? 'mail.example.com' :
                                                    newRecord.type === 'TXT' ? 'v=spf1 include:...' : ''
                                }
                            />
                            {(newRecord.type === 'MX' || newRecord.type === 'SRV') && (
                                <div className="grid grid-cols-3 gap-4">
                                    <Input
                                        type="number"
                                        label={t('zone_detail.priority')}
                                        value={newRecord.priority}
                                        onChange={(e) => setNewRecord(prev => ({ ...prev, priority: parseInt(e.target.value) }))}
                                    />
                                    {newRecord.type === 'SRV' && (
                                        <>
                                            <Input
                                                type="number"
                                                label={t('zone_detail.weight')}
                                                value={newRecord.weight}
                                                onChange={(e) => setNewRecord(prev => ({ ...prev, weight: parseInt(e.target.value) }))}
                                            />
                                            <Input
                                                type="number"
                                                label={t('zone_detail.port')}
                                                value={newRecord.port}
                                                onChange={(e) => setNewRecord(prev => ({ ...prev, port: parseInt(e.target.value) }))}
                                            />
                                        </>
                                    )}
                                </div>
                            )}
                            <Input
                                type="number"
                                label={t('zone_detail.ttl_seconds')}
                                value={newRecord.ttl}
                                onChange={(e) => setNewRecord(prev => ({ ...prev, ttl: parseInt(e.target.value) }))}
                            />
                        </div>
                    </div>

                    {/* Cloudflare Section */}
                    <div className={`border rounded-lg p-4 ${newRecord.pushToCloudflare ? 'bg-orange-900/10 border-orange-800/50' : 'bg-gray-800/30 border-gray-700 border-dashed'}`}>
                        <div className="mb-4">
                            <Checkbox
                                checked={newRecord.pushToCloudflare}
                                onChange={(e) => setNewRecord(prev => ({ ...prev, pushToCloudflare: e.target.checked }))}
                                className="h-5 w-5 text-orange-500 focus:ring-orange-500"
                                label={
                                    <span className="flex items-center gap-2">
                                        <Cloud size={18} className="text-orange-400" />
                                        <span className="text-white font-medium">{t('zone_detail.sync_to_cloudflare')}</span>
                                    </span>
                                }
                            />
                        </div>

                        {newRecord.pushToCloudflare && (
                            <div className="space-y-4 animate-in fade-in slide-in-from-top-2 duration-200">
                                {(newRecord.type === 'A' || newRecord.type === 'AAAA') && (
                                    <Checkbox
                                        checked={newRecord.cloudflareDynDns}
                                        onChange={(e) => setNewRecord(prev => ({ ...prev, cloudflareDynDns: e.target.checked }))}
                                        className="h-5 w-5 text-purple-500 focus:ring-purple-500"
                                        label={
                                            <span className="flex items-center gap-2">
                                                <RefreshCw size={16} className="text-purple-400" />
                                                <span className="text-white font-medium">
                                                    {t('zone_detail.use_dyndns', [newRecord.type === 'A' ? 'IPv4' : 'IPv6'])}
                                                </span>
                                            </span>
                                        }
                                    />
                                )}

                                {newRecord.cloudflareDynDns && (newRecord.type === 'A' || newRecord.type === 'AAAA') ? (
                                    <Select
                                        label={t('zone_detail.check_interval')}
                                        value={newRecord.cloudflareDynDnsInterval}
                                        onChange={(e) => setNewRecord(prev => ({ ...prev, cloudflareDynDnsInterval: parseInt(e.target.value, 10) }))}
                                        className="focus:border-purple-500"
                                        hint={t('zone_detail.check_interval_hint')}
                                    >
                                        <option value={1}>{t('zone_detail.every_1_minute')}</option>
                                        <option value={5}>{t('zone_detail.every_5_minutes')}</option>
                                        <option value={15}>{t('zone_detail.every_15_minutes')}</option>
                                        <option value={30}>{t('zone_detail.every_30_minutes')}</option>
                                        <option value={60}>{t('zone_detail.every_hour')}</option>
                                    </Select>
                                ) : (
                                    <Input
                                        label={
                                            t('zone_detail.cf_value_label', [
                                                newRecord.type === 'A' ? t('zone_detail.public_ipv4') :
                                                    newRecord.type === 'AAAA' ? t('zone_detail.public_ipv6') :
                                                        newRecord.type === 'CNAME' || newRecord.type === 'NS' ? t('zone_detail.target_hostname') :
                                                            newRecord.type === 'MX' ? t('zone_detail.mail_server') :
                                                                newRecord.type === 'TXT' ? t('zone_detail.txt_value') :
                                                                    newRecord.type === 'SRV' ? t('zone_detail.target_hostname') :
                                                                        newRecord.type === 'CAA' ? t('zone_detail.caa_value') :
                                                                            newRecord.type === 'PTR' ? t('zone_detail.ptr_target') : t('zone_detail.value'),
                                            ])
                                        }
                                        type="text"
                                        value={newRecord.cloudflareValue}
                                        onChange={(e) => setNewRecord(prev => ({ ...prev, cloudflareValue: e.target.value }))}
                                        className="focus:border-orange-500"
                                        placeholder={
                                            newRecord.type === 'A' ? t('zone_detail.example_ipv4') :
                                            newRecord.type === 'AAAA' ? t('zone_detail.example_ipv6') :
                                            newRecord.type === 'CNAME' ? t('zone_detail.example_target') :
                                            newRecord.type === 'MX' ? t('zone_detail.example_mail') :
                                            newRecord.type === 'TXT' ? t('zone_detail.example_txt') :
                                            newRecord.type === 'NS' ? t('zone_detail.example_ns') :
                                            newRecord.type === 'SRV' ? t('zone_detail.example_target') :
                                            newRecord.type === 'CAA' ? t('zone_detail.example_caa') :
                                            newRecord.type === 'PTR' ? t('zone_detail.example_ptr') : ''
                                        }
                                        hint={t('zone_detail.cf_value_hint')}
                                    />
                                )}
                                {requiresPublicIp && (
                                    <p className="text-xs text-amber-400">
                                        {t('zone_detail.requires_public_ip')}
                                    </p>
                                )}
                            </div>
                        )}
                    </div>
                </form>
            </Modal>
            </div>
        </PageLayout>
    );
}
