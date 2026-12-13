'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
    AlertTriangle,
    Clock,
    Link2,
    RefreshCw,
    Search,
    ShieldAlert,
    Stethoscope,
} from 'lucide-react';
import { useTranslation } from '@/lib/i18n-context';
import PageLayout, { PageHeader } from '../components/PageLayout';
import {
    Badge,
    Button,
    Card,
    EmptyState,
    Input,
    Select,
    Skeleton,
    useToast,
} from '../components/ui';
import type { BadgeVariant } from '../components/ui';
import type { DiagnosisResult } from '@/lib/diagnose';

const RECORD_TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'TXT'];

interface Device {
    address: string;
    name: string;
    detail: string;
}

interface TemporaryUnblockEntry {
    id: string;
    domain: string;
    clientLabel: string | null;
    expiresAt: string;
}

type Tone = 'danger' | 'warning' | 'success' | 'neutral';
type Translate = (key: string, args?: (string | number)[]) => string;

const TONE_BOX: Record<Tone, string> = {
    danger: 'border-red-500/30 bg-red-500/5',
    warning: 'border-amber-500/30 bg-amber-500/5',
    success: 'border-green-500/30 bg-green-500/5',
    neutral: 'border-gray-800 bg-gray-950',
};

const TONE_TEXT: Record<Tone, string> = {
    danger: 'text-red-400',
    warning: 'text-amber-400',
    success: 'text-green-400',
    neutral: 'text-gray-300',
};

const TONE_BADGE: Record<Tone, BadgeVariant> = {
    danger: 'danger',
    warning: 'warning',
    success: 'success',
    neutral: 'neutral',
};

const KNOWN_REASONS = [
    'FilteredBlackList',
    'FilteredSafeBrowsing',
    'FilteredParental',
    'FilteredInvalid',
    'FilteredBlockedService',
    'FilteredSafeSearch',
    'Rewrite',
    'RewriteEtcHosts',
    'RewriteRule',
    'NotFilteredNotFound',
    'NotFilteredWhiteList',
];

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function extractError(value: unknown): string | null {
    if (!isRecord(value)) return null;
    return typeof value.error === 'string' ? value.error : null;
}

function verdictTone(verdict: string): Tone {
    switch (verdict) {
        case 'blocked':
            return 'danger';
        case 'rewritten':
        case 'safesearch':
        case 'zone_not_forwarded':
        case 'upstream_blocked':
        case 'nxdomain':
        case 'no_data':
        case 'resolve_failed':
            return 'warning';
        case 'ok':
            return 'success';
        default:
            return 'neutral';
    }
}

function errorText(code: string | null, t: Translate): string {
    switch (code) {
        case 'invalid_domain':
            return t('diagnose.invalid_domain');
        case 'invalid_client':
            return t('diagnose.invalid_client');
        case 'invalid_type':
            return t('diagnose.invalid_type');
        default:
            return t('diagnose.failed');
    }
}

function reasonText(reason: string, t: Translate): string {
    if (!reason) return t('diagnose.no_filter_rule');
    if (KNOWN_REASONS.includes(reason)) return t(`diagnose.reason.${reason}`);
    return t('diagnose.reason.other', [reason]);
}

interface FilterRuleLike {
    text: string;
    listId: number | null;
    listName: string;
}

/** Filter list label; null when AdGuard did not send a filter_list_id. */
function listLabel(rule: FilterRuleLike, t: Translate): string | null {
    if (rule.listId === 0) return t('diagnose.custom_rules');
    if (rule.listName) return rule.listName;
    if (rule.listId !== null) return t('diagnose.list_number', [rule.listId]);
    return null;
}

function RuleItem({ rule, t }: { rule: FilterRuleLike; t: Translate }) {
    const label = listLabel(rule, t);
    return (
        <div className="rounded-lg border border-gray-800 bg-gray-900/60 p-2">
            <code className="block break-all font-mono text-xs text-gray-300">
                {rule.text}
            </code>
            {label && <p className="mt-1 text-xs text-gray-500">{label}</p>}
        </div>
    );
}

function formatTime(value: string): string {
    if (!value) return '–';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function formatRemaining(expiresAt: string, t: Translate): string {
    const remainingMs = Date.parse(expiresAt) - Date.now();
    if (!Number.isFinite(remainingMs) || remainingMs <= 0) {
        return t('diagnose.unblocks_minutes', [0]);
    }
    const minutes = Math.ceil(remainingMs / 60000);
    if (minutes >= 60) {
        return t('diagnose.unblocks_hours', [Math.max(1, Math.round(minutes / 60))]);
    }
    return t('diagnose.unblocks_minutes', [minutes]);
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className="space-y-0.5">
            <p className="text-xs uppercase tracking-wide text-gray-500">{label}</p>
            <div className="break-words text-sm text-gray-200">{children}</div>
        </div>
    );
}

