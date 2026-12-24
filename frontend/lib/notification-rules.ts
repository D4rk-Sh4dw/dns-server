// Pure notification rules: turn a network snapshot into events.
//
// This module must stay importable by `node --test` through Node's type
// stripping, so it has no runtime imports and no I/O. The security types are
// imported as types only and disappear when the file is stripped.

import type { IncidentType, Severity } from './security-types';

export type LeaseSource = 'adguard' | 'technitium' | 'opnsense';

export interface RuleLease {
    mac: string;
    ip: string;
    hostname: string;
}

export interface NotificationSnapshot {
    leases: {
        adguard: RuleLease[] | null;
        technitium: RuleLease[] | null;
        opnsense: RuleLease[] | null;
    };
    backends: { adguard: boolean; technitium: boolean };
    upstreams: Record<string, string> | null;
    protectionEnabled: boolean | null;
    dyndns: { id: string; label: string; error: string | null }[] | null;
}

export interface RuleEventSettings {
    newDevice: boolean;
    backendDown: boolean;
    upstreamDown: boolean;
    dyndnsError: boolean;
    protectionPaused: boolean;
    securityIncident: boolean;
}

export interface RuleConfig {
    events: RuleEventSettings;
    protectionPausedHours: number;
}

export interface ConditionState {
    since: number;
    alerted: boolean;
    label: string;
    detail?: string;
}

export interface RuleState {
    version: 1;
    activeEvents: string[];
    baselined: string[];
    knownMacs: Record<string, string>;
    conditions: Record<string, ConditionState>;
}

export interface NewDeviceInfo {
    /** Normalized MAC: 12 lowercase hex characters, no separators. */
    mac: string;
    ip: string;
    hostname: string;
    randomMac: boolean;
    source: LeaseSource;
}

export type ConditionEventKind =
    | 'backendDown'
    | 'upstreamDown'
    | 'dyndnsError'
    | 'protectionPaused';

/** One security incident as it appears in a notification. */
export interface SecurityIncidentNotice {
    type: IncidentType;
    severity: Severity;
    deviceName: string;
    ip: string;
    subject: string;
    count: number;
}

export type NotificationEvent =
    | { kind: 'newDevice'; devices: NewDeviceInfo[] }
    | {
          kind: ConditionEventKind;
          status: 'alert' | 'resolved';
          label: string;
          detail?: string;
          durationMs: number;
      }
    | { kind: 'securityIncident'; incidents: SecurityIncidentNotice[] }
    | { kind: 'weeklyReport'; report: { title: string; message: string } }
    | {
          kind: 'automationAction';
          status: 'applied' | 'limit' | 'unknown';
          ruleName: string;
          action: 'deviceInternet' | 'deviceDns' | 'remoteIp' | 'wazuhBlockIp';
          value: string | null;
          minutes: number;
      };

export const CONDITION_EVENT_KINDS: ConditionEventKind[] = [
    'backendDown',
    'upstreamDown',
    'dyndnsError',
    'protectionPaused',
];

export const EVENT_KINDS = ['newDevice', 'securityIncident', ...CONDITION_EVENT_KINDS] as const;

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

const HOLD_MS: Record<ConditionEventKind, number> = {
    backendDown: 3 * MINUTE,
    upstreamDown: 5 * MINUTE,
    dyndnsError: 10 * MINUTE,
    protectionPaused: 2 * 60 * MINUTE,
};

const MAX_DETAIL_LENGTH = 200;
const MAX_KNOWN_MAC_AGE_MS = 365 * DAY;

export function createEmptyRuleState(): RuleState {
    return {
        version: 1,
        activeEvents: [],
        baselined: [],
        knownMacs: {},
        conditions: {},
    };
}

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function truncate(value: string, max: number): string {
    return value.length > max ? value.slice(0, max) : value;
}

/**
 * Normalizes any common MAC notation to 12 lowercase hex characters.
 * Returns null for invalid, all-zero and broadcast MACs.
 */
