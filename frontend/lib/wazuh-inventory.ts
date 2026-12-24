// Device inventory for the "Geräteakte": one agent, one section at a time.
//
// Parsers never throw on malformed indexer answers: wrong types, nulls and
// numeric bucket keys are skipped or cleaned through wazuh-shared. Fetchers
// take an injected search function (index, body) so `node --test` can feed
// fixed answers, exactly like wazuh-groups.ts. Only reading: nothing here
// writes to Wazuh or blocks anything.

import { asRecord, cleanText, isFiniteNumber, keyText, numberOrZero, readPath, textArray } from './wazuh-shared.ts';

export const AGENT_ID_PATTERN = /^\d{1,8}$/;

export type DeviceSearch = (index: string, body: Record<string, unknown>) => Promise<unknown>;

export interface DeviceSectionMeta {
    /** False when the index pattern matched nothing. */
    present: boolean;
    /** True when the answer is partial (timeout, failed shards, capped). */
    incomplete: boolean;
}

export interface DevicePort {
    transport: 'tcp' | 'udp';
    port: number;
    process: string;
    exposure: 'network' | 'local';
    dynamic: boolean;
}

export interface DevicePortsResult extends DeviceSectionMeta {
    ports: DevicePort[];
}

export interface DeviceUser {
    name: string;
    id: string;
    shell: string;
    canLogin: boolean;
    isAdmin: boolean;
    hidden: boolean;
    lastLogin: number | null;
}

export interface DeviceUsersResult extends DeviceSectionMeta {
    users: DeviceUser[];
}

export interface DevicePackage {
    name: string;
    version: string;
}

export interface DevicePackagesResult extends DeviceSectionMeta {
    packages: DevicePackage[];
}

export type DeviceServiceState = 'running' | 'stopped' | 'failed' | 'other';

export interface DeviceService {
    id: string;
    name: string;
    description: string;
    state: DeviceServiceState;
    enabled: boolean | null;
}

export interface DeviceServicesResult extends DeviceSectionMeta {
    services: DeviceService[];
}

export interface DeviceSystemFacts {
    hostname: string;
    os: string;
    kernel: string;
    architecture: string;
    memoryTotalBytes: number | null;
    memoryUsedBytes: number | null;
    cpuName: string;
    cpuCores: number | null;
}

export interface DeviceSystemResult extends DeviceSectionMeta {
    facts: DeviceSystemFacts | null;
}

export interface DeviceLogin {
    user: string;
    /** null = local login (no source address in the event). */
    source: string | null;
    outcome: 'success' | 'failure';
    count: number;
    first: number;
    last: number;
}

export interface DeviceLoginsResult extends DeviceSectionMeta {
    logins: DeviceLogin[];
}

export interface DeviceInventory {
    agentId: string;
    ports: DevicePortsResult;
    users: DeviceUsersResult;
    packages: DevicePackagesResult;
    services: DeviceServicesResult;
    system: DeviceSystemResult;
    logins: DeviceLoginsResult;
}

export const DEVICE_PACKAGES_SIZE = 5000;
export const DEVICE_SERVICES_SIZE = 2000;
export const DEVICE_PORTS_SIZE = 5000;
export const DEVICE_USERS_SIZE = 2000;
export const DEVICE_LOGINS_MAX_ROWS = 100;
export const DEVICE_DYNAMIC_PORT = 32768;

const PORTS_INDEX = 'wazuh-states-inventory-ports*';
const USERS_INDEX = 'wazuh-states-inventory-users*';
const PACKAGES_INDEX = 'wazuh-states-inventory-packages*';
const SERVICES_INDEX = 'wazuh-states-inventory-services*';
const SYSTEM_INDEX = 'wazuh-states-inventory-system*';
const HARDWARE_INDEX = 'wazuh-states-inventory-hardware*';
const EVENTS_INDEX = 'wazuh-events-v5*';
const NETWORKS_INDEX = 'wazuh-states-inventory-networks*';

const DAY_MS = 24 * 60 * 60 * 1000;

// ==================== shared parsing ====================

function indexMeta(root: Record<string, unknown> | null): DeviceSectionMeta {
    const shards = asRecord(root?._shards);
    const total = typeof shards?.total === 'number' ? shards.total : null;
    const failed = typeof shards?.failed === 'number' ? shards.failed : 0;
    const timedOut = root?.timed_out === true;
    const hits = asRecord(root?.hits);
    const hitTotal = asRecord(hits?.total)?.value ?? hits?.total;
    const hitCount = Array.isArray(hits?.hits) ? hits.hits.length : 0;
    const capped =
        typeof hitTotal === 'number' && Number.isFinite(hitTotal) && hitTotal > hitCount;
    return {
        present: total === null ? true : total > 0,
        incomplete: timedOut || failed > 0 || capped,
    };
}

