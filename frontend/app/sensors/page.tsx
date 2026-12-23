'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
    AlertTriangle,
    BarChart3,
    Bug,
    CalendarClock,
    RefreshCw,
    ScrollText,
    ShieldCheck,
    ShieldQuestion,
} from 'lucide-react';

import PageLayout, { PageHeader } from '../components/PageLayout';
import { Badge, Button, Card, EmptyState, Input, Select, Skeleton } from '../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import type { SensorsConfig, HoneypotService } from '@/lib/sensors-types';
import { HONEYPOT_SERVICES, HONEYPOT_SERVICE_DEFS } from '@/lib/sensors-types';
import type { ReportPreview, SensorsOverview } from '@/lib/sensors-runner';
import { errorMessage, getJson } from '../security/helpers';

const TABS = [
    { id: 'honeypot', label: 'Honeypot', icon: Bug },
    { id: 'logs', label: 'Protokolle', icon: ScrollText },
    { id: 'uploads', label: 'Datenmengen', icon: BarChart3 },
    { id: 'report', label: 'Wochenbericht', icon: CalendarClock },
] as const;

type TabKey = (typeof TABS)[number]['id'];
const TAB_KEYS: readonly string[] = TABS.map(tab => tab.id);
const POLL_MS = 30_000;
const WEEKDAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

function parseTab(value: string | null): TabKey {
    return value && TAB_KEYS.includes(value) ? (value as TabKey) : 'honeypot';
}

function ago(ms: number | null): string {
    if (ms === null || !Number.isFinite(ms)) return 'Noch nie';
    const seconds = Math.max(0, Math.floor((Date.now() - ms) / 1000));
    if (seconds < 60) return `vor ${seconds} Sekunden`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `vor ${minutes} Minuten`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `vor ${hours} Stunden`;
    return `vor ${Math.floor(hours / 24)} Tagen`;
}

function dateTime(ms: number | null): string {
    if (ms === null || !Number.isFinite(ms)) return 'Noch nie';
    return new Date(ms).toLocaleString();
}

/** Sizes in German notation: 2,4 GB. */
function formatBytes(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    const units = [
        { size: 1024 ** 4, label: 'TB' },
        { size: 1024 ** 3, label: 'GB' },
        { size: 1024 ** 2, label: 'MB' },
        { size: 1024, label: 'KB' },
    ];
    for (const unit of units) {
        if (bytes < unit.size) continue;
        const value = bytes / unit.size;
        const text = value >= 100 ? String(Math.round(value)) : value.toFixed(1).replace('.', ',');
        return `${text.replace(/,0$/, '')} ${unit.label}`;
    }
    return `${Math.round(bytes)} B`;
}

