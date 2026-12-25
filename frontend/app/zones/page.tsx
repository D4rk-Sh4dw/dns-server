'use client';

import { useEffect, useState, useMemo } from 'react';
import { Plus, RefreshCw, ChevronRight, Trash2, Check, AlertCircle, Server, Globe, Search, Cloud } from 'lucide-react';
import Link from 'next/link';
import { useTranslation } from '@/lib/i18n-context';
import PageLayout, { PageHeader } from '../components/PageLayout';
import { useConfirm } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import Checkbox from '../components/ui/Checkbox';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';

interface Zone {
    name: string;
    type: string;
    disabled?: boolean;
    internal?: boolean;
    forwardingEnabled: boolean;
    source: 'technitium' | 'active-directory';
    dcServers?: string;
    forwarder?: string;
}

const PROVIDERS: Record<string, { name: string; protocols: Record<string, string> }> = {
    'Cloudflare': {
        name: 'Cloudflare',
        protocols: {
            'Udp': '1.1.1.1',
            'Tcp': '1.1.1.1',
            'Tls': '1.1.1.1:853',
            'Https': 'https://cloudflare-dns.com/dns-query',
            'Quic': 'quic://dns.cloudflare.com:853'
        }
    },
    'Google': {
        name: 'Google',
        protocols: {
            'Udp': '8.8.8.8',
            'Tcp': '8.8.8.8',
            'Tls': '8.8.8.8:853',
            'Https': 'https://dns.google/dns-query',
            'Quic': 'quic://dns.google:853'
        }
    },
    'Quad9': {
        name: 'Quad9',
        protocols: {
            'Udp': '9.9.9.9',
            'Tcp': '9.9.9.9',
            'Tls': '9.9.9.9:853',
            'Https': 'https://dns.quad9.net/dns-query',
            'Quic': 'quic://dns.quad9.net:853'
        }
    },
    'OpenDNS': {
        name: 'OpenDNS',
        protocols: {
            'Udp': '208.67.222.222',
            'Tcp': '208.67.222.222',
            'Tls': '208.67.222.222:853', // OpenDNS support for DoT/DoH varies, using assumed defaults or standard IP
            'Https': 'https://doh.opendns.com/dns-query',
            'Quic': '' // Not standard support yet
        }
    }
};