function hitsOf(raw: unknown): Record<string, unknown>[] {
    const root = asRecord(raw);
    const hits = asRecord(root?.hits);
    const documents = Array.isArray(hits?.hits) ? hits.hits : [];
    return documents
        .map(document => asRecord(asRecord(document)?._source))
        .filter((source): source is Record<string, unknown> => !!source);
}

function parseTimeValue(value: unknown): number | null {
    if (typeof value !== 'string' || !value.trim()) return null;
    const time = Date.parse(value);
    return Number.isFinite(time) && time > 0 ? time : null;
}

function aggTime(value: unknown): number {
    const data = asRecord(value);
    if (!data) return 0;
    if (isFiniteNumber(data.value)) return Math.trunc(data.value);
    const text = typeof data.value_as_string === 'string' ? data.value_as_string : '';
    const time = Date.parse(text);
    return Number.isFinite(time) && time > 0 ? time : 0;
}

function bucketsOf(value: unknown): Record<string, unknown>[] {
    const buckets = asRecord(value)?.buckets;
    return Array.isArray(buckets)
        ? buckets.map(asRecord).filter((bucket): bucket is Record<string, unknown> => !!bucket)
        : [];
}

function sumOther(value: unknown): number {
    const agg = asRecord(value);
    return typeof agg?.sum_other_doc_count === 'number' ? agg.sum_other_doc_count : 0;
}

function byteOrNull(value: unknown): number | null {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0
        ? Math.trunc(value)
        : null;
}

function requireAgentId(agentId: string): void {
    if (!AGENT_ID_PATTERN.test(agentId)) throw new Error('invalid_id');
}

function agentFilter(agentId: string): Record<string, unknown>[] {
    return [{ term: { 'wazuh.agent.id': agentId } }];
}

function termInsensitive(field: string, value: string): Record<string, unknown> {
    return { term: { [field]: { value, case_insensitive: true } } };
}

// ==================== ports ====================

function isLoopbackAddress(address: string): boolean {
    const text = address.trim().toLowerCase().replace(/^\[|\]$/g, '');
    if (text === '::1' || text === '0:0:0:0:0:0:0:1') return true;
    const parts = text.split('.');
    if (parts.length !== 4) return false;
    if (parts[0] !== '127') return false;
    return parts.every(part => /^\d{1,3}$/.test(part) && Number(part) <= 255);
}

function isContainerBridgeAddress(address: string): boolean {
    const text = address.trim().toLowerCase().replace(/^\[|\]$/g, '');
    const parts = text.split('.');
    if (parts.length === 4 && parts.every(part => /^\d{1,3}$/.test(part))) {
        const first = Number(parts[0]);
        const second = Number(parts[1]);
        // Docker / container bridges: 172.16.0.0/12, plus private ranges
        // handed to containers. They are network, never "local only".
        if (first === 10 || first === 172 && second >= 16 && second <= 31 || first === 192 && second === 168) {
            return true;
        }
    }
    if (text.startsWith('fd') && text.includes(':')) return true; // unique-local IPv6
    return false;
}

export function portExposure(addresses: readonly string[]): 'network' | 'local' {
    if (addresses.length === 0) return 'network';
    if (addresses.some(isContainerBridgeAddress)) return 'network';
    return addresses.every(isLoopbackAddress) ? 'local' : 'network';
}

function portNumber(value: unknown): number | null {
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    const port = Math.trunc(value);
    return port >= 1 && port <= 65535 ? port : null;
}

