// Pure logic for the operating-problem checks of the five-minute Wazuh round:
// container restart loops, device disk space and silent monitoring features.
//
// No I/O: query builders and parsers only, plus the incident plans. Fetching
// lives in wazuh-watch-runner.ts (injected search), so `node --test` covers
// every threshold and every missing/null field. A failed query is never fed
// into a plan: the runner keeps the previous state instead of calling it ok.

import type { Finding } from './security-types';
import type { WazuhAgent } from './wazuh-types';
import { asRecord, cleanText, isFiniteNumber, keyText, numericValue, readPath } from './wazuh-shared.ts';

export const OPS_EVENTS_INDEX = 'wazuh-events-v5*';
export const OPS_SCA_INDEX = 'wazuh-states-sca*';
export const OPS_INVENTORY_INDEX = 'wazuh-states-inventory-packages*';
/** Current FIM state (one document per file); has no `@timestamp`. */
export const OPS_FIM_STATE_INDEX = 'wazuh-states-fim-files*';
/** Current process inventory; has no `@timestamp`. */
export const OPS_INVENTORY_PROCESS_INDEX = 'wazuh-states-inventory-processes*';
export const DOCKER_PROCESS_NAME = 'dockerd';
/** Settings are only read from this group; other groups are not judged by them. */
export const DEFAULT_GROUP = 'default';

export const CONTAINER_LOOP_THRESHOLD = 20;
export const CONTAINER_LOOP_HOURS = 3;
export const CONTAINER_LOOP_LOOKBACK_MS = 6 * 60 * 60 * 1000;
export const CONTAINER_LOOP_QUIET_HOURS = 2;
/** A container is named when it stops at least this often per hour. */
export const CONTAINER_NAME_MIN_STOPS_PER_HOUR = 5;
export const DISK_MAX_AGENTS = 200;

export const DISK_WARN_PERCENT = 85;
export const DISK_INCIDENT_PERCENT = 90;
export const DISK_HIGH_PERCENT = 95;
export const DISK_RESOLVED_BELOW = 88;
export const DISK_LOOKBACK_MS = 24 * 60 * 60 * 1000;
export const DISK_MAX_MOUNTS_PER_AGENT = 40;
export const DISK_SAMPLE_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

export const SILENT_LOOKBACK_MS = 24 * 60 * 60 * 1000;
/** Documented install of the Python module the docker listener needs. */
export const DOCKER_PYTHON_MODULE_COMMAND = 'python3 -m pip install docker';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const AGENT_ID = /^\d{3,10}$/;
const MAX_AGENTS = 5000;

export interface OpsDevice {
    key: string;
    name: string;
    ip: string;
}

export type OpsDeviceResolver = (agent: WazuhAgent) => OpsDevice;

export function isOpsAgentId(value: unknown): value is string {
    return typeof value === 'string' && AGENT_ID.test(value);
}

// ==================== container restart loops ====================

export interface ContainerHour {
    hourStart: number;
    count: number;
}

export interface ContainerLoopState {
    active: boolean;
    peakPerHour: number;
    since: number | null;
    lastCheckedAt: number;
    /** Names known for the active incident, so later names refresh it once. */
    containers?: ContainerNameCount[];
}

export function emptyContainerLoopState(): Record<string, ContainerLoopState> {
    return {};
}

/** Distinct veth interfaces per agent and hour (cardinality, last 6 h). */
export function buildContainerLoopQuery(sinceMs: number, untilMs: number): Record<string, unknown> {
    return {
        size: 0,
        query: {
            bool: {
                filter: [
                    { range: { '@timestamp': { gte: sinceMs, lte: untilMs } } },
                    { term: { 'event.code': 'ANOM_PROMISCUOUS' } },
                    { term: { 'process.name': 'dockerd' } },
                    { prefix: { 'interface.name': 'veth' } },
                ],
            },
        },
        aggs: {
            by_agent: {
                terms: { field: 'wazuh.agent.id', size: MAX_AGENTS },
                aggs: {
                    by_hour: {
                        date_histogram: {
                            field: '@timestamp',
                            fixed_interval: '1h',
                            min_doc_count: 0,
                            extended_bounds: { min: sinceMs, max: untilMs },
                        },
                        aggs: {
                            distinct: { cardinality: { field: 'interface.name' } },
                        },
                    },
                },
            },
        },
    };
}

function aggValue(bucket: Record<string, unknown>, name: string): number | null {
    const value = asRecord(bucket[name])?.value;
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.trunc(value) : null;
}

/**
 * Parses the cardinality answer into full hours only (a bucket whose end is
 * still in the future is dropped). Missing fields are skipped, never guessed.
 */
