'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
    AlertCircle,
    ArrowDown,
    ArrowLeft,
    ArrowRight,
    ArrowUp,
    ArrowUpDown,
    Check,
    CheckCircle2,
    Cloud,
    Copy,
    Edit2,
    ExternalLink,
    Globe,
    Loader2,
    Plus,
    RefreshCw,
    Search,
    Trash2,
    XCircle,
} from 'lucide-react';
import PageLayout, { PageHeader } from '../components/PageLayout';
import Modal from '../components/ui/Modal';
import { useConfirm } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';

interface CloudflareStatus {
    configured: boolean;
    authType: 'token' | 'key';
    email: string;
    hasApiToken: boolean;
    hasApiKey: boolean;
}

interface CloudflareZone {
    id: string;
    name: string;
    status: string;
    name_servers?: string[];
    plan?: { name?: string };
    created_on?: string;
    modified_on?: string;
}

interface CloudflareSrvData {
    priority?: number;
    weight?: number;
    port?: number;
    target?: string;
}

interface CloudflareRecord {
    id: string;
    zone_id?: string;
    zone_name?: string;
    name: string;
    type: string;
    content: string;
    ttl: number;
    proxied?: boolean;
    priority?: number;
    data?: CloudflareSrvData;
    comment?: string;
    modified_on?: string;
}

interface DynDnsEntry {
    id: string;
    zone: string;
    name: string;
    type: 'A' | 'AAAA';
    intervalMinutes: number;
    enabled: boolean;
    lastIp?: string;
    lastCheckedAt?: string;
    lastError?: string;
}

interface RecordFormState {
    type: string;
    name: string;
    content: string;
    ttl: number;
    priority: number;
    proxied: boolean;
    weight: number;
    port: number;
    target: string;
}

type FieldErrorKey = 'content' | 'target' | 'priority' | 'port';
type FieldErrors = Partial<Record<FieldErrorKey, string>>;
type SortKey = 'name' | 'type';

const CF_DASHBOARD_URL = 'https://dash.cloudflare.com';

const RECORD_TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'SRV', 'CAA', 'PTR'];
const PROXYABLE_TYPES = ['A', 'AAAA', 'CNAME'];
const TTL_OPTIONS = [
    { value: 1, label: 'Auto' },
    { value: 60, label: '1 minute' },
    { value: 300, label: '5 minutes' },
    { value: 1800, label: '30 minutes' },
    { value: 3600, label: '1 hour' },
    { value: 86400, label: '1 day' },
];

const EMPTY_FORM: RecordFormState = {
    type: 'A',
    name: '@',
    content: '',
    ttl: 1,
    priority: 10,
    proxied: false,
    weight: 0,
    port: 0,
    target: '',
};

function errorMessage(err: unknown, fallback: string): string {
    return err instanceof Error && err.message ? err.message : fallback;
}

async function getJson(url: string): Promise<unknown> {
    const res = await fetch(url);
    const data = await res.json().catch(() => null);
    if (!res.ok) {
        const message =
            data && typeof data === 'object' && typeof (data as { error?: unknown }).error === 'string'
                ? (data as { error: string }).error
                : `Request failed (HTTP ${res.status})`;
        throw new Error(message);
    }
    return data;
}

async function postJson(url: string, body: unknown): Promise<Record<string, unknown>> {
    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) {
        const message =
            data && typeof data.error === 'string' && data.error
                ? data.error
                : `Request failed (HTTP ${res.status})`;
        throw new Error(message);
    }
    return data ?? {};
}

function recordValue(rec: CloudflareRecord): string {
    if (rec.type === 'SRV' && rec.data) {
        const { priority = 0, weight = 0, port = 0, target = '' } = rec.data;
        return `${priority} ${weight} ${port} ${target}`.trim();
    }
    return rec.content ?? '';
}

function shortName(fullName: string, zoneName: string): string {
    const zone = (zoneName || '').replace(/\.$/, '').toLowerCase();
    const name = (fullName || '').replace(/\.$/, '');
    if (!name) return '@';
    if (!zone || name.toLowerCase() === zone) return '@';
    if (name.toLowerCase().endsWith(`.${zone}`)) return name.slice(0, -(zone.length + 1));
    return name;
}

function absoluteName(name: string, zoneName: string): string {
    const zone = zoneName.replace(/\.$/, '');
    const raw = name.replace(/\.$/, '').trim();
    if (!raw || raw === '@') return zone;
    if (raw.toLowerCase() === zone.toLowerCase()) return zone;
    if (raw.toLowerCase().endsWith(`.${zone.toLowerCase()}`)) return raw;
    return `${raw}.${zone}`;
}

function formatTtl(ttl?: number): string {
    if (!ttl || ttl === 1) return 'Auto';
    if (ttl % 86400 === 0) return `${ttl / 86400} d`;
    if (ttl % 3600 === 0) return `${ttl / 3600} h`;
    if (ttl % 60 === 0) return `${ttl / 60} min`;
    return `${ttl} s`;
}

function formatInterval(minutes?: number): string {
    if (!minutes) return '-';
    if (minutes % 1440 === 0) return `${minutes / 1440} d`;
    if (minutes % 60 === 0) return `${minutes / 60} h`;
    return `${minutes} min`;
}

function relativeTime(value?: string): string {
    if (!value) return 'never';
    const time = new Date(value).getTime();
    if (Number.isNaN(time)) return 'never';
    const seconds = Math.max(0, Math.floor((Date.now() - time) / 1000));
    if (seconds < 60) return `${seconds}s ago`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} h ago`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days} d ago`;
    return new Date(value).toLocaleDateString();
}

function hostnameOf(entry: DynDnsEntry): string {
    if (!entry.name || entry.name === '@') return entry.zone;
    return `${entry.name}.${entry.zone}`;
}

function isValidIPv4(value: string): boolean {
    const parts = value.trim().split('.');
    if (parts.length !== 4) return false;
    return parts.every(part => /^\d{1,3}$/.test(part) && Number(part) <= 255);
}

function isIntegerInRange(value: number, min: number, max: number): boolean {
    return Number.isInteger(value) && value >= min && value <= max;
}