export function parsePortsResponse(raw: unknown): DevicePortsResult {
    const root = asRecord(raw);
    const meta = indexMeta(root);
    const merged = new Map<string, DevicePort>();
    for (const source of hitsOf(raw)) {
        const port = portNumber(readPath(source, 'source.port'));
        if (port === null) continue;
        const transportText = cleanText(readPath(source, 'network.transport'), 20).toLowerCase();
        const transport =
            transportText === 'tcp' || transportText === 'tcp6'
                ? 'tcp'
                : transportText === 'udp' || transportText === 'udp6'
                  ? 'udp'
                  : null;
        if (!transport) continue;
        if (transport === 'tcp') {
            const state = cleanText(readPath(source, 'interface.state'), 20).toLowerCase();
            if (state !== 'listening') continue;
        } else {
            const destination = readPath(source, 'destination.port');
            if (destination !== 0) continue;
        }
        const addresses = textArray(readPath(source, 'source.ip'), 64);
        const process = cleanText(readPath(source, 'process.name'), 120);
        const key = `${transport}:${port}`;
        const existing = merged.get(key);
        if (!existing) {
            merged.set(key, {
                transport,
                port,
                process,
                exposure: portExposure(addresses),
                dynamic: port >= DEVICE_DYNAMIC_PORT,
            });
        } else {
            // Order-independent merge: one network document wins over local,
            // and the process is the smallest non-empty name seen.
            if (portExposure(addresses) === 'network') existing.exposure = 'network';
            if (process && (!existing.process || process < existing.process)) {
                existing.process = process;
            }
        }
    }
    const ports: DevicePort[] = [...merged.values()].map(entry => ({
        transport: entry.transport,
        port: entry.port,
        process: entry.process,
        exposure: entry.exposure,
        dynamic: entry.dynamic,
    }));
    ports.sort(
        (a, b) =>
            Number(a.exposure === 'local') - Number(b.exposure === 'local') ||
            a.port - b.port ||
            (a.transport === b.transport ? 0 : a.transport === 'tcp' ? -1 : 1)
    );
    return { ...meta, ports };
}

export function buildPortsQuery(agentId: string): Record<string, unknown> {
    return {
        size: DEVICE_PORTS_SIZE,
        _source: ['source.ip', 'source.port', 'network.transport', 'interface.state', 'destination.port', 'process.name', 'process.pid'],
        query: { bool: { filter: agentFilter(agentId) } },
    };
}

export async function fetchDevicePorts(
    search: DeviceSearch,
    agentId: string
): Promise<DevicePortsResult> {
    requireAgentId(agentId);
    return parsePortsResponse(await search(PORTS_INDEX, buildPortsQuery(agentId)));
}

// ==================== users ====================

const NO_LOGIN_BASENAMES = new Set(['nologin', 'false', 'sync', 'shutdown', 'halt']);
const ADMIN_GROUPS = new Set([
    'sudo',
    'wheel',
    'admin',
    'docker',
    'administrators',
    'administratoren',
]);

export function userCanLogin(shell: unknown): boolean {
    // Missing, null or empty shell: a Windows account, or on Linux the
    // default shell. Live documents carry every field with value null when
    // unknown, so only a concrete no-login shell blocks login.
    if (typeof shell !== 'string') return true;
    const text = shell.trim();
    if (!text) return true;
    const basename = text.split(/[\\/]/).pop()?.toLowerCase() ?? '';
    return !NO_LOGIN_BASENAMES.has(basename);
}

export function parseUsersResponse(raw: unknown): DeviceUsersResult {
    const root = asRecord(raw);
    const meta = indexMeta(root);
    const users: DeviceUser[] = [];
    for (const source of hitsOf(raw)) {
        const user = asRecord(source.user);
        if (!user) continue;
        const name = cleanText(user.name, 120);
        if (!name) continue;
        const shell = cleanText(user.shell, 120);
        const groups = textArray(user.groups, 80);
        users.push({
            name,
            id: keyText(user.id, 20),
            shell,
            canLogin: userCanLogin(user.shell),
            isAdmin: keyText(user.id, 20) === '0' || groups.some(group => ADMIN_GROUPS.has(group.toLowerCase())),
            hidden: user.is_hidden === true,
            lastLogin: parseTimeValue(typeof user.last_login === 'string' ? user.last_login : undefined),
        });
    }
    // Duplicate names (same account in several documents) resolve
    // deterministically, so document order never changes the result.
    users.sort(
        (a, b) =>
            Number(b.canLogin) - Number(a.canLogin) ||
            Number(b.isAdmin) - Number(a.isAdmin) ||
            a.name.localeCompare(b.name) ||
            a.id.localeCompare(b.id) ||
            a.shell.localeCompare(b.shell) ||
            (b.lastLogin ?? 0) - (a.lastLogin ?? 0)
    );
    const deduped: DeviceUser[] = [];
    const seenNames = new Set<string>();
    for (const user of users) {
        if (seenNames.has(user.name)) continue;
        seenNames.add(user.name);
        deduped.push(user);
    }
    return { ...meta, users: deduped };
}

