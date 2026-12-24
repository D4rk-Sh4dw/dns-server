// Persistent "Geräteakte" state: what was last seen for each Wazuh agent.
//
// Same data volume, 0600 temp+rename, promise lock and .corrupt handling as
// wazuh-insights-state.ts. A corrupt file is archived, never silently
// overwritten with data from a partially broken answer. The dashboard only
// records here; it never writes to Wazuh.

import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';

import { asRecord, cleanText, isFiniteNumber } from './wazuh-shared.ts';

export const DEVICE_CHANGE_KINDS = [
    'port_opened',
    'port_closed',
    'user_added',
    'user_removed',
    'user_became_admin',
    'software_added',
    'software_removed',
    'software_updated',
    'service_added',
    'service_failed',
] as const;
export type DeviceChangeKind = (typeof DEVICE_CHANGE_KINDS)[number];

export interface DeviceChange {
    at: number;
    kind: DeviceChangeKind;
    label: string;
    detail: string;
}

export interface DevicePortState {
    firstSeen: number;
    lastSeen: number;
    process: string;
    exposure: 'network' | 'local';
    /** When the port was first absent after being seen; null while present. */
    absentSince: number | null;
}

export interface DeviceUserState {
    id: string;
    isAdmin: boolean;
    canLogin: boolean;
    firstSeen: number;
    lastSeen: number;
}

export interface DeviceServiceState {
    name: string;
    state: string;
    enabled: boolean | null;
    firstSeen: number;
    lastSeen: number;
}

export interface DeviceAgentState {
    learningSince: number;
    lastSeen: number;
    lastCheckedAt: number;
    ports: Record<string, DevicePortState>;
    users: Record<string, DeviceUserState>;
    packages: Record<string, string>;
    services: Record<string, DeviceServiceState>;
    changes: DeviceChange[];
}

export interface WazuhDeviceState {
    version: 1;
    agents: Record<string, DeviceAgentState>;
}

export const MAX_DEVICE_CHANGES = 500;
export const MAX_DEVICE_AGENTS = 200;
export const DEVICE_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
export const DEVICE_LEARNING_MS = 24 * 60 * 60 * 1000;

const DOCKER_STATE_PATH = '/app/data_mount/wazuh-devices.json';
const AGENT_ID = /^\d{1,8}$/;
const PORT_KEY = /^(tcp|udp):(\d{1,5})$/;

export function getWazuhDeviceStatePath(): string {
    if (typeof window !== 'undefined') {
        throw new Error('Wazuh device state can only be accessed server-side');
    }
    if (existsSync('/app/data_mount')) return DOCKER_STATE_PATH;
    return path.resolve(process.cwd(), '..', 'data', 'wazuh-devices.json');
}

export function emptyWazuhDeviceState(): WazuhDeviceState {
    return { version: 1, agents: {} };
}

export function emptyDeviceAgentState(learningSince: number, now: number): DeviceAgentState {
    return {
        learningSince,
        lastSeen: now,
        lastCheckedAt: now,
        ports: {},
        users: {},
        packages: {},
        services: {},
        changes: [],
    };
}

function isTime(value: unknown): value is number {
    return isFiniteNumber(value) && value > 0;
}

function parseChange(value: unknown): DeviceChange | null {
    const data = asRecord(value);
    if (!data || !isTime(data.at)) return null;
    const kind = cleanText(data.kind, 40);
    if (!(DEVICE_CHANGE_KINDS as readonly string[]).includes(kind)) return null;
    const label = cleanText(data.label, 200);
    if (!label) return null;
    return { at: data.at, kind: kind as DeviceChangeKind, label, detail: cleanText(data.detail, 200) };
}