export function parseContainerLoopHours(
    raw: unknown,
    now: number
): Record<string, ContainerHour[]> {
    const byAgent = asRecord(asRecord(asRecord(raw)?.aggregations)?.by_agent);
    const buckets = Array.isArray(byAgent?.buckets) ? byAgent.buckets : [];
    const result: Record<string, ContainerHour[]> = {};
    for (const item of buckets) {
        const bucket = asRecord(item);
        const agentId = keyText(bucket?.key, 16);
        if (!isOpsAgentId(agentId)) continue;
        const byHour = asRecord(bucket?.by_hour);
        const hours: ContainerHour[] = [];
        for (const hourItem of Array.isArray(byHour?.buckets) ? byHour.buckets : []) {
            const hour = asRecord(hourItem);
            const hourStart = numericValue(hour?.key_as_string ? Date.parse(String(hour.key_as_string)) : hour?.key);
            const count = aggValue(hour ?? {}, 'distinct');
            if (hourStart === null || !Number.isFinite(hourStart) || count === null) continue;
            // Only full hours: the hour must have ended before `now`.
            if (hourStart + HOUR_MS > now) continue;
            hours.push({ hourStart: Math.trunc(hourStart), count });
        }
        hours.sort((a, b) => a.hourStart - b.hourStart);
        if (hours.length > 0) result[agentId] = hours;
    }
    return result;
}

/** Top container names of one agent from docker started/stopped events. */
export interface ContainerNameCount {
    name: string;
    /** started + stopped events in the window. */
    count: number;
    /** stopped events in the window. */
    stopped: number;
    /** started events in the window. */
    started: number;
}

/**
 * Names by terms aggregation on container.name per agent (last 6 h, size 10
 * per agent). Only `started`/`stopped` count: health checks and the other
 * docker actions have no `event.action` or a different one. No `event.original`
 * guessing – the real decoder sets `event.action` and `container.name`.
 */
export function buildContainerNamesQuery(sinceMs: number, untilMs: number): Record<string, unknown> {
    return {
        size: 0,
        query: {
            bool: {
                filter: [
                    { range: { '@timestamp': { gte: sinceMs, lte: untilMs } } },
                    { term: { 'wazuh.integration.name': 'docker' } },
                    { terms: { 'event.action': ['started', 'stopped'] } },
                ],
            },
        },
        aggs: {
            by_agent: {
                terms: { field: 'wazuh.agent.id', size: MAX_AGENTS },
                aggs: {
                    by_container: {
                        terms: { field: 'container.name', size: 10 },
                        aggs: {
                            stopped: { filter: { term: { 'event.action': 'stopped' } } },
                            started: { filter: { term: { 'event.action': 'started' } } },
                        },
                    },
                },
            },
        },
    };
}

function aggDocCount(bucket: Record<string, unknown>, name: string): number | null {
    const value = numericValue(asRecord(bucket[name])?.doc_count);
    return value !== null && value >= 0 ? Math.trunc(value) : null;
}

/**
 * Parses the container.name aggregation. Only containers stopping at least
 * 5 times per hour (over the 6 h window: at least 30 stops) are named, most
 * frequent first. Buckets without a stopped sub-agg fall back to doc_count.
 */
export function parseContainerNames(
    raw: unknown,
    windowHours: number = CONTAINER_LOOP_LOOKBACK_MS / HOUR_MS
): Record<string, ContainerNameCount[]> {
    const byAgent = asRecord(asRecord(asRecord(raw)?.aggregations)?.by_agent);
    const minStops = Math.max(1, Math.ceil(CONTAINER_NAME_MIN_STOPS_PER_HOUR * windowHours));
    const result: Record<string, ContainerNameCount[]> = {};
    for (const item of Array.isArray(byAgent?.buckets) ? byAgent.buckets : []) {
        const bucket = asRecord(item);
        const agentId = keyText(bucket?.key, 16);
        if (!isOpsAgentId(agentId)) continue;
        const byContainer = asRecord(bucket?.by_container);
        const named: ContainerNameCount[] = [];
        for (const entry of Array.isArray(byContainer?.buckets) ? byContainer.buckets : []) {
            const row = asRecord(entry);
            const name = cleanText(row?.key, 120);
            if (!name) continue;
            const count = numericValue(row?.doc_count);
            if (count === null || count < 0) continue;
            const stopped = aggDocCount(row ?? {}, 'stopped') ?? Math.trunc(count);
            const started = aggDocCount(row ?? {}, 'started') ?? Math.trunc(count);
            if (stopped < minStops) continue;
            named.push({ name, count: Math.trunc(count), stopped, started });
        }
        if (named.length > 0) {
            result[agentId] = named.sort(
                (a, b) => b.count - a.count || b.stopped - a.stopped || a.name.localeCompare(b.name)
            );
        }
    }
    return result;
}

export interface OpsResolved {
    type: 'containerLoop' | 'diskSpace';
    deviceKey: string;
    subject: string;
}

export interface ContainerLoopPlan {
    findings: Finding[];
    resolved: OpsResolved[];
    next: Record<string, ContainerLoopState>;
}