function validateRecordForm(form: RecordFormState): FieldErrors {
    const errors: FieldErrors = {};
    const content = form.content.trim();

    if (form.type === 'A') {
        if (!content) errors.content = 'IPv4 address is required.';
        else if (!isValidIPv4(content)) errors.content = 'Enter a valid IPv4 address, e.g. 192.0.2.1.';
    } else if (form.type === 'AAAA') {
        if (!content) errors.content = 'IPv6 address is required.';
        else if (!content.includes(':')) errors.content = 'Enter a valid IPv6 address (it must contain ":").';
    } else if (form.type === 'CNAME') {
        if (!content) errors.content = 'Target hostname is required.';
    } else if (form.type === 'MX') {
        if (!content) errors.content = 'Mail server hostname is required.';
    }

    if (form.type === 'SRV') {
        if (!form.target.trim()) errors.target = 'Target hostname is required.';
        if (!isIntegerInRange(form.priority, 0, 65535)) errors.priority = 'Priority must be between 0 and 65535.';
        if (!isIntegerInRange(form.port, 1, 65535)) errors.port = 'Port must be between 1 and 65535.';
    } else if (form.type === 'MX' && !isIntegerInRange(form.priority, 0, 65535)) {
        errors.priority = 'Priority must be between 0 and 65535.';
    }

    return errors;
}

function SkeletonRows({ columns, rows = 5 }: { columns: number; rows?: number }) {
    return (
        <>
            {Array.from({ length: rows }).map((_, rowIndex) => (
                <tr key={rowIndex} className="border-t border-gray-900">
                    {Array.from({ length: columns }).map((__, columnIndex) => (
                        <td key={columnIndex} className="px-4 py-4">
                            <div
                                className={`h-4 animate-pulse rounded bg-gray-800 ${
                                    columnIndex === 0 ? 'w-40' : columnIndex === 1 ? 'w-14' : 'w-24'
                                }`}
                            />
                        </td>
                    ))}
                </tr>
            ))}
        </>
    );
}

export default function CloudflarePage() {
    return (
        <Suspense
            fallback={
                <PageLayout
                    header={
                        <PageHeader
                            icon={<Cloud className="text-orange-400" size={22} />}
                            title="Cloudflare DNS"
                        />
                    }
                >
                    <div className="mx-auto max-w-3xl text-gray-400">Loading Cloudflare configuration...</div>
                </PageLayout>
            }
        >
            <CloudflarePageContent />
        </Suspense>
    );
}