function parsePortState(value: unknown): DevicePortState | null {
    const data = asRecord(value);
    if (!data || !isTime(data.firstSeen) || !isTime(data.lastSeen)) return null;
    const exposure = data.exposure === 'local' ? 'local' : data.exposure === 'network' ? 'network' : null;
    if (!exposure) return null;
    return {
        firstSeen: data.firstSeen,
        lastSeen: data.lastSeen,
        process: cleanText(data.process, 120),
        exposure,
        absentSince: isTime(data.absentSince) ? data.absentSince : null,
    };
}

function parseUserState(value: unknown): DeviceUserState | null {
    const data = asRecord(value);
    if (!data || !isTime(data.firstSeen) || !isTime(data.lastSeen)) return null;
    return {
        id: cleanText(data.id, 20),
        isAdmin: data.isAdmin === true,
        canLogin: data.canLogin === true,
        firstSeen: data.firstSeen,
        lastSeen: data.lastSeen,
    };
}

function parseServiceState(value: unknown): DeviceServiceState | null {
    const data = asRecord(value);
    if (!data || !isTime(data.firstSeen) || !isTime(data.lastSeen)) return null;
    return {
        name: cleanText(data.name, 200),
        state: cleanText(data.state, 20),
        enabled: typeof data.enabled === 'boolean' ? data.enabled : null,
        firstSeen: data.firstSeen,
        lastSeen: data.lastSeen,
    };
}

/** Strict restore: anything malformed is dropped, never guessed. */
export function restoreWazuhDeviceState(raw: unknown): WazuhDeviceState {
    const data = asRecord(raw);
    if (!data || data.version !== 1) return emptyWazuhDeviceState();
    const agents: Record<string, DeviceAgentState> = {};
    const source = asRecord(data.agents);
    if (!source) return emptyWazuhDeviceState();
    for (const [agentId, value] of Object.entries(source)) {
        if (!AGENT_ID.test(agentId)) continue;
        const entry = asRecord(value);
        if (!entry || !isTime(entry.learningSince) || !isTime(entry.lastSeen)) continue;
        const ports: Record<string, DevicePortState> = {};
        const rawPorts = asRecord(entry.ports);
        if (rawPorts) {
            for (const [key, portValue] of Object.entries(rawPorts)) {
                const match = PORT_KEY.exec(key);
                const portNumber = match ? Number(match[2]) : 0;
                if (!match || portNumber < 1 || portNumber > 65535) continue;
                const parsed = parsePortState(portValue);
                if (parsed) ports[key] = parsed;
            }
        }
        const users: Record<string, DeviceUserState> = {};
        const rawUsers = asRecord(entry.users);
        if (rawUsers) {
            for (const [name, userValue] of Object.entries(rawUsers)) {
                const cleaned = cleanText(name, 120);
                if (!cleaned || cleaned === '__proto__') continue;
                const parsed = parseUserState(userValue);
                if (parsed) users[cleaned] = parsed;
            }
        }
        const packages: Record<string, string> = {};
        const rawPackages = asRecord(entry.packages);
        if (rawPackages) {
            for (const [name, version] of Object.entries(rawPackages)) {
                const cleaned = cleanText(name, 200);
                if (!cleaned || cleaned === '__proto__') continue;
                packages[cleaned] = cleanText(version, 120);
            }
        }
        const services: Record<string, DeviceServiceState> = {};
        const rawServices = asRecord(entry.services);
        if (rawServices) {
            for (const [key, serviceValue] of Object.entries(rawServices)) {
                const cleaned = cleanText(key, 200);
                if (!cleaned || cleaned === '__proto__') continue;
                const parsed = parseServiceState(serviceValue);
                if (parsed) services[cleaned] = parsed;
            }
        }
        const changes: DeviceChange[] = [];
        if (Array.isArray(entry.changes)) {
            for (const item of entry.changes) {
                const parsed = parseChange(item);
                if (parsed) changes.push(parsed);
            }
        }
        agents[agentId] = {
            learningSince: entry.learningSince,
            lastSeen: entry.lastSeen,
            lastCheckedAt: isTime(entry.lastCheckedAt) ? entry.lastCheckedAt : entry.lastSeen,
            ports,
            users,
            packages,
            services,
            changes: changes.slice(-MAX_DEVICE_CHANGES),
        };
    }
    // Cap at the most recently seen agents.
    const ids = Object.keys(agents).sort((a, b) => agents[b].lastSeen - agents[a].lastSeen);
    const kept = new Set(ids.slice(0, MAX_DEVICE_AGENTS));
    for (const id of Object.keys(agents)) {
        if (!kept.has(id)) delete agents[id];
    }
    return { version: 1, agents };
}