export function normalizeMacAddress(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!/^[0-9a-f]{2}([:-]?[0-9a-f]{2}){5}$/i.test(trimmed)) return null;

    const hex = trimmed.toLowerCase().replace(/[:-]/g, '');
    if (hex.length !== 12) return null;
    if (hex === '000000000000' || hex === 'ffffffffffff') return null;
    return hex;
}

/** Locally administered (private Wi-Fi) address: second-lowest bit of byte 0. */
export function isRandomMac(mac: string): boolean {
    const firstByte = Number.parseInt(mac.slice(0, 2), 16);
    return Number.isFinite(firstByte) && (firstByte & 0x02) !== 0;
}

/**
 * Normalizes the payload of AdGuard's `/control/test_upstream_dns`.
 *
 * AdGuard prefixes non-critical test results with "WARNING: ". Such warnings
 * are expected for domain-specific upstreams (`[/domain/]server`), because the
 * test name may be answered unusually. Only such "wrong response" warnings
 * count as healthy; a timeout or refused connection is still an outage.
 */
export function normalizeUpstreamResults(raw: unknown): Record<string, string> {
    const data = asRecord(raw);
    if (!data) return {};

    const result: Record<string, string> = {};
    for (const [key, value] of Object.entries(data)) {
        const text = typeof value === 'string' ? value : String(value ?? '');
        const isWarning = text.trimStart().toUpperCase().startsWith('WARNING: ');
        const wrongResponse = /wrong response/i.test(text);
        result[key] = isWarning && wrongResponse ? 'OK' : text;
    }
    return result;
}

function cloneState(state: RuleState): RuleState {
    const conditions: Record<string, ConditionState> = {};
    for (const [key, value] of Object.entries(state.conditions ?? {})) {
        conditions[key] = { ...value };
    }
    return {
        version: 1,
        activeEvents: [...(state.activeEvents ?? [])],
        baselined: [...(state.baselined ?? [])],
        knownMacs: { ...(state.knownMacs ?? {}) },
        conditions,
    };
}

function conditionKindOf(key: string): ConditionEventKind | null {
    if (key === 'protection') return 'protectionPaused';
    if (key.startsWith('backend:')) return 'backendDown';
    if (key.startsWith('upstream:')) return 'upstreamDown';
    if (key.startsWith('dyndns:')) return 'dyndnsError';
    return null;
}

function holdMsFor(kind: ConditionEventKind, config: RuleConfig): number {
    if (kind === 'protectionPaused') {
        const hours = Number.isFinite(config.protectionPausedHours)
            ? config.protectionPausedHours
            : 2;
        return Math.max(1, hours) * 60 * MINUTE;
    }
    return HOLD_MS[kind];
}

interface ConditionCheck {
    key: string;
    kind: ConditionEventKind;
    failing: boolean;
    label: string;
    detail?: string;
}

function backendLabel(source: 'adguard' | 'technitium'): string {
    return source === 'adguard' ? 'AdGuard Home' : 'Technitium DNS';
}

function buildConditionChecks(
    snapshot: NotificationSnapshot,
    settings: RuleEventSettings
): ConditionCheck[] {
    const checks: ConditionCheck[] = [];

    if (settings.backendDown && snapshot.backends) {
        for (const source of ['adguard', 'technitium'] as const) {
            const healthy = snapshot.backends[source];
            if (typeof healthy !== 'boolean') continue;
            checks.push({
                key: `backend:${source}`,
                kind: 'backendDown',
                failing: healthy === false,
                label: backendLabel(source),
            });
        }
    }

    if (settings.upstreamDown && snapshot.upstreams) {
        for (const [address, response] of Object.entries(snapshot.upstreams)) {
            const text = typeof response === 'string' ? response : String(response ?? '');
            checks.push({
                key: `upstream:${address}`,
                kind: 'upstreamDown',
                failing: text.trim().toLowerCase() !== 'ok',
                label: truncate(address, 64),
                detail: truncate(text, MAX_DETAIL_LENGTH),
            });
        }
    }

    if (settings.dyndnsError && snapshot.dyndns) {
        for (const record of snapshot.dyndns) {
            checks.push({
                key: `dyndns:${record.id}`,
                kind: 'dyndnsError',
                failing: !!record.error,
                label: truncate(record.label || record.id, 64),
                detail: record.error ? truncate(record.error, MAX_DETAIL_LENGTH) : undefined,
            });
        }
    }

    if (settings.protectionPaused && typeof snapshot.protectionEnabled === 'boolean') {
        checks.push({
            key: 'protection',
            kind: 'protectionPaused',
            failing: snapshot.protectionEnabled === false,
            label: 'protection',
        });
    }

    return checks;
}

