'use client';

import { useCallback, useEffect, useState, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Plus, RefreshCw, Trash2, Check, AlertCircle, Edit2, Search, Cloud, Globe } from 'lucide-react';
import Link from 'next/link';
import PageLayout, { PageHeader } from '../../components/PageLayout';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';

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
            throw new Error(data?.error || `Request failed (HTTP ${res.status})`);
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
                throw new Error(data.error || 'Failed to fetch records');
            }

            console.log('Fetched records:', data);
            setRecords(data.records || []);
        } catch (err) {
            console.error('Failed to fetch records:', err);
            setError(err instanceof Error ? err.message : 'Failed to fetch records');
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
                setError('Failed to update record: Could not delete original record');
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
                throw new Error(data.error || 'Failed to add record');
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'An error occurred');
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
                    throw new Error('No public IP entered for Cloudflare - record was not pushed');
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
            cfWarning = cfErr instanceof Error ? cfErr.message : 'Unknown Cloudflare error';
        }

        setNewRecord({ name: '', type: 'A', value: '', ttl: 3600, priority: 10, weight: 0, port: 0, pushToCloudflare: false, cloudflareValue: '', cloudflareDynDns: false, cloudflareDynDnsInterval: 5 });
        setShowAddModal(false);
        setIsEditing(false);
        setOriginalRecord(null);
        await fetchRecords();
        await fetchDynDnsRecords();
        await fetchCfRecords();

        toast.success(editing ? 'Record updated in Technitium' : 'Record added to Technitium');
        // Technitium succeeded, so Cloudflare sync problems are warnings only.
        if (cfWarning) {
            toast.error(`Saved in Technitium, but Cloudflare sync failed: ${cfWarning}`);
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
                title: `Delete ${record.type} record?`,
                message: cfRecord
                    ? `Delete ${record.type} record for ${record.name}? It will also be removed from Cloudflare.`
                    : `Delete ${record.type} record for ${record.name}?`,
                confirmLabel: 'Delete record',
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
            throw new Error(data?.error || 'Failed to delete record');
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
                cfWarning = cfErr instanceof Error ? cfErr.message : 'Unknown Cloudflare error';
            }
        }

        await fetchRecords();
        await fetchDynDnsRecords();
        await fetchCfRecords();

        toast.success(`${record.type} record for ${record.name} deleted`);
        if (cfWarning) {
            toast.error(`Deleted in Technitium, but Cloudflare sync failed: ${cfWarning}`);
        }
    };

    const closeAddModal = useCallback(() => {
        setShowAddModal(false);
        setIsEditing(false);
        setOriginalRecord(null);
        setNewRecord({ name: '', type: 'A', value: '', ttl: 3600, priority: 10, weight: 0, port: 0, pushToCloudflare: false, cloudflareValue: '', cloudflareDynDns: false, cloudflareDynDnsInterval: 5 });
    }, []);

    // Esc closes the record dialog.
    useEffect(() => {
        if (!showAddModal) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') closeAddModal();
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [showAddModal, closeAddModal]);


    return (
        <PageLayout
            header={
                <PageHeader
                    icon={<Globe className="text-blue-400" size={22} />}
                    title={zone}
                    subtitle="Manage DNS records"
                    actions={
                        <>
                            <Link href="/zones" className="p-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-400 hover:text-white" title="Back to zones">
                                <ArrowLeft size={20} />
                            </Link>
                            <div className="relative group hidden sm:block">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <Search size={16} className="text-gray-500 group-focus-within:text-blue-500 transition-colors" />
                                </div>
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Search records, IPs..."
                                    className="bg-gray-800 border border-gray-700 text-white text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full pl-10 p-2.5 transition-all sm:w-64"
                                />
                            </div>
                            <button
                                onClick={fetchRecords}
                                className="p-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-400 hover:text-white transition-colors flex justify-center items-center"
                            >
                                <RefreshCw size={20} className={loading ? 'animate-spin' : ''} />
                            </button>
                            <button
                                onClick={() => setShowAddModal(true)}
                                className="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap"
                            >
                                <Plus size={18} />
                                Add Record
                            </button>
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
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search records, IPs..."
                    className="w-full bg-gray-800 border border-gray-700 text-white text-sm rounded-lg pl-10 pr-4 p-2.5"
                />
            </div>

            <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-x-auto">
                <table className="w-full text-left">
                    <thead className="text-xs text-gray-500 uppercase bg-gray-950/50">
                        <tr>
                            <th className="px-6 py-4">Name</th>
                            <th className="px-6 py-4">Type</th>
                            <th className="px-6 py-4">Value</th>
                            <th className="px-6 py-4">TTL</th>
                            <th className="px-6 py-4 text-center">Cloudflare</th>
                            <th className="px-6 py-4 text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-800">
                        {filteredRecords.map((record, idx) => {
                            const dyn = getDynDnsRecord(record);
                            const synced = findCfRecord(record);
                            const cfTitle = synced
                                ? `Cloudflare content: ${synced.content ?? '-'}${synced.proxied ? ' (proxied)' : ''}`
                                : '';
                            const dynTitle = dyn
                                ? `DynDNS - last IP: ${dyn.lastIp || 'unknown'}${
                                      dyn.lastError ? `\nLast error: ${dyn.lastError}` : ''
                                  }`
                                : '';
                            return (
                            <tr key={idx} className="group hover:bg-gray-800/50 transition-colors">
                                <td className="px-6 py-4 text-white font-mono text-sm">{record.name}</td>
                                <td className="px-6 py-4">
                                    <span className={`text-xs font-medium px-2 py-1 rounded ${record.type === 'A' ? 'bg-blue-500/20 text-blue-400' :
                                        record.type === 'AAAA' ? 'bg-purple-500/20 text-purple-400' :
                                            record.type === 'CNAME' ? 'bg-green-500/20 text-green-400' :
                                                record.type === 'MX' ? 'bg-orange-500/20 text-orange-400' :
                                                    record.type === 'TXT' ? 'bg-yellow-500/20 text-yellow-400' :
                                                        'bg-gray-500/20 text-gray-400'
                                        }`}>
                                        {record.type}
                                    </span>
                                </td>
                                <td className="px-6 py-4 text-gray-400 font-mono text-sm truncate max-w-md">
                                    {getRecordValue(record)}
                                </td>
                                <td className="px-6 py-4 text-gray-500 text-sm">{record.ttl}s</td>
                                <td className="px-6 py-4 text-center">
                                    {dyn ? (
                                        <span
                                            className={`inline-flex items-center gap-1 text-xs px-2 py-1 rounded ${
                                                dyn.lastError
                                                    ? 'bg-red-500/20 text-red-400'
                                                    : 'bg-purple-500/20 text-purple-400'
                                            }`}
                                            title={dynTitle}
                                        >
                                            <Cloud size={12} /> DynDNS
                                        </span>
                                    ) : synced ? (
                                        <span
                                            className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded bg-orange-500/20 text-orange-400"
                                            title={cfTitle}
                                        >
                                            <Cloud size={12} /> Synced
                                        </span>
                                    ) : (
                                        <span className="text-xs text-gray-600">Internal only</span>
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
                                                setError(err instanceof Error ? err.message : 'Failed to delete record')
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
                                    {searchQuery ? 'No records match your search.' : 'No records in this zone. Click "Add Record" to get started.'}
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {/* Add/Edit Record Modal */}
            {showAddModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                    <form
                        onSubmit={(event) => {
                            event.preventDefault();
                            void handleAddRecord();
                        }}
                        className="bg-gray-900 border border-gray-800 rounded-xl p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto"
                    >
                        <h3 className="text-lg font-medium text-white mb-4">
                            {isEditing ? 'Edit DNS Record' : 'Add DNS Record'}
                        </h3>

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
                                <h4 className="text-blue-400 font-medium">Technitium (Internal)</h4>
                            </div>

                            <div className="space-y-4">
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-400 mb-1">
                                            {zone.endsWith('.in-addr.arpa') ? 'Last IP octet' : 'Name (subdomain)'}
                                        </label>
                                        <input
                                            type="text"
                                            value={newRecord.name}
                                            onChange={(e) => setNewRecord(prev => ({ ...prev, name: e.target.value }))}
                                            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-blue-500"
                                            placeholder={zone.endsWith('.in-addr.arpa') ? 'e.g. 50' : '@ for root, or subdomain'}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-400 mb-1">Type</label>
                                        <select
                                            value={newRecord.type}
                                            onChange={(e) => setNewRecord(prev => ({ ...prev, type: e.target.value }))}
                                            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-blue-500"
                                            disabled={isEditing}
                                        >
                                            {RECORD_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                                        </select>
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-400 mb-1">
                                        {newRecord.type === 'A' || newRecord.type === 'AAAA' ? 'IP Address' :
                                            newRecord.type === 'CNAME' || newRecord.type === 'NS' ? 'Target' :
                                                newRecord.type === 'MX' ? 'Mail Server' :
                                                    newRecord.type === 'TXT' ? 'Text Value' :
                                                        newRecord.type === 'SRV' ? 'Target Host' : 'Value'}
                                    </label>
                                    <input
                                        type="text"
                                        value={newRecord.value}
                                        onChange={(e) => setNewRecord(prev => ({ ...prev, value: e.target.value }))}
                                        className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-blue-500"
                                        placeholder={
                                            newRecord.type === 'A' ? '192.168.1.100' :
                                                newRecord.type === 'AAAA' ? '2001:db8::1' :
                                                    newRecord.type === 'CNAME' ? 'target.example.com' :
                                                        newRecord.type === 'MX' ? 'mail.example.com' :
                                                            newRecord.type === 'TXT' ? 'v=spf1 include:...' : ''
                                        }
                                    />
                                </div>
                                {(newRecord.type === 'MX' || newRecord.type === 'SRV') && (
                                    <div className="grid grid-cols-3 gap-4">
                                        <div>
                                            <label className="block text-sm font-medium text-gray-400 mb-1">Priority</label>
                                            <input
                                                type="number"
                                                value={newRecord.priority}
                                                onChange={(e) => setNewRecord(prev => ({ ...prev, priority: parseInt(e.target.value) }))}
                                                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-blue-500"
                                            />
                                        </div>
                                        {newRecord.type === 'SRV' && (
                                            <>
                                                <div>
                                                    <label className="block text-sm font-medium text-gray-400 mb-1">Weight</label>
                                                    <input
                                                        type="number"
                                                        value={newRecord.weight}
                                                        onChange={(e) => setNewRecord(prev => ({ ...prev, weight: parseInt(e.target.value) }))}
                                                        className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-blue-500"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-sm font-medium text-gray-400 mb-1">Port</label>
                                                    <input
                                                        type="number"
                                                        value={newRecord.port}
                                                        onChange={(e) => setNewRecord(prev => ({ ...prev, port: parseInt(e.target.value) }))}
                                                        className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-blue-500"
                                                    />
                                                </div>
                                            </>
                                        )}
                                    </div>
                                )}
                                <div>
                                    <label className="block text-sm font-medium text-gray-400 mb-1">TTL (seconds)</label>
                                    <input
                                        type="number"
                                        value={newRecord.ttl}
                                        onChange={(e) => setNewRecord(prev => ({ ...prev, ttl: parseInt(e.target.value) }))}
                                        className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-blue-500"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Cloudflare Section */}
                        <div className={`border rounded-lg p-4 ${newRecord.pushToCloudflare ? 'bg-orange-900/10 border-orange-800/50' : 'bg-gray-800/30 border-gray-700 border-dashed'}`}>
                            <label className="flex items-center gap-3 cursor-pointer mb-4">
                                <input
                                    type="checkbox"
                                    checked={newRecord.pushToCloudflare}
                                    onChange={(e) => setNewRecord(prev => ({ ...prev, pushToCloudflare: e.target.checked }))}
                                    className="w-5 h-5 rounded bg-gray-800 border-gray-700 text-orange-500 focus:ring-orange-500"
                                />
                                <div className="flex items-center gap-2">
                                    <Cloud size={18} className="text-orange-400" />
                                    <span className="text-white font-medium">Sync to Cloudflare</span>
                                </div>
                            </label>

                            {newRecord.pushToCloudflare && (
                                <div className="space-y-4 animate-in fade-in slide-in-from-top-2 duration-200">
                                    {(newRecord.type === 'A' || newRecord.type === 'AAAA') && (
                                        <label className="flex items-center gap-3 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={newRecord.cloudflareDynDns}
                                                onChange={(e) => setNewRecord(prev => ({ ...prev, cloudflareDynDns: e.target.checked }))}
                                                className="w-5 h-5 rounded bg-gray-800 border-gray-700 text-purple-500 focus:ring-purple-500"
                                            />
                                            <div className="flex items-center gap-2">
                                                <RefreshCw size={16} className="text-purple-400" />
                                                <span className="text-white font-medium">Use DynDNS (auto-detect public {newRecord.type === 'A' ? 'IPv4' : 'IPv6'})</span>
                                            </div>
                                        </label>
                                    )}

                                    {newRecord.cloudflareDynDns && (newRecord.type === 'A' || newRecord.type === 'AAAA') ? (
                                        <div>
                                            <label className="block text-sm font-medium text-gray-400 mb-1">Check interval</label>
                                            <select
                                                value={newRecord.cloudflareDynDnsInterval}
                                                onChange={(e) => setNewRecord(prev => ({ ...prev, cloudflareDynDnsInterval: parseInt(e.target.value, 10) }))}
                                                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-purple-500"
                                            >
                                                <option value={1}>Every 1 minute</option>
                                                <option value={5}>Every 5 minutes</option>
                                                <option value={15}>Every 15 minutes</option>
                                                <option value={30}>Every 30 minutes</option>
                                                <option value={60}>Every hour</option>
                                            </select>
                                            <p className="text-xs text-gray-500 mt-1">
                                                The public IP will be checked in this interval and the Cloudflare record will be updated automatically when it changes.
                                            </p>
                                        </div>
                                    ) : (
                                        <div>
                                            <label className="block text-sm font-medium text-gray-400 mb-1">
                                                {newRecord.type === 'A' ? 'Public IPv4' :
                                                 newRecord.type === 'AAAA' ? 'Public IPv6' :
                                                 newRecord.type === 'CNAME' || newRecord.type === 'NS' ? 'Target Hostname' :
                                                 newRecord.type === 'MX' ? 'Mail Server' :
                                                 newRecord.type === 'TXT' ? 'TXT Value' :
                                                 newRecord.type === 'SRV' ? 'Target Hostname' :
                                                 newRecord.type === 'CAA' ? 'CAA Value' :
                                                 newRecord.type === 'PTR' ? 'PTR Target' : 'Value'} for Cloudflare
                                            </label>
                                            <input
                                                type="text"
                                                value={newRecord.cloudflareValue}
                                                onChange={(e) => setNewRecord(prev => ({ ...prev, cloudflareValue: e.target.value }))}
                                                className="w-full bg-gray-800 border border-gray-700 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-orange-500"
                                                placeholder={
                                                    newRecord.type === 'A' ? 'e.g. 203.0.113.10' :
                                                    newRecord.type === 'AAAA' ? 'e.g. 2001:db8::1' :
                                                    newRecord.type === 'CNAME' ? 'e.g. target.example.com' :
                                                    newRecord.type === 'MX' ? 'e.g. mail.example.com' :
                                                    newRecord.type === 'TXT' ? 'e.g. v=spf1 include:_spf.google.com ~all' :
                                                    newRecord.type === 'NS' ? 'e.g. ns1.cloudflare.com' :
                                                    newRecord.type === 'SRV' ? 'e.g. target.example.com' :
                                                    newRecord.type === 'CAA' ? 'e.g. 0 issue "letsencrypt.org"' :
                                                    newRecord.type === 'PTR' ? 'e.g. hostname.example.com' : ''
                                                }
                                            />
                                            <p className="text-xs text-gray-500 mt-1">
                                                This value will be used for the record in Cloudflare (different from Technitium internal value).
                                            </p>
                                            {requiresPublicIp && (
                                                <p className="text-xs text-amber-400 mt-1">
                                                    Public IP for Cloudflare – your internal IP is never pushed. Enter a public IP to enable saving.
                                                </p>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                        <div className="flex justify-end gap-3 mt-6">
                            <button
                                type="button"
                                onClick={closeAddModal}
                                className="px-4 py-2 text-gray-400 hover:text-white"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={requiresPublicIp}
                                title={requiresPublicIp ? 'Enter a public IP for Cloudflare first' : undefined}
                                className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <Check size={18} />
                                {isEditing ? 'Save Changes' : 'Add Record'}
                            </button>
                        </div>
                    </form>
                </div>
            )}
            </div>
        </PageLayout>
    );
}
