'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
    AlertTriangle,
    BadgeCheck,
    Cable,
    Globe2,
    Radar,
    RefreshCw,
    Settings,
    ShieldCheck,
    ShieldQuestion,
} from 'lucide-react';

import PageLayout, { PageHeader } from '../components/PageLayout';
import { Badge, Button, Card, EmptyState, Input, Select, Skeleton } from '../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import type {
    ExposureCertificateState,
    ExposureConfig,
    ExposureDeviceState,
    ExposurePart,
    ExposurePartStatus,
} from '@/lib/exposure-types';
import { portSeverity } from '@/lib/exposure-types';
import type { ExposureOverview } from '@/lib/exposure-runner';
import { errorMessage, getJson } from '../security/helpers';
import {
    exposureErrorText,
    neverChecked,
    partLabel,
    portLabel,
    severityLabelDe,
} from './helpers';

const TABS = [
    { id: 'overview', label: 'Übersicht', icon: Radar },
    { id: 'ports', label: 'Offene Dienste', icon: Cable },
    { id: 'certificates', label: 'Zertifikate', icon: BadgeCheck },
    { id: 'outside', label: 'Von außen', icon: Globe2 },
    { id: 'settings', label: 'Einstellungen', icon: Settings },
] as const;

type TabKey = (typeof TABS)[number]['id'];
const TAB_KEYS: readonly string[] = TABS.map(tab => tab.id);
const POLL_MS = 30_000;
const CRT_SH_WARNING =
    'Dafür fragt das Dashboard den öffentlichen Dienst crt.sh nach deiner Domain. Der Domainname verlässt dabei dein Netz.';

function parseTab(value: string | null): TabKey {
    return value && TAB_KEYS.includes(value) ? (value as TabKey) : 'overview';
}

function ago(ms: number | null): string {
    if (ms === null || !Number.isFinite(ms)) return 'Noch nie';
    const seconds = Math.max(0, Math.floor((Date.now() - ms) / 1000));
    if (seconds < 60) return `vor ${seconds} Sekunden`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `vor ${minutes} Minuten`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `vor ${hours} Stunden`;
    const days = Math.floor(hours / 24);
    return `vor ${days} Tagen`;
}

function dateTime(ms: number | null): string {
    if (ms === null || !Number.isFinite(ms)) return 'Noch nie';
    return new Date(ms).toLocaleString();
}

function daysUntil(ms: number): number {
    return Math.floor((ms - Date.now()) / (24 * 60 * 60 * 1000));
}

function severityVariant(severity: 'low' | 'medium' | 'high'): 'danger' | 'warning' | 'neutral' {
    if (severity === 'high') return 'danger';
    if (severity === 'medium') return 'warning';
    return 'neutral';
}

export default function ExposurePage() {
    return (
        <Suspense
            fallback={
                <PageLayout
                    header={<PageHeader icon={<Radar size={22} />} title="Netzprüfung" />}
                >
                    <div className="mx-auto max-w-5xl space-y-3">
                        <Skeleton className="h-10 w-72" />
                        <Skeleton className="h-40 rounded-xl border border-gray-900" />
                    </div>
                </PageLayout>
            }
        >
            <ExposurePageContent />
        </Suspense>
    );
}