/** Drop agents not seen for 30 days (and, when known, agents gone from the manager). */
export function pruneWazuhDeviceState(
    state: WazuhDeviceState,
    now: number,
    knownAgentIds?: readonly string[] | null
): WazuhDeviceState {
    const known = knownAgentIds ? new Set(knownAgentIds) : null;
    const agents: Record<string, DeviceAgentState> = {};
    for (const [id, agent] of Object.entries(state.agents)) {
        const stale = now - agent.lastSeen > DEVICE_RETENTION_MS;
        if (stale && (known === null || !known.has(id))) continue;
        if (stale) continue; // 30 days unseen always removes the entry
        agents[id] = agent;
    }
    return { version: 1, agents };
}

// ==================== file storage (same pattern as insights-state) ====================

type LockMap = Map<string, Promise<void>>;

function getLocks(): LockMap {
    const scoped = globalThis as typeof globalThis & { __wazuhDeviceLocks?: LockMap };
    if (!scoped.__wazuhDeviceLocks) scoped.__wazuhDeviceLocks = new Map();
    return scoped.__wazuhDeviceLocks;
}

async function withLock<T>(key: string, task: () => Promise<T>): Promise<T> {
    const locks = getLocks();
    const previous = locks.get(key) ?? Promise.resolve();
    const run = previous.then(task, task);
    const settled = run.then(
        () => undefined,
        () => undefined
    );
    locks.set(key, settled);
    try {
        return await run;
    } finally {
        if (locks.get(key) === settled) locks.delete(key);
    }
}

async function archiveCorrupt(filePath: string): Promise<void> {
    try {
        await fs.rename(filePath, `${filePath}.corrupt`);
        console.error(`[Wazuh] Corrupt device file moved to ${filePath}.corrupt`);
    } catch (error) {
        console.error('[Wazuh] Failed to archive corrupt device file:', error);
    }
}

export async function loadWazuhDeviceState(
    filePath: string = getWazuhDeviceStatePath()
): Promise<WazuhDeviceState> {
    let raw: string;
    try {
        raw = await fs.readFile(filePath, 'utf-8');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return emptyWazuhDeviceState();
        throw error;
    }
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        await archiveCorrupt(filePath);
        return emptyWazuhDeviceState();
    }
    return restoreWazuhDeviceState(parsed);
}

async function writeWazuhDeviceState(filePath: string, state: WazuhDeviceState): Promise<void> {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const tempPath = `${filePath}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
    await fs.writeFile(tempPath, JSON.stringify(state), { encoding: 'utf-8', mode: 0o600 });
    await fs.chmod(tempPath, 0o600).catch(() => undefined);
    await fs.rename(tempPath, filePath);
    await fs.chmod(filePath, 0o600).catch(() => undefined);
}

export async function updateWazuhDeviceState(
    fn: (state: WazuhDeviceState) => WazuhDeviceState | null | Promise<WazuhDeviceState | null>,
    filePath: string = getWazuhDeviceStatePath()
): Promise<WazuhDeviceState | null> {
    return withLock(filePath, async () => {
        const current = await loadWazuhDeviceState(filePath);
        const next = await fn(current);
        if (next === null) return null;
        await writeWazuhDeviceState(filePath, next);
        return next;
    });
}