function errorText(code: string | null): string {
    switch (code) {
        case 'monitor_disabled':
            return 'Die Überwachung ist aus. Schalte sie ein, damit die Sensoren melden dürfen.';
        case 'address_in_use':
            return 'Der Port ist im Container schon belegt. Prüfe, ob ein anderer Dienst ihn nutzt.';
        case 'listener_error':
            return 'Der Listener konnte nicht starten. Prüfe das Protokoll des Containers.';
        case 'receiver_error':
            return 'Der Syslog-Empfänger konnte nicht starten. Prüfe das Protokoll des Containers.';
        case 'invalid_allowed_sources':
            return 'Ohne erlaubte Quellen (IPv4/CIDR, mindestens /8) startet der Empfänger nicht.';
        case 'not_configured':
            return 'Für NetFlow fehlen die OPNsense-Zugangsdaten. Trage sie in den Einstellungen ein.';
        case 'missing_permission':
            return 'Der OPNsense-Benutzer darf die NetFlow-Abfrage nicht lesen (siehe docs/opnsense.md).';
        case 'not_supported':
            return 'Deine OPNsense-Version bietet diese NetFlow-Abfrage nicht.';
        case 'no_data':
            return 'OPNsense hat keine NetFlow-Daten geliefert. Vermutlich ist NetFlow dort nicht eingeschaltet; gespeicherte Tage bleiben erhalten.';
        case 'invalid_response':
            return 'Die Antwort der NetFlow-Abfrage war unerwartet. Die gespeicherten Tage bleiben unverändert.';
        case 'inventory_unavailable':
            return 'Die Geräteliste konnte nicht gelesen werden. Die gespeicherten Tage bleiben unverändert; versuche es später erneut.';
        case 'unreachable':
        case 'timeout':
            return 'OPNsense war nicht erreichbar. Versuche es später erneut; gespeicherte Tage bleiben erhalten.';
        case 'notifications_off':
            return 'Es ist kein aktiver Benachrichtigungskanal eingerichtet. Der Bericht wurde nicht verschickt.';
        case 'enqueue_failed':
            return 'Der Bericht konnte nicht in die Warteschlange geschrieben werden.';
        case 'sensors_state_corrupt':
            return 'Die gespeicherte Datei ist beschädigt. Sie wird nicht überschrieben; prüfe sie im Datenordner.';
        case 'invalid_services':
            return 'Mindestens ein Honeypot-Dienst ist unbekannt. Lade die Seite neu.';
        case 'invalid_ignored_sources':
            return 'Mindestens eine ausgenommene Quelle ist keine gültige IP-Adresse (höchstens 50).';
        case 'invalid_weekday':
            return 'Der Wochentag muss zwischen Sonntag und Samstag liegen.';
        case 'invalid_hour':
            return 'Die Stunde muss zwischen 0 und 23 liegen.';
        case 'invalid_config':
            return 'Die Einstellungen waren nicht lesbar. Lade die Seite neu.';
        case 'unauthorized':
            return 'Die Sitzung ist abgelaufen. Melde dich neu an.';
        case null:
            return '';
        default:
            return 'Die Aktion ist fehlgeschlagen. Versuche es später erneut.';
    }
}

export default function SensorsPage() {
    return (
        <Suspense
            fallback={
                <PageLayout header={<PageHeader icon={<Bug size={22} />} title="Fallen & Protokolle" />}>
                    <div className="mx-auto max-w-5xl space-y-3">
                        <Skeleton className="h-10 w-72" />
                        <Skeleton className="h-40 rounded-xl border border-gray-900" />
                    </div>
                </PageLayout>
            }
        >
            <SensorsPageContent />
        </Suspense>
    );
}