export default function DiagnosePage() {
    const { t } = useTranslation();

    return (
        <PageLayout
            header={
                <PageHeader
                    icon={<Stethoscope size={22} />}
                    title={t('diagnose.title')}
                    subtitle={t('diagnose.subtitle')}
                />
            }
        >
            <Suspense fallback={<Skeleton className="h-32 w-full" />}>
                <DiagnoseContent />
            </Suspense>
        </PageLayout>
    );
}

function DiagnoseContent() {
    const { t } = useTranslation();
    const toast = useToast();
    const searchParams = useSearchParams();

    const [domain, setDomain] = useState('');
    const [client, setClient] = useState('');
    const [qtype, setQtype] = useState('A');
    const [result, setResult] = useState<DiagnosisResult | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [devices, setDevices] = useState<Device[]>([]);
    const [unblocks, setUnblocks] = useState<TemporaryUnblockEntry[]>([]);
    const [scope, setScope] = useState<'everyone' | 'device'>('everyone');
    const [duration, setDuration] = useState<'1h' | 'permanent'>('1h');
    const [unblocking, setUnblocking] = useState(false);

    const requestId = useRef(0);
    const started = useRef(false);

    const run = useCallback(
        async (
            input: { domain: string; client: string; qtype: string },
            options?: { keepScope?: boolean }
        ) => {
            const value = input.domain.trim();
            if (!value) {
                setError(t('diagnose.invalid_domain'));
                return;
            }

            const id = ++requestId.current;
            setLoading(true);
            setError(null);

            try {
                const res = await fetch('/api/diagnose', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        domain: value,
                        client: input.client.trim() || undefined,
                        qtype: input.qtype,
                    }),
                });
                const data: unknown = await res.json().catch(() => null);

                // A newer diagnosis started while this one was running.
                if (id !== requestId.current) return;

                if (!res.ok) {
                    setResult(null);
                    setError(errorText(extractError(data), t));
                    return;
                }

                const diagnosis = data as DiagnosisResult;
                setResult(diagnosis);
                if (!options?.keepScope) {
                    // Smallest effect first: a device-specific exception.
                    setScope(diagnosis.client ? 'device' : 'everyone');
                }
            } catch (err) {
                if (id !== requestId.current) return;
                console.error(err);
                setError(t('diagnose.failed'));
            } finally {
                if (id === requestId.current) setLoading(false);
            }
        },
        [t]
    );

    const loadUnblocks = useCallback(async () => {
        try {
            const res = await fetch('/api/diagnose/unblock');
            const data: unknown = await res.json();
            if (!res.ok || !isRecord(data) || !Array.isArray(data.unblocks)) return;
            setUnblocks(data.unblocks as TemporaryUnblockEntry[]);
        } catch (err) {
            console.error(err);
        }
    }, []);

    useEffect(() => {
        let active = true;
        const loadDevices = async () => {
            try {
                const res = await fetch('/api/diagnose/devices');
                const data: unknown = await res.json();
                if (!res.ok || !isRecord(data) || !Array.isArray(data.devices)) return;
                if (active) setDevices(data.devices as Device[]);
            } catch (err) {
                console.error(err);
            }
        };
        void loadDevices();
        void loadUnblocks();
        return () => {
            active = false;
        };
    }, [loadUnblocks]);

    // Refresh the temporary unblocks so expired entries disappear.
    useEffect(() => {
        const timer = setInterval(() => {
            void loadUnblocks();
        }, 30_000);
        return () => clearInterval(timer);
    }, [loadUnblocks]);

    // Prefill from ?domain=&client= and run immediately.
    useEffect(() => {
        if (started.current) return;
        started.current = true;

        const initialDomain = searchParams.get('domain') ?? '';
        const initialClient = searchParams.get('client') ?? '';
        if (!initialDomain) return;

        setDomain(initialDomain);
        setClient(initialClient);
        void run({ domain: initialDomain, client: initialClient, qtype });
    }, [qtype, run, searchParams]);

    const handleSubmit = (event: React.FormEvent) => {
        event.preventDefault();
        void run({ domain, client, qtype });
    };

    const effectiveScope = result?.client ? scope : 'everyone';

    const handleUnblock = async () => {
        if (!result) return;
        setUnblocking(true);

        try {
            const deviceAddress =
                effectiveScope === 'device' && result.client
                    ? result.client.address
                    : undefined;

            const res = await fetch('/api/diagnose/unblock', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    domain: result.domain,
                    client: deviceAddress,
                    duration,
                }),
            });
            const data: unknown = await res.json().catch(() => null);

            if (!res.ok) {
                throw new Error(extractError(data) ?? t('diagnose.unblock_failed'));
            }

            if (isRecord(data) && data.alreadyPermanent === true) {
                toast.info(t('diagnose.unblock_permanent'));
            } else {
                toast.success(t('diagnose.unblock_success'));
            }

            await loadUnblocks();
            await run(
                {
                    domain: result.domain,
                    client: result.client?.address ?? '',
                    qtype: result.qtype,
                },
                { keepScope: true }
            );
        } catch (err) {
            console.error(err);
            toast.error(t('diagnose.unblock_failed'));
        } finally {
            setUnblocking(false);
        }
    };

    const handleEndUnblock = async (entry: TemporaryUnblockEntry) => {
        try {
            const res = await fetch(
                `/api/diagnose/unblock?id=${encodeURIComponent(entry.id)}`,
                { method: 'DELETE' }
            );
            if (!res.ok) throw new Error('Failed to end unblock');
            toast.success(t('diagnose.unblocks_ended'));
            await loadUnblocks();

            if (result && result.domain === entry.domain) {
                await run({
                    domain: result.domain,
                    client: result.client?.address ?? '',
                    qtype: result.qtype,
                });
            }
        } catch (err) {
            console.error(err);
            toast.error(t('diagnose.unblocks_end_failed'));
        }
    };

    return (
        <div className="space-y-6">
            <Card>
                <form
                    onSubmit={handleSubmit}
                    className="grid gap-4 md:grid-cols-2 xl:grid-cols-[2fr_2fr_1fr_auto] xl:items-end"
                >
                    <Input
                        label={t('diagnose.form.domain')}
                        value={domain}
                        onChange={event => setDomain(event.target.value)}
                        placeholder={t('diagnose.form.domain_placeholder')}
                        autoComplete="off"
                        autoCapitalize="none"
                        spellCheck={false}
                    />
                    <Input
                        label={t('diagnose.form.device')}
                        value={client}
                        onChange={event => setClient(event.target.value)}
                        placeholder={t('diagnose.form.device_placeholder')}
                        list="diagnose-device-list"
                        autoComplete="off"
                        spellCheck={false}
                        hint={t('diagnose.form.device_hint')}
                    />
                    <datalist id="diagnose-device-list">
                        {devices.map(device => (
                            <option key={device.address} value={device.address}>
                                {device.name} · {t(`diagnose.device_detail.${device.detail}`)}
                            </option>
                        ))}
                    </datalist>
                    <Select
                        label={t('diagnose.form.type')}
                        value={qtype}
                        onChange={event => setQtype(event.target.value)}
                    >
                        {RECORD_TYPES.map(type => (
                            <option key={type} value={type}>
                                {type}
                            </option>
                        ))}
                    </Select>
                    <Button
                        type="submit"
                        loading={loading}
                        icon={<Stethoscope size={16} />}
                        className="w-full"
                    >
                        {loading
                            ? t('diagnose.form.running')
                            : t('diagnose.form.submit')}
                    </Button>
                </form>
            </Card>

            {error && (
                <div className="flex items-start gap-3 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-400">
                    <AlertTriangle size={18} className="mt-0.5 flex-shrink-0" />
                    <p>{error}</p>
                </div>
            )}

            {loading && !result && (
                <div className="space-y-4">
                    <Skeleton className="h-28 w-full" />
                    <div className="grid gap-4 lg:grid-cols-3">
                        <Skeleton className="h-48" />
                        <Skeleton className="h-48" />
                        <Skeleton className="h-48" />
                    </div>
                    <Skeleton className="h-24 w-full" />
                </div>
            )}

            {result && (
                <div className="space-y-6">
                    <div
                        className={`rounded-xl border p-5 ${TONE_BOX[verdictTone(result.verdict)]}`}
                    >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h2
                                        className={`text-lg font-semibold ${TONE_TEXT[verdictTone(result.verdict)]}`}
                                    >
                                        {t(`diagnose.verdict.${result.verdict}`)}
                                    </h2>
                                    <Badge variant={TONE_BADGE[verdictTone(result.verdict)]}>
                                        {result.qtype}
                                    </Badge>
                                </div>
                                <p className="mt-1 max-w-2xl text-sm text-gray-300">
                                    {t(
                                        result.verdict === 'blocked' && result.blockedCname
                                            ? 'diagnose.verdict.blocked_cname_desc'
                                            : `diagnose.verdict.${result.verdict}_desc`
                                    )}
                                </p>
                                <p className="mt-2 break-all font-mono text-xs text-gray-500">
                                    {result.domain}
                                    {result.client ? (
                                        <>
                                            {' · '}
                                            {result.client.name ?? result.client.address}
                                        </>
                                    ) : null}
                                </p>
                            </div>

                            {result.verdict === 'zone_not_forwarded' && (
                                <Link
                                    href="/forwarding?tab=rules"
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-gray-800 px-3 py-1.5 text-xs font-medium text-gray-200 transition-colors hover:bg-gray-700"
                                >
                                    <Link2 size={14} />
                                    {t('diagnose.open_rules')}
                                </Link>
                            )}
                            {result.verdict === 'rewritten' && (
                                <Link
                                    href="/forwarding?tab=rewrites"
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-gray-800 px-3 py-1.5 text-xs font-medium text-gray-200 transition-colors hover:bg-gray-700"
                                >
                                    <Link2 size={14} />
                                    {t('diagnose.open_rewrites')}
                                </Link>
                            )}
                        </div>

                        {result.canUnblock && (
                            <div className="mt-4 flex flex-col gap-3 border-t border-white/10 pt-4 sm:flex-row sm:items-end">
                                <div className="sm:w-48">
                                    <Select
                                        label={t('diagnose.unblock_scope')}
                                        value={effectiveScope}
                                        onChange={event =>
                                            setScope(
                                                event.target.value === 'device'
                                                    ? 'device'
                                                    : 'everyone'
                                            )
                                        }
                                    >
                                        <option value="everyone">
                                            {t('diagnose.scope_everyone')}
                                        </option>
                                        <option value="device" disabled={!result.client}>
                                            {t('diagnose.scope_device')}
                                        </option>
                                    </Select>
                                </div>
                                <div className="sm:w-48">
                                    <Select
                                        label={t('diagnose.unblock_duration')}
                                        value={duration}
                                        onChange={event =>
                                            setDuration(
                                                event.target.value === 'permanent'
                                                    ? 'permanent'
                                                    : '1h'
                                            )
                                        }
                                    >
                                        <option value="1h">
                                            {t('diagnose.duration_1h')}
                                        </option>
                                        <option value="permanent">
                                            {t('diagnose.duration_permanent')}
                                        </option>
                                    </Select>
                                </div>
                                <Button
                                    loading={unblocking}
                                    icon={<ShieldAlert size={16} />}
                                    onClick={() => void handleUnblock()}
                                >
                                    {unblocking
                                        ? t('diagnose.unblock_working')
                                        : t('diagnose.unblock_submit')}
                                </Button>
                            </div>
                        )}
                    </div>

                    {result.warnings.length > 0 && (
                        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
                            <p className="flex items-center gap-2 text-sm font-medium text-amber-300">
                                <AlertTriangle size={16} />
                                {t('diagnose.warning.title')}
                            </p>
                            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-200/90">
                                {result.warnings.map(code => (
                                    <li key={code}>{t(`diagnose.warning.${code}`)}</li>
                                ))}
                            </ul>
                        </div>
                    )}

                    <div className="grid gap-4 lg:grid-cols-3">
                        <Card title={t('diagnose.step1_title')}>
                            <p className="mb-3 text-xs text-gray-500">
                                {t('diagnose.step1_desc')}
                            </p>

                            {result.filter ? (
                                <div className="space-y-3">
                                    <Detail label={t('diagnose.reason')}>
                                        {result.blockedCname
                                            ? t('diagnose.reason.blocked_cname')
                                            : reasonText(result.filter.reason, t)}
                                    </Detail>

                                    {result.filter.rules.map((rule, index) => (
                                        <RuleItem
                                            key={`${rule.text}-${index}`}
                                            rule={rule}
                                            t={t}
                                        />
                                    ))}

                                    {result.filter.serviceName && (
                                        <Detail label={t('diagnose.service')}>
                                            {result.filter.serviceName}
                                        </Detail>
                                    )}

                                    {result.filter.rewriteTarget.length > 0 && (
                                        <Detail label={t('diagnose.rewrite_target')}>
                                            <span className="font-mono text-xs">
                                                {result.filter.rewriteTarget.join(', ')}
                                            </span>
                                        </Detail>
                                    )}

                                    {result.blockedCname && (
                                        <div className="space-y-2">
                                            <Detail label={t('diagnose.blocked_cname')}>
                                                <span className="font-mono text-xs">
                                                    {result.blockedCname.target}
                                                </span>
                                            </Detail>
                                            {result.blockedCname.rules.map(
                                                (rule, index) => (
                                                    <RuleItem
                                                        key={`${rule.text}-${index}`}
                                                        rule={rule}
                                                        t={t}
                                                    />
                                                )
                                            )}
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <p className="text-sm text-gray-500">
                                    {t('diagnose.filter_unavailable')}
                                </p>
                            )}
                        </Card>

                        <Card title={t('diagnose.step2_title')}>
                            <p className="mb-3 text-xs text-gray-500">
                                {t('diagnose.step2_desc')}
                            </p>

                            {result.route ? (
                                <div className="space-y-3">
                                    <Detail label={t('diagnose.upstreams')}>
                                        {result.route.servers.length === 0 ? (
                                            <span className="text-gray-500">
                                                {t('diagnose.no_upstreams')}
                                            </span>
                                        ) : (
                                            <div className="mt-1 flex flex-wrap gap-1">
                                                {result.route.servers.map((server, index) => (
                                                    <span
                                                        key={`${server}-${index}`}
                                                        className="rounded bg-gray-900 px-2 py-0.5 font-mono text-xs text-gray-300"
                                                    >
                                                        {server}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                    </Detail>

                                    {result.route.matchedRule && (
                                        <Detail label={t('diagnose.matched_rule')}>
                                            <code className="break-all font-mono text-xs text-gray-300">
                                                {result.route.matchedRule}
                                            </code>
                                        </Detail>
                                    )}

                                    <div className="flex flex-wrap items-center gap-2">
                                        <Badge variant="info">
                                            {t(`diagnose.source.${result.route.source}`)}
                                        </Badge>
                                        <Badge
                                            variant={
                                                result.route.viaTechnitium
                                                    ? 'success'
                                                    : 'neutral'
                                            }
                                        >
                                            {result.route.viaTechnitium
                                                ? t('diagnose.via_technitium')
                                                : t('diagnose.direct')}
                                        </Badge>
                                    </div>

                                    <Detail label={t('diagnose.zone')}>
                                        {result.zone ? (
                                            <span className="inline-flex flex-wrap items-center gap-2">
                                                <span className="font-mono text-xs">
                                                    {result.zone.name}
                                                    {result.zone.type
                                                        ? ` · ${result.zone.type}`
                                                        : ''}
                                                </span>
                                                {result.zone.disabled && (
                                                    <Badge variant="danger">
                                                        {t('diagnose.zone_disabled')}
                                                    </Badge>
                                                )}
                                            </span>
                                        ) : (
                                            <span className="text-gray-500">
                                                {t('diagnose.no_zone')}
                                            </span>
                                        )}
                                    </Detail>
                                </div>
                            ) : (
                                <p className="text-sm text-gray-500">
                                    {t('diagnose.no_upstreams')}
                                </p>
                            )}
                        </Card>

                        <Card title={t('diagnose.step3_title')}>
                            <p className="mb-3 text-xs text-gray-500">
                                {t('diagnose.step3_desc')}
                            </p>

                            {result.answer ? (
                                <div className="space-y-3">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Badge
                                            variant={
                                                result.answer.rcode.toLowerCase() === 'noerror'
                                                    ? 'success'
                                                    : result.answer.rcode
                                                          .toLowerCase() === 'nxdomain'
                                                      ? 'warning'
                                                      : 'danger'
                                            }
                                        >
                                            {result.answer.rcode}
                                        </Badge>
                                    </div>

                                    <Detail label={t('diagnose.records')}>
                                        {result.answer.records.length === 0 ? (
                                            <span className="text-gray-500">
                                                {t('diagnose.no_records')}
                                            </span>
                                        ) : (
                                            <ul className="mt-1 space-y-1">
                                                {result.answer.records.map(
                                                    (record, index) => (
                                                        <li
                                                            key={`${record.type}-${record.value}-${index}`}
                                                            className="flex flex-wrap items-baseline gap-2"
                                                        >
                                                            <Badge variant="neutral">
                                                                {record.type}
                                                            </Badge>
                                                            <span className="break-all font-mono text-xs text-gray-300">
                                                                {record.value}
                                                            </span>
                                                            <span className="text-xs text-gray-600">
                                                                TTL {record.ttl}
                                                            </span>
                                                        </li>
                                                    )
                                                )}
                                            </ul>
                                        )}
                                    </Detail>

                                    <Detail label={t('diagnose.answer_server')}>
                                        <span className="font-mono text-xs">
                                            {result.answer.server}
                                        </span>
                                    </Detail>

                                    {result.answer.rttMs && (
                                        <Detail label={t('diagnose.answer_time')}>
                                            <span className="font-mono text-xs">
                                                {result.answer.rttMs}
                                            </span>
                                        </Detail>
                                    )}
                                </div>
                            ) : (
                                <p className="text-sm text-amber-400">
                                    {result.answerError
                                        ? t('diagnose.answer_error', [
                                              result.answerError,
                                          ])
                                        : t('diagnose.not_queried')}
                                </p>
                            )}
                        </Card>
                    </div>

                    <Card title={t('diagnose.recent_title')} padded={false}>
                        <p className="border-b border-gray-900 px-5 py-3 text-sm text-gray-500">
                            {t('diagnose.recent_desc')}
                        </p>

                        {result.recentQueries.length === 0 ? (
                            <EmptyState
                                icon={<Search size={28} />}
                                title={t('diagnose.recent_empty_title')}
                                description={t('diagnose.recent_empty_desc')}
                            />
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="bg-gray-950/60 text-xs uppercase text-gray-500">
                                        <tr>
                                            <th className="whitespace-nowrap px-4 py-2 font-medium">
                                                {t('diagnose.table.time')}
                                            </th>
                                            <th className="whitespace-nowrap px-4 py-2 font-medium">
                                                {t('diagnose.table.client')}
                                            </th>
                                            <th className="whitespace-nowrap px-4 py-2 font-medium">
                                                {t('diagnose.table.reason')}
                                            </th>
                                            <th className="whitespace-nowrap px-4 py-2 font-medium">
                                                {t('diagnose.table.upstream')}
                                            </th>
                                            <th className="whitespace-nowrap px-4 py-2 font-medium">
                                                {t('diagnose.table.duration')}
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-900">
                                        {result.recentQueries.map((query, index) => (
                                            <tr key={`${query.time}-${index}`}>
                                                <td className="whitespace-nowrap px-4 py-2 text-gray-400">
                                                    {formatTime(query.time)}
                                                </td>
                                                <td className="px-4 py-2 text-gray-300">
                                                    {query.client || '–'}
                                                </td>
                                                <td className="px-4 py-2 text-gray-300">
                                                    {query.reason
                                                        ? reasonText(query.reason, t)
                                                        : '–'}
                                                </td>
                                                <td className="px-4 py-2 font-mono text-xs text-gray-400">
                                                    {query.upstream || '–'}
                                                </td>
                                                <td className="whitespace-nowrap px-4 py-2 text-gray-400">
                                                    {Math.round(query.elapsedMs)} ms
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </Card>
                </div>
            )}

            <Card
                title={
                    <span className="flex items-center gap-2">
                        <Clock size={16} className="text-gray-400" />
                        {t('diagnose.unblocks_title')}
                    </span>
                }
                actions={
                    <Button
                        variant="ghost"
                        size="sm"
                        aria-label={t('common.retry')}
                        onClick={() => void loadUnblocks()}
                    >
                        <RefreshCw size={14} />
                    </Button>
                }
                padded={false}
            >
                {unblocks.length === 0 ? (
                    <p className="px-5 py-4 text-sm text-gray-500">
                        {t('diagnose.unblocks_empty')}
                    </p>
                ) : (
                    <ul className="divide-y divide-gray-900">
                        {unblocks.map(entry => (
                            <li
                                key={entry.id}
                                className="flex flex-wrap items-center gap-3 px-5 py-3"
                            >
                                <span className="break-all font-mono text-sm text-gray-200">
                                    {entry.domain}
                                </span>
                                <Badge variant="neutral">
                                    {entry.clientLabel ?? t('diagnose.unblocks_everyone')}
                                </Badge>
                                <span className="text-xs text-gray-500">
                                    {t('diagnose.unblocks_remaining', [
                                        formatRemaining(entry.expiresAt, t),
                                    ])}
                                </span>
                                <div className="ml-auto">
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => void handleEndUnblock(entry)}
                                    >
                                        {t('diagnose.unblocks_end')}
                                    </Button>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </Card>
        </div>
    );
}