function fullHourStarts(now: number, count: number): number[] {
    const latest = Math.floor(now / HOUR_MS) * HOUR_MS - HOUR_MS;
    const starts: number[] = [];
    for (let i = 0; i < count; i++) starts.push(latest - i * HOUR_MS);
    return starts.reverse();
}

/**
 * One incident per device: >=20 distinct veth cards in 3 consecutive full
 * hours. Refreshing an active incident emits nothing; two quiet hours
 * (< threshold) resolve it. Agents absent from the answer count as quiet.
 */
export function planContainerLoops(params: {
    previous: Readonly<Record<string, ContainerLoopState>>;
    hoursByAgent: Readonly<Record<string, readonly ContainerHour[]>>;
    containersByAgent?: Readonly<Record<string, readonly ContainerNameCount[]>>;
    agents: readonly WazuhAgent[];
    resolveDevice: OpsDeviceResolver;
    now: number;
}): ContainerLoopPlan {
    const { previous, hoursByAgent, agents, resolveDevice, now } = params;
    const next: Record<string, ContainerLoopState> = { ...previous };
    const findings: Finding[] = [];
    const resolved: OpsResolved[] = [];

    for (const agent of agents) {
        if (!isOpsAgentId(agent.id)) continue;
        const byHour = new Map((hoursByAgent[agent.id] ?? []).map(hour => [hour.hourStart, hour.count]));
        const recent = fullHourStarts(now, 6);
        const counts = recent.map(start => byHour.get(start) ?? 0);
        let hotStreak = 0;
        for (let i = counts.length - 1; i >= 0; i--) {
            if (counts[i] >= CONTAINER_LOOP_THRESHOLD) hotStreak += 1;
            else break;
        }
        let quietStreak = 0;
        for (let i = counts.length - 1; i >= 0; i--) {
            if (counts[i] < CONTAINER_LOOP_THRESHOLD) quietStreak += 1;
            else break;
        }
        const previousState = next[agent.id] ?? {
            active: false,
            peakPerHour: 0,
            since: null,
            lastCheckedAt: now,
        };
        const peak = Math.max(...counts.slice(-CONTAINER_LOOP_HOURS));
        const containers = params.containersByAgent?.[agent.id] ?? [];
        const detailsFor = (): Record<string, string | number | boolean> => {
            const details: Record<string, string | number | boolean> = {
                agentId: agent.id,
                perHour: peak,
                hours: CONTAINER_LOOP_HOURS,
                containersKnown: containers.length > 0,
            };
            if (containers.length > 0) {
                details.containers = containers
                    .map(container => `${container.name} (${container.count})`)
                    .join(', ');
                details.topContainer = containers[0].name;
                details.topCount = containers[0].count;
            }
            return details;
        };
        if (hotStreak >= CONTAINER_LOOP_HOURS && !previousState.active) {
            const device = resolveDevice(agent);
            findings.push({
                type: 'containerLoop',
                severity: 'medium',
                deviceKey: device.key,
                deviceName: device.name,
                ip: device.ip,
                subject: agent.id,
                details: detailsFor(),
                timeMs: now,
                count: 1,
            });
            next[agent.id] = {
                active: true,
                peakPerHour: peak,
                since: now,
                lastCheckedAt: now,
                ...(containers.length > 0 ? { containers: [...containers] } : {}),
            };
        } else if (previousState.active && quietStreak >= CONTAINER_LOOP_QUIET_HOURS) {
            resolved.push({ type: 'containerLoop', deviceKey: resolveDevice(agent).key, subject: agent.id });
            next[agent.id] = { ...previousState, active: false, peakPerHour: 0, since: null, lastCheckedAt: now, containers: undefined };
        } else if (previousState.active) {
            // An incident that began without names gets them later: refresh
            // once when new names arrive, not on every round.
            const known = previousState.containers ?? [];
            const namesChanged =
                containers.length > 0 &&
                JSON.stringify(known) !== JSON.stringify(containers);
            if (namesChanged) {
                const device = resolveDevice(agent);
                findings.push({
                    type: 'containerLoop',
                    severity: 'medium',
                    deviceKey: device.key,
                    deviceName: device.name,
                    ip: device.ip,
                    subject: agent.id,
                    details: detailsFor(),
                    timeMs: now,
                    count: 1,
                });
            }
            next[agent.id] = {
                ...previousState,
                peakPerHour: Math.max(previousState.peakPerHour, peak),
                lastCheckedAt: now,
                ...(containers.length > 0 ? { containers: [...containers] } : {}),
            };
        } else {
            next[agent.id] = { ...previousState, lastCheckedAt: now };
        }
    }
    return { findings, resolved, next };
}