export function buildUsersQuery(agentId: string): Record<string, unknown> {
    return {
        size: DEVICE_USERS_SIZE,
        _source: ['user.name', 'user.id', 'user.shell', 'user.groups', 'user.is_hidden', 'user.last_login'],
        query: { bool: { filter: agentFilter(agentId) } },
    };
}

export async function fetchDeviceUsers(
    search: DeviceSearch,
    agentId: string
): Promise<DeviceUsersResult> {
    requireAgentId(agentId);
    return parseUsersResponse(await search(USERS_INDEX, buildUsersQuery(agentId)));
}

// ==================== packages ====================

export function parsePackagesResponse(raw: unknown): DevicePackagesResult {
    const root = asRecord(raw);
    const meta = indexMeta(root);
    // One name can carry several distinct versions (several environments,
    // several architectures) in unstable document order. Keep all of them,
    // sorted, so the stored value never flaps between rounds.
    const versionsByName = new Map<string, Set<string>>();
    for (const source of hitsOf(raw)) {
        const name = cleanText(readPath(source, 'package.name'), 200);
        if (!name) continue;
        const version = cleanText(readPath(source, 'package.version'), 120);
        const versions = versionsByName.get(name) ?? new Set<string>();
        versions.add(version);
        versionsByName.set(name, versions);
    }
    const packages: DevicePackage[] = [...versionsByName.entries()]
        .map(([name, versions]) => {
            const distinct = [...versions];
            const emptyIndex = distinct.indexOf('');
            if (distinct.length > 1 && emptyIndex >= 0) distinct.splice(emptyIndex, 1);
            distinct.sort((a, b) => a.localeCompare(b));
            const shown = distinct.slice(0, 5);
            return {
                name,
                version: shown.join(', ') + (distinct.length > 5 ? ', …' : ''),
            };
        })
        .sort((a, b) => a.name.localeCompare(b.name));
    return { ...meta, packages };
}

export function buildPackagesQuery(agentId: string): Record<string, unknown> {
    return {
        size: DEVICE_PACKAGES_SIZE,
        _source: ['package.name', 'package.version'],
        query: { bool: { filter: agentFilter(agentId) } },
    };
}

export async function fetchDevicePackages(
    search: DeviceSearch,
    agentId: string
): Promise<DevicePackagesResult> {
    requireAgentId(agentId);
    return parsePackagesResponse(await search(PACKAGES_INDEX, buildPackagesQuery(agentId)));
}

// ==================== services ====================

function serviceState(value: unknown): DeviceServiceState {
    const text = cleanText(value, 20).toLowerCase();
    if (text === 'active' || text === 'running') return 'running';
    if (text === 'inactive' || text === 'stopped') return 'stopped';
    if (text === 'failed') return 'failed';
    return 'other';
}

/** Live data carries `enabled` as a string ("enabled", "static", ...). */
export function parseServiceEnabled(value: unknown): boolean | null {
    if (typeof value === 'boolean') return value;
    const text = typeof value === 'string' ? value.trim().toLowerCase() : '';
    if (text === 'enabled' || text === 'enabled-runtime') return true;
    if (text === 'disabled' || text === 'masked') return false;
    return null;
}

export function parseServicesResponse(raw: unknown): DeviceServicesResult {
    const root = asRecord(raw);
    const meta = indexMeta(root);
    const services: DeviceService[] = [];
    for (const source of hitsOf(raw)) {
        const id = cleanText(readPath(source, 'service.id'), 120);
        const name = cleanText(readPath(source, 'service.name'), 200);
        if (!id && !name) continue;
        services.push({
            id,
            name,
            description: cleanText(readPath(source, 'service.description'), 300),
            state: serviceState(readPath(source, 'service.state')),
            enabled: parseServiceEnabled(readPath(source, 'service.enabled')),
        });
    }
    // Deterministic order, then one entry per id/name (order-independent).
    const stateRank: Record<DeviceServiceState, number> = {
        failed: 0,
        running: 1,
        stopped: 2,
        other: 3,
    };
    services.sort(
        (a, b) =>
            a.name.localeCompare(b.name) ||
            a.id.localeCompare(b.id) ||
            stateRank[a.state] - stateRank[b.state] ||
            Number(b.enabled === true) - Number(a.enabled === true) ||
            a.description.localeCompare(b.description)
    );
    const deduped: DeviceService[] = [];
    const seenKeys = new Set<string>();
    for (const service of services) {
        const key = service.id || service.name;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        deduped.push(service);
    }
    return { ...meta, services: deduped };
}