/**
 * Evaluates one round. Pure: neither the input state nor the snapshot/config
 * is mutated; a new state object is returned.
 */
export function evaluate(params: {
    state: RuleState;
    snapshot: NotificationSnapshot;
    config: RuleConfig;
    now: number;
}): { state: RuleState; events: NotificationEvent[] } {
    const { snapshot, config, now } = params;
    const state = cloneState(params.state);
    const events: NotificationEvent[] = [];
    const settings = config.events;

    // ---- new devices ----
    const previousActive = new Set(state.activeEvents);
    const newDeviceWasActive = previousActive.has('newDevice');

    if (!newDeviceWasActive) {
        // Feature just switched on (or first run): re-baseline every source.
        state.baselined = [];
    }
    const baselined = new Set(state.baselined);

    const nowIso = new Date(now).toISOString();
    const seenThisRound = new Set<string>();
    const newDevices: NewDeviceInfo[] = [];

    for (const source of ['adguard', 'technitium', 'opnsense'] as const) {
        const leases = snapshot.leases?.[source];
        if (!Array.isArray(leases)) continue;

        const sourceIsNew = !baselined.has(source);
        baselined.add(source);

        for (const lease of leases) {
            const mac = normalizeMacAddress(lease?.mac);
            if (!mac) continue;

            const known = state.knownMacs[mac];
            if (!known) {
                state.knownMacs[mac] = nowIso;
                if (!sourceIsNew && !seenThisRound.has(mac) && settings.newDevice) {
                    seenThisRound.add(mac);
                    newDevices.push({
                        mac,
                        ip: typeof lease.ip === 'string' ? lease.ip : '',
                        hostname: typeof lease.hostname === 'string' ? lease.hostname : '',
                        randomMac: isRandomMac(mac),
                        source,
                    });
                }
            } else {
                // lastSeen is written at most once per day to avoid
                // rewriting the state file every minute.
                const lastSeen = Date.parse(known);
                if (!Number.isFinite(lastSeen) || now - lastSeen >= DAY) {
                    state.knownMacs[mac] = nowIso;
                }
            }
        }
    }

    for (const [mac, lastSeen] of Object.entries(state.knownMacs)) {
        const seenAt = Date.parse(lastSeen);
        if (!Number.isFinite(seenAt) || now - seenAt > MAX_KNOWN_MAC_AGE_MS) {
            delete state.knownMacs[mac];
        }
    }

    state.baselined = [...baselined];
    state.activeEvents = EVENT_KINDS.filter(kind => settings[kind] === true);

    if (newDevices.length > 0) {
        events.push({ kind: 'newDevice', devices: newDevices });
    }

    // ---- conditions ----
    // Disabled events drop their conditions silently.
    for (const key of Object.keys(state.conditions)) {
        const kind = conditionKindOf(key);
        if (kind === null || !settings[kind]) {
            delete state.conditions[key];
        }
    }

    // Removed upstreams / DynDNS records are dropped silently.
    if (settings.upstreamDown && snapshot.upstreams) {
        const present = new Set(
            Object.keys(snapshot.upstreams).map(address => `upstream:${address}`)
        );
        for (const key of Object.keys(state.conditions)) {
            if (key.startsWith('upstream:') && !present.has(key)) {
                delete state.conditions[key];
            }
        }
    }
    if (settings.dyndnsError && Array.isArray(snapshot.dyndns)) {
        const present = new Set(snapshot.dyndns.map(record => `dyndns:${record.id}`));
        for (const key of Object.keys(state.conditions)) {
            if (key.startsWith('dyndns:') && !present.has(key)) {
                delete state.conditions[key];
            }
        }
    }

    for (const check of buildConditionChecks(snapshot, settings)) {
        const existing = state.conditions[check.key];
        const holdMs = holdMsFor(check.kind, config);

        if (check.failing) {
            if (!existing) {
                const next: ConditionState = {
                    since: now,
                    alerted: false,
                    label: check.label,
                };
                if (check.detail) next.detail = check.detail;
                state.conditions[check.key] = next;
                continue;
            }

            existing.label = check.label;
            if (check.detail) {
                existing.detail = check.detail;
            } else {
                delete existing.detail;
            }

            if (!existing.alerted && now - existing.since + 10_000 >= holdMs) {
                existing.alerted = true;
                const event: NotificationEvent = {
                    kind: check.kind,
                    status: 'alert',
                    label: existing.label,
                    durationMs: Math.max(0, now - existing.since),
                };
                if (existing.detail) event.detail = existing.detail;
                events.push(event);
            }
        } else if (existing) {
            if (existing.alerted) {
                const event: NotificationEvent = {
                    kind: check.kind,
                    status: 'resolved',
                    label: existing.label,
                    durationMs: Math.max(0, now - existing.since),
                };
                if (existing.detail) event.detail = existing.detail;
                events.push(event);
            }
            delete state.conditions[check.key];
        }
    }

    return { state, events };
}