/** Acknowledges open incidents matching resolved (type, deviceKey, subject). */
export function acknowledgeOpsIncidents<T extends { type: string; deviceKey: string; subject: string; status: string }>(
    incidents: readonly T[],
    resolved: readonly OpsResolved[]
): T[] {
    if (resolved.length === 0) return incidents as T[];
    const wanted = new Set(resolved.map(entry => `${entry.type}\u0000${entry.deviceKey}\u0000${entry.subject}`));
    let changed = false;
    const result = incidents.map(incident => {
        if (
            incident.status === 'open' &&
            wanted.has(`${incident.type}\u0000${incident.deviceKey}\u0000${incident.subject}`)
        ) {
            changed = true;
            return { ...incident, status: 'acknowledged' as T['status'] };
        }
        return incident;
    });
    return changed ? result : (incidents as T[]);
}

// ==================== device disk space ====================

export type DiskMountKind = 'local' | 'network';

export interface DeviceDiskMount {
    agentId: string;
    device: string;
    mount: string;
    kind: DiskMountKind;
    totalBytes: number;
    usedBytes: number;
    freeBytes: number;
    usedPercent: number;
    at: number;
    daysUntilFull: number | null;
}

export interface DiskSample {
    at: number;
    agentId: string;
    mount: string;
    device: string;
    usedBytes: number;
    totalBytes: number;
    usedPercent: number;
}

export interface DiskIncidentState {
    active: boolean;
    severity: 'medium' | 'high';
    lastPercent: number;
    updatedAt: number;
}

export function diskIncidentKey(agentId: string, mount: string): string {
    return `${agentId}\u0000${mount}`;
}

/**
 * One `df -P` run writes one event per mount (up to ~60 with overlay lines),
 * so a single global page would miss devices. Query per active agent,
 * newest first, size 200.
 */
export function buildDiskQuery(
    sinceMs: number,
    untilMs: number,
    agentId?: string
): Record<string, unknown> {
    const filter: Record<string, unknown>[] = [
        { range: { '@timestamp': { gte: sinceMs, lte: untilMs } } },
        { term: { 'wazuh.integration.name': 'wazuh-command-monitoring' } },
    ];
    if (agentId) filter.push({ term: { 'wazuh.agent.id': agentId } });
    return {
        size: 200,
        sort: [{ '@timestamp': { order: 'desc', unmapped_type: 'date' } }],
        _source: [
            '@timestamp',
            'wazuh.agent.id',
            'event.original',
            'protocol.location',
            'command.location',
            'wazuh.command.location',
            'location',
        ],
        query: { bool: { filter } },
    };
}