export function buildServicesQuery(agentId: string): Record<string, unknown> {
    return {
        size: DEVICE_SERVICES_SIZE,
        _source: ['service.id', 'service.name', 'service.description', 'service.state', 'service.sub_state', 'service.enabled'],
        query: { bool: { filter: agentFilter(agentId) } },
    };
}

export async function fetchDeviceServices(
    search: DeviceSearch,
    agentId: string
): Promise<DeviceServicesResult> {
    requireAgentId(agentId);
    return parseServicesResponse(await search(SERVICES_INDEX, buildServicesQuery(agentId)));
}

// ==================== system + hardware ====================

export function parseSystemResponse(raw: unknown): DeviceSystemResult {
    const root = asRecord(raw);
    const meta = indexMeta(root);
    const sources = hitsOf(raw);
    if (sources.length === 0) return { ...meta, facts: null };
    // Prefer the most complete document; ties break on the hostname so the
    // choice never depends on document order.
    const source = sources.slice().sort((a, b) => {
        const score = (entry: Record<string, unknown>): number =>
            Number(!!cleanText(readPath(entry, 'host.hostname'), 200)) +
            Number(!!cleanText(readPath(entry, 'host.os.kernel'), 120));
        return (
            score(b) - score(a) ||
            cleanText(readPath(a, 'host.hostname'), 200).localeCompare(
                cleanText(readPath(b, 'host.hostname'), 200)
            )
        );
    })[0];
    return {
        ...meta,
        facts: {
            hostname: cleanText(readPath(source, 'host.hostname'), 200),
            os: cleanText(readPath(source, 'host.os.full'), 300),
            kernel: cleanText(readPath(source, 'host.os.kernel'), 120),
            architecture: cleanText(readPath(source, 'host.architecture'), 60),
            memoryTotalBytes: null,
            memoryUsedBytes: null,
            cpuName: '',
            cpuCores: null,
        },
    };
}

export function parseHardwareResponse(raw: unknown): DeviceSectionMeta & {
    memoryTotalBytes: number | null;
    memoryUsedBytes: number | null;
    cpuName: string;
    cpuCores: number | null;
} {
    const root = asRecord(raw);
    const sources = hitsOf(raw);
    const source = sources.slice().sort((a, b) => {
        const score = (entry: Record<string, unknown>): number =>
            Number(byteOrNull(readPath(entry, 'host.memory.total')) !== null) +
            Number(byteOrNull(readPath(entry, 'host.cpu.cores')) !== null);
        return (
            score(b) - score(a) ||
            cleanText(readPath(a, 'host.cpu.name'), 200).localeCompare(
                cleanText(readPath(b, 'host.cpu.name'), 200)
            )
        );
    })[0];
    return {
        ...indexMeta(root),
        memoryTotalBytes: source ? byteOrNull(readPath(source, 'host.memory.total')) : null,
        memoryUsedBytes: source ? byteOrNull(readPath(source, 'host.memory.used')) : null,
        cpuName: source ? cleanText(readPath(source, 'host.cpu.name'), 200) : '',
        cpuCores: source ? byteOrNull(readPath(source, 'host.cpu.cores')) : null,
    };
}

export function buildSystemQuery(agentId: string): Record<string, unknown> {
    return {
        size: 10,
        _source: ['host.hostname', 'host.os.full', 'host.os.kernel', 'host.architecture'],
        query: { bool: { filter: agentFilter(agentId) } },
    };
}

export function buildHardwareQuery(agentId: string): Record<string, unknown> {
    return {
        size: 10,
        _source: ['host.memory.total', 'host.memory.used', 'host.cpu.name', 'host.cpu.cores'],
        query: { bool: { filter: agentFilter(agentId) } },
    };
}

export async function fetchDeviceSystemFacts(
    search: DeviceSearch,
    agentId: string
): Promise<DeviceSystemResult> {
    requireAgentId(agentId);
    return parseSystemResponse(await search(SYSTEM_INDEX, buildSystemQuery(agentId)));
}

export async function fetchDeviceHardware(
    search: DeviceSearch,
    agentId: string
): Promise<DeviceSectionMeta & {
    memoryTotalBytes: number | null;
    memoryUsedBytes: number | null;
    cpuName: string;
    cpuCores: number | null;
}> {
    requireAgentId(agentId);
    return parseHardwareResponse(await search(HARDWARE_INDEX, buildHardwareQuery(agentId)));
}