export default function ZonesPage() {
    const { t } = useTranslation();
    const toast = useToast();
    const askConfirm = useConfirm();
    const [zones, setZones] = useState<Zone[]>([]);
    const [loading, setLoading] = useState(true);
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [newZone, setNewZone] = useState({
        name: '',
        type: 'Primary',
        isActiveDirectory: false,
        dcServers: '',
        forwarder: '',
        protocol: 'Udp', // Default Technitium protocol value
        pushToCloudflare: false,
        cloudflarePublicIp: '',
    });
    const [selectedProvider, setSelectedProvider] = useState('');
    const [creating, setCreating] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [technitiumError, setTechnitiumError] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');

    const filteredZones = useMemo(() => {
        if (!searchQuery.trim()) return zones;
        const lowerQuery = searchQuery.toLowerCase();
        return zones.filter(zone =>
            zone.name.toLowerCase().includes(lowerQuery) ||
            zone.type.toLowerCase().includes(lowerQuery) ||
            (zone.dcServers && zone.dcServers.toLowerCase().includes(lowerQuery)) ||
            (zone.forwarder && zone.forwarder.toLowerCase().includes(lowerQuery))
        );
    }, [zones, searchQuery]);

    const fetchZones = async () => {
        setLoading(true);
        setError(null);
        setTechnitiumError(false);
        try {
            const res = await fetch('/api/zones');
            const data = await res.json();
            if (data.error) throw new Error(data.error);
            setZones(data.zones || []);
            if (data.technitiumError) setTechnitiumError(true);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to fetch zones');
        }
        setLoading(false);
    };

    useEffect(() => { fetchZones(); }, []);

    const handleCreateZone = async () => {
        if (!newZone.name) return;
        if (newZone.isActiveDirectory && !newZone.dcServers) {
            setError(t('zones.enter_dc_ip'));
            return;
        }
        if (newZone.type === 'ConditionalForwarder' && !newZone.forwarder) {
            setError(t('zones.enter_forwarder_ip'));
            return;
        }

        setCreating(true);
        setError(null);
        let cloudflareError: string | null = null;

        try {
            const res = await fetch('/api/zones', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    action: 'create',
                    zone: (newZone as any).formattedReverse || newZone.name,
                    type: newZone.type,
                    isActiveDirectory: newZone.isActiveDirectory,
                    dcServers: newZone.dcServers,
                    forwarder: newZone.forwarder,
                    protocol: newZone.protocol,
                }),
            });

            const data = await res.json();
            if (data.error) throw new Error(data.error);

            // Push to Cloudflare if enabled. Credentials stay on the server.
            if (newZone.pushToCloudflare && newZone.name) {
                try {
                    const cfRes = await fetch('/api/cloudflare/zones', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            action: 'create',
                            zone: (newZone as any).formattedReverse || newZone.name,
                            publicIpv4: newZone.cloudflarePublicIp || undefined,
                        }),
                    });
                    const cfData = await cfRes.json();
                    if (!cfRes.ok) {
                        throw new Error(cfData.error || `Cloudflare request failed (HTTP ${cfRes.status})`);
                    }
                } catch (cfErr) {
                    // The Technitium zone stays created - only the push failed.
                    cloudflareError = cfErr instanceof Error ? cfErr.message : 'Cloudflare push failed';
                }
            }

            setNewZone({ name: '', type: 'Primary', isActiveDirectory: false, dcServers: '', forwarder: '', protocol: 'Udp', pushToCloudflare: false, cloudflarePublicIp: '' });
            setShowCreateModal(false);
            await fetchZones();
        } catch (err) {
            setError(err instanceof Error ? err.message : t('zones.failed_create'));
        }
        setCreating(false);

        if (cloudflareError) {
            setError(`Zone created in Technitium, but Cloudflare push failed: ${cloudflareError}`);
        }
    };

    const handleDeleteZone = async (zone: Zone) => {
        const isAD = zone.source === 'active-directory';
        const message = isAD
            ? t('zones.delete_ad_confirm', [zone.name])
            : t('zones.delete_zone_confirm', [zone.name]);

        const confirmed = await askConfirm({
            title: zone.name,
            message,
            confirmLabel: t('common.delete'),
            danger: true,
        });
        if (!confirmed) return;

        setError(null);
        try {
            const res = await fetch('/api/zones', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'delete', zone: zone.name }),
            });

            const data = await res.json();
            if (data.error) throw new Error(data.error);

            await fetchZones();
        } catch (err) {
            setError(err instanceof Error ? err.message : t('zones.failed_delete'));
        }
    };

    return (
        <PageLayout
            header={
                <PageHeader
                    icon={<Globe className="text-blue-400" size={22} />}
                    title={t('zones.title')}
                    subtitle={t('zones.subtitle')}
                    actions={
                        <>
                            <div className="relative hidden sm:block sm:w-64">
                                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-gray-500" />
                                <Input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder={t('zones.search_placeholder')}
                                    className="pl-10"
                                />
                            </div>
                            <Button
                                variant="secondary"
                                icon={<RefreshCw size={18} />}
                                title={t('zones.reset_cache')}
                                aria-label={t('zones.reset_cache')}
                                className="border border-yellow-500/20 bg-yellow-500/10 text-yellow-500 hover:bg-yellow-500/20 hover:text-yellow-400 focus:ring-yellow-500"
                                onClick={async () => {
                                    const confirmed = await askConfirm({
                                        title: t('zones.reset_cache'),
                                        message: t('zones.cache_clear_confirm'),
                                        confirmLabel: t('zones.reset_cache'),
                                        danger: true,
                                    });
                                    if (!confirmed) return;
                                    setLoading(true);
                                    try {
                                        const res = await fetch('/api/adguard/cache/clear', { method: 'POST' });
                                        if (!res.ok) throw new Error('Failed to clear cache');
                                        toast.success(t('zones.cache_cleared'));
                                    } catch {
                                        toast.error(t('zones.cache_clear_error'));
                                    }
                                    setLoading(false);
                                    fetchZones();
                                }}
                            >
                                <span className="hidden lg:inline">{t('zones.reset_cache')}</span>
                            </Button>
                            <Button
                                variant="secondary"
                                icon={<RefreshCw size={20} className={loading ? 'animate-spin' : ''} />}
                                title={t('zones.refresh')}
                                aria-label={t('zones.refresh')}
                                className="px-2"
                                onClick={fetchZones}
                            />
                            <Button
                                icon={<Plus size={18} />}
                                className="whitespace-nowrap"
                                onClick={() => setShowCreateModal(true)}
                            >
                                {t('zones.add_zone')}
                            </Button>
                        </>
                    }
                />
            }
        >
            <div className="space-y-6 md:space-y-8">

            {/* Mobile search */}
            <div className="sm:hidden relative">
                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-gray-500" />
                <Input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t('zones.search_placeholder')}
                    className="pl-10"
                />
            </div>

            {(error || technitiumError) && (
                <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4 flex items-start gap-3">
                    <AlertCircle className="text-red-400 flex-shrink-0 mt-0.5" size={20} />
                    <div>
                        <p className="text-red-400 font-medium">{t('zones.error')}</p>
                        <p className="text-red-400/80 text-sm">{error || t('zones.technitium_error')}</p>
                    </div>
                </div>
            )}

            <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-x-auto">
                <table className="w-full text-left">
                    <thead className="text-xs text-gray-500 uppercase bg-gray-950/50">
                        <tr>
                            <th className="px-6 py-4">{t('zones.zone_domain')}</th>
                            <th className="px-6 py-4">{t('zones.type')}</th>
                            <th className="px-6 py-4">{t('zones.target')}</th>
                            <th className="px-6 py-4">{t('zones.status')}</th>
                            <th className="px-6 py-4 text-right">{t('zones.actions')}</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-800">
                        {filteredZones.map(zone => (
                            <tr key={zone.name} className="group hover:bg-gray-800/50 transition-colors">
                                <td className="px-6 py-4">
                                    {zone.source === 'active-directory' ? (
                                        <div className="flex items-center gap-2">
                                            <Server size={16} className="text-purple-400" />
                                            <span className="text-white font-medium">{zone.name}</span>
                                        </div>
                                    ) : (
                                        <Link
                                            href={`/zones/${encodeURIComponent(zone.name)}`}
                                            className="text-white font-medium hover:text-blue-400 flex items-center gap-2"
                                        >
                                            <Globe size={16} className="text-blue-400" />
                                            {zone.name}
                                            <ChevronRight size={16} className="text-gray-600 group-hover:text-blue-400" />
                                        </Link>
                                    )}
                                </td>
                                <td className="px-6 py-4">
                                    <Badge
                                        variant={
                                            zone.source === 'active-directory'
                                                ? 'neutral'
                                                : zone.name.endsWith('.in-addr.arpa')
                                                  ? 'warning'
                                                  : 'info'
                                        }
                                        size="md"
                                        className={
                                            zone.source === 'active-directory'
                                                ? 'bg-purple-400/10 text-purple-400'
                                                : zone.name.endsWith('.in-addr.arpa')
                                                  ? 'bg-yellow-400/10 text-yellow-400'
                                                  : 'bg-blue-400/10 text-blue-400'
                                        }
                                    >
                                        {zone.source === 'active-directory' ? t('zones.active_directory') : zone.name.endsWith('.in-addr.arpa') ? t('zones.reverse_dns') : zone.type || t('zones.primary')}
                                    </Badge>
                                </td>
                                <td className="px-6 py-4 text-gray-400 text-sm font-mono">
                                    {zone.source === 'active-directory'
                                        ? zone.dcServers
                                        : t('zones.technitium_docker')}
                                </td>
                                <td className="px-6 py-4">
                                    {/* Determine status based on zone type */}
                                    {zone.internal ? (
                                        // Internal Technitium zones (localhost, reverse zones, etc.)
                                        <span className="flex items-center gap-2 text-xs font-medium text-gray-400">
                                            <div className="w-2 h-2 rounded-full bg-gray-500" />
                                            {t('zones.internal')}
                                        </span>
                                    ) : zone.forwardingEnabled ? (
                                        // Custom zones with forwarding active
                                        <span className="flex items-center gap-2 text-xs font-medium text-green-400">
                                            <Check size={14} />
                                            {t('zones.active')}
                                        </span>
                                    ) : (
                                        // Custom zones without forwarding
                                        <span className="flex items-center gap-2 text-xs font-medium text-yellow-400">
                                            <AlertCircle size={14} />
                                            {t('zones.pending')}
                                        </span>
                                    )}
                                </td>
                                <td className="px-6 py-4 text-right">
                                    <button
                                        onClick={() => handleDeleteZone(zone)}
                                        className="text-red-400 hover:text-red-300 opacity-0 group-hover:opacity-100 transition-opacity"
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                </td>
                            </tr>
                        ))}
                        {!filteredZones.length && !loading && (
                            <tr>
                                <td colSpan={5} className="px-6 py-12 text-center text-gray-500">
                                    {searchQuery ? t('zones.no_zones_match') : t('zones.no_zones_configured')}
                                </td>
                            </tr>
                        )}
                        {loading && (
                            <tr>
                                <td colSpan={5} className="px-6 py-12 text-center text-gray-500">
                                    {t('zones.loading')}
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {/* Create Zone Modal */}
            <Modal
                open={showCreateModal}
                onClose={() => {
                    setShowCreateModal(false);
                    setError(null);
                }}
                size="md"
                title={t('zones.add_dns_zone')}
                icon={<Globe size={18} className="text-blue-400" />}
                footer={
                    <>
                        <Button
                            variant="secondary"
                            disabled={creating}
                            onClick={() => {
                                setShowCreateModal(false);
                                setError(null);
                            }}
                        >
                            {t('common.cancel')}
                        </Button>
                        <Button
                            onClick={handleCreateZone}
                            loading={creating}
                            icon={<Check size={18} />}
                            disabled={!newZone.name || (newZone.isActiveDirectory && !newZone.dcServers) || (!newZone.isActiveDirectory && newZone.type === 'ConditionalForwarder' && !newZone.forwarder)}
                            className={
                                newZone.isActiveDirectory
                                    ? 'bg-purple-600 hover:bg-purple-500 focus:ring-purple-500'
                                    : 'bg-blue-600 hover:bg-blue-500 focus:ring-blue-500'
                            }
                        >
                            {creating
                                ? t('zones.creating')
                                : newZone.isActiveDirectory
                                  ? t('zones.add_ad_domain')
                                  : t('zones.create_zone')}
                        </Button>
                    </>
                }
            >
                {/* Zone Type Toggle */}
                <div className="flex gap-2 mb-6">
                    <button
                        onClick={() => setNewZone(prev => ({ ...prev, isActiveDirectory: false }))}
                        className={`flex-1 p-4 rounded-lg border-2 transition-all ${!newZone.isActiveDirectory
                            ? 'border-blue-500 bg-blue-500/10'
                            : 'border-gray-700 hover:border-gray-600'
                            }`}
                    >
                        <Globe size={24} className={!newZone.isActiveDirectory ? 'text-blue-400' : 'text-gray-500'} />
                        <div className="mt-2 text-left">
                            <div className={`font-medium ${!newZone.isActiveDirectory ? 'text-white' : 'text-gray-400'}`}>
                                {t('zones.custom_zone')}
                            </div>
                            <div className="text-xs text-gray-500 mt-1">
                                {t('zones.custom_zone_desc')}
                            </div>
                        </div>
                    </button>
                    <button
                        onClick={() => setNewZone(prev => ({ ...prev, isActiveDirectory: true }))}
                        className={`flex-1 p-4 rounded-lg border-2 transition-all ${newZone.isActiveDirectory
                            ? 'border-purple-500 bg-purple-500/10'
                            : 'border-gray-700 hover:border-gray-600'
                            }`}
                    >
                        <Server size={24} className={newZone.isActiveDirectory ? 'text-purple-400' : 'text-gray-500'} />
                        <div className="mt-2 text-left">
                            <div className={`font-medium ${newZone.isActiveDirectory ? 'text-white' : 'text-gray-400'}`}>
                                {t('zones.active_directory')}
                            </div>
                            <div className="text-xs text-gray-500 mt-1">
                                {t('zones.ad_domain_desc')}
                            </div>
                        </div>
                    </button>
                    <button
                        onClick={() => {
                            setNewZone(prev => ({
                                ...prev,
                                isActiveDirectory: false,
                                type: 'Primary',
                                isReverse: true
                            }));
                        }}
                        className={`flex-1 p-4 rounded-lg border-2 transition-all ${!newZone.isActiveDirectory && (newZone as any).isReverse
                            ? 'border-yellow-500 bg-yellow-500/10'
                            : 'border-gray-700 hover:border-gray-600'
                            }`}
                    >
                        <RefreshCw size={24} className={!newZone.isActiveDirectory && (newZone as any).isReverse ? 'text-yellow-400' : 'text-gray-500'} />
                        <div className="mt-2 text-left">
                            <div className={`font-medium ${!newZone.isActiveDirectory && (newZone as any).isReverse ? 'text-white' : 'text-gray-400'}`}>
                                {t('zones.reverse_dns')}
                            </div>
                            <div className="text-xs text-gray-500 mt-1">
                                {t('zones.reverse_dns_desc')}
                            </div>
                        </div>
                    </button>
                </div>

                <div className="space-y-4">
                    <Input
                        label={
                            newZone.isActiveDirectory
                                ? t('zones.ad_domain_name')
                                : (newZone as any).isReverse
                                  ? t('zones.subnet')
                                  : t('zones.zone_name')
                        }
                        type="text"
                        value={newZone.name}
                        onChange={(e) => {
                            const val = e.target.value;
                            if ((newZone as any).isReverse && val.match(/^\d+\.\d+\.\d+(\.\d+)?$/)) {
                                const parts = val.split('.');
                                if (parts.length >= 3) {
                                    // Take first 3 parts and reverse them
                                    const rev = `${parts[2]}.${parts[1]}.${parts[0]}.in-addr.arpa`;
                                    setNewZone(prev => ({ ...prev, name: val, formattedReverse: rev }));
                                    return;
                                }
                            }
                            setNewZone(prev => ({ ...prev, name: val }));
                        }}
                        placeholder={newZone.isActiveDirectory ? 'e.g. corp.vmhaus.de' : (newZone as any).isReverse ? 'e.g. 192.168.1.0' : 'e.g. vmhaus.de'}
                        hint={
                            (newZone as any).isReverse && (newZone as any).formattedReverse ? (
                                <span className="text-yellow-400">
                                    {t('zones.will_create_zone')} <strong>{(newZone as any).formattedReverse}</strong>
                                </span>
                            ) : undefined
                        }
                    />

                    {newZone.isActiveDirectory ? (
                        <Input
                            label={t('zones.dc_ips')}
                            type="text"
                            value={newZone.dcServers}
                            onChange={(e) => setNewZone(prev => ({ ...prev, dcServers: e.target.value }))}
                            placeholder="e.g. 10.0.0.10, 10.0.0.11"
                            hint={t('zones.dc_ips_desc')}
                        />
                    ) : (
                        <Select
                            label={t('zones.zone_type')}
                            value={newZone.type}
                            onChange={(e) => setNewZone(prev => ({ ...prev, type: e.target.value }))}
                        >
                            <option value="Primary">Primary (Authoritative)</option>
                            <option value="Secondary">Secondary (Replica)</option>
                            <option value="ConditionalForwarder">Conditional Forwarder (Split DNS)</option>
                        </Select>
                    )}

                    {/* Conditional Forwarder Input */}
                    {!newZone.isActiveDirectory && newZone.type === 'ConditionalForwarder' && (
                        <div className="space-y-4">
                            <Select
                                label={t('zones.upstream_provider')}
                                onChange={(e) => {
                                    const providerKey = e.target.value;
                                    setSelectedProvider(providerKey);
                                    if (providerKey && PROVIDERS[providerKey]) {
                                        const newForwarder = PROVIDERS[providerKey].protocols[newZone.protocol] || '';
                                        setNewZone(prev => ({ ...prev, forwarder: newForwarder }));
                                    }
                                }}
                                className="mb-2"
                                value={selectedProvider}
                            >
                                <option value="">{t('zones.select_provider')}</option>
                                {Object.keys(PROVIDERS).map(key => (
                                    <option key={key} value={key}>{PROVIDERS[key].name}</option>
                                ))}
                            </Select>

                            <Input
                                label={t('zones.forwarder_ip')}
                                type="text"
                                value={newZone.forwarder}
                                onChange={(e) => setNewZone(prev => ({ ...prev, forwarder: e.target.value }))}
                                placeholder="e.g. 1.1.1.1"
                            />

                            <div>
                                <label className="block text-sm font-medium text-gray-400 mb-1">
                                    {t('zones.protocol')}
                                </label>
                                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                                    {['Udp', 'Tcp', 'Tls', 'Https', 'Quic'].map(p => (
                                        <button
                                            key={p}
                                            onClick={() => setNewZone(prev => ({ ...prev, protocol: p }))}
                                            className={`px-3 py-2 rounded-lg text-sm border transition-colors ${newZone.protocol === p
                                                ? 'bg-blue-500/20 border-blue-500 text-blue-400'
                                                : 'bg-gray-800 border-gray-700 text-gray-400 hover:border-gray-600'
                                                }`}
                                        >
                                            DNS-over-{p.toUpperCase()}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <p className="text-xs text-gray-500">
                                {t('zones.forwarder_desc')}
                            </p>
                        </div>
                    )}

                    {/* Cloudflare Push Option */}
                    {!newZone.isActiveDirectory && newZone.type !== 'ConditionalForwarder' && (
                        <div className="border-t border-gray-700 pt-4 mt-4">
                            <Checkbox
                                checked={newZone.pushToCloudflare}
                                onChange={(e) => setNewZone(prev => ({ ...prev, pushToCloudflare: e.target.checked }))}
                                className="h-5 w-5 text-orange-500 focus:ring-orange-500"
                                label={
                                    <span className="flex items-center gap-2">
                                        <Cloud size={18} className="text-orange-400" />
                                        <span className="text-white font-medium">Push to Cloudflare</span>
                                    </span>
                                }
                            />

                            {newZone.pushToCloudflare && (
                                <div className="mt-3 ml-8 animate-in fade-in slide-in-from-top-2 duration-200">
                                    <Input
                                        label="Public IP for A/AAAA Records"
                                        type="text"
                                        value={newZone.cloudflarePublicIp}
                                        onChange={(e) => setNewZone(prev => ({ ...prev, cloudflarePublicIp: e.target.value }))}
                                        className="focus:border-orange-500"
                                        placeholder="e.g. 203.0.113.10"
                                        hint="This IP will be used for A (IPv4) and AAAA (IPv6) records pointing to @ (root domain). Internally, Technitium will use different IPs (you can configure this in the zone details)."
                                    />
                                </div>
                            )}
                        </div>
                    )}
                </div>

                <div className="bg-gray-800 rounded-lg p-3 mt-4">
                    <p className="text-xs text-gray-400">
                        {newZone.isActiveDirectory ? (
                            <>
                                <strong className="text-purple-400">{t('zones.ad_mode_desc')}</strong> AdGuard will forward all
                                <code className="bg-gray-700 px-1 mx-1 rounded">*.{newZone.name || 'domain'}</code>
                                queries directly to your Domain Controllers.
                            </>
                        ) : (
                            <>
                                <strong className="text-blue-400">{t('zones.custom_mode_desc')}</strong> Zone will be created in Technitium.
                                {newZone.type === 'ConditionalForwarder'
                                    ? ' Local records will be resolved, unknown records forwarded to ' + (newZone.forwarder || 'upstream') + '.'
                                    : ' You can add A, CNAME, TXT records manually.'}
                                AdGuard forwards <code className="bg-gray-700 px-1 mx-1 rounded">*.{newZone.name || 'domain'}</code> to Technitium.
                            </>
                        )}
                    </p>
                </div>
            </Modal>
            </div>
        </PageLayout>
    );
}