const DF_LINE = /df -P[':\s]*(\S+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)%\s+(\S.*)$/;

function isIgnoredDisk(device: string, mount: string): boolean {
    const dev = device.toLowerCase();
    if (['tmpfs', 'efivarfs', 'overlay', 'none', 'proc', 'sysfs', 'devpts', 'cgroup', 'shm'].includes(dev)) return true;
    if (dev.includes('loop')) return true; // snap loops
    if (mount === '/boot/efi' || mount.startsWith('/run') || mount.startsWith('/dev/') || mount.startsWith('/sys/')) return true;
    if (mount.startsWith('/run/') || mount === '/run') return true;
    return false;
}

/**
 * Parses one `df -P` line (1K blocks). Returns null for foreign/ignored
 * mounts. A `host:/path` device is a network mount with its own label.
 */
export function parseDfLine(original: unknown, agentId: string, at: number): DeviceDiskMount | null {
    if (typeof original !== 'string' || !isOpsAgentId(agentId) || !Number.isFinite(at) || at <= 0) return null;
    const line = original.trim();
    const match = DF_LINE.exec(line);
    if (!match) return null;
    const device = cleanText(match[1], 200);
    const totalBlocks = Number(match[2]);
    const usedBlocks = Number(match[3]);
    const freeBlocks = Number(match[4]);
    const statedPercent = Number(match[5]);
    const mount = cleanText(match[6].trim(), 200);
    if (!device || !mount || !Number.isFinite(totalBlocks) || !Number.isFinite(usedBlocks) || !Number.isFinite(freeBlocks)) return null;
    if (totalBlocks <= 0 || usedBlocks < 0 || freeBlocks < 0 || usedBlocks > totalBlocks) return null;
    if (isIgnoredDisk(device, mount)) return null;
    const usedPercent =
        Number.isFinite(statedPercent) && statedPercent >= 0 && statedPercent <= 100
            ? statedPercent
            : Math.round((usedBlocks / totalBlocks) * 100);
    return {
        agentId,
        device,
        mount,
        kind: device.includes(':') ? 'network' : 'local',
        totalBytes: totalBlocks * 1024,
        usedBytes: usedBlocks * 1024,
        freeBytes: freeBlocks * 1024,
        usedPercent,
        at,
        daysUntilFull: null,
    };
}

function parseHitTime(value: unknown): number {
    if (typeof value !== 'string') return 0;
    const time = Date.parse(value);
    return Number.isFinite(time) && time > 0 ? time : 0;
}

/**
 * Newest line per agent and mount point within the window. The hit order is
 * not trusted: the newest timestamp wins, older duplicates are dropped.
 */
export function parseDiskSamples(raw: unknown, now: number): DeviceDiskMount[] {
    const documents = Array.isArray(asRecord(asRecord(raw)?.hits)?.hits)
        ? (asRecord(asRecord(raw)?.hits)?.hits as unknown[])
        : [];
    const best = new Map<string, DeviceDiskMount>();
    for (const document of documents) {
        const source = asRecord(asRecord(document)?._source);
        if (!source) continue;
        const agentId = cleanText(readPath(source, 'wazuh.agent.id'), 16);
        if (!isOpsAgentId(agentId)) continue;
        const at = parseHitTime(source['@timestamp']);
        if (!at || now - at < 0 || now - at > DISK_LOOKBACK_MS) continue;
        // The location must be df -P; when the decoder fills a location field
        // it has to say so, otherwise the original line itself must.
        const location = cleanText(
            readPath(source, 'protocol.location') ?? readPath(source, 'command.location') ??
                readPath(source, 'wazuh.command.location') ?? readPath(source, 'location'),
            40
        );
        const original = readPath(source, 'event.original');
        if (location && location !== 'df -P') continue;
        if (!location && !(typeof original === 'string' && original.includes('df -P'))) continue;
        const parsed = parseDfLine(original, agentId, at);
        if (!parsed) continue;
        const key = diskIncidentKey(agentId, parsed.mount);
        const existing = best.get(key);
        if (!existing || parsed.at > existing.at) best.set(key, parsed);
    }
    return [...best.values()].sort(
        (a, b) => a.agentId.localeCompare(b.agentId) || a.mount.localeCompare(b.mount)
    );
}

export function diskStatusFor(usedPercent: number): 'ok' | 'warn' | 'incident' {
    if (usedPercent >= DISK_INCIDENT_PERCENT) return 'incident';
    if (usedPercent >= DISK_WARN_PERCENT) return 'warn';
    return 'ok';
}

/** Same growth rules as the Wazuh disk: >=24 h span, first to last sample. */
export function computeDiskDaysUntilFull(
    samples: readonly DiskSample[],
    totalBytes: number | null,
    now: number
): number | null {
    const valid = samples
        .filter(
            sample =>
                isFiniteNumber(sample.at) &&
                isFiniteNumber(sample.usedBytes) &&
                sample.at <= now &&
                now - sample.at <= DISK_SAMPLE_RETENTION_MS &&
                isFiniteNumber(sample.totalBytes) &&
                sample.totalBytes > 0
        )
        .slice()
        .sort((a, b) => a.at - b.at);
    if (valid.length < 2) return null;
    const first = valid[0];
    const last = valid[valid.length - 1];
    const spanMs = last.at - first.at;
    if (spanMs < DAY_MS) return null;
    const bytesPerDay = ((last.usedBytes - first.usedBytes) / spanMs) * DAY_MS;
    if (!(bytesPerDay > 0) || totalBytes === null || totalBytes <= last.usedBytes) return null;
    return Math.ceil((totalBytes - last.usedBytes) / bytesPerDay);
}

/**
 * Hourly samples per mount, 7 days, max 40 mounts per agent (most recent
 * mounts win). One sample per agent+mount+hour; a new sample in the same
 * hour replaces the old one.
 */
export function recordDiskSamples(
    previous: readonly DiskSample[],
    mounts: readonly DeviceDiskMount[],
    now: number
): DiskSample[] {
    const hourStart = Math.floor(now / HOUR_MS) * HOUR_MS;
    const kept = previous.filter(
        sample =>
            !(sample.at >= hourStart && mounts.some(mount => mount.agentId === sample.agentId && mount.mount === sample.mount)) &&
            now - sample.at <= DISK_SAMPLE_RETENTION_MS &&
            isFiniteNumber(sample.at) &&
            isOpsAgentId(sample.agentId)
    );
    const fresh: DiskSample[] = mounts.map(mount => ({
        at: mount.at,
        agentId: mount.agentId,
        mount: mount.mount,
        device: mount.device,
        usedBytes: mount.usedBytes,
        totalBytes: mount.totalBytes,
        usedPercent: mount.usedPercent,
    }));
    let combined = [...kept, ...fresh].sort((a, b) => a.at - b.at);
    // Cap mounts per agent: keep the 40 with the newest sample.
    const byAgent = new Map<string, DiskSample[]>();
    for (const sample of combined) {
        const list = byAgent.get(sample.agentId) ?? [];
        list.push(sample);
        byAgent.set(sample.agentId, list);
    }
    const capped: DiskSample[] = [];
    for (const list of byAgent.values()) {
        const latestByMount = new Map<string, number>();
        for (const sample of list) latestByMount.set(sample.mount, Math.max(latestByMount.get(sample.mount) ?? 0, sample.at));
        const keepMounts = new Set(
            [...latestByMount.entries()].sort((a, b) => b[1] - a[1]).slice(0, DISK_MAX_MOUNTS_PER_AGENT).map(([mount]) => mount)
        );
        capped.push(...list.filter(sample => keepMounts.has(sample.mount)));
    }
    combined = capped.sort((a, b) => a.at - b.at);
    return combined;
}

/** Prunes samples older than 7 days relative to the newest sample. */
export function pruneDiskSamples(samples: readonly DiskSample[]): DiskSample[] {
    if (samples.length === 0) return [];
    const newest = Math.max(...samples.map(sample => sample.at));
    if (!(newest > 0)) return [...samples];
    return samples.filter(sample => newest - sample.at <= DISK_SAMPLE_RETENTION_MS);
}

export interface DiskPlan {
    findings: Finding[];
    resolved: OpsResolved[];
    next: Record<string, DiskIncidentState>;
    /** Latest mounts with the forecast filled in. */
    mounts: DeviceDiskMount[];
}

/**
 * Incidents at >=90 % (medium) and >=95 % (high), one per agent+mount, with
 * hysteresis: resolved below 88 %. Escalation 90 -> 95 emits one refreshed
 * finding so applyFindings raises the severity; de-escalation emits nothing.
 */
export function planDiskIncidents(params: {
    previous: Readonly<Record<string, DiskIncidentState>>;
    mounts: readonly DeviceDiskMount[];
    samples: readonly DiskSample[];
    agents: readonly WazuhAgent[];
    resolveDevice: OpsDeviceResolver;
    now: number;
}): DiskPlan {
    const { previous, agents, resolveDevice, now } = params;
    const agentById = new Map(agents.map(agent => [agent.id, agent]));
    const enriched = params.mounts.map(mount => {
        const mountSamples = params.samples.filter(sample => sample.agentId === mount.agentId && sample.mount === mount.mount);
        return { ...mount, daysUntilFull: computeDiskDaysUntilFull(mountSamples, mount.totalBytes, now) };
    });
    const next: Record<string, DiskIncidentState> = { ...previous };
    const findings: Finding[] = [];
    const resolved: OpsResolved[] = [];
    for (const mount of enriched) {
        const key = diskIncidentKey(mount.agentId, mount.mount);
        const state = next[key];
        const severity: 'medium' | 'high' | null =
            mount.usedPercent >= DISK_HIGH_PERCENT ? 'high' : mount.usedPercent >= DISK_INCIDENT_PERCENT ? 'medium' : null;
        const agent = agentById.get(mount.agentId);
        if (!agent) continue;
        if (severity && (!state?.active || (state.severity === 'medium' && severity === 'high'))) {
            const device = resolveDevice(agent);
            findings.push({
                type: 'diskSpace',
                severity,
                deviceKey: device.key,
                deviceName: device.name,
                ip: device.ip,
                subject: mount.mount,
                details: {
                    agentId: mount.agentId,
                    mount: mount.mount,
                    device: mount.device,
                    kind: mount.kind,
                    usedPercent: mount.usedPercent,
                    ...(mount.daysUntilFull !== null ? { daysUntilFull: mount.daysUntilFull } : {}),
                },
                timeMs: now,
                count: 1,
            });
            next[key] = { active: true, severity, lastPercent: mount.usedPercent, updatedAt: now };
        } else if (state?.active) {
            if (mount.usedPercent < DISK_RESOLVED_BELOW) {
                resolved.push({ type: 'diskSpace', deviceKey: resolveDevice(agent).key, subject: mount.mount });
                next[key] = { active: false, severity: state.severity, lastPercent: mount.usedPercent, updatedAt: now };
            } else {
                next[key] = { ...state, lastPercent: mount.usedPercent, updatedAt: now };
            }
        }
    }
    // State for mounts not seen in this round is kept (no data != resolved).
    return { findings, resolved, next, mounts: enriched };
}

// ==================== silent monitoring ====================

export type SilentFeature = 'docker' | 'fileIntegrity' | 'inventory' | 'rootkit' | 'configCheck';
export type SilentStatus = 'delivering' | 'silent' | 'unknown' | 'off' | 'not_applicable';
export type SilentReason =
    | 'none'
    | 'no_data'
    | 'no_state'
    | 'source_off'
    | 'source_unknown'
    | 'python_module_missing'
    | 'check_unavailable';

export interface SilentCheckDefinition {
    feature: SilentFeature;
    index: string;
    /** Integration term, or null for state indexes (inventory, SCA). */
    integration: string | null;
    /**
     * 'state' indexes hold the current state (one document per item) and have
     * no `@timestamp`, so they are never queried with a time range. 'events'
     * indexes hold timestamped events and are queried for the last 24 h.
     */
    kind: 'events' | 'state';
}

export const SILENT_CHECKS: readonly SilentCheckDefinition[] = [
    { feature: 'docker', index: OPS_EVENTS_INDEX, integration: 'docker', kind: 'events' },
    { feature: 'fileIntegrity', index: OPS_EVENTS_INDEX, integration: 'wazuh-fim', kind: 'events' },
    { feature: 'inventory', index: OPS_INVENTORY_INDEX, integration: null, kind: 'state' },
    { feature: 'rootkit', index: OPS_EVENTS_INDEX, integration: 'wazuh-rootcheck', kind: 'events' },
    { feature: 'configCheck', index: OPS_SCA_INDEX, integration: null, kind: 'state' },
];

/** Second file-integrity source: the current FIM state, not change events. */
export const FIM_STATE_CHECK: SilentCheckDefinition = {
    feature: 'fileIntegrity',
    index: OPS_FIM_STATE_INDEX,
    integration: null,
    kind: 'state',
};

export function isStateCheckDefinition(definition: SilentCheckDefinition): boolean {
    return definition.kind === 'state';
}

export function buildSilentCheckQuery(
    definition: SilentCheckDefinition,
    sinceMs?: number,
    untilMs?: number
): Record<string, unknown> {
    const filters: Record<string, unknown>[] = [];
    // State documents have no `@timestamp`: a range filter would match 0.
    if (!isStateCheckDefinition(definition) && isFiniteNumber(sinceMs) && isFiniteNumber(untilMs)) {
        filters.push({ range: { '@timestamp': { gte: sinceMs, lte: untilMs } } });
    }
    if (!isStateCheckDefinition(definition) && definition.integration) {
        filters.push({ term: { 'wazuh.integration.name': definition.integration } });
    }
    return {
        size: 0,
        query: { bool: { filter: filters } },
        aggs: { by_agent: { terms: { field: 'wazuh.agent.id', size: MAX_AGENTS } } },
    };
}

/** FIM state documents (no time filter: the documents are the current state). */
export function buildFimStateQuery(): Record<string, unknown> {
    return buildSilentCheckQuery(FIM_STATE_CHECK);
}

/** Agents running dockerd, from the current process inventory (no time filter). */
export function buildDockerProcessQuery(): Record<string, unknown> {
    return {
        size: 0,
        query: { bool: { filter: [{ terms: { 'process.name': [DOCKER_PROCESS_NAME] } }] } },
        aggs: { by_agent: { terms: { field: 'wazuh.agent.id', size: MAX_AGENTS } } },
    };
}

/** Agent -> document count in the window. Missing agents count as zero. */
export function parseSilentCheckCounts(raw: unknown): Record<string, number> {
    const byAgent = asRecord(asRecord(asRecord(raw)?.aggregations)?.by_agent);
    const result: Record<string, number> = {};
    for (const item of Array.isArray(byAgent?.buckets) ? byAgent.buckets : []) {
        const bucket = asRecord(item);
        const agentId = keyText(bucket?.key, 16);
        if (!isOpsAgentId(agentId)) continue;
        const count = numericValue(bucket?.doc_count);
        if (count !== null && count >= 0) result[agentId] = Math.trunc(count);
    }
    return result;
}

export interface SilentCheck {
    feature: SilentFeature;
    status: SilentStatus;
    reason: SilentReason;
    /** Integration uuid, only for a silent docker check with a known source. */
    dockerIntegrationId: string | null;
    checkedAt: number;
}

export function emptySilentChecks(): Record<string, SilentCheck[]> {
    return {};
}

/** True only when the agent is a member of the group the settings came from. */
export function isInDefaultGroup(agent: WazuhAgent): boolean {
    return Array.isArray(agent.groups) && agent.groups.includes(DEFAULT_GROUP);
}

function unknownSilentCheck(feature: SilentFeature, now: number): SilentCheck {
    return { feature, status: 'unknown', reason: 'check_unavailable', dockerIntegrationId: null, checkedAt: now };
}

function deliveringSilentCheck(feature: SilentFeature, now: number): SilentCheck {
    return { feature, status: 'delivering', reason: 'none', dockerIntegrationId: null, checkedAt: now };
}

/** Docker reasons, only for devices that actually run dockerd. */
function dockerSilentCheck(
    params: { dockerIntegration: { id: string; enabled: boolean } | null; now: number }
): SilentCheck {
    if (params.dockerIntegration && !params.dockerIntegration.enabled) {
        return { feature: 'docker', status: 'silent', reason: 'source_off', dockerIntegrationId: params.dockerIntegration.id, checkedAt: params.now };
    }
    if (params.dockerIntegration) {
        return { feature: 'docker', status: 'silent', reason: 'python_module_missing', dockerIntegrationId: params.dockerIntegration.id, checkedAt: params.now };
    }
    return { feature: 'docker', status: 'silent', reason: 'source_unknown', dockerIntegrationId: null, checkedAt: params.now };
}

/** Evaluates every switched-on feature of every active agent. */
export function evaluateSilentChecks(params: {
    settings: { docker: boolean; fileIntegrity: boolean; inventory: boolean; rootkit: boolean; configCheck: boolean };
    /** feature -> (agent -> count), or null when that check could not run. */
    countsByFeature: Readonly<Partial<Record<SilentFeature, Readonly<Record<string, number>> | null>>>;
    dockerIntegration: { id: string; enabled: boolean } | null;
    agents: readonly WazuhAgent[];
    now: number;
    /** FIM state documents per agent; null when that query failed. */
    fimStateCounts: Readonly<Record<string, number>> | null;
    /** dockerd documents per agent; null when that query failed. */
    dockerProcessCounts: Readonly<Record<string, number>> | null;
}): Record<string, SilentCheck[]> {
    const result: Record<string, SilentCheck[]> = {};
    for (const agent of params.agents) {
        if (agent.status !== 'active' || !isOpsAgentId(agent.id)) continue;
        // Settings come from group `default` only: judging another group by
        // them would report switches that device does not have.
        if (!isInDefaultGroup(agent)) {
            result[agent.id] = SILENT_CHECKS.map(definition => unknownSilentCheck(definition.feature, params.now));
            continue;
        }
        const checks: SilentCheck[] = [];
        for (const definition of SILENT_CHECKS) {
            if (!params.settings[definition.feature]) {
                checks.push({
                    feature: definition.feature,
                    status: 'off',
                    reason: 'none',
                    dockerIntegrationId: null,
                    checkedAt: params.now,
                });
                continue;
            }
            if (definition.feature === 'fileIntegrity') {
                const eventCounts = params.countsByFeature.fileIntegrity;
                const eventOk = eventCounts !== undefined && eventCounts !== null;
                const eventCount = eventOk ? (eventCounts?.[agent.id] ?? 0) : 0;
                const stateOk = params.fimStateCounts !== null;
                const stateCount = stateOk ? (params.fimStateCounts?.[agent.id] ?? 0) : 0;
                // A quiet device has no FIM events but still delivers state.
                if (eventCount > 0 || stateCount > 0) {
                    checks.push(deliveringSilentCheck('fileIntegrity', params.now));
                } else if (eventOk && stateOk) {
                    // Both sources answered and both are empty.
                    checks.push({ feature: 'fileIntegrity', status: 'silent', reason: 'no_state', dockerIntegrationId: null, checkedAt: params.now });
                } else {
                    // One source failed and the other is 0: cannot tell.
                    checks.push(unknownSilentCheck('fileIntegrity', params.now));
                }
                continue;
            }
            if (definition.feature === 'docker') {
                const counts = params.countsByFeature.docker;
                if (counts === undefined || counts === null) {
                    checks.push(unknownSilentCheck('docker', params.now));
                    continue;
                }
                if ((counts[agent.id] ?? 0) > 0) {
                    checks.push(deliveringSilentCheck('docker', params.now));
                    continue;
                }
                if (params.dockerProcessCounts === null) {
                    checks.push(unknownSilentCheck('docker', params.now));
                } else if ((params.dockerProcessCounts[agent.id] ?? 0) > 0) {
                    checks.push(dockerSilentCheck(params));
                } else {
                    // No dockerd on this device: Docker cannot deliver here.
                    checks.push({ feature: 'docker', status: 'not_applicable', reason: 'none', dockerIntegrationId: null, checkedAt: params.now });
                }
                continue;
            }
            const counts = params.countsByFeature[definition.feature];
            if (counts === undefined || counts === null) {
                checks.push(unknownSilentCheck(definition.feature, params.now));
                continue;
            }
            if ((counts[agent.id] ?? 0) > 0) {
                checks.push(deliveringSilentCheck(definition.feature, params.now));
                continue;
            }
            checks.push({
                feature: definition.feature,
                status: 'silent',
                // State indexes are the current state, not a 24 h window.
                reason: isStateCheckDefinition(definition) ? 'no_state' : 'no_data',
                dockerIntegrationId: null,
                checkedAt: params.now,
            });
        }
        result[agent.id] = checks;
    }
    return result;
}

/** Silent checks of one agent that need attention (hint, not incident). */
export function silentProblems(checks: readonly SilentCheck[]): SilentCheck[] {
    return checks.filter(check => check.status === 'silent');
}

/** One-line overview data: true when any mount warns or an incident is open. */
export function diskWarningLines(
    diskLatest: Readonly<Record<string, readonly DeviceDiskMount[]>>
): Array<{ agentId: string; mount: string; usedPercent: number; kind: DiskMountKind }> {
    const lines: Array<{ agentId: string; mount: string; usedPercent: number; kind: DiskMountKind }> = [];
    for (const mounts of Object.values(diskLatest)) {
        for (const mount of mounts) {
            if (mount.usedPercent >= DISK_WARN_PERCENT) {
                lines.push({ agentId: mount.agentId, mount: mount.mount, usedPercent: mount.usedPercent, kind: mount.kind });
            }
        }
    }
    return lines.sort((a, b) => b.usedPercent - a.usedPercent || a.agentId.localeCompare(b.agentId) || a.mount.localeCompare(b.mount));
}