export async function fetchDeviceSystem(
    search: DeviceSearch,
    agentId: string
): Promise<DeviceSystemResult> {
    requireAgentId(agentId);
    const [systemResult, hardwareResult] = await Promise.allSettled([
        fetchDeviceSystemFacts(search, agentId),
        fetchDeviceHardware(search, agentId),
    ]);
    const system =
        systemResult.status === 'fulfilled'
            ? systemResult.value
            : { present: false, incomplete: false, facts: null as DeviceSystemFacts | null };
    const hardware = hardwareResult.status === 'fulfilled' ? hardwareResult.value : null;
    if (!hardware) return system;
    if (!system.facts) {
        // Hardware alone still tells something; keep present from either.
        if (!hardware.present) return system;
        return {
            present: hardware.present,
            incomplete: system.incomplete || hardware.incomplete,
            facts: {
                hostname: '',
                os: '',
                kernel: '',
                architecture: '',
                memoryTotalBytes: hardware.memoryTotalBytes,
                memoryUsedBytes: hardware.memoryUsedBytes,
                cpuName: hardware.cpuName,
                cpuCores: hardware.cpuCores,
            },
        };
    }
    return {
        present: system.present || hardware.present,
        incomplete: system.incomplete || hardware.incomplete,
        facts: {
            ...system.facts,
            memoryTotalBytes: hardware.memoryTotalBytes,
            memoryUsedBytes: hardware.memoryUsedBytes,
            cpuName: hardware.cpuName,
            cpuCores: hardware.cpuCores,
        },
    };
}

// ==================== logins (events only) ====================

// source.ip is an ip field: a text placeholder makes every shard fail.
const LOCAL_SOURCE = '0.0.0.0';

export function buildLoginsQuery(agentId: string, sinceMs: number, untilMs: number): Record<string, unknown> {
    return {
        size: 0,
        track_total_hits: false,
        query: {
            bool: {
                filter: [
                    { range: { '@timestamp': { gte: sinceMs, lte: untilMs } } },
                    termInsensitive('event.category', 'authentication'),
                    termInsensitive('event.action', 'logged-in'),
                    ...agentFilter(agentId),
                ],
            },
        },
        aggs: {
            by_user: {
                terms: { field: 'user.name', size: 100 },
                aggs: {
                    by_source: {
                        terms: { field: 'source.ip', size: 20, missing: LOCAL_SOURCE },
                        aggs: {
                            by_outcome: {
                                terms: { field: 'event.outcome', size: 2 },
                                aggs: {
                                    first: { min: { field: '@timestamp' } },
                                    last: { max: { field: '@timestamp' } },
                                },
                            },
                        },
                    },
                },
            },
        },
    };
}

export function parseLoginsResponse(raw: unknown): DeviceLoginsResult {
    const root = asRecord(raw);
    const meta = indexMeta(root);
    const byUser = asRecord(asRecord(root?.aggregations)?.by_user);
    let incomplete = meta.incomplete || sumOther(byUser) > 0;
    const logins: DeviceLogin[] = [];
    for (const userBucket of bucketsOf(byUser)) {
        const user = keyText(userBucket.key, 120);
        if (!user) continue;
        const bySource = asRecord(userBucket.by_source);
        if (sumOther(bySource) > 0) incomplete = true;
        for (const sourceBucket of bucketsOf(bySource)) {
            const sourceKey = keyText(sourceBucket.key, 64);
            const source = sourceKey === LOCAL_SOURCE ? null : sourceKey || null;
            const byOutcome = asRecord(sourceBucket.by_outcome);
            if (sumOther(byOutcome) > 0) incomplete = true;
            for (const outcomeBucket of bucketsOf(byOutcome)) {
                const outcome = keyText(outcomeBucket.key, 20).toLowerCase();
                if (outcome !== 'success' && outcome !== 'failure') continue;
                logins.push({
                    user,
                    source,
                    outcome,
                    count: numberOrZero(outcomeBucket.doc_count),
                    first: aggTime(outcomeBucket.first),
                    last: aggTime(outcomeBucket.last),
                });
            }
        }
    }
    logins.sort(
        (a, b) =>
            Number(b.outcome === 'failure') - Number(a.outcome === 'failure') ||
            b.last - a.last ||
            a.first - b.first ||
            a.user.localeCompare(b.user) ||
            String(a.source ?? '').localeCompare(String(b.source ?? ''))
    );
    return { present: meta.present, incomplete, logins: logins.slice(0, DEVICE_LOGINS_MAX_ROWS) };
}

