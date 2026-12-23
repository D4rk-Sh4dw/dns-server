// Background notification monitor: builds a snapshot, evaluates rules,
// persists the outbox and delivers pending messages.
//
// Everything here is fault-isolated and time-bounded: a broken backend must
// never stop the monitor or cause follow-up alerts.
//
// The orchestration lives in ./notification-round so it can be tested with
// `node --test`; this module only wires the real dependencies.

import fs from 'fs/promises';

import { getDnsConfig, getDhcpStatus, getStatus, testUpstreams } from './adguard';
import { loadDynDnsRecords } from './dyndns';
import { getDHCPLeases, type OPNsenseConfig } from './opnsense';
import { listDHCPLeases } from './technitium';
import { sendToChannel, NOTIFICATION_CHANNELS, type NotificationChannel } from './notification-channels';
import { loadNotificationConfig } from './notification-config';
import { renderMessage } from './notification-messages';
import { runRound } from './notification-round';
import {
    evaluate,
    normalizeUpstreamResults,
    restoreState,
    type NotificationSnapshot,
    type RuleLease,
} from './notification-rules';
import {
    clearActiveEvents,
    deliverOutbox,
    enqueue,
    loadNotificationState,
    saveNotificationState,
} from './notification-store';
import { loadSecurityConfig } from './security-config';
import { restoreDetectorState } from './security-rules';
import {
    loadSecurityState,
    markNotified,
    pendingNotifications,
    updateSecurityState,
} from './security-store';

const CALL_TIMEOUT_MS = 8000;
const UPSTREAM_TEST_INTERVAL_MS = 5 * 60 * 1000;
const UPSTREAM_TEST_TOLERANCE_MS = 10 * 1000;
const OPNsense_CONFIG_FILE = '/app/config_mount/opnsense.json';

type MonitorGuard = {
    running: boolean;
    /** restoreState() has run once in this process and was persisted. */
    restored: boolean;
    lastUpstreamTestAt: number;
};

function getGuard(): MonitorGuard {
    const scoped = globalThis as typeof globalThis & { __dnsNotificationMonitor?: MonitorGuard };
    if (!scoped.__dnsNotificationMonitor) {
        scoped.__dnsNotificationMonitor = {
            running: false,
            restored: false,
            lastUpstreamTestAt: 0,
        };
    }
    return scoped.__dnsNotificationMonitor;
}

async function withTimeout<T>(task: Promise<T>, ms: number = CALL_TIMEOUT_MS): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await Promise.race([
            task,
            new Promise<never>((_, reject) => {
                timer = setTimeout(() => reject(new Error('timeout')), ms);
            }),
        ]);
    } finally {
        if (timer) clearTimeout(timer);
    }
}

async function safely<T>(
    label: string,
    fn: () => Promise<T>,
    ms: number = CALL_TIMEOUT_MS
): Promise<T | null> {
    try {
        return await withTimeout(Promise.resolve().then(fn), ms);
    } catch (error) {
        console.warn(`[Notifications] ${label} unavailable:`, error instanceof Error ? error.message : error);
        return null;
    }
}