function CloudflarePageContent() {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const zoneParam = searchParams.get('zone') ?? '';
    const activeTab: 'zones' | 'dyndns' = searchParams.get('tab') === 'dyndns' ? 'dyndns' : 'zones';

    const toast = useToast();
    const askConfirm = useConfirm();

    const [status, setStatus] = useState<CloudflareStatus | null>(null);
    const [statusLoaded, setStatusLoaded] = useState(false);
    const [zones, setZones] = useState<CloudflareZone[]>([]);
    const [zonesLoaded, setZonesLoaded] = useState(false);
    const [records, setRecords] = useState<CloudflareRecord[]>([]);
    const [loadingZones, setLoadingZones] = useState(false);
    const [loadingRecords, setLoadingRecords] = useState(false);
    const [search, setSearch] = useState('');
    const [typeFilter, setTypeFilter] = useState('all');
    const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' } | null>(null);

    const [showRecordModal, setShowRecordModal] = useState(false);
    const [editingRecord, setEditingRecord] = useState<CloudflareRecord | null>(null);
    const [recordForm, setRecordForm] = useState<RecordFormState>(EMPTY_FORM);
    const [formErrors, setFormErrors] = useState<FieldErrors>({});
    const [saving, setSaving] = useState(false);
    const [proxyBusy, setProxyBusy] = useState<Record<string, boolean>>({});

    const [dynDns, setDynDns] = useState<DynDnsEntry[]>([]);
    const [loadingDynDns, setLoadingDynDns] = useState(false);
    const [dynBusy, setDynBusy] = useState<Record<string, boolean>>({});

    // Load "configured" state from the server. Secrets stay server-side.
    useEffect(() => {
        localStorage.removeItem('cloudflare_config');
        fetch('/api/system/cloudflare-config')
            .then(r => r.json())
            .then(data => {
                if (!data || data.error) {
                    setStatus(null);
                    return;
                }
                setStatus({
                    configured: !!data.configured,
                    authType: data.authType === 'key' ? 'key' : 'token',
                    email: data.email || '',
                    hasApiToken: !!data.hasApiToken,
                    hasApiKey: !!data.hasApiKey,
                });
            })
            .catch(() => setStatus(null))
            .finally(() => setStatusLoaded(true));
    }, []);

    const loadZones = useCallback(async () => {
        setLoadingZones(true);
        try {
            const data = await getJson('/api/cloudflare/zones');
            setZones(Array.isArray(data) ? (data as CloudflareZone[]) : []);
        } catch (err) {
            toast.error(errorMessage(err, 'Failed to fetch zones'));
        } finally {
            setLoadingZones(false);
            setZonesLoaded(true);
        }
    }, [toast]);

    const loadRecords = useCallback(
        async (zone: { id?: string; name: string }) => {
            setLoadingRecords(true);
            try {
                const query = zone.id
                    ? `zoneId=${encodeURIComponent(zone.id)}`
                    : `zoneName=${encodeURIComponent(zone.name)}`;
                const data = await getJson(`/api/cloudflare/records?${query}`);
                setRecords(Array.isArray(data) ? (data as CloudflareRecord[]) : []);
            } catch (err) {
                toast.error(errorMessage(err, 'Failed to fetch records'));
            } finally {
                setLoadingRecords(false);
            }
        },
        [toast]
    );

    const loadDynDns = useCallback(async () => {
        setLoadingDynDns(true);
        try {
            const data = (await getJson('/api/system/dyndns')) as { records?: DynDnsEntry[] };
            setDynDns(Array.isArray(data?.records) ? (data.records as DynDnsEntry[]) : []);
        } catch (err) {
            toast.error(errorMessage(err, 'Failed to fetch DynDNS entries'));
        } finally {
            setLoadingDynDns(false);
        }
    }, [toast]);

    useEffect(() => {
        if (status?.configured) void loadZones();
    }, [status?.configured, loadZones]);

    const selectedZone = useMemo<{ id?: string; name: string } | null>(() => {
        if (!zoneParam) return null;
        return zones.find(zone => zone.name === zoneParam) ?? { name: zoneParam };
    }, [zones, zoneParam]);

    useEffect(() => {
        if (!status?.configured || !zonesLoaded) return;
        if (!selectedZone) {
            setRecords([]);
            return;
        }
        void loadRecords(selectedZone);
    }, [status?.configured, zonesLoaded, selectedZone, loadRecords]);

    useEffect(() => {
        if (status?.configured && activeTab === 'dyndns') void loadDynDns();
    }, [status?.configured, activeTab, loadDynDns]);

    const updateParams = useCallback(
        (updates: Record<string, string | null>) => {
            const params = new URLSearchParams(searchParams.toString());
            for (const [key, value] of Object.entries(updates)) {
                if (value === null || value === '') params.delete(key);
                else params.set(key, value);
            }
            const query = params.toString();
            router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
        },
        [router, pathname, searchParams]
    );

    const selectZone = (zone: CloudflareZone | null) => {
        setRecords([]);
        setLoadingRecords(!!zone);
        setSearch('');
        setTypeFilter('all');
        setSort(null);
        updateParams({ zone: zone?.name ?? null, tab: null });
    };

    const recordTypes = useMemo(() => Array.from(new Set(records.map(r => r.type))).sort(), [records]);
    const effectiveType = recordTypes.includes(typeFilter) ? typeFilter : 'all';

    const filteredZones = useMemo(() => {
        if (!search.trim()) return zones;
        const query = search.toLowerCase();
        return zones.filter(zone => zone.name.toLowerCase().includes(query));
    }, [zones, search]);

    const filteredRecords = useMemo(() => {
        const zoneName = selectedZone?.name ?? zoneParam;
        let list = records;
        if (effectiveType !== 'all') list = list.filter(r => r.type === effectiveType);
        if (search.trim()) {
            const query = search.toLowerCase();
            list = list.filter(
                r =>
                    r.name.toLowerCase().includes(query) ||
                    r.type.toLowerCase().includes(query) ||
                    recordValue(r).toLowerCase().includes(query)
            );
        }
        if (sort) {
            list = [...list].sort((a, b) => {
                const left = sort.key === 'name' ? shortName(a.name, zoneName) : a.type;
                const right = sort.key === 'name' ? shortName(b.name, zoneName) : b.type;
                const result = left.localeCompare(right, undefined, { sensitivity: 'base' });
                return sort.dir === 'asc' ? result : -result;
            });
        }
        return list;
    }, [records, effectiveType, search, sort, selectedZone, zoneParam]);

    const filteredDynDns = useMemo(() => {
        if (!search.trim()) return dynDns;
        const query = search.toLowerCase();
        return dynDns.filter(
            entry =>
                hostnameOf(entry).toLowerCase().includes(query) ||
                entry.type.toLowerCase().includes(query) ||
                (entry.lastIp ?? '').toLowerCase().includes(query)
        );
    }, [dynDns, search]);

    const toggleSort = (key: SortKey) => {
        setSort(prev =>
            prev?.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }
        );
    };

    const sortIcon = (key: SortKey) => {
        if (sort?.key !== key) return <ArrowUpDown size={12} className="opacity-50" />;
        return sort.dir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />;
    };

    const copyToClipboard = async (value: string, label: string) => {
        try {
            await navigator.clipboard.writeText(value);
            toast.success(`${label} copied to clipboard`);
        } catch {
            toast.error('Could not copy to the clipboard');
        }
    };

    const handleDeleteZone = async (zone: CloudflareZone) => {
        const confirmed = await askConfirm({
            title: `Delete zone ${zone.name}?`,
            message: (
                <>
                    This removes <span className="font-mono text-white">{zone.name}</span> and all of its DNS
                    records from Cloudflare. This action cannot be undone.
                </>
            ),
            confirmLabel: 'Delete zone',
            danger: true,
            requireText: zone.name,
            requireTextHint: `Type "${zone.name}" to confirm deletion`,
        });
        if (!confirmed) return;
        try {
            await postJson('/api/cloudflare/zones', { action: 'delete', zone: zone.name });
            toast.success(`Zone "${zone.name}" deleted`);
            if (selectedZone?.name === zone.name) updateParams({ zone: null });
            await loadZones();
        } catch (err) {
            toast.error(errorMessage(err, 'Failed to delete zone'));
        }
    };

    const openAddRecord = () => {
        setEditingRecord(null);
        setRecordForm(EMPTY_FORM);
        setFormErrors({});
        setShowRecordModal(true);
    };

    const closeRecordModal = () => {
        setShowRecordModal(false);
        setEditingRecord(null);
        setRecordForm(EMPTY_FORM);
        setFormErrors({});
    };

    const openEditRecord = (rec: CloudflareRecord) => {
        if (!selectedZone) return;
        setEditingRecord(rec);
        setFormErrors({});
        setRecordForm({
            type: rec.type,
            name: shortName(rec.name, selectedZone.name) === '@' ? '@' : shortName(rec.name, selectedZone.name),
            content: rec.content ?? '',
            ttl: rec.ttl || 1,
            priority: rec.priority ?? rec.data?.priority ?? 10,
            proxied: !!rec.proxied,
            weight: rec.data?.weight ?? 0,
            port: rec.data?.port ?? 0,
            target: rec.data?.target ?? '',
        });
        setShowRecordModal(true);
    };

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
        if (!selectedZone?.id) {
            toast.error('This zone is not managed by the configured Cloudflare account');
            return;
        }
        const validation = validateRecordForm(recordForm);
        setFormErrors(validation);
        if (Object.keys(validation).length > 0) return;

        setSaving(true);
        try {
            const fullName = absoluteName(recordForm.name, selectedZone.name);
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
                zoneId: selectedZone.id,
                recordId: editingRecord?.id,
                record,
            });

            await loadRecords(selectedZone);
            toast.success(editingRecord ? 'Record updated' : 'Record created');
            closeRecordModal();
        } catch (err) {
            toast.error(errorMessage(err, 'Failed to save record'));
        } finally {
            setSaving(false);
        }
    };

    const deleteRecord = async (rec: CloudflareRecord) => {
        if (!selectedZone?.id) return;
        const confirmed = await askConfirm({
            title: 'Delete DNS record?',
            message: (
                <>
                    The {rec.type} record <span className="font-mono text-white">{rec.name}</span> will be removed
                    from Cloudflare.
                </>
            ),
            confirmLabel: 'Delete record',
            danger: true,
        });
        if (!confirmed) return;
        try {
            await postJson('/api/cloudflare/records', {
                action: 'delete',
                zoneId: selectedZone.id,
                recordId: rec.id,
            });
            toast.success('Record deleted');
            await loadRecords(selectedZone);
        } catch (err) {
            toast.error(errorMessage(err, 'Failed to delete record'));
        }
    };

    const toggleProxied = async (rec: CloudflareRecord) => {
        if (!selectedZone?.id) return;
        const next = !rec.proxied;
        setRecords(prev => prev.map(r => (r.id === rec.id ? { ...r, proxied: next } : r)));
        setProxyBusy(prev => ({ ...prev, [rec.id]: true }));
        try {
            await postJson('/api/cloudflare/records', {
                action: 'update',
                zoneId: selectedZone.id,
                recordId: rec.id,
                record: { proxied: next },
            });
            toast.success(next ? 'Proxy enabled' : 'Proxy disabled');
        } catch (err) {
            setRecords(prev => prev.map(r => (r.id === rec.id ? { ...r, proxied: rec.proxied } : r)));
            toast.error(errorMessage(err, 'Failed to update proxy setting'));
        } finally {
            setProxyBusy(prev => {
                const nextBusy = { ...prev };
                delete nextBusy[rec.id];
                return nextBusy;
            });
        }
    };

    const checkDynDns = async (entry: DynDnsEntry) => {
        setDynBusy(prev => ({ ...prev, [entry.id]: true }));
        try {
            const data = (await postJson('/api/system/dyndns', {
                action: 'check',
                id: entry.id,
                force: true,
            })) as { updated?: boolean; ip?: string | null; error?: string };
            if (data.error) {
                toast.error(`${hostnameOf(entry)}: ${data.error}`);
            } else if (data.updated) {
                toast.success(`${hostnameOf(entry)} updated to ${data.ip ?? 'the current public IP'}`);
            } else {
                toast.info(
                    data.ip
                        ? `${hostnameOf(entry)} already points to ${data.ip}`
                        : `${hostnameOf(entry)} checked - no public IP detected`
                );
            }
            await loadDynDns();
        } catch (err) {
            toast.error(errorMessage(err, 'DynDNS check failed'));
        } finally {
            setDynBusy(prev => {
                const nextBusy = { ...prev };
                delete nextBusy[entry.id];
                return nextBusy;
            });
        }
    };

    const toggleDynDnsEnabled = async (entry: DynDnsEntry) => {
        const enabled = !entry.enabled;
        setDynDns(prev => prev.map(r => (r.id === entry.id ? { ...r, enabled } : r)));
        setDynBusy(prev => ({ ...prev, [entry.id]: true }));
        try {
            await postJson('/api/system/dyndns', { action: 'update', id: entry.id, updates: { enabled } });
            toast.success(`${hostnameOf(entry)} ${enabled ? 'enabled' : 'disabled'}`);
        } catch (err) {
            setDynDns(prev => prev.map(r => (r.id === entry.id ? { ...r, enabled: entry.enabled } : r)));
            toast.error(errorMessage(err, 'Failed to update DynDNS entry'));
        } finally {
            setDynBusy(prev => {
                const nextBusy = { ...prev };
                delete nextBusy[entry.id];
                return nextBusy;
            });
        }
    };

    const deleteDynDns = async (entry: DynDnsEntry) => {
        const confirmed = await askConfirm({
            title: 'Delete DynDNS entry?',
            message: (
                <>
                    The dynamic DNS updates for{' '}
                    <span className="font-mono text-white">{hostnameOf(entry)}</span> will stop. The Cloudflare
                    record itself is not deleted.
                </>
            ),
            confirmLabel: 'Delete entry',
            danger: true,
        });
        if (!confirmed) return;
        setDynBusy(prev => ({ ...prev, [entry.id]: true }));
        try {
            await postJson('/api/system/dyndns', { action: 'delete', id: entry.id });
            toast.success('DynDNS entry deleted');
            await loadDynDns();
        } catch (err) {
            toast.error(errorMessage(err, 'Failed to delete DynDNS entry'));
        } finally {
            setDynBusy(prev => {
                const nextBusy = { ...prev };
                delete nextBusy[entry.id];
                return nextBusy;
            });
        }
    };

    const refreshing = loadingZones || loadingRecords || loadingDynDns;
    const zoneKnown = !zoneParam || zones.some(z => z.name === zoneParam);

    if (!statusLoaded) {
        return (
            <PageLayout
                header={
                    <PageHeader
                        icon={<Cloud className="text-orange-400" size={22} />}
                        title="Cloudflare DNS"
                    />
                }
            >
                <div className="mx-auto max-w-3xl space-y-3">
                    <div className="h-5 w-64 animate-pulse rounded bg-gray-800" />
                    <div className="h-24 animate-pulse rounded-xl border border-gray-900 bg-gray-950" />
                </div>
            </PageLayout>
        );
    }

    if (!status?.configured) {
        return (
            <PageLayout
                header={
                    <PageHeader
                        icon={<Cloud className="text-orange-400" size={22} />}
                        title="Cloudflare DNS"
                    />
                }
            >
                <div className="mx-auto max-w-2xl">
                    <div className="rounded-xl border border-gray-800 bg-gray-950 p-6">
                        <div className="flex items-start gap-4">
                            <div className="flex-shrink-0 rounded-lg bg-orange-500/10 p-3">
                                <Cloud className="text-orange-400" size={24} />
                            </div>
                            <div className="min-w-0 flex-1">
                                <h2 className="text-lg font-semibold text-white">Cloudflare is not configured</h2>
                                <p className="mt-1 text-sm text-gray-400">
                                    Add a Cloudflare API token or global API key in Settings to manage zones, DNS
                                    records and dynamic DNS from this dashboard.
                                </p>
                                <Link
                                    href="/settings"
                                    className="mt-4 inline-flex items-center gap-2 rounded-lg bg-orange-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-orange-500"
                                >
                                    Open settings <ArrowRight size={16} />
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>
            </PageLayout>
        );
    }

    return (
        <PageLayout
            header={
                <PageHeader
                    icon={<Cloud className="text-orange-400" size={22} />}
                    title="Cloudflare DNS"
                    subtitle="Manage zones, DNS records and dynamic DNS"
                    actions={
                        <button
                            onClick={() => {
                                if (activeTab === 'dyndns') void loadDynDns();
                                else if (selectedZone) void loadRecords(selectedZone);
                                else void loadZones();
                            }}
                            className="flex items-center gap-2 rounded-lg bg-gray-800 px-3 py-2 text-sm text-white transition-colors hover:bg-gray-700"
                        >
                            <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
                            Refresh
                        </button>
                    }
                />
            }
        >
            <div className="mx-auto max-w-7xl space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex rounded-lg border border-gray-800 bg-gray-950 p-1">
                        <button
                            type="button"
                            onClick={() => updateParams({ tab: null })}
                            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                                activeTab === 'zones'
                                    ? 'bg-gray-800 text-white'
                                    : 'text-gray-400 hover:text-white'
                            }`}
                        >
                            <Globe size={14} /> Zones
                        </button>
                        <button
                            type="button"
                            onClick={() => updateParams({ tab: 'dyndns' })}
                            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                                activeTab === 'dyndns'
                                    ? 'bg-gray-800 text-white'
                                    : 'text-gray-400 hover:text-white'
                            }`}
                        >
                            <RefreshCw size={14} /> DynDNS
                        </button>
                    </div>

                    <div className="relative w-full sm:w-72">
                        <Search
                            size={16}
                            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"
                        />
                        <input
                            type="text"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            placeholder={
                                activeTab === 'dyndns'
                                    ? 'Search DynDNS entries...'
                                    : selectedZone
                                      ? 'Search records...'
                                      : 'Search zones...'
                            }
                            className="w-full rounded-lg border border-gray-800 bg-gray-900 py-2 pl-9 pr-3 text-sm text-white placeholder-gray-500 focus:border-orange-500 focus:outline-none"
                        />
                    </div>
                </div>

                {activeTab === 'dyndns' ? (
                    /* DYNDNS TAB */
                    <div className="overflow-hidden rounded-xl border border-gray-900 bg-gray-950">
                        {filteredDynDns.length === 0 && !loadingDynDns ? (
                            <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
                                <RefreshCw className="text-gray-600" size={28} />
                                <p className="text-gray-300">No DynDNS entries yet.</p>
                                <p className="max-w-md text-sm text-gray-500">
                                    DynDNS entries are created from a zone&apos;s record dialog: open a zone, add
                                    or edit an A/AAAA record and enable &quot;Use DynDNS&quot;.
                                </p>
                                <button
                                    type="button"
                                    onClick={() => updateParams({ tab: null })}
                                    className="mt-2 inline-flex items-center gap-2 rounded-lg bg-gray-800 px-3 py-2 text-sm text-white transition-colors hover:bg-gray-700"
                                >
                                    <Globe size={14} /> Open zones
                                </button>
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left">
                                    <thead className="bg-gray-900 text-xs uppercase text-gray-400">
                                        <tr>
                                            <th className="px-4 py-3">Hostname</th>
                                            <th className="px-4 py-3">Type</th>
                                            <th className="hidden px-4 py-3 md:table-cell">Interval</th>
                                            <th className="hidden px-4 py-3 sm:table-cell">Last IP</th>
                                            <th className="hidden px-4 py-3 lg:table-cell">Last checked</th>
                                            <th className="px-4 py-3">Status</th>
                                            <th className="px-4 py-3">Enabled</th>
                                            <th className="px-4 py-3 text-right">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {loadingDynDns && filteredDynDns.length === 0 ? (
                                            <SkeletonRows columns={8} />
                                        ) : (
                                            filteredDynDns.map(entry => {
                                                const busy = !!dynBusy[entry.id];
                                                return (
                                                    <tr
                                                        key={entry.id}
                                                        className="border-t border-gray-900 transition-colors hover:bg-gray-900/50"
                                                    >
                                                        <td className="px-4 py-3">
                                                            <span
                                                                className="font-mono text-sm text-white"
                                                                title={hostnameOf(entry)}
                                                            >
                                                                {hostnameOf(entry)}
                                                            </span>
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            <span className="rounded bg-gray-800 px-2 py-0.5 text-xs text-gray-200">
                                                                {entry.type}
                                                            </span>
                                                        </td>
                                                        <td className="hidden px-4 py-3 text-sm text-gray-400 md:table-cell">
                                                            {formatInterval(entry.intervalMinutes)}
                                                        </td>
                                                        <td className="hidden px-4 py-3 font-mono text-sm text-gray-300 sm:table-cell">
                                                            {entry.lastIp || '—'}
                                                        </td>
                                                        <td
                                                            className="hidden px-4 py-3 text-sm text-gray-400 lg:table-cell"
                                                            title={entry.lastCheckedAt || 'Never checked'}
                                                        >
                                                            {relativeTime(entry.lastCheckedAt)}
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            {entry.lastError ? (
                                                                <span
                                                                    className="inline-flex items-center gap-1 rounded bg-red-500/15 px-2 py-0.5 text-xs text-red-400"
                                                                    title={entry.lastError}
                                                                >
                                                                    <XCircle size={12} /> Error
                                                                </span>
                                                            ) : entry.lastIp ? (
                                                                <span className="inline-flex items-center gap-1 rounded bg-green-500/15 px-2 py-0.5 text-xs text-green-400">
                                                                    <CheckCircle2 size={12} /> OK
                                                                </span>
                                                            ) : (
                                                                <span className="inline-flex items-center gap-1 rounded bg-gray-800 px-2 py-0.5 text-xs text-gray-400">
                                                                    Pending
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            <button
                                                                type="button"
                                                                role="switch"
                                                                aria-checked={entry.enabled}
                                                                aria-label={`${entry.enabled ? 'Disable' : 'Enable'} ${hostnameOf(entry)}`}
                                                                onClick={() => toggleDynDnsEnabled(entry)}
                                                                disabled={busy}
                                                                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors disabled:opacity-50 ${
                                                                    entry.enabled ? 'bg-orange-600' : 'bg-gray-700'
                                                                }`}
                                                            >
                                                                <span
                                                                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                                                                        entry.enabled ? 'translate-x-4' : 'translate-x-0.5'
                                                                    }`}
                                                                />
                                                            </button>
                                                        </td>
                                                        <td className="whitespace-nowrap px-4 py-3 text-right">
                                                            <button
                                                                type="button"
                                                                onClick={() => checkDynDns(entry)}
                                                                disabled={busy}
                                                                className="mr-1 inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-blue-300 transition-colors hover:bg-blue-900/30 disabled:opacity-50"
                                                            >
                                                                <RefreshCw
                                                                    size={12}
                                                                    className={busy ? 'animate-spin' : ''}
                                                                />
                                                                Check now
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => deleteDynDns(entry)}
                                                                disabled={busy}
                                                                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-red-300 transition-colors hover:bg-red-900/30 disabled:opacity-50"
                                                            >
                                                                <Trash2 size={12} /> Delete
                                                            </button>
                                                        </td>
                                                    </tr>
                                                );
                                            })
                                        )}
                                        {!loadingDynDns && filteredDynDns.length === 0 && (
                                            <tr>
                                                <td colSpan={8} className="px-4 py-10 text-center text-gray-500">
                                                    {search ? 'No DynDNS entries match your search.' : 'No DynDNS entries.'}
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                ) : selectedZone ? (
                    /* RECORDS VIEW */
                    <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                                type="button"
                                onClick={() => selectZone(null)}
                                className="inline-flex items-center gap-2 text-sm text-gray-400 transition-colors hover:text-white"
                            >
                                <ArrowLeft size={16} /> Back to zones
                            </button>
                            <div className="flex items-center gap-2">
                                <span className="font-mono text-sm text-gray-300">{selectedZone.name}</span>
                                <a
                                    href={CF_DASHBOARD_URL}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={`Open ${selectedZone.name} in the Cloudflare dashboard`}
                                    className="rounded p-1 text-gray-500 transition-colors hover:bg-gray-800 hover:text-orange-400"
                                >
                                    <ExternalLink size={14} />
                                </a>
                                <button
                                    type="button"
                                    onClick={openAddRecord}
                                    disabled={!selectedZone.id}
                                    title={selectedZone.id ? 'Add a DNS record' : 'Zone not found in Cloudflare'}
                                    className="inline-flex items-center gap-2 rounded-lg bg-orange-600 px-3 py-2 text-sm text-white transition-colors hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    <Plus size={16} /> Add record
                                </button>
                            </div>
                        </div>

                        {!zoneKnown && (
                            <div className="flex items-start gap-2 rounded-lg border border-yellow-800/60 bg-yellow-950/30 px-4 py-3 text-sm text-yellow-200">
                                <AlertCircle size={16} className="mt-0.5 flex-shrink-0" />
                                <span>
                                    This zone is not part of the configured Cloudflare account. It cannot be
                                    managed from here.
                                </span>
                            </div>
                        )}

                        {(records.length > 0 || loadingRecords) && (
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="mr-1 text-xs uppercase tracking-wide text-gray-500">Type</span>
                                    {['all', ...recordTypes].map(type => {
                                        const active = effectiveType === type;
                                        return (
                                            <button
                                                key={type}
                                                type="button"
                                                onClick={() => setTypeFilter(type)}
                                                className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                                                    active
                                                        ? 'border-orange-500/50 bg-orange-500/15 text-orange-300'
                                                        : 'border-gray-800 bg-gray-950 text-gray-400 hover:border-gray-700 hover:text-white'
                                                }`}
                                            >
                                                {type === 'all' ? 'All' : type}
                                            </button>
                                        );
                                    })}
                                </div>
                                <span className="text-xs text-gray-500">
                                    {filteredRecords.length} of {records.length} records
                                </span>
                            </div>
                        )}

                        <div className="overflow-hidden rounded-xl border border-gray-900 bg-gray-950">
                            {filteredRecords.length === 0 && !loadingRecords && zonesLoaded ? (
                                <div className="px-6 py-14 text-center text-gray-500">
                                    {records.length === 0
                                        ? 'No records in this zone yet. Add one to get started.'
                                        : 'No records match the current filter.'}
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full">
                                        <thead className="bg-gray-900 text-xs uppercase text-gray-400">
                                            <tr>
                                                <th className="px-4 py-3 text-left">
                                                    <button
                                                        type="button"
                                                        onClick={() => toggleSort('name')}
                                                        className="inline-flex items-center gap-1 uppercase hover:text-white"
                                                    >
                                                        Name {sortIcon('name')}
                                                    </button>
                                                </th>
                                                <th className="px-4 py-3 text-left">
                                                    <button
                                                        type="button"
                                                        onClick={() => toggleSort('type')}
                                                        className="inline-flex items-center gap-1 uppercase hover:text-white"
                                                    >
                                                        Type {sortIcon('type')}
                                                    </button>
                                                </th>
                                                <th className="px-4 py-3 text-left">Content</th>
                                                <th className="hidden px-4 py-3 text-left md:table-cell">TTL</th>
                                                <th className="px-4 py-3 text-left">Proxy</th>
                                                <th className="px-4 py-3 text-right">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {(!zonesLoaded || loadingRecords) && filteredRecords.length === 0 ? (
                                                <SkeletonRows columns={6} />
                                            ) : (
                                                filteredRecords.map(rec => {
                                                    const value = recordValue(rec);
                                                    const relative = shortName(rec.name, selectedZone.name);
                                                    const busy = !!proxyBusy[rec.id];
                                                    return (
                                                        <tr
                                                            key={rec.id}
                                                            className="border-t border-gray-900 transition-colors hover:bg-gray-900/50"
                                                        >
                                                            <td className="px-4 py-3">
                                                                <span
                                                                    className="font-mono text-sm text-white"
                                                                    title={rec.name}
                                                                >
                                                                    {relative}
                                                                </span>
                                                            </td>
                                                            <td className="px-4 py-3">
                                                                <span className="rounded bg-gray-800 px-2 py-0.5 text-xs text-gray-200">
                                                                    {rec.type}
                                                                </span>
                                                            </td>
                                                            <td className="max-w-[16rem] px-4 py-3 md:max-w-md">
                                                                <div className="flex items-center gap-1.5">
                                                                    <span
                                                                        className="min-w-0 flex-1 truncate font-mono text-sm text-gray-300"
                                                                        title={value}
                                                                    >
                                                                        {value}
                                                                    </span>
                                                                    {value && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => copyToClipboard(value, 'Content')}
                                                                            title="Copy content"
                                                                            aria-label="Copy content"
                                                                            className="flex-shrink-0 rounded p-1 text-gray-500 transition-colors hover:bg-gray-800 hover:text-white"
                                                                        >
                                                                            <Copy size={12} />
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            </td>
                                                            <td className="hidden px-4 py-3 text-sm text-gray-400 md:table-cell">
                                                                <span title={`${rec.ttl} seconds`}>
                                                                    {formatTtl(rec.ttl)}
                                                                </span>
                                                            </td>
                                                            <td className="px-4 py-3">
                                                                {PROXYABLE_TYPES.includes(rec.type) &&
                                                                selectedZone.id ? (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => toggleProxied(rec)}
                                                                        disabled={busy}
                                                                        aria-pressed={!!rec.proxied}
                                                                        title={
                                                                            rec.proxied
                                                                                ? 'Proxied through Cloudflare - click for DNS only'
                                                                                : 'DNS only - click to proxy through Cloudflare'
                                                                        }
                                                                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs transition-colors disabled:opacity-50 ${
                                                                            rec.proxied
                                                                                ? 'bg-orange-900/50 text-orange-300 hover:bg-orange-900/70'
                                                                                : 'bg-gray-800 text-gray-400 hover:bg-gray-700 hover:text-white'
                                                                        }`}
                                                                    >
                                                                        <Cloud size={12} />
                                                                        {rec.proxied ? 'Proxied' : 'DNS only'}
                                                                    </button>
                                                                ) : PROXYABLE_TYPES.includes(rec.type) ? (
                                                                    <span
                                                                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs ${
                                                                            rec.proxied
                                                                                ? 'bg-orange-900/50 text-orange-300'
                                                                                : 'bg-gray-800 text-gray-400'
                                                                        }`}
                                                                    >
                                                                        <Cloud size={12} />
                                                                        {rec.proxied ? 'Proxied' : 'DNS only'}
                                                                    </span>
                                                                ) : (
                                                                    <span className="text-xs text-gray-600">-</span>
                                                                )}
                                                            </td>
                                                            <td className="whitespace-nowrap px-4 py-3 text-right">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openEditRecord(rec)}
                                                                    disabled={!selectedZone.id}
                                                                    className="mr-1 inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-blue-300 transition-colors hover:bg-blue-900/30 disabled:opacity-40"
                                                                >
                                                                    <Edit2 size={12} /> Edit
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => deleteRecord(rec)}
                                                                    disabled={!selectedZone.id}
                                                                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-red-300 transition-colors hover:bg-red-900/30 disabled:opacity-40"
                                                                >
                                                                    <Trash2 size={12} /> Delete
                                                                </button>
                                                            </td>
                                                        </tr>
                                                    );
                                                })
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                ) : (
                    /* ZONE LIST */
                    <div className="overflow-hidden rounded-xl border border-gray-900 bg-gray-950">
                        {filteredZones.length === 0 && !loadingZones ? (
                            <div className="px-6 py-14 text-center text-gray-500">
                                {search ? 'No zones match your search.' : 'No zones found in your Cloudflare account.'}
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full">
                                    <thead className="bg-gray-900 text-xs uppercase text-gray-400">
                                        <tr>
                                            <th className="px-4 py-3 text-left">Zone</th>
                                            <th className="px-4 py-3 text-left">Status</th>
                                            <th className="hidden px-4 py-3 text-left md:table-cell">Plan</th>
                                            <th className="hidden px-4 py-3 text-left lg:table-cell">Nameservers</th>
                                            <th className="px-4 py-3 text-right">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {loadingZones && filteredZones.length === 0 ? (
                                            <SkeletonRows columns={5} />
                                        ) : (
                                            filteredZones.map(zone => (
                                                <tr
                                                    key={zone.id}
                                                    className="border-t border-gray-900 transition-colors hover:bg-gray-900/50"
                                                >
                                                    <td className="px-4 py-3">
                                                        <div className="flex items-center gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => selectZone(zone)}
                                                                className="font-medium text-white transition-colors hover:text-orange-400"
                                                            >
                                                                {zone.name}
                                                            </button>
                                                            <a
                                                                href={CF_DASHBOARD_URL}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                title={`Open ${zone.name} in the Cloudflare dashboard`}
                                                                className="rounded p-1 text-gray-600 transition-colors hover:bg-gray-800 hover:text-orange-400"
                                                            >
                                                                <ExternalLink size={12} />
                                                            </a>
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <span
                                                            className={`rounded-full px-2 py-0.5 text-xs ${
                                                                zone.status === 'active'
                                                                    ? 'bg-green-900/50 text-green-300'
                                                                    : 'bg-yellow-900/50 text-yellow-300'
                                                            }`}
                                                        >
                                                            {zone.status}
                                                        </span>
                                                    </td>
                                                    <td className="hidden px-4 py-3 text-gray-400 md:table-cell">
                                                        {zone.plan?.name || '-'}
                                                    </td>
                                                    <td className="hidden px-4 py-3 text-xs text-gray-400 lg:table-cell">
                                                        {zone.name_servers?.join(', ') || '-'}
                                                    </td>
                                                    <td className="whitespace-nowrap px-4 py-3 text-right">
                                                        <button
                                                            type="button"
                                                            onClick={() => selectZone(zone)}
                                                            className="mr-1 inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-blue-300 transition-colors hover:bg-blue-900/30"
                                                        >
                                                            <ExternalLink size={12} /> Manage
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeleteZone(zone)}
                                                            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-red-300 transition-colors hover:bg-red-900/30"
                                                        >
                                                            <Trash2 size={12} /> Delete
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                )}

                <Modal
                    open={showRecordModal && !!selectedZone}
                    onClose={closeRecordModal}
                    size="md"
                    title={`${editingRecord ? 'Edit' : 'Add'} Cloudflare record`}
                    icon={<Cloud size={18} className="text-orange-400" />}
                    footer={
                        <>
                            <button
                                type="button"
                                onClick={closeRecordModal}
                                className="rounded-lg bg-gray-800 px-4 py-2 text-sm text-white transition-colors hover:bg-gray-700"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                form="cloudflare-record-form"
                                disabled={saving}
                                className="inline-flex items-center gap-2 rounded-lg bg-orange-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-orange-500 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {saving ? (
                                    <Loader2 size={16} className="animate-spin" />
                                ) : (
                                    <Check size={16} />
                                )}
                                {editingRecord ? 'Update record' : 'Create record'}
                            </button>
                        </>
                    }
                >
                    {selectedZone && (
                        <form
                            id="cloudflare-record-form"
                            noValidate
                            onSubmit={event => {
                                event.preventDefault();
                                void saveRecord();
                            }}
                            className="space-y-4"
                        >
                            <div>
                                <label className="mb-1 block text-sm text-gray-400">Type</label>
                                <select
                                    value={recordForm.type}
                                    onChange={e => updateForm('type', e.target.value)}
                                    disabled={!!editingRecord}
                                    className="w-full rounded-lg border border-gray-800 bg-gray-900 px-3 py-2 text-white disabled:opacity-60"
                                >
                                    {RECORD_TYPES.map(type => (
                                        <option key={type} value={type}>
                                            {type}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="mb-1 block text-sm text-gray-400">
                                    Name <span className="text-gray-600">(use @ for root)</span>
                                </label>
                                <input
                                    type="text"
                                    value={recordForm.name}
                                    onChange={e => updateForm('name', e.target.value)}
                                    placeholder="@ or subdomain"
                                    className="w-full rounded-lg border border-gray-800 bg-gray-900 px-3 py-2 font-mono text-sm text-white focus:border-orange-500 focus:outline-none"
                                />
                                <p className="mt-1 text-xs text-gray-500">
                                    Full name:{' '}
                                    <span className="font-mono">
                                        {absoluteName(recordForm.name, selectedZone.name)}
                                    </span>
                                </p>
                            </div>

                            {recordForm.type === 'SRV' ? (
                                <>
                                    <div className="grid grid-cols-3 gap-3">
                                        <div>
                                            <label className="mb-1 block text-sm text-gray-400">Priority</label>
                                            <input
                                                type="number"
                                                value={recordForm.priority}
                                                onChange={e => updateForm('priority', Number(e.target.value) || 0)}
                                                className={`w-full rounded-lg border bg-gray-900 px-3 py-2 text-white focus:outline-none ${
                                                    formErrors.priority
                                                        ? 'border-red-600'
                                                        : 'border-gray-800 focus:border-orange-500'
                                                }`}
                                            />
                                            {formErrors.priority && (
                                                <p className="mt-1 text-xs text-red-400">{formErrors.priority}</p>
                                            )}
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-sm text-gray-400">Weight</label>
                                            <input
                                                type="number"
                                                value={recordForm.weight}
                                                onChange={e => updateForm('weight', Number(e.target.value) || 0)}
                                                className="w-full rounded-lg border border-gray-800 bg-gray-900 px-3 py-2 text-white focus:border-orange-500 focus:outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-sm text-gray-400">Port</label>
                                            <input
                                                type="number"
                                                value={recordForm.port}
                                                onChange={e => updateForm('port', Number(e.target.value) || 0)}
                                                className={`w-full rounded-lg border bg-gray-900 px-3 py-2 text-white focus:outline-none ${
                                                    formErrors.port
                                                        ? 'border-red-600'
                                                        : 'border-gray-800 focus:border-orange-500'
                                                }`}
                                            />
                                            {formErrors.port && (
                                                <p className="mt-1 text-xs text-red-400">{formErrors.port}</p>
                                            )}
                                        </div>
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-sm text-gray-400">Target (hostname)</label>
                                        <input
                                            type="text"
                                            value={recordForm.target}
                                            onChange={e => updateForm('target', e.target.value)}
                                            placeholder="e.g. sip.example.com"
                                            className={`w-full rounded-lg border bg-gray-900 px-3 py-2 font-mono text-sm text-white focus:outline-none ${
                                                formErrors.target
                                                    ? 'border-red-600'
                                                    : 'border-gray-800 focus:border-orange-500'
                                            }`}
                                        />
                                        {formErrors.target && (
                                            <p className="mt-1 text-xs text-red-400">{formErrors.target}</p>
                                        )}
                                    </div>
                                </>
                            ) : (
                                <div>
                                    <label className="mb-1 block text-sm text-gray-400">
                                        Content {recordForm.type === 'A' && '(IPv4)'}
                                        {recordForm.type === 'AAAA' && '(IPv6)'}
                                        {recordForm.type === 'CNAME' && '(target hostname)'}
                                        {recordForm.type === 'TXT' && '(text)'}
                                        {recordForm.type === 'MX' && '(mail server hostname)'}
                                    </label>
                                    <input
                                        type="text"
                                        value={recordForm.content}
                                        onChange={e => updateForm('content', e.target.value)}
                                        className={`w-full rounded-lg border bg-gray-900 px-3 py-2 font-mono text-sm text-white focus:outline-none ${
                                            formErrors.content
                                                ? 'border-red-600'
                                                : 'border-gray-800 focus:border-orange-500'
                                        }`}
                                    />
                                    {formErrors.content && (
                                        <p className="mt-1 text-xs text-red-400">{formErrors.content}</p>
                                    )}
                                </div>
                            )}

                            {recordForm.type === 'MX' && (
                                <div>
                                    <label className="mb-1 block text-sm text-gray-400">Priority</label>
                                    <input
                                        type="number"
                                        value={recordForm.priority}
                                        onChange={e => updateForm('priority', Number(e.target.value) || 0)}
                                        className={`w-full rounded-lg border bg-gray-900 px-3 py-2 text-white focus:outline-none ${
                                            formErrors.priority
                                                ? 'border-red-600'
                                                : 'border-gray-800 focus:border-orange-500'
                                        }`}
                                    />
                                    {formErrors.priority && (
                                        <p className="mt-1 text-xs text-red-400">{formErrors.priority}</p>
                                    )}
                                </div>
                            )}

                            {PROXYABLE_TYPES.includes(recordForm.type) && (
                                <label className="flex cursor-pointer items-center gap-3">
                                    <input
                                        type="checkbox"
                                        checked={recordForm.proxied}
                                        onChange={e => updateForm('proxied', e.target.checked)}
                                        className="h-4 w-4 rounded border-gray-700 bg-gray-900 text-orange-500 focus:ring-orange-500"
                                    />
                                    <span className="text-sm text-gray-300">
                                        Proxied through Cloudflare (orange cloud)
                                    </span>
                                </label>
                            )}

                            <div>
                                <label className="mb-1 block text-sm text-gray-400">TTL</label>
                                <select
                                    value={recordForm.ttl}
                                    onChange={e => updateForm('ttl', Number(e.target.value))}
                                    className="w-full rounded-lg border border-gray-800 bg-gray-900 px-3 py-2 text-white"
                                >
                                    {TTL_OPTIONS.map(option => (
                                        <option key={option.value} value={option.value}>
                                            {option.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </form>
                    )}
                </Modal>
            </div>
        </PageLayout>
    );
}