export async function fetchDeviceLogins(
    search: DeviceSearch,
    agentId: string,
    now: number = Date.now()
): Promise<DeviceLoginsResult> {
    requireAgentId(agentId);
    const raw = await search(EVENTS_INDEX, buildLoginsQuery(agentId, now - 7 * DAY_MS, now));
    return parseLoginsResponse(raw);
}

// ==================== login events (raw documents) ====================

/**
 * One raw authentication event. Unlike the aggregated logins above this
 * carries the document id and index, which a Wazuh active response needs to
 * re-read the finding server-side.
 */
export interface DeviceLoginEvent {
    index: string;
    id: string;
    time: number;
    user: string;
    /** null = local login (no source address in the event). */
    source: string | null;
    outcome: 'success' | 'failure';
}

export const DEVICE_LOGIN_EVENTS_SIZE = 50;

export function buildLoginEventsQuery(
    agentId: string,
    sinceMs: number,
    untilMs: number
): Record<string, unknown> {
    return {
        size: DEVICE_LOGIN_EVENTS_SIZE,
        _source: ['@timestamp', 'user.name', 'source.ip', 'event.outcome'],
        sort: [{ '@timestamp': { order: 'desc', unmapped_type: 'date' } }],
        query: {
            bool: {
                filter: [
                    { range: { '@timestamp': { gte: sinceMs, lte: untilMs } } },
                    termInsensitive('event.category', 'authentication'),
                    termInsensitive('event.action', 'logged-in'),
                    ...agentFilter(agentId),
                ],
            },
        },
    };
}

export function parseLoginEventsResponse(raw: unknown): DeviceLoginEvent[] {
    const root = asRecord(raw);
    const documents = Array.isArray(asRecord(root?.hits)?.hits)
        ? (asRecord(root?.hits)?.hits as unknown[])
        : [];
    const events: DeviceLoginEvent[] = [];
    for (const document of documents) {
        const row = asRecord(document);
        const source = asRecord(row?._source);
        if (!row || !source) continue;
        const id = cleanText(row._id, 120);
        const index = cleanText(row._index, 120);
        const user = cleanText(readPath(source, 'user.name'), 120);
        const outcome = cleanText(readPath(source, 'event.outcome'), 20).toLowerCase();
        if (!id || !index || !user || (outcome !== 'success' && outcome !== 'failure')) continue;
        const sourceIp = cleanText(readPath(source, 'source.ip'), 64);
        const time = parseTimeValue(
            typeof source['@timestamp'] === 'string' ? source['@timestamp'] : undefined
        );
        events.push({
            index,
            id,
            time: time ?? 0,
            user,
            source: sourceIp || null,
            outcome,
        });
    }
    events.sort((a, b) => b.time - a.time);
    return events.slice(0, DEVICE_LOGIN_EVENTS_SIZE);
}

// ==================== agent network addresses (all agents) ====================

/**
 * Every address of every Wazuh agent (field `network.ip`). A composite
 * aggregation collects up to 1000 distinct values; the caller fails closed
 * when the query fails.
 */
export const AGENT_NETWORKS_MAX = 1000;

export function buildAgentNetworksQuery(): Record<string, unknown> {
    return {
        size: 0,
        aggs: {
            networks: {
                composite: {
                    sources: [{ network_ip: { terms: { field: 'network.ip' } } }],
                    size: AGENT_NETWORKS_MAX,
                },
            },
        },
    };
}

export function parseAgentNetworksResponse(raw: unknown): string[] {
    const root = asRecord(raw);
    const shards = asRecord(root?._shards);
    if (typeof shards?.failed === 'number' && shards.failed > 0) {
        throw new Error('agent networks query had failed shards');
    }
    const buckets = Array.isArray(asRecord(asRecord(root?.aggregations)?.networks)?.buckets)
        ? (asRecord(asRecord(root?.aggregations)?.networks)?.buckets as unknown[])
        : null;
    if (!buckets) throw new Error('agent networks query returned no aggregation');
    const addresses: string[] = [];
    for (const bucket of buckets) {
        const key = asRecord(asRecord(bucket)?.key);
        const address = keyText(key?.network_ip, 64);
        if (address && !addresses.includes(address)) addresses.push(address);
    }
    return addresses;
}

export async function fetchAgentNetworkAddresses(
    search: DeviceSearch
): Promise<string[]> {
    return parseAgentNetworksResponse(await search(NETWORKS_INDEX, buildAgentNetworksQuery()));
}