function SensorsPageContent() {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const { t } = useTranslation();
    const activeTab = parseTab(searchParams.get('tab'));

    const [data, setData] = useState<SensorsOverview | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [form, setForm] = useState<SensorsConfig | null>(null);
    const [saving, setSaving] = useState(false);
    const [saveMessage, setSaveMessage] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [preview, setPreview] = useState<ReportPreview | null>(null);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [previewError, setPreviewError] = useState<string | null>(null);

    const load = useCallback(async (silent: boolean) => {
        try {
            const next = (await getJson('/api/sensors')) as SensorsOverview;
            setData(next);
            if (!silent) setError(null);
        } catch (err) {
            if (!silent) {
                setError(errorMessage(err, 'Die Sensoren konnten nicht geladen werden.'));
            }
        }
    }, []);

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

    const configKey = data ? JSON.stringify(data.config) : '';
    useEffect(() => {
        if (!data) return;
        setForm(JSON.parse(configKey) as SensorsConfig);
        // Only a changed saved config resets the form, not every poll.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [configKey]);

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

    const save = async () => {
        if (!form) return;
        setSaving(true);
        setSaveMessage(null);
        setSaveError(null);
        try {
            const res = await fetch('/api/sensors/config', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(form),
            });
            const body = (await res.json().catch(() => null)) as
                | { error?: string; config?: SensorsConfig }
                | null;
            if (!res.ok) {
                setSaveError(errorText(body?.error ?? 'error'));
                return;
            }
            if (body?.config) setForm(body.config);
            setSaveMessage('Einstellungen gespeichert.');
            await load(true);
        } catch {
            setSaveError('Die Einstellungen konnten nicht gespeichert werden.');
        } finally {
            setSaving(false);
        }
    };

    const loadPreview = async () => {
        setPreviewLoading(true);
        setPreviewError(null);
        try {
            onPreviewLoaded(await getJson('/api/sensors/report-preview'));
        } catch (err) {
            setPreviewError(errorMessage(err, 'Die Vorschau konnte nicht geladen werden.'));
        } finally {
            setPreviewLoading(false);
        }
    };

    function onPreviewLoaded(value: unknown) {
        setPreview(value as ReportPreview);
    }

    const tabs = TABS;

    return (
        <PageLayout
            header={
                <PageHeader
                    icon={<Bug size={22} />}
                    title="Fallen & Protokolle"
                    subtitle="Beobachtet nur: Köder-Ports, Syslog-Anmeldungen und gesendete Datenmengen. Nichts wird blockiert."
                    wrapTitle
                    wrapSubtitle
                    actions={
                        <Button
                            variant="secondary"
                            icon={<RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />}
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
                        aria-label="Fallen & Protokolle"
                        className="inline-flex min-w-max rounded-lg border border-gray-800 bg-gray-950 p-1"
                    >
                        {tabs.map(tab => {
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
                            Die Überwachung ist aus. Schalte sie ein, damit die Sensoren starten und
                            melden dürfen.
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
                ) : !data || !form ? (
                    <Card>
                        <EmptyState
                            icon={<ShieldQuestion size={32} />}
                            title="Keine Daten"
                            description="Die Sensoren konnten nicht geladen werden."
                        />
                    </Card>
                ) : (
                    <>
                        {activeTab === 'honeypot' && (
                            <HoneypotTab
                                data={data}
                                form={form}
                                setForm={updater => setForm(current => (current ? updater(current) : current))}
                                save={save}
                                saving={saving}
                                saveMessage={saveMessage}
                                saveError={saveError}
                            />
                        )}
                        {activeTab === 'logs' && (
                            <LogsTab
                                data={data}
                                form={form}
                                setForm={updater => setForm(current => (current ? updater(current) : current))}
                                save={save}
                                saving={saving}
                                saveMessage={saveMessage}
                                saveError={saveError}
                            />
                        )}
                        {activeTab === 'uploads' && (
                            <UploadsTab
                                data={data}
                                form={form}
                                setForm={updater => setForm(current => (current ? updater(current) : current))}
                                save={save}
                                saving={saving}
                                saveMessage={saveMessage}
                                saveError={saveError}
                            />
                        )}
                        {activeTab === 'report' && (
                            <ReportTab
                                data={data}
                                form={form}
                                setForm={updater => setForm(current => (current ? updater(current) : current))}
                                save={save}
                                saving={saving}
                                saveMessage={saveMessage}
                                saveError={saveError}
                                preview={preview}
                                previewLoading={previewLoading}
                                previewError={previewError}
                                onPreview={() => void loadPreview()}
                            />
                        )}
                    </>
                )}
            </div>
        </PageLayout>
    );
}

type FormProps = {
    data: SensorsOverview;
    form: SensorsConfig;
    setForm: (updater: (previous: SensorsConfig) => SensorsConfig) => void;
    save: () => Promise<void>;
    saving: boolean;
    saveMessage: string | null;
    saveError: string | null;
};

function SaveBar({ save, saving, saveMessage, saveError }: FormProps) {
    return (
        <>
            {saveError && (
                <p className="break-words rounded-lg border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-200">
                    {saveError}
                </p>
            )}
            {saveMessage && (
                <p className="break-words rounded-lg border border-emerald-900/60 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-200">
                    {saveMessage}
                </p>
            )}
            <div className="flex justify-end">
                <Button loading={saving} onClick={() => void save()}>
                    Einstellungen speichern
                </Button>
            </div>
        </>
    );
}

function ObserveOnlyNote() {
    return (
        <div className="rounded-xl border border-gray-800 bg-gray-950 p-4">
            <div className="flex items-start gap-2">
                <ShieldCheck size={18} className="mt-0.5 flex-shrink-0 text-blue-400" />
                <div className="min-w-0">
                    <h2 className="text-base font-semibold text-white">Nur beobachten</h2>
                    <p className="mt-1 break-words text-sm text-gray-300">
                        Diese Seite blockiert nichts und ändert keine Geräte, AdGuard, OPNsense oder
                        DNS-Einträge. Sie meldet nur, was sie sieht.
                    </p>
                </div>
            </div>
        </div>
    );
}

// ==================== honeypot ====================

function HoneypotTab(props: FormProps) {
    const { data, form, setForm } = props;

    const toggleService = (service: HoneypotService) => {
        setForm(previous => {
            const services = previous.honeypot.services.includes(service)
                ? previous.honeypot.services.filter(entry => entry !== service)
                : HONEYPOT_SERVICES.filter(
                      entry =>
                          entry === service || previous.honeypot.services.includes(entry)
                  );
            return { ...previous, honeypot: { ...previous.honeypot, services } };
        });
    };

    return (
        <div className="space-y-4">
            <ObserveOnlyNote />

            <Section title="Köder-Ports (Honeypot)">
                <SwitchRow
                    checked={form.honeypot.enabled}
                    onChange={checked =>
                        setForm(previous => ({
                            ...previous,
                            honeypot: { ...previous.honeypot, enabled: checked },
                        }))
                    }
                    label="Honeypot einschalten"
                />
                <p className="break-words text-xs text-gray-500">
                    Das Dashboard lauscht auf festen Container-Ports. Es sendet nie eine Antwort,
                    liest keine Daten in Protokolle und speichert keinen Inhalt. Verbindungen werden
                    nach höchstens zwei Sekunden geschlossen.
                </p>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {HONEYPOT_SERVICES.map(service => {
                        const definition = HONEYPOT_SERVICE_DEFS[service];
                        const status = data.state.honeypot.services[service];
                        const selected = form.honeypot.services.includes(service);
                        const running =
                            status.listening && data.monitorEnabled && data.config.honeypot.enabled;
                        return (
                            <label
                                key={service}
                                className="min-w-0 rounded-lg border border-gray-800 bg-gray-900/40 p-3"
                            >
                                <span className="flex items-start gap-2">
                                    <input
                                        type="checkbox"
                                        className="mt-0.5 h-4 w-4 flex-shrink-0 accent-blue-600"
                                        checked={selected}
                                        onChange={() => toggleService(service)}
                                    />
                                    <span className="min-w-0 flex-1">
                                        <span className="flex flex-wrap items-center justify-between gap-2">
                                            <span className="break-words text-sm text-gray-200">
                                                {definition.label}
                                            </span>
                                            <Badge
                                                variant={
                                                    running
                                                        ? 'info'
                                                        : status.lastError
                                                          ? 'warning'
                                                          : 'neutral'
                                                }
                                            >
                                                {running
                                                    ? 'lauscht'
                                                    : status.lastError
                                                      ? 'Fehler'
                                                      : 'aus'}
                                            </Badge>
                                        </span>
                                        <span className="mt-1 block break-all font-mono text-xs text-gray-500">
                                            Container-Port {definition.containerPort} → gemeint ist{' '}
                                            {definition.targetPort}
                                        </span>
                                        <span className="mt-0.5 block text-xs text-gray-500">
                                            Treffer: {status.hits} · zuletzt {ago(status.lastHitAt)}
                                        </span>
                                        {status.lastError && (
                                            <span className="mt-1 block break-words text-xs text-amber-200">
                                                {errorText(status.lastError)}
                                            </span>
                                        )}
                                    </span>
                                </span>
                            </label>
                        );
                    })}
                </div>

                <div className="rounded-lg border border-amber-900/50 bg-amber-950/20 px-3 py-2 text-xs text-amber-100">
                    <p className="break-words">
                        Die Ports sind nur im Container offen. Damit Angriffe aus dem LAN ankommen,
                        musst du sie zusätzlich in <span className="font-mono">docker-compose.yml</span>{' '}
                        veröffentlichen (kommentiertes Beispiel dort). Nutze die LAN-IP des Hosts.
                    </p>
                    <p className="mt-1 break-words">
                        Diese Ports dürfen niemals aus dem Internet weitergeleitet werden. Ist ein Port
                        auf dem Host schon belegt (22 für SSH!), darf er nicht gemappt werden.
                    </p>
                    <p className="mt-1 break-words">
                        Die Netzprüfung meldet diese Ports einmal als neu. Das ist dein eigener
                        Honeypot, du kannst die Meldung als erledigt markieren.
                    </p>
                </div>

                <label className="block">
                    <span className="mb-1 block text-xs font-medium text-gray-400">
                        Ausgenommene Quellen (IP-Adressen, eine pro Zeile, höchstens 50)
                    </span>
                    <textarea
                        value={form.honeypot.ignoredSources.join('\n')}
                        onChange={event =>
                            setForm(previous => ({
                                ...previous,
                                honeypot: {
                                    ...previous.honeypot,
                                    ignoredSources: event.target.value
                                        .split(/[\n,]/)
                                        .map(line => line.trim())
                                        .filter(Boolean)
                                        .slice(0, 50),
                                },
                            }))
                        }
                        rows={3}
                        spellCheck={false}
                        placeholder={'192.168.1.50'}
                        className="w-full rounded-lg border border-gray-800 bg-gray-950 px-3 py-2 font-mono text-xs text-gray-200 focus:border-blue-600 focus:outline-none"
                    />
                </label>

                <p className="break-words text-xs text-gray-500">
                    Eigene Adressen des Containers werden immer ignoriert. Kommt ein Treffer über den
                    Docker-Host (Standard-Gateway), wird er als „Absender nicht erkennbar“ gemeldet,
                    außer die Netzprüfung läuft gerade oder ist vor höchstens 30 Sekunden beendet.
                </p>

                <SettingsStatus status={data.state.parts.honeypot} />
            </Section>

            <SaveBar {...props} />
        </div>
    );
}

function SettingsStatus({ status }: { status: SensorsOverview['state']['parts']['honeypot'] }) {
    return (
        <div className="rounded-lg border border-gray-800 bg-gray-900/50 px-3 py-2 text-xs text-gray-400">
            <p className="break-words">
                Zuletzt ausgeführt: {ago(status.lastRunAt)} · Letzter Erfolg:{' '}
                {ago(status.lastSuccessAt)}
            </p>
            {status.lastError && (
                <p className="mt-1 break-words text-amber-200">{errorText(status.lastError)}</p>
            )}
        </div>
    );
}

// ==================== syslog ====================

function LogsTab(props: FormProps) {
    const { data, form, setForm } = props;
    const senders = useMemo(
        () =>
            Object.entries(data.state.syslog.senders)
                .map(([address, entry]) => ({ address, ...entry }))
                .sort((a, b) => b.lastSeen - a.lastSeen),
        [data.state.syslog.senders]
    );
    const dropped = data.state.syslog.dropped;

    return (
        <div className="space-y-4">
            <ObserveOnlyNote />

            <Section title="Syslog-Empfänger (UDP 5514)">
                <SwitchRow
                    checked={form.syslog.enabled}
                    onChange={checked =>
                        setForm(previous => ({
                            ...previous,
                            syslog: { ...previous.syslog, enabled: checked },
                        }))
                    }
                    label="Syslog empfangen"
                />
                <p className="break-words text-xs text-gray-500">
                    Rohzeilen werden nie gespeichert, protokolliert oder angezeigt. Gespeichert werden
                    je Absender nur letzter Kontakt, Anzahl Nachrichten und Anzahl fehlgeschlagener
                    Anmeldungen. Benutzernamen werden verworfen.
                </p>
                <div className="rounded-lg border border-amber-900/50 bg-amber-950/20 px-3 py-2 text-xs text-amber-100">
                    UDP-Absenderadressen können gefälscht sein. Die Liste erlaubter Quellen begrenzt,
                    wer senden darf, beweist aber nicht den wahren Ursprung.
                </div>

                <label className="block">
                    <span className="mb-1 block text-xs font-medium text-gray-400">
                        Erlaubte Quellen (IPv4 oder CIDR, eine pro Zeile, mindestens /8)
                    </span>
                    <textarea
                        value={form.syslog.allowedSources.join('\n')}
                        onChange={event =>
                            setForm(previous => ({
                                ...previous,
                                syslog: {
                                    ...previous.syslog,
                                    allowedSources: event.target.value
                                        .split(/[\n,]/)
                                        .map(line => line.trim())
                                        .filter(Boolean)
                                        .slice(0, 50),
                                },
                            }))
                        }
                        rows={4}
                        spellCheck={false}
                        placeholder={'192.168.1.0/24\n192.168.1.1'}
                        className="w-full rounded-lg border border-gray-800 bg-gray-950 px-3 py-2 font-mono text-xs text-gray-200 focus:border-blue-600 focus:outline-none"
                    />
                </label>
                <p className="break-words text-xs text-gray-500">
                    Ohne mindestens eine erlaubte Quelle lässt sich der Empfänger nicht einschalten.
                    Alles andere wird verworfen und nur gezählt. Höchstens 8 KB je Datagramm und 200
                    Nachrichten je Sekunde.
                </p>
                <p className="break-words text-xs text-gray-500">
                    OPNsense: System → Einstellungen → Protokollierung → Remote. Die Einrichtung steht
                    in <span className="font-mono">docs/fallen-und-protokolle.md</span>.
                </p>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <Summary value={senders.reduce((sum, sender) => sum + sender.messages, 0)} label="Nachrichten" />
                    <Summary
                        value={senders.reduce((sum, sender) => sum + sender.failedLogins, 0)}
                        label="Fehlgeschlagene Anmeldungen"
                    />
                    <Summary
                        value={dropped.disallowed + dropped.oversize + dropped.rateLimited}
                        label="Verworfen (gesamt)"
                    />
                </div>
                <p className="break-words text-xs text-gray-500">
                    Verworfen: {dropped.disallowed} fremde Quellen, {dropped.oversize} zu groß,{' '}
                    {dropped.rateLimited} über dem Limit.
                </p>

                {form.syslog.enabled && senders.length === 0 ? (
                    <p className="text-xs text-gray-400">
                        Noch keine Nachrichten empfangen. Das ist kein „alles gut“.
                    </p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[32rem] text-left text-xs">
                            <thead className="text-gray-500">
                                <tr>
                                    <th className="py-1 pr-3 font-medium">Absender</th>
                                    <th className="py-1 pr-3 font-medium">Zuletzt</th>
                                    <th className="py-1 pr-3 font-medium">Nachrichten</th>
                                    <th className="py-1 font-medium">Fehlanmeldungen</th>
                                </tr>
                            </thead>
                            <tbody>
                                {senders.map(sender => (
                                    <tr key={sender.address} className="border-t border-gray-900">
                                        <td className="break-all py-2 pr-3 font-mono text-gray-300">
                                            {sender.address}
                                        </td>
                                        <td className="py-2 pr-3 text-gray-400">
                                            {dateTime(sender.lastSeen)}
                                        </td>
                                        <td className="py-2 pr-3 text-gray-400">{sender.messages}</td>
                                        <td className="py-2 text-gray-400">{sender.failedLogins}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                <SettingsStatus status={data.state.parts.syslog} />
            </Section>

            <SaveBar {...props} />
        </div>
    );
}

// ==================== uploads ====================

function median(values: number[]): number {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 1
        ? sorted[middle]
        : (sorted[middle - 1] + sorted[middle]) / 2;
}

function UploadsTab(props: FormProps) {
    const { data, form, setForm } = props;
    const rows = useMemo(() => {
        const byDevice = new Map<string, Array<{ day: string; bytes: number }>>();
        for (const entry of data.state.uploads.days) {
            const list = byDevice.get(entry.deviceKey) ?? [];
            list.push({ day: entry.day, bytes: entry.bytes });
            byDevice.set(entry.deviceKey, list);
        }
        return [...byDevice.entries()]
            .map(([deviceKey, entries]) => {
                const sorted = [...entries].sort((a, b) => a.day.localeCompare(b.day));
                const last = sorted[sorted.length - 1];
                const recent = sorted.slice(-22, -1).map(entry => entry.bytes);
                const device = data.devices.find(entry => entry.key === deviceKey);
                return {
                    deviceKey,
                    name: device?.name || deviceKey,
                    last,
                    usual: median(recent),
                    days: recent.length,
                };
            })
            .filter(row => row.last && row.last.bytes > 0)
            .sort((a, b) => b.last.bytes - a.last.bytes);
    }, [data.state.uploads.days, data.devices]);
    const maxBytes = rows.reduce((max, row) => Math.max(max, row.last.bytes), 1);

    return (
        <div className="space-y-4">
            <ObserveOnlyNote />

            <Section title="Gesendete Daten (über die Firewall)">
                <SwitchRow
                    checked={form.uploads.enabled}
                    onChange={checked =>
                        setForm(previous => ({
                            ...previous,
                            uploads: { enabled: checked },
                        }))
                    }
                    label="Datenmengen auswerten"
                />
                <p className="break-words text-xs text-gray-500">
                    Liest einmal täglich nach 02:30 UTC die abgeschlossene UTC-Tagesmenge aus dem
                    NetFlow von OPNsense (Richtung „in“ = vom Gerät gesendet). NetFlow muss dort
                    eingeschaltet sein. Es werden nur private IPv4-Adressen mit stabilem Gerätebezug
                    bewertet; Tage ohne Daten zählen nicht als null.
                </p>
                <p className="break-words text-xs text-gray-500">
                    Gemeldet wird ab 1 GiB und dem Fünffachen des üblichen Werts, wenn mindestens 7
                    frühere Messtage der letzten 21 Tage vorliegen. Gespeichert werden 35 Tage.
                </p>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <Summary value={data.state.uploads.days.length} label="Gespeicherte Gerätetage" />
                    <Summary value={rows.length} label="Geräte mit Messwerten" />
                    <Summary
                        value={data.state.uploads.lastProcessedDay ? 1 : 0}
                        label={
                            data.state.uploads.lastProcessedDay
                                ? `Letzter Tag: ${data.state.uploads.lastProcessedDay}`
                                : 'Noch kein Tag verarbeitet'
                        }
                    />
                </div>

                {!form.uploads.enabled ? (
                    <p className="text-xs text-gray-400">
                        Die Datenmengen werden nicht ausgewertet. Schalte den Teil ein, um NetFlow zu
                        lesen.
                    </p>
                ) : rows.length === 0 ? (
                    <p className="text-xs text-gray-400">
                        Noch keine Messwerte gespeichert. Das ist kein „alles gut“.
                    </p>
                ) : (
                    <ul className="space-y-3">
                        {rows.map(row => (
                            <li key={row.deviceKey} className="min-w-0">
                                <div className="flex flex-wrap items-baseline justify-between gap-2">
                                    <span className="break-words text-sm text-gray-200">{row.name}</span>
                                    <span className="text-xs text-gray-400">
                                        {row.last.day} · {formatBytes(row.last.bytes)}
                                    </span>
                                </div>
                                <div className="mt-1 h-2 w-full overflow-hidden rounded bg-gray-900">
                                    <div
                                        className="h-2 rounded bg-blue-600"
                                        style={{
                                            width: `${Math.max(
                                                2,
                                                Math.round((row.last.bytes / maxBytes) * 100)
                                            )}%`,
                                        }}
                                    />
                                </div>
                                <p className="mt-1 text-xs text-gray-500">
                                    Üblich: {row.usual > 0 ? formatBytes(row.usual) : 'keine Vergleichstage'}{' '}
                                    · Vergleichstage: {row.days}
                                </p>
                            </li>
                        ))}
                    </ul>
                )}

                <SettingsStatus status={data.state.parts.uploads} />
            </Section>

            <SaveBar {...props} />
        </div>
    );
}

// ==================== weekly report ====================

function ReportTab(
    props: FormProps & {
        preview: ReportPreview | null;
        previewLoading: boolean;
        previewError: string | null;
        onPreview: () => void;
    }
) {
    const { data, form, setForm, preview, previewLoading, previewError, onPreview } = props;
    const channelsActive = data.notifications.enabled && data.notifications.channelsActive;

    return (
        <div className="space-y-4">
            <ObserveOnlyNote />

            <Section title="Wochenbericht">
                <SwitchRow
                    checked={form.report.enabled}
                    onChange={checked =>
                        setForm(previous => ({
                            ...previous,
                            report: { ...previous.report, enabled: checked },
                        }))
                    }
                    label="Wochenbericht einschalten"
                />

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Select
                        label="Wochentag"
                        hint={`In der Zeitzone des Containers (${data.timeZone}).`}
                        value={String(form.report.weekday)}
                        onChange={event =>
                            setForm(previous => ({
                                ...previous,
                                report: { ...previous.report, weekday: Number(event.target.value) },
                            }))
                        }
                    >
                        {WEEKDAYS.map((day, index) => (
                            <option key={day} value={String(index)}>
                                {day}
                            </option>
                        ))}
                    </Select>
                    <Input
                        label="Stunde (0–23)"
                        hint={`In der Zeitzone des Containers (${data.timeZone}).`}
                        type="number"
                        min={0}
                        max={23}
                        value={String(form.report.hour)}
                        onChange={event =>
                            setForm(previous => ({
                                ...previous,
                                report: { ...previous.report, hour: Number(event.target.value) },
                            }))
                        }
                    />
                </div>

                <p className="break-words text-xs text-gray-500">
                    Der Bericht geht genau einmal pro Kalenderwoche über die vorhandenen
                    Benachrichtigungskanäle. Wurde der Zeitpunkt verpasst (Container aus), wird
                    innerhalb von 24 Stunden nachgesendet, sonst übersprungen. Der Bericht nennt
                    ausdrücklich, was nicht geprüft wird, und nie „alles sicher“.
                </p>

                {!channelsActive && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-800/60 bg-amber-950/30 px-3 py-2 text-xs text-amber-100">
                        <span className="min-w-0 break-words">
                            Es ist kein Benachrichtigungskanal aktiv. Der Bericht kann nicht verschickt
                            werden. Die Vorschau funktioniert trotzdem.
                        </span>
                        <Link
                            href="/settings"
                            className="inline-flex items-center rounded-lg border border-amber-700/60 px-3 py-1.5 text-xs font-medium text-amber-100 hover:border-amber-500 hover:text-white"
                        >
                            Zu den Benachrichtigungen
                        </Link>
                    </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Summary
                        value={data.state.report.lastSentWeek ? 1 : 0}
                        label={
                            data.state.report.lastSentWeek
                                ? `Zuletzt gesendet: ${data.state.report.lastSentWeek}`
                                : 'Noch kein Bericht gesendet'
                        }
                    />
                    <Summary
                        value={data.state.report.lastSkippedWeek ? 1 : 0}
                        label={
                            data.state.report.lastSkippedWeek
                                ? `Übersprungen: ${data.state.report.lastSkippedWeek}`
                                : 'Nichts übersprungen'
                        }
                    />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <Button variant="secondary" loading={previewLoading} onClick={onPreview}>
                        Vorschau
                    </Button>
                    <span className="text-xs text-gray-500">
                        Zeigt den Text der aktuellen Woche. Es wird nichts gesendet.
                    </span>
                </div>

                {previewError && (
                    <p className="break-words rounded-lg border border-red-900/60 bg-red-950/30 px-3 py-2 text-xs text-red-200">
                        {previewError}
                    </p>
                )}

                {preview && (
                    <div className="rounded-lg border border-gray-800 bg-gray-900/50 p-3">
                        <p className="text-xs font-medium text-gray-300">{preview.title}</p>
                        <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-xs text-gray-200">
                            {preview.message}
                        </pre>
                        <p className="mt-2 text-xs text-gray-500">
                            Sprache: {preview.language === 'de' ? 'Deutsch' : 'Englisch'} ·{' '}
                            {preview.channelsActive ? 'Kanal aktiv' : 'Kein Kanal aktiv'}
                        </p>
                    </div>
                )}

                <SettingsStatus status={data.state.parts.report} />
            </Section>

            <SaveBar {...props} />
        </div>
    );
}

// ==================== shared ====================

function Summary({ value, label }: { value: number; label: string }) {
    return (
        <div className="rounded-xl border border-gray-900 bg-gray-950 px-4 py-3">
            <p className="text-2xl font-semibold text-white">{value}</p>
            <p className="mt-0.5 break-words text-xs text-gray-500">{label}</p>
        </div>
    );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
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