function asObject(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

export function mapAdGuardLeases(status: unknown): RuleLease[] | null {
    const data = asObject(status);
    if (!data) return null;

    const raw: unknown[] = [];
    if (Array.isArray(data.leases)) raw.push(...data.leases);
    if (Array.isArray(data.static_leases)) raw.push(...data.static_leases);

    const leases: RuleLease[] = [];
    for (const item of raw) {
        const lease = asObject(item);
        if (!lease) continue;
        leases.push({
            mac: typeof lease.mac === 'string' ? lease.mac : '',
            ip: typeof lease.ip === 'string' ? lease.ip : '',
            hostname: typeof lease.hostname === 'string' ? lease.hostname : '',
        });
    }
    return leases;
}

export function mapTechnitiumLeases(
    leases: { hardwareAddress?: string; ipAddress?: string; hostname?: string }[] | null
): RuleLease[] | null {
    if (leases === null) return null;
    return leases.map(lease => ({
        mac: lease.hardwareAddress || '',
        ip: lease.ipAddress || '',
        hostname: lease.hostname || '',
    }));
}

async function readOpnsenseConfig(): Promise<OPNsenseConfig | null> {
    let raw: string;
    try {
        raw = await fs.readFile(OPNsense_CONFIG_FILE, 'utf-8');
    } catch {
        return null;
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        return null;
    }

    const data = asObject(parsed);
    if (!data) return null;

    const { url, key, secret } = data;
    if (typeof url !== 'string' || !url) return null;
    if (typeof key !== 'string' || !key) return null;
    if (typeof secret !== 'string' || !secret) return null;
    if (data.backend !== 'kea' && data.backend !== 'dnsmasq') return null;

    return {
        url,
        key,
        secret,
        backend: data.backend,
        skip_ssl_verify: data.skip_ssl_verify === true,
    };
}

export async function collectOpnsenseLeases(): Promise<RuleLease[] | null> {
    const config = await readOpnsenseConfig();
    if (!config) return null;

    try {
        // strict: dynamic leases only, so the silent baseline never contains
        // static reservations (which may fail separately and later look new).
        const leases = await getDHCPLeases(config, { strict: true });
        // An empty list means the source is not usable right now.
        if (leases.length === 0) return null;
        return leases.map(lease => ({
            mac: lease.mac || '',
            ip: lease.address || '',
            hostname: lease.hostname === 'Unknown' ? '' : lease.hostname || '',
        }));
    } catch (error) {
        console.warn(
            '[Notifications] OPNsense leases unavailable:',
            error instanceof Error ? error.message : error
        );
        return null;
    }
}

function isTestableLine(line: string): boolean {
    const trimmed = line.trim();
    return trimmed.length > 0 && !trimmed.startsWith('#');
}

/**
 * Upstreams are tested at most once every five minutes (with a small
 * tolerance so interval drift cannot skip a slot).
 */
async function collectUpstreams(now: number, guard: MonitorGuard): Promise<Record<string, string> | null> {
    if (
        guard.lastUpstreamTestAt > 0 &&
        now - guard.lastUpstreamTestAt < UPSTREAM_TEST_INTERVAL_MS - UPSTREAM_TEST_TOLERANCE_MS
    ) {
        return null;
    }

    const dnsInfo = await safely('AdGuard DNS info', () => getDnsConfig());
    const data = asObject(dnsInfo);
    if (!data) return null;

    const upstreamLines: string[] = Array.isArray(data.upstream_dns)
        ? data.upstream_dns.filter((line): line is string => typeof line === 'string')
        : [];
    const bootstrapLines: string[] = Array.isArray(data.bootstrap_dns)
        ? data.bootstrap_dns.filter((line): line is string => typeof line === 'string')
        : [];

    const testableUpstreams = upstreamLines.filter(isTestableLine);
    if (testableUpstreams.length === 0) return null;

    guard.lastUpstreamTestAt = now;

    const result = await safely(
        'upstream test',
        () =>
            testUpstreams({
                upstream_dns: testableUpstreams,
                bootstrap_dns: bootstrapLines.filter(isTestableLine),
                fallback_dns: [],
                private_upstream: [],
            }),
        30_000
    );

    // Keep every returned key: AdGuard normalizes addresses with a port, so
    // comparing against our own lines would drop all of them. We only send
    // our own upstreams, so the response cannot contain foreign servers.
    const upstreams = normalizeUpstreamResults(result);
    if (Object.keys(upstreams).length === 0) return null;
    return upstreams;
}

async function collectSnapshot(now: number, guard: MonitorGuard): Promise<NotificationSnapshot> {
    const [adguardStatus, adguardDhcp, technitiumLeases, opnsenseLeases, dynDnsRecords] =
        await Promise.all([
            safely('AdGuard status', () => getStatus()),
            safely('AdGuard DHCP status', () => getDhcpStatus()),
            safely('Technitium leases', () => listDHCPLeases()),
            safely('OPNsense leases', () => collectOpnsenseLeases()),
            safely('DynDNS records', () => loadDynDnsRecords()),
        ]);

    const upstreams = await collectUpstreams(now, guard);

    const protection = asObject(adguardStatus)?.protection_enabled;
    const protectionEnabled = typeof protection === 'boolean' ? protection : null;

    return {
        leases: {
            adguard: adguardStatus === null ? null : mapAdGuardLeases(adguardDhcp),
            technitium: mapTechnitiumLeases(technitiumLeases),
            opnsense: opnsenseLeases,
        },
        backends: {
            adguard: adguardStatus !== null,
            technitium: technitiumLeases !== null,
        },
        upstreams,
        protectionEnabled,
        dyndns: dynDnsRecords === null
            ? null
            : dynDnsRecords
                  .filter(record => record.enabled)
                  .map(record => {
                      const host =
                          record.name && record.name !== '@'
                              ? `${record.name}.${record.zone}`
                              : record.zone;
                      return {
                          id: record.id,
                          label: `${host} ${record.type}`,
                          error: record.lastError ?? null,
                      };
                  }),
    };
}

function enabledChannels(config: {
    ntfy: { enabled: boolean };
    telegram: { enabled: boolean };
    webhook: { enabled: boolean };
}): NotificationChannel[] {
    return NOTIFICATION_CHANNELS.filter(channel => config[channel].enabled);
}

export async function runNotificationCheck(): Promise<void> {
    const guard = getGuard();
    if (guard.running) return;

    guard.running = true;
    try {
        const config = await loadNotificationConfig();
        if (!config.enabled) {
            // A concurrently running check may have overwritten the cleared
            // flags written by the settings API; clear them again and make the
            // next enabled run do a fresh, silent baseline/restore.
            guard.restored = false;
            await clearActiveEvents();
            return;
        }

        const now = Date.now();
        const result = await runRound({
            evaluate,
            restoreState,
            enqueue,
            deliverOutbox,
            loadState: loadNotificationState,
            saveState: saveNotificationState,
            collectSnapshot: snapshotNow => collectSnapshot(snapshotNow, guard),
            send: (channel, payload) => sendToChannel(channel, config, payload),
            render: renderMessage,
            collectSecurityIncidents: async incidentNow => {
                // A disabled security monitor has nothing to report and must
                // not even read its state file.
                const securityConfig = await loadSecurityConfig();
                if (!securityConfig.enabled) return [];
                const securityState = await loadSecurityState(restoreDetectorState);
                return pendingNotifications(
                    securityState,
                    securityConfig.notifyMinSeverity,
                    incidentNow
                );
            },
            markSecurityNotified: async (ids, incidentNow) => {
                await updateSecurityState(restoreDetectorState, securityState =>
                    markNotified(securityState, ids, incidentNow)
                );
            },
            config: {
                events: config.events,
                protectionPausedHours: config.protectionPausedHours,
                language: config.language,
                channels: enabledChannels(config),
            },
            now,
            firstRun: !guard.restored,
        });

        if (result.restored) {
            guard.restored = true;
        }
    } catch (error) {
        console.error('[Notifications] Monitor run failed:', error);
    } finally {
        guard.running = false;
    }
}