export async function fetchDeviceLoginEvents(
    search: DeviceSearch,
    agentId: string,
    now: number = Date.now()
): Promise<DeviceLoginEvent[]> {
    requireAgentId(agentId);
    return parseLoginEventsResponse(
        await search(EVENTS_INDEX, buildLoginEventsQuery(agentId, now - 7 * DAY_MS, now))
    );
}

// ==================== running kernels (all agents) ====================

export function buildRunningKernelsQuery(): Record<string, unknown> {
    return {
        size: 0,
        track_total_hits: false,
        query: { bool: { filter: [] } },
        aggs: {
            by_agent: {
                terms: { field: 'wazuh.agent.id', size: 5000 },
                aggs: {
                    kernel: {
                        top_hits: { size: 1, _source: ['host.os.kernel'] },
                    },
                },
            },
        },
    };
}

export function parseRunningKernels(raw: unknown): Record<string, string> {
    const byAgent = asRecord(asRecord(asRecord(raw)?.aggregations)?.by_agent);
    const result: Record<string, string> = {};
    for (const bucket of bucketsOf(byAgent)) {
        const agentId = keyText(bucket.key, 8);
        if (!AGENT_ID_PATTERN.test(agentId)) continue;
        const topHits = asRecord(bucket.kernel);
        const hitsRecord = asRecord(topHits?.hits);
        const hits: unknown[] = Array.isArray(hitsRecord?.hits) ? hitsRecord.hits : [];
        const source = asRecord(asRecord(hits[0])?._source);
        const kernel = cleanText(readPath(source, 'host.os.kernel'), 120);
        if (kernel) result[agentId] = kernel;
    }
    return result;
}

export async function fetchRunningKernels(search: DeviceSearch): Promise<Record<string, string>> {
    return parseRunningKernels(await search(SYSTEM_INDEX, buildRunningKernelsQuery()));
}

// ==================== whole inventory ====================

function emptyPorts(): DevicePortsResult {
    return { present: false, incomplete: false, ports: [] };
}
function emptyUsers(): DeviceUsersResult {
    return { present: false, incomplete: false, users: [] };
}
function emptyPackages(): DevicePackagesResult {
    return { present: false, incomplete: false, packages: [] };
}
function emptyServices(): DeviceServicesResult {
    return { present: false, incomplete: false, services: [] };
}
function emptySystem(): DeviceSystemResult {
    return { present: false, incomplete: false, facts: null };
}
function emptyLogins(): DeviceLoginsResult {
    return { present: false, incomplete: false, logins: [] };
}

export async function fetchDeviceInventory(
    search: DeviceSearch,
    agentId: string,
    now: number = Date.now()
): Promise<DeviceInventory> {
    requireAgentId(agentId);
    const [ports, users, packages, services, system, logins] = await Promise.allSettled([
        fetchDevicePorts(search, agentId),
        fetchDeviceUsers(search, agentId),
        fetchDevicePackages(search, agentId),
        fetchDeviceServices(search, agentId),
        fetchDeviceSystem(search, agentId),
        fetchDeviceLogins(search, agentId, now),
    ]);
    return {
        agentId,
        ports: ports.status === 'fulfilled' ? ports.value : emptyPorts(),
        users: users.status === 'fulfilled' ? users.value : emptyUsers(),
        packages: packages.status === 'fulfilled' ? packages.value : emptyPackages(),
        services: services.status === 'fulfilled' ? services.value : emptyServices(),
        system: system.status === 'fulfilled' ? system.value : emptySystem(),
        logins: logins.status === 'fulfilled' ? logins.value : emptyLogins(),
    };
}

/** Plain case-insensitive substring filtering, never passed into a query. */
export function filterDevicePackages(
    packages: readonly DevicePackage[],
    query: string
): DevicePackage[] {
    const needle = query.slice(0, 80).trim().toLowerCase();
    const matches = needle
        ? packages.filter(pkg => pkg.name.toLowerCase().includes(needle) || pkg.version.toLowerCase().includes(needle))
        : [...packages];
    return matches.slice(0, 100);
}

export function filterDeviceServices(
    services: readonly DeviceService[],
    query: string
): DeviceService[] {
    const needle = query.slice(0, 80).trim().toLowerCase();
    const matches = needle
        ? services.filter(
              service =>
                  service.name.toLowerCase().includes(needle) ||
                  service.id.toLowerCase().includes(needle) ||
                  service.description.toLowerCase().includes(needle)
          )
        : [...services];
    return matches.slice(0, 100);
}