function ExposurePageContent() {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const { t } = useTranslation();
    const activeTab = parseTab(searchParams.get('tab'));

    const [data, setData] = useState<ExposureOverview | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(
        async (silent: boolean) => {
            try {
                const next = (await getJson('/api/exposure')) as ExposureOverview;
                setData(next);
                if (!silent) setError(null);
            } catch (err) {
                if (!silent) setError(errorMessage(err, 'Die Netzprüfung konnte nicht geladen werden.'));
            }
        },
        []
    );

    useEffect(() => {
        let cancelled = false;
        void (async () => {
            await load(false);
            if (!cancelled) setLoading(false);
        })();
        return () => {
            cancelled = true;
        };
    }, [load]);

    useEffect(() => {
        const tick = () => {
            if (document.hidden) return;
            void load(true);
        };
        const timer = window.setInterval(tick, POLL_MS);
        document.addEventListener('visibilitychange', tick);
        return () => {
            window.clearInterval(timer);
            document.removeEventListener('visibilitychange', tick);
        };
    }, [load]);

    const refresh = async () => {
        setRefreshing(true);
        try {
            await load(false);
        } finally {
            setRefreshing(false);
        }
    };

    const selectTab = (tab: TabKey) => {
        const params = new URLSearchParams(searchParams.toString());
        params.set('tab', tab);
        router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    };

    return (
        <PageLayout
            header={
                <PageHeader
                    icon={<Radar size={22} />}
                    title="Netzprüfung"
                    subtitle="Beobachtet nur: offene Dienste, Zertifikate und was von außen sichtbar ist."
                    wrapTitle
                    wrapSubtitle
                    actions={
                        <Button
                            variant="secondary"
                            icon={
                                <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
                            }
                            loading={refreshing}
                            onClick={() => void refresh()}
                        >
                            {t('common.refresh')}
                        </Button>
                    }
                />
            }
        >
            <div className="mx-auto max-w-5xl space-y-5">
                <div className="no-scrollbar -mx-1 overflow-x-auto px-1 pb-1">
                    <div
                        role="tablist"
                        aria-label="Netzprüfung"
                        className="inline-flex min-w-max rounded-lg border border-gray-800 bg-gray-950 p-1"
                    >
                        {TABS.map(tab => {
                            const active = tab.id === activeTab;
                            const Icon = tab.icon;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={active}
                                    onClick={() => selectTab(tab.id)}
                                    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                                        active
                                            ? 'bg-gray-800 text-white'
                                            : 'text-gray-400 hover:text-white'
                                    }`}
                                >
                                    <Icon size={14} />
                                    {tab.label}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {error && (
                    <div className="flex items-start gap-2 rounded-lg border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-200">
                        <AlertTriangle size={16} className="mt-0.5 flex-shrink-0" />
                        <span className="min-w-0 break-words">{error}</span>
                    </div>
                )}

                {data && !data.monitorEnabled && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-800/60 bg-amber-950/30 px-4 py-3 text-sm text-amber-100">
                        <span className="min-w-0 break-words">
                            Die Überwachung ist aus. Schalte sie ein, damit die Netzprüfung läuft.
                        </span>
                        <Link
                            href="/security"
                            className="inline-flex items-center rounded-lg border border-amber-700/60 px-3 py-1.5 text-xs font-medium text-amber-100 hover:border-amber-500 hover:text-white"
                        >
                            Zur Überwachung
                        </Link>
                    </div>
                )}

                {loading && !data ? (
                    <div className="space-y-3">
                        <Skeleton className="h-24 rounded-xl border border-gray-900" />
                        <Skeleton className="h-40 rounded-xl border border-gray-900" />
                    </div>
                ) : !data ? (
                    <Card>
                        <EmptyState
                            icon={<ShieldQuestion size={32} />}
                            title="Keine Daten"
                            description="Die Netzprüfung konnte nicht geladen werden."
                        />
                    </Card>
                ) : (
                    <>
                        {activeTab === 'overview' && (
                            <OverviewTab data={data} onOpenSettings={() => selectTab('settings')} />
                        )}
                        {activeTab === 'ports' && (
                            <PortsTab data={data} onOpenSettings={() => selectTab('settings')} />
                        )}
                        {activeTab === 'certificates' && (
                            <CertificatesTab data={data} onOpenSettings={() => selectTab('settings')} />
                        )}
                        {activeTab === 'outside' && (
                            <OutsideTab data={data} onOpenSettings={() => selectTab('settings')} />
                        )}
                        {activeTab === 'settings' && (
                            <SettingsTab
                                data={data}
                                onSaved={() => load(false)}
                            />
                        )}
                    </>
                )}
            </div>
        </PageLayout>
    );
}

// ==================== overview ====================

function statusLine(status: ExposurePartStatus): string {
    if (neverChecked(status)) return 'Noch nie geprüft';
    return `Zuletzt geprüft: ${ago(status.lastRunAt)} · Letzter Erfolg: ${ago(status.lastSuccessAt)}`;
}

function PartCard({
    part,
    status,
    enabled,
}: {
    part: ExposurePart;
    status: ExposurePartStatus;
    enabled: boolean;
}) {
    const grey = !enabled || neverChecked(status);
    return (
        <div
            className={`min-w-0 rounded-xl border px-4 py-3 ${
                grey ? 'border-gray-800 bg-gray-950/60' : 'border-gray-800 bg-gray-950'
            }`}
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`text-sm font-medium ${grey ? 'text-gray-400' : 'text-white'}`}>
                    {partLabel(part)}
                </span>
                <Badge variant={enabled ? 'info' : 'neutral'}>
                    {enabled ? 'eingeschaltet' : 'ausgeschaltet'}
                </Badge>
            </div>
            <p className={`mt-1 text-xs ${grey ? 'text-gray-500' : 'text-gray-400'}`}>
                {enabled ? statusLine(status) : 'Noch nicht eingeschaltet.'}
            </p>
            {enabled && status.lastError && (
                <p className="mt-2 break-words text-xs text-amber-200">
                    {exposureErrorText(status.lastError)}
                </p>
            )}
        </div>
    );
}

function OverviewTab({
    data,
    onOpenSettings,
}: {
    data: ExposureOverview;
    onOpenSettings: () => void;
}) {
    const { config, state } = data;
    const devices = Object.values(state.devices);
    const openPorts = devices.reduce((sum, device) => sum + device.ports.length, 0);
    const risky = devices.reduce(
        (sum, device) =>
            sum + device.ports.filter(entry => portSeverity(entry.port) !== 'low').length,
        0
    );
    const dangling = state.dangling.entries.filter(entry => entry.confirmed).length;
    const neverSuccess = Object.values(state.parts).every(part => part.lastSuccessAt === null);

    return (
        <div className="space-y-5">
            <div className="rounded-xl border border-gray-800 bg-gray-950 p-4">
                <div className="flex items-start gap-2">
                    <ShieldCheck size={18} className="mt-0.5 flex-shrink-0 text-blue-400" />
                    <div className="min-w-0">
                        <h2 className="text-base font-semibold text-white">Nur beobachten</h2>
                        <p className="mt-1 break-words text-sm text-gray-300">
                            Diese Seite blockiert nichts und ändert keine Geräte, AdGuard, OPNsense
                            oder DNS-Einträge. Sie zeigt nur, was sie sieht.
                        </p>
                    </div>
                </div>
            </div>

            {neverSuccess && (
                <div className="rounded-lg border border-gray-700 bg-gray-900/60 px-4 py-3 text-sm text-gray-300">
                    Noch kein Prüfteil war erfolgreich. „Noch nie geprüft“ ist kein „alles gut“.
                </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                <PartCard
                    part="portScan"
                    status={state.parts.portScan}
                    enabled={config.portScan.enabled}
                />
                <PartCard
                    part="certificates"
                    status={state.parts.certificates}
                    enabled={config.certificates.enabled}
                />
                <PartCard
                    part="portForwards"
                    status={state.parts.portForwards}
                    enabled={config.portForwards.enabled}
                />
                <PartCard
                    part="danglingDns"
                    status={state.parts.danglingDns}
                    enabled={config.danglingDns.enabled}
                />
                <PartCard
                    part="transparency"
                    status={state.parts.transparency}
                    enabled={config.transparency.enabled}
                />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Summary value={devices.length} label="Geräte gescannt" />
                <Summary value={openPorts} label="Offene Ports gespeichert" />
                <Summary value={risky} label="Davon heikel" />
                <Summary value={dangling} label="Verwaiste DNS-Einträge" />
            </div>

            {!config.portScan.enabled &&
                !config.certificates.enabled &&
                !config.portForwards.enabled &&
                !config.danglingDns.enabled &&
                !config.transparency.enabled && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-800 bg-gray-900/50 px-4 py-3">
                        <p className="min-w-0 break-words text-sm text-gray-300">
                            Alle Prüfteile sind ausgeschaltet. Schalte in den Einstellungen ein, was
                            beobachtet werden soll.
                        </p>
                        <Button variant="secondary" size="sm" onClick={onOpenSettings}>
                            Zu den Einstellungen
                        </Button>
                    </div>
                )}
        </div>
    );
}

function Summary({ value, label }: { value: number; label: string }) {
    return (
        <div className="rounded-xl border border-gray-900 bg-gray-950 px-4 py-3">
            <p className="text-2xl font-semibold text-white">{value}</p>
            <p className="mt-0.5 break-words text-xs text-gray-500">{label}</p>
        </div>
    );
}

// ==================== ports ====================

function PortRow({ port, firstSeen, lastSeen }: { port: number; firstSeen: number; lastSeen: number }) {
    const { t } = useTranslation();
    const severity = portSeverity(port);
    return (
        <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-gray-900 py-2 first:border-t-0">
            <span className="min-w-0 break-words text-sm text-gray-200">
                <span className="font-mono text-gray-400">Port {port}</span>
                {' · '}
                {portLabel(port, t)}
            </span>
            <span className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
                <Badge variant={severityVariant(severity)}>{severityLabelDe(severity)}</Badge>
                <span title={`Erstmals: ${dateTime(firstSeen)} · Zuletzt: ${dateTime(lastSeen)}`}>
                    erstmals {ago(firstSeen)}
                </span>
            </span>
        </li>
    );
}

function DeviceCard({ device }: { device: ExposureDeviceState }) {
    const risky = device.ports.filter(entry => portSeverity(entry.port) !== 'low');
    return (
        <div className="min-w-0 rounded-xl border border-gray-900 bg-gray-950 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                    <p className="break-words text-sm font-medium text-white">
                        {device.deviceName || device.deviceKey}
                    </p>
                    <p className="break-all font-mono text-xs text-gray-500">{device.address}</p>
                </div>
                <span className="text-right text-xs text-gray-500">
                    {device.baselineAt === null ? (
                        <span className="text-gray-500">Noch nie geprüft</span>
                    ) : (
                        <>Letzte Prüfung: {ago(device.lastScanAt)}</>
                    )}
                </span>
            </div>

            {device.lastResult === 'unreachable' && (
                <p className="mt-2 break-words text-xs text-amber-200">
                    Beim letzten Versuch war das Gerät nicht erreichbar. Die gespeicherten Ports
                    bleiben unverändert.
                </p>
            )}

            {device.baselineAt === null ? (
                <p className="mt-3 rounded-lg border border-gray-800 bg-gray-900/50 px-3 py-2 text-xs text-gray-400">
                    Für dieses Gerät gibt es noch keine Vergleichsbasis. Beim ersten erfolgreichen
                    Durchlauf wird sie angelegt, ohne Meldung.
                </p>
            ) : (
                <>
                    {risky.length > 0 && (
                        <div className="mt-3 rounded-lg border border-amber-900/50 bg-amber-950/20 px-3 py-2">
                            <p className="text-xs font-medium text-amber-100">
                                Diese Dienste sollten nur laufen, wenn du sie brauchst
                            </p>
                            <ul className="mt-1">
                                {risky.map(entry => (
                                    <PortRow
                                        key={`risky-${entry.port}`}
                                        port={entry.port}
                                        firstSeen={entry.firstSeen}
                                        lastSeen={entry.lastSeen}
                                    />
                                ))}
                            </ul>
                        </div>
                    )}
                    {device.ports.length === 0 ? (
                        <p className="mt-3 text-xs text-gray-400">
                            Keiner der geprüften Ports war offen.
                        </p>
                    ) : (
                        <ul className="mt-3">
                            {device.ports.map(entry => (
                                <PortRow
                                    key={entry.port}
                                    port={entry.port}
                                    firstSeen={entry.firstSeen}
                                    lastSeen={entry.lastSeen}
                                />
                            ))}
                        </ul>
                    )}
                </>
            )}
        </div>
    );
}

function PortsTab({
    data,
    onOpenSettings,
}: {
    data: ExposureOverview;
    onOpenSettings: () => void;
}) {
    const devices = useMemo(
        () =>
            Object.values(data.state.devices).sort((a, b) =>
                a.deviceName.localeCompare(b.deviceName) || a.deviceKey.localeCompare(b.deviceKey)
            ),
        [data.state.devices]
    );

    if (!data.config.portScan.enabled) {
        return (
            <Card>
                <EmptyState
                    icon={<Cable size={32} />}
                    title="Portprüfung ist ausgeschaltet"
                    description="Sie prüft nur deine eigenen Geräte. Manche Geräte oder Virenscanner melden das als Portscan."
                    action={
                        <Button variant="secondary" onClick={onOpenSettings}>
                            Zu den Einstellungen
                        </Button>
                    }
                />
            </Card>
        );
    }

    if (devices.length === 0) {
        return (
            <Card>
                <EmptyState
                    icon={<Cable size={32} />}
                    title="Noch nie geprüft"
                    description="Es wurde noch kein Gerät geprüft. Das ist kein „alles gut“. Beim ersten Durchlauf wird nur eine Vergleichsbasis angelegt."
                />
            </Card>
        );
    }

    return (
        <div className="space-y-4">
            <p className="rounded-lg border border-gray-800 bg-gray-900/50 px-4 py-3 text-xs text-gray-400">
                Geprüft werden nur Geräte aus deiner Geräteliste, die eine eigene private Adresse
                haben. Geöffnet wird nur eine Verbindung; es wird nichts gesendet.
            </p>
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                {devices.map(device => (
                    <DeviceCard key={device.deviceKey} device={device} />
                ))}
            </div>
        </div>
    );
}

// ==================== certificates ====================

function certificateSeverity(cert: ExposureCertificateState, warnDays: number) {
    if (cert.selfSigned) return null;
    const days = daysUntil(cert.validTo);
    if (days < 0) return 'high' as const;
    if (days <= 7) return 'medium' as const;
    if (days <= warnDays) return 'low' as const;
    return null;
}

function CertificateCard({
    cert,
    warnDays,
}: {
    cert: ExposureCertificateState;
    warnDays: number;
}) {
    if (!cert.fingerprint) {
        return (
            <div className="min-w-0 rounded-xl border border-gray-800 bg-gray-950/60 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="break-all font-mono text-sm text-gray-400">{cert.id}</p>
                    <Badge variant="neutral">nicht geprüft</Badge>
                </div>
                <p className="mt-2 break-words text-xs text-gray-400">
                    Noch nie gelesen. Das ist kein „alles gut“.
                </p>
                {cert.lastError && (
                    <p className="mt-1 break-words text-xs text-gray-400">
                        {exposureErrorText(cert.lastError)}
                    </p>
                )}
            </div>
        );
    }

    const severity = certificateSeverity(cert, warnDays);
    const days = daysUntil(cert.validTo);
    return (
        <div className="min-w-0 rounded-xl border border-gray-900 bg-gray-950 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                    <p className="break-all font-mono text-sm text-white">{cert.id}</p>
                    <p className="mt-0.5 break-words text-xs text-gray-400">
                        {cert.subject || 'Ohne Namen'}
                    </p>
                </div>
                {severity ? (
                    <Badge variant={severityVariant(severity)}>
                        {days < 0 ? 'abgelaufen' : `läuft in ${days} Tagen ab`}
                    </Badge>
                ) : (
                    <Badge variant="neutral">beobachtet</Badge>
                )}
            </div>
            <dl className="mt-3 grid grid-cols-1 gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
                <Row label="Gültig bis" value={dateTime(cert.validTo)} />
                <Row label="Aussteller" value={cert.issuer || 'unbekannt'} />
                <Row label="Selbst ausgestellt" value={cert.selfSigned ? 'ja (nicht bewertet)' : 'nein'} />
                <Row
                    label="Name passt"
                    value={cert.nameMatches ? 'ja' : 'nein – bitte prüfen'}
                />
            </dl>
            {!cert.nameMatches && (
                <p className="mt-2 break-words text-xs text-amber-200">
                    Der Name im Zertifikat passt nicht zur Adresse. Das kann eine Fehlkonfiguration
                    oder ein falscher Server sein.
                </p>
            )}
            {cert.selfSigned && (
                <p className="mt-2 break-words text-xs text-gray-400">
                    Selbst ausgestellte Zertifikate werden nur angezeigt, nicht als Problem gemeldet.
                </p>
            )}
            {cert.lastError && (
                <p className="mt-2 break-words text-xs text-amber-200">
                    {exposureErrorText(cert.lastError)}
                </p>
            )}
        </div>
    );
}

function Row({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex min-w-0 justify-between gap-3">
            <dt className="flex-shrink-0 text-gray-500">{label}</dt>
            <dd className="min-w-0 break-words text-right text-gray-300">{value}</dd>
        </div>
    );
}

function CertificatesTab({
    data,
    onOpenSettings,
}: {
    data: ExposureOverview;
    onOpenSettings: () => void;
}) {
    if (!data.config.certificates.enabled) {
        return (
            <Card>
                <EmptyState
                    icon={<BadgeCheck size={32} />}
                    title="Zertifikatsprüfung ist ausgeschaltet"
                    description="Das Dashboard kann Zertifikate beobachten und vor dem Ablauf warnen."
                    action={
                        <Button variant="secondary" onClick={onOpenSettings}>
                            Zu den Einstellungen
                        </Button>
                    }
                />
            </Card>
        );
    }

    if (data.state.certificates.length === 0) {
        return (
            <Card>
                <EmptyState
                    icon={<BadgeCheck size={32} />}
                    title="Noch nie geprüft"
                    description="Es wurde noch kein Zertifikat gelesen. Das ist kein „alles gut“. Prüfe die Ziele in den Einstellungen."
                />
            </Card>
        );
    }

    return (
        <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                {data.state.certificates.map(cert => (
                    <CertificateCard
                        key={cert.id}
                        cert={cert}
                        warnDays={data.config.certificates.warnDays}
                    />
                ))}
            </div>
        </div>
    );
}

// ==================== outside view ====================

function OutsideTab({
    data,
    onOpenSettings,
}: {
    data: ExposureOverview;
    onOpenSettings: () => void;
}) {
    const { config, state } = data;
    const forwards = state.portForwards.entries;
    const dangling = state.dangling.entries.filter(entry => entry.confirmed);
    const transparencyDomains = Object.entries(state.transparency.domains);

    return (
        <div className="space-y-5">
            <section className="min-w-0 rounded-xl border border-gray-900 bg-gray-950 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-white">Portweiterleitungen (OPNsense)</h2>
                    <Badge variant={config.portForwards.enabled ? 'info' : 'neutral'}>
                        {config.portForwards.enabled ? 'eingeschaltet' : 'ausgeschaltet'}
                    </Badge>
                </div>
                <p className="mt-1 break-words text-xs text-gray-500">
                    UPnP-Weiterleitungen von Geräten sind hier nicht enthalten. Diese Seite liest
                    nur die Regeln, die in OPNsense eingetragen sind.
                </p>
                {!config.portForwards.enabled ? (
                    <NeedSettings text="Die Portweiterleitungen werden nicht gelesen." onOpenSettings={onOpenSettings} />
                ) : forwards.length === 0 ? (
                    <p className="mt-3 text-xs text-gray-400">
                        {state.parts.portForwards.lastSuccessAt === null
                            ? 'Noch nie geprüft. Das ist kein „alles gut“.'
                            : 'Keine aktive Weiterleitung gefunden.'}
                    </p>
                ) : (
                    <ul className="mt-3 space-y-2">
                        {forwards.map(entry => (
                            <li
                                key={entry.id}
                                className="flex flex-wrap items-start justify-between gap-2 border-t border-gray-900 pt-2 first:border-t-0 first:pt-0"
                            >
                                <span className="min-w-0 break-words text-sm text-gray-200">
                                    <span className="font-mono text-gray-400">
                                        {entry.protocol || '?'} {entry.localPort || '?'}
                                    </span>
                                    {' → '}
                                    <span className="break-all font-mono">
                                        {entry.target || '?'}:{entry.destinationPort || '?'}
                                    </span>
                                    {entry.description && (
                                        <span className="block text-xs text-gray-500">
                                            {entry.description}
                                        </span>
                                    )}
                                </span>
                                <span className="break-all text-xs text-gray-500">
                                    Quelle: {entry.source || 'beliebig'}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
                {state.parts.portForwards.lastError && (
                    <p className="mt-2 break-words text-xs text-amber-200">
                        {exposureErrorText(state.parts.portForwards.lastError)}
                    </p>
                )}
            </section>

            <section className="min-w-0 rounded-xl border border-gray-900 bg-gray-950 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-white">Verwaiste DNS-Einträge</h2>
                    <Badge variant={config.danglingDns.enabled ? 'info' : 'neutral'}>
                        {config.danglingDns.enabled ? 'eingeschaltet' : 'ausgeschaltet'}
                    </Badge>
                </div>
                <p className="mt-1 break-words text-xs text-gray-500">
                    Ein CNAME zeigt auf ein Ziel, das es nicht mehr gibt. Erst zwei Antworten
                    „gibt es nicht“ in Folge zählen als Fund.
                </p>
                {!config.danglingDns.enabled ? (
                    <NeedSettings text="Die DNS-Einträge werden nicht geprüft." onOpenSettings={onOpenSettings} />
                ) : dangling.length === 0 ? (
                    <p className="mt-3 text-xs text-gray-400">
                        {state.parts.danglingDns.lastSuccessAt === null
                            ? 'Noch nie geprüft. Das ist kein „alles gut“.'
                            : 'Kein verwaister Eintrag gefunden.'}
                    </p>
                ) : (
                    <ul className="mt-3 space-y-2">
                        {dangling.map(entry => (
                            <li key={`${entry.name}-${entry.target}`} className="min-w-0 text-sm">
                                <span className="break-all font-mono text-gray-200">{entry.name}</span>
                                <span className="text-gray-500"> → </span>
                                <span className="break-all font-mono text-gray-400">
                                    {entry.target}
                                </span>
                                <span className="block text-xs text-gray-500">
                                    {entry.zone} · {entry.nxdomainCount}× „gibt es nicht“
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
                {state.parts.danglingDns.lastError && (
                    <p className="mt-2 break-words text-xs text-amber-200">
                        {exposureErrorText(state.parts.danglingDns.lastError)}
                    </p>
                )}
            </section>

            <section className="min-w-0 rounded-xl border border-gray-900 bg-gray-950 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-white">Zertifikats-Transparenz</h2>
                    <Badge variant={config.transparency.enabled ? 'info' : 'neutral'}>
                        {config.transparency.enabled ? 'eingeschaltet' : 'ausgeschaltet'}
                    </Badge>
                </div>
                <p className="mt-1 break-words text-xs text-gray-500">{CRT_SH_WARNING}</p>
                {!config.transparency.enabled ? (
                    <NeedSettings text="crt.sh wird nicht gefragt." onOpenSettings={onOpenSettings} />
                ) : transparencyDomains.length === 0 ? (
                    <p className="mt-3 text-xs text-gray-400">
                        {state.parts.transparency.lastSuccessAt === null
                            ? 'Noch nie geprüft. Das ist kein „alles gut“.'
                            : 'Keine öffentlichen Zertifikate gefunden.'}
                    </p>
                ) : (
                    <div className="mt-3 space-y-3">
                        {transparencyDomains.map(([domain, entry]) => (
                            <div key={domain} className="min-w-0">
                                <p className="break-all font-mono text-sm text-gray-200">{domain}</p>
                                {entry.lastError ? (
                                    <p className="mt-1 break-words text-xs text-amber-200">
                                        {exposureErrorText(entry.lastError)}
                                    </p>
                                ) : entry.certificates.length === 0 ? (
                                    <p className="mt-1 text-xs text-gray-400">
                                        Noch keine Zertifikate gespeichert.
                                    </p>
                                ) : (
                                    <ul className="mt-1 space-y-1">
                                        {entry.certificates.slice(0, 20).map(cert => (
                                            <li
                                                key={cert.id}
                                                className="break-words text-xs text-gray-400"
                                            >
                                                {cert.issuerOrganization} · {cert.commonName || 'ohne Namen'}{' '}
                                                <span className="text-gray-600">
                                                    (gesehen {ago(cert.firstSeen)})
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        ))}
                    </div>
                )}
                {state.parts.transparency.lastError && (
                    <p className="mt-2 break-words text-xs text-amber-200">
                        {exposureErrorText(state.parts.transparency.lastError)}
                    </p>
                )}
            </section>
        </div>
    );
}

function NeedSettings({ text, onOpenSettings }: { text: string; onOpenSettings: () => void }) {
    return (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-800 bg-gray-900/50 px-3 py-2">
            <p className="min-w-0 break-words text-xs text-gray-400">{text}</p>
            <Button variant="secondary" size="sm" onClick={onOpenSettings}>
                Einstellungen
            </Button>
        </div>
    );
}

// ==================== settings ====================

type RunState = 'idle' | 'starting' | 'started' | 'running' | 'failed';

function SettingsTab({ data, onSaved }: { data: ExposureOverview; onSaved: () => void }) {
    const [form, setForm] = useState<ExposureConfig>(() => JSON.parse(JSON.stringify(data.config)) as ExposureConfig);
    const [targetsText, setTargetsText] = useState(
        data.config.certificates.targets.map(target => `${target.host}:${target.port}`).join('\n')
    );
    const [domainsText, setDomainsText] = useState(data.config.transparency.domains.join('\n'));
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [runState, setRunState] = useState<Record<string, RunState>>({});
    const [runError, setRunError] = useState<Record<string, string | null>>({});
    const configKey = JSON.stringify(data.config);

    useEffect(() => {
        setForm(JSON.parse(configKey) as ExposureConfig);
        setTargetsText(
            data.config.certificates.targets.map(target => `${target.host}:${target.port}`).join('\n')
        );
        setDomainsText(data.config.transparency.domains.join('\n'));
        // Only a changed saved config resets the form, not every poll.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [configKey]);

    const parseTargets = (text: string) => {
        const result: Array<{ host: string; port: number }> = [];
        for (const line of text.split('\n')) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            const match = /^\[?([^\]]+?)\]?:(\d{1,5})$/.exec(trimmed);
            if (!match) return null;
            result.push({ host: match[1].trim(), port: Number(match[2]) });
        }
        return result;
    };

    const save = async () => {
        setSaving(true);
        setMessage(null);
        setSaveError(null);
        try {
            const targets = parseTargets(targetsText);
            if (targets === null) {
                setSaveError(
                    'Mindestens ein Zertifikatsziel ist ungültig. Nutze host:port, zum Beispiel nas.example.com:443.'
                );
                return;
            }
            const domains = domainsText
                .split('\n')
                .map(line => line.trim().toLowerCase())
                .filter(Boolean);

            const next: ExposureConfig = {
                ...form,
                certificates: { ...form.certificates, targets },
                transparency: { ...form.transparency, domains },
            };

            const res = await fetch('/api/exposure/config', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(next),
            });
            const body = (await res.json().catch(() => null)) as
                | { error?: string; config?: ExposureConfig }
                | null;
            if (!res.ok) {
                setSaveError(exposureErrorText(body?.error ?? 'error'));
                return;
            }
            if (body?.config) setForm(body.config);
            setMessage('Einstellungen gespeichert.');
            onSaved();
        } catch {
            setSaveError('Die Einstellungen konnten nicht gespeichert werden.');
        } finally {
            setSaving(false);
        }
    };

    const run = async (part: ExposurePart) => {
        setRunState(prev => ({ ...prev, [part]: 'starting' }));
        setRunError(prev => ({ ...prev, [part]: null }));
        try {
            const res = await fetch('/api/exposure/run', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ part }),
            });
            const body = (await res.json().catch(() => null)) as { error?: string } | null;
            if (res.status === 409) {
                setRunState(prev => ({ ...prev, [part]: 'running' }));
                setRunError(prev => ({ ...prev, [part]: exposureErrorText('running') }));
                return;
            }
            if (!res.ok) {
                setRunState(prev => ({ ...prev, [part]: 'failed' }));
                setRunError(prev => ({ ...prev, [part]: exposureErrorText(body?.error ?? 'error') }));
                return;
            }
            setRunState(prev => ({ ...prev, [part]: 'started' }));
        } catch {
            setRunState(prev => ({ ...prev, [part]: 'failed' }));
            setRunError(prev => ({ ...prev, [part]: 'Die Prüfung konnte nicht gestartet werden.' }));
        }
    };

    const toggleExcluded = (key: string) => {
        setForm(prev => {
            const excluded = prev.portScan.excludedKeys.includes(key)
                ? prev.portScan.excludedKeys.filter(entry => entry !== key)
                : [...prev.portScan.excludedKeys, key];
            return { ...prev, portScan: { ...prev.portScan, excludedKeys: excluded } };
        });
    };

    return (
        <div className="space-y-4">
            <div className="rounded-xl border border-gray-800 bg-gray-950 p-4">
                <div className="flex items-start gap-2">
                    <ShieldCheck size={18} className="mt-0.5 flex-shrink-0 text-blue-400" />
                    <p className="min-w-0 break-words text-sm text-gray-300">
                        Alle Teile sind standardmäßig aus. Nichts hier blockiert oder verändert
                        Geräte, AdGuard, OPNsense oder DNS-Einträge.
                    </p>
                </div>
            </div>

            <Section title="Offene Dienste (Portprüfung)">
                <SwitchRow
                    checked={form.portScan.enabled}
                    onChange={checked =>
                        setForm(prev => ({ ...prev, portScan: { ...prev.portScan, enabled: checked } }))
                    }
                    label="Portprüfung einschalten"
                />
                <p className="break-words text-xs text-gray-500">
                    Prüft nur deine eigenen Geräte. Manche Geräte oder Virenscanner melden das als
                    Portscan. Es wird nur eine Verbindung geöffnet und sofort geschlossen; es wird
                    nichts gesendet.
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Select
                        label="Abstand zwischen den Prüfungen"
                        value={String(form.portScan.intervalHours)}
                        onChange={event =>
                            setForm(prev => ({
                                ...prev,
                                portScan: {
                                    ...prev.portScan,
                                    intervalHours: Number(event.target.value) as 6 | 24 | 168,
                                },
                            }))
                        }
                    >
                        <option value="6">Alle 6 Stunden</option>
                        <option value="24">Täglich</option>
                        <option value="168">Wöchentlich</option>
                    </Select>
                </div>
                <div>
                    <p className="mb-1 text-xs font-medium text-gray-400">
                        Geräte ausnehmen ({form.portScan.excludedKeys.length})
                    </p>
                    {data.devices.length === 0 ? (
                        <p className="text-xs text-gray-500">Noch keine Geräte in der Geräteliste.</p>
                    ) : (
                        <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-gray-800 p-2">
                            {data.devices.map(device => (
                                <label
                                    key={device.key}
                                    className="flex min-w-0 items-center gap-2 text-xs text-gray-300"
                                >
                                    <input
                                        type="checkbox"
                                        className="accent-blue-600"
                                        checked={form.portScan.excludedKeys.includes(device.key)}
                                        onChange={() => toggleExcluded(device.key)}
                                    />
                                    <span className="min-w-0 break-words">
                                        {device.name}
                                        {device.address ? ` (${device.address})` : ''}
                                    </span>
                                </label>
                            ))}
                        </div>
                    )}
                </div>
                <RunButton
                    part="portScan"
                    enabled={form.portScan.enabled}
                    state={runState.portScan ?? 'idle'}
                    error={runError.portScan ?? null}
                    onRun={() => void run('portScan')}
                />
            </Section>

            <Section title="Zertifikate">
                <SwitchRow
                    checked={form.certificates.enabled}
                    onChange={checked =>
                        setForm(prev => ({
                            ...prev,
                            certificates: { ...prev.certificates, enabled: checked },
                        }))
                    }
                    label="Zertifikate beobachten"
                />
                <p className="break-words text-xs text-gray-500">
                    Ziele als host:port, eines pro Zeile (höchstens 50). Wenn die Portprüfung an
                    ist, werden auch offene TLS-Ports deiner Geräte geprüft.
                </p>
                <label className="block">
                    <span className="mb-1 block text-xs font-medium text-gray-400">Ziele</span>
                    <textarea
                        value={targetsText}
                        onChange={event => setTargetsText(event.target.value)}
                        rows={4}
                        spellCheck={false}
                        placeholder={'nas.example.com:443\n192.168.1.10:8443'}
                        className="w-full rounded-lg border border-gray-800 bg-gray-950 px-3 py-2 font-mono text-xs text-gray-200 focus:border-blue-600 focus:outline-none"
                    />
                </label>
                <Input
                    label="Vorwarnzeit in Tagen (1–90)"
                    type="number"
                    min={1}
                    max={90}
                    value={String(form.certificates.warnDays)}
                    onChange={event =>
                        setForm(prev => ({
                            ...prev,
                            certificates: {
                                ...prev.certificates,
                                warnDays: Number(event.target.value),
                            },
                        }))
                    }
                />
                <RunButton
                    part="certificates"
                    enabled={form.certificates.enabled}
                    state={runState.certificates ?? 'idle'}
                    error={runError.certificates ?? null}
                    onRun={() => void run('certificates')}
                />
            </Section>

            <Section title="Portweiterleitungen (OPNsense)">
                <SwitchRow
                    checked={form.portForwards.enabled}
                    onChange={checked =>
                        setForm(prev => ({ ...prev, portForwards: { enabled: checked } }))
                    }
                    label="Portweiterleitungen lesen"
                />
                <p className="break-words text-xs text-gray-500">
                    Liest nur die Regeln aus OPNsense. UPnP-Weiterleitungen von Geräten sind nicht
                    enthalten. Die nötigen Rechte stehen in docs/netzpruefung.md.
                </p>
                <RunButton
                    part="portForwards"
                    enabled={form.portForwards.enabled}
                    state={runState.portForwards ?? 'idle'}
                    error={runError.portForwards ?? null}
                    onRun={() => void run('portForwards')}
                />
            </Section>

            <Section title="Verwaiste DNS-Einträge (Cloudflare)">
                <SwitchRow
                    checked={form.danglingDns.enabled}
                    onChange={checked => setForm(prev => ({ ...prev, danglingDns: { enabled: checked } }))}
                    label="DNS-Einträge prüfen"
                />
                <p className="break-words text-xs text-gray-500">
                    Prüft CNAME-Ziele in deinen Cloudflare-Zonen. Es wird nur gelesen, kein Eintrag
                    geändert.
                </p>
                <RunButton
                    part="danglingDns"
                    enabled={form.danglingDns.enabled}
                    state={runState.danglingDns ?? 'idle'}
                    error={runError.danglingDns ?? null}
                    onRun={() => void run('danglingDns')}
                />
            </Section>

            <Section title="Zertifikats-Transparenz (crt.sh)">
                <SwitchRow
                    checked={form.transparency.enabled}
                    onChange={checked =>
                        setForm(prev => ({ ...prev, transparency: { ...prev.transparency, enabled: checked } }))
                    }
                    label="crt.sh fragen"
                />
                <p className="break-words rounded-lg border border-amber-900/50 bg-amber-950/20 px-3 py-2 text-xs text-amber-100">
                    {CRT_SH_WARNING}
                </p>
                <p className="break-words text-xs text-gray-500">
                    Nur registrierbare öffentliche Domains, eine pro Zeile (höchstens 10).
                </p>
                <label className="block">
                    <span className="mb-1 block text-xs font-medium text-gray-400">Domains</span>
                    <textarea
                        value={domainsText}
                        onChange={event => setDomainsText(event.target.value)}
                        rows={3}
                        spellCheck={false}
                        placeholder={'example.com'}
                        className="w-full rounded-lg border border-gray-800 bg-gray-950 px-3 py-2 font-mono text-xs text-gray-200 focus:border-blue-600 focus:outline-none"
                    />
                </label>
                <RunButton
                    part="transparency"
                    enabled={form.transparency.enabled}
                    state={runState.transparency ?? 'idle'}
                    error={runError.transparency ?? null}
                    onRun={() => void run('transparency')}
                />
            </Section>

            {saveError && (
                <p className="break-words rounded-lg border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-200">
                    {saveError}
                </p>
            )}
            {message && (
                <p className="break-words rounded-lg border border-emerald-900/60 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-200">
                    {message}
                </p>
            )}

            <div className="flex justify-end">
                <Button loading={saving} onClick={() => void save()}>
                    Einstellungen speichern
                </Button>
            </div>
        </div>
    );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <section className="min-w-0 space-y-3 rounded-xl border border-gray-800 bg-gray-950 p-4">
            <h2 className="text-sm font-semibold text-white">{title}</h2>
            {children}
        </section>
    );
}

function SwitchRow({
    checked,
    onChange,
    label,
}: {
    checked: boolean;
    onChange: (value: boolean) => void;
    label: string;
}) {
    return (
        <label className="flex items-center gap-2 text-sm text-gray-200">
            <input
                type="checkbox"
                className="h-4 w-4 accent-blue-600"
                checked={checked}
                onChange={event => onChange(event.target.checked)}
            />
            <span className="min-w-0 break-words">{label}</span>
        </label>
    );
}

function RunButton({
    part,
    enabled,
    state,
    error,
    onRun,
}: {
    part: ExposurePart;
    enabled: boolean;
    state: RunState;
    error: string | null;
    onRun: () => void;
}) {
    const busy = state === 'starting';
    return (
        <div className="flex flex-wrap items-center gap-2">
            <Button
                variant="secondary"
                size="sm"
                loading={busy}
                disabled={!enabled || busy}
                onClick={onRun}
            >
                Jetzt prüfen
            </Button>
            {state === 'started' && (
                <span className="break-words text-xs text-gray-400">
                    Gestartet. Das Ergebnis erscheint nach dem nächsten Laden.
                </span>
            )}
            {error && <span className="min-w-0 break-words text-xs text-amber-200">{error}</span>}
            {!enabled && <span className="text-xs text-gray-500">Erst einschalten.</span>}
            <span className="sr-only">{partLabel(part)}</span>
        </div>
    );
}