/**
 * Validates a persisted rule state. Garbage becomes a fresh state.
 * Conditions that never alerted are dropped (except protection, which is
 * restored as-is so a paused protection does not get lost over a restart).
 */
export function restoreState(raw: unknown): RuleState {
    const empty = createEmptyRuleState();
    const data = asRecord(raw);
    if (!data) return empty;
    if (data.version !== 1) return empty;

    const activeEvents = Array.isArray(data.activeEvents)
        ? data.activeEvents.filter(
              (value): value is string =>
                  typeof value === 'string' && (EVENT_KINDS as readonly string[]).includes(value)
          )
        : [];

    const baselined = Array.isArray(data.baselined)
        ? data.baselined.filter(
              (value): value is string =>
                  typeof value === 'string' &&
                  (value === 'adguard' || value === 'technitium' || value === 'opnsense')
          )
        : [];

    const knownMacs: Record<string, string> = {};
    const macs = asRecord(data.knownMacs);
    if (macs) {
        for (const [key, value] of Object.entries(macs)) {
            const mac = normalizeMacAddress(key);
            if (!mac || typeof value !== 'string') continue;
            if (!Number.isFinite(Date.parse(value))) continue;
            knownMacs[mac] = value;
        }
    }

    const conditions: Record<string, ConditionState> = {};
    const storedConditions = asRecord(data.conditions);
    if (storedConditions) {
        for (const [key, value] of Object.entries(storedConditions)) {
            if (conditionKindOf(key) === null) continue;
            const condition = asRecord(value);
            if (!condition) continue;
            if (typeof condition.since !== 'number' || !Number.isFinite(condition.since)) continue;
            if (typeof condition.label !== 'string') continue;
            if (typeof condition.alerted !== 'boolean') continue;
            if (!condition.alerted && key !== 'protection') continue;

            const next: ConditionState = {
                since: condition.since,
                alerted: condition.alerted,
                label: condition.label,
            };
            if (typeof condition.detail === 'string') next.detail = condition.detail;
            conditions[key] = next;
        }
    }

    return {
        version: 1,
        activeEvents,
        baselined,
        knownMacs,
        conditions,
    };
}
