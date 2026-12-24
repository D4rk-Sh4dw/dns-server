// Pure planning of one "Geräteakte" round for one agent.
//
// The caller fetches the inventory and passes it in; this module never talks
// to Wazuh. A section that failed, is incomplete, is not present or suddenly
// empty is skipped completely: missing data never looks like a removal.
//
// Learning phase: the first sight of an agent records everything for 24 h
// without changes or incidents, so the baseline cannot cry wolf. The same
// applies per section: if a section held no entry at all while learning (it
// failed or was missing), its first usable answer only records, even after
// the 24 h. Ports absent during learning get absentSince set silently, so
// the first round after learning does not report old closures.
//
// Incidents only: a truly new network port (not dynamic, not a reopen of a
// previously network port within 30 days, not a port that was only local)
// and a new login-capable user (high when admin, or newly admin, or a known
// account that gains login capability). Software and services only ever
// become changes.
//
// Names from Wazuh are used as object keys. Every lookup goes through
// Object.hasOwn (never `in`, never `=== undefined` on a plain object) and
// "__proto__" is skipped, so "constructor" / "toString" stay safe.

import type { Finding } from './security-types';
import type { DeviceInventory } from './wazuh-inventory.ts';
import { DEVICE_DYNAMIC_PORT } from './wazuh-inventory.ts';
import { cleanText } from './wazuh-shared.ts';
import {
    DEVICE_LEARNING_MS,
    DEVICE_RETENTION_MS,
    MAX_DEVICE_CHANGES,
    type DeviceAgentState,
    type DeviceChange,
} from './wazuh-device-state.ts';

export interface DeviceWatchDevice {
    key: string;
    name: string;
    ip: string;
}

export interface PlanDeviceChangesInput {
    now: number;
    agentId: string;
    agentName: string;
    previous: DeviceAgentState | null;
    inventory: DeviceInventory;
    device?: DeviceWatchDevice;
}

export interface PlanDeviceChangesResult {
    next: DeviceAgentState;
    changes: DeviceChange[];
    findings: Finding[];
    learning: boolean;
}

function fallbackDevice(agentId: string, name: string): DeviceWatchDevice {
    return { key: `wazuh:${agentId}`, name: name || agentId, ip: '' };
}

function usable(section: { present: boolean; incomplete: boolean }): boolean {
    return section.present && !section.incomplete;
}

function usableForDiff(section: { present: boolean; incomplete: boolean }, count: number): boolean {
    return usable(section) && count > 0;
}

/** A section with no stored entry at all has no baseline yet. */
function hasBaseline(record: Record<string, unknown> | undefined): boolean {
    return !!record && Object.keys(record).length > 0;
}

function makeChange(
    now: number,
    kind: DeviceChange['kind'],
    label: string,
    detail: string
): DeviceChange {
    return { at: now, kind, label: cleanText(label, 200), detail: cleanText(detail, 200) };
}

function pruneChanges(changes: DeviceChange[], now: number): DeviceChange[] {
    return changes
        .filter(change => now - change.at <= DEVICE_RETENTION_MS)
        .slice(-MAX_DEVICE_CHANGES);
}

function newUserFinding(
    device: DeviceWatchDevice,
    agentName: string,
    agentId: string,
    user: string,
    isAdmin: boolean,
    now: number
): Finding {
    return {
        type: 'wazuhNewUser',
        severity: isAdmin ? 'high' : 'medium',
        deviceKey: device.key,
        deviceName: device.name,
        ip: device.ip,
        subject: user,
        details: { agent: agentName || agentId, agentId, user, admin: isAdmin },
        timeMs: now,
        count: 1,
    };
}

function newPortFinding(
    device: DeviceWatchDevice,
    agentName: string,
    agentId: string,
    port: { port: number; transport: 'tcp' | 'udp'; process: string },
    now: number
): Finding {
    return {
        type: 'wazuhNewPort',
        severity: 'medium',
        deviceKey: device.key,
        deviceName: device.name,
        ip: device.ip,
        subject: port.process
            ? `${port.port}/${port.transport} ${port.process}`
            : `${port.port}/${port.transport}`,
        details: {
            agent: agentName || agentId,
            agentId,
            port: port.port,
            transport: port.transport,
            ...(port.process ? { process: port.process } : {}),
        },
        timeMs: now,
        count: 1,
    };
}

export function planDeviceChanges(input: PlanDeviceChangesInput): PlanDeviceChangesResult {
    const { now, agentId, inventory } = input;
    const device = input.device ?? fallbackDevice(agentId, input.agentName);
    const previous = input.previous;
    const learning =
        previous === null ||
        !Number.isFinite(previous.learningSince) ||
        now - previous.learningSince < DEVICE_LEARNING_MS;

    // Per-section baselines, read before anything is merged.
    const portBaseline = hasBaseline(previous?.ports);
    const userBaseline = hasBaseline(previous?.users);
    const packageBaseline = hasBaseline(previous?.packages);
    const serviceBaseline = hasBaseline(previous?.services);

    const next: DeviceAgentState = previous
        ? {
              ...previous,
              ports: Object.fromEntries(
                  Object.entries(previous.ports).map(([key, entry]) => [key, { ...entry }])
              ),
              users: Object.fromEntries(
                  Object.entries(previous.users).map(([key, entry]) => [key, { ...entry }])
              ),
              packages: { ...previous.packages },
              services: Object.fromEntries(
                  Object.entries(previous.services).map(([key, entry]) => [key, { ...entry }])
              ),
              changes: previous.changes.map(change => ({ ...change })),
          }
        : {
              learningSince: now,
              lastSeen: now,
              lastCheckedAt: now,
              ports: {},
              users: {},
              packages: {},
              services: {},
              changes: [],
          };
    next.lastSeen = now;
    next.lastCheckedAt = now;

    const changes: DeviceChange[] = [];
    const findings: Finding[] = [];

    // ---- ports ----
    if (usable(inventory.ports)) {
        const currentKeys = new Set<string>();
        for (const port of inventory.ports.ports) {
            const key = `${port.transport}:${port.port}`;
            currentKeys.add(key);
            if (Object.hasOwn(next.ports, key)) {
                const existing = next.ports[key];
                existing.lastSeen = now;
                existing.process = port.process;
                existing.exposure = port.exposure;
                existing.absentSince = null;
            } else {
                next.ports[key] = {
                    firstSeen: now,
                    lastSeen: now,
                    process: port.process,
                    exposure: port.exposure,
                    absentSince: null,
                };
            }
        }
        if (learning) {
            // Silent absence marking: no changes, but the first round after
            // learning must not report closures that happened during learning.
            for (const [key, entry] of Object.entries(next.ports)) {
                if (!currentKeys.has(key) && entry.absentSince === null) {
                    entry.absentSince = now;
                }
            }
        } else if (portBaseline && usableForDiff(inventory.ports, inventory.ports.ports.length)) {
            const newPorts: typeof inventory.ports.ports = [];
            for (const port of inventory.ports.ports) {
                if (port.dynamic || port.exposure !== 'network') continue;
                const key = `${port.transport}:${port.port}`;
                const before = Object.hasOwn(previous?.ports ?? {}, key)
                    ? (previous as DeviceAgentState).ports[key]
                    : undefined;
                if (!before || (before.absentSince !== null && before.exposure !== 'network')) {
                    // Never seen, or seen only locally before: first network sight.
                    newPorts.push(port);
                    changes.push(
                        makeChange(now, 'port_opened', `${port.port}/${port.transport}`, port.process)
                    );
                } else if (before.absentSince !== null) {
                    // Was reachable from the network, closed, now open again:
                    // a change only, not an incident.
                    changes.push(
                        makeChange(now, 'port_opened', `${port.port}/${port.transport}`, port.process)
                    );
                } else if (before.exposure !== 'network') {
                    // Known port, local only so far, now reachable from the network.
                    newPorts.push(port);
                    changes.push(
                        makeChange(now, 'port_opened', `${port.port}/${port.transport}`, port.process)
                    );
                }
            }
            if (newPorts.length > 20) {
                findings.push({
                    type: 'wazuhNewPort',
                    severity: 'medium',
                    deviceKey: device.key,
                    deviceName: device.name,
                    ip: device.ip,
                    subject: `${newPorts.length} new ports`,
                    details: { agent: input.agentName || agentId, agentId, count: newPorts.length },
                    timeMs: now,
                    count: newPorts.length,
                });
            } else {
                for (const port of newPorts) {
                    findings.push(newPortFinding(device, input.agentName, agentId, port, now));
                }
            }
            // Closures: previously present network, non-dynamic ports that
            // are absent now. Closed ports stay remembered for 30 days.
            for (const [key, entry] of Object.entries(previous?.ports ?? {})) {
                if (currentKeys.has(key) || entry.absentSince !== null) continue;
                const [transport, portText] = key.split(':');
                const port = Number(portText);
                const wasNetwork = entry.exposure === 'network';
                const isDynamic = port >= DEVICE_DYNAMIC_PORT;
                next.ports[key] = { ...entry, absentSince: now };
                if (wasNetwork && !isDynamic) {
                    changes.push(makeChange(now, 'port_closed', `${port}/${transport}`, entry.process));
                }
            }
        }
        // Prune closed ports older than 30 days (also during learning).
        for (const [key, entry] of Object.entries(next.ports)) {
            if (entry.absentSince !== null && now - entry.absentSince > DEVICE_RETENTION_MS) {
                delete next.ports[key];
            }
        }
    }

    // ---- users ----
    if (usable(inventory.users)) {
        const currentNames = new Set<string>();
        for (const user of inventory.users.users) {
            if (user.name === '__proto__') continue;
            currentNames.add(user.name);
            if (Object.hasOwn(next.users, user.name)) {
                const existing = next.users[user.name];
                existing.lastSeen = now;
                existing.id = user.id;
                existing.isAdmin = user.isAdmin;
                existing.canLogin = user.canLogin;
            } else {
                next.users[user.name] = {
                    id: user.id,
                    isAdmin: user.isAdmin,
                    canLogin: user.canLogin,
                    firstSeen: now,
                    lastSeen: now,
                };
            }
        }
        if (inventory.users.users.length > 0) {
            // Gone users leave the state, so a removal is reported exactly
            // once and a later reappearance is a new user again.
            for (const name of Object.keys(next.users)) {
                if (!currentNames.has(name)) delete next.users[name];
            }
        }
        if (!learning && userBaseline && usableForDiff(inventory.users, inventory.users.users.length)) {
            const currentLogin = new Map(
                inventory.users.users
                    .filter(user => user.canLogin && user.name !== '__proto__')
                    .map(user => [user.name, user])
            );
            for (const [name, user] of currentLogin) {
                const before = Object.hasOwn(previous?.users ?? {}, name)
                    ? (previous as DeviceAgentState).users[name]
                    : undefined;
                if (!before || !before.canLogin) {
                    // New user, or a known account that can log in now.
                    changes.push(makeChange(now, 'user_added', name, user.id));
                    findings.push(newUserFinding(device, input.agentName, agentId, name, user.isAdmin, now));
                } else if (!before.isAdmin && user.isAdmin) {
                    changes.push(makeChange(now, 'user_became_admin', name, user.id));
                    findings.push(newUserFinding(device, input.agentName, agentId, name, true, now));
                }
            }
            for (const [name, before] of Object.entries(previous?.users ?? {})) {
                if (before.canLogin && !currentLogin.has(name)) {
                    changes.push(makeChange(now, 'user_removed', name, before.id));
                }
            }
        }
    }

    // ---- packages ----
    if (usable(inventory.packages)) {
        const current = new Map<string, string>();
        for (const pkg of inventory.packages.packages) {
            if (pkg.name !== '__proto__') current.set(pkg.name, pkg.version);
        }
        if (!learning && packageBaseline && usableForDiff(inventory.packages, inventory.packages.packages.length)) {
            for (const [name, version] of current) {
                if (!Object.hasOwn(previous?.packages ?? {}, name)) {
                    changes.push(makeChange(now, 'software_added', name, version));
                } else if ((previous as DeviceAgentState).packages[name] !== version) {
                    changes.push(
                        makeChange(
                            now,
                            'software_updated',
                            name,
                            `${(previous as DeviceAgentState).packages[name]} -> ${version}`
                        )
                    );
                }
            }
            for (const [name, version] of Object.entries(previous?.packages ?? {})) {
                if (!current.has(name)) {
                    changes.push(makeChange(now, 'software_removed', name, version));
                }
            }
        }
        if (learning || inventory.packages.packages.length > 0) {
            next.packages = Object.fromEntries(current);
        }
    }

    // ---- services ----
    if (usable(inventory.services)) {
        const current = new Map<string, (typeof next.services)[string]>();
        for (const service of inventory.services.services) {
            const key = service.id || service.name;
            if (!key || key === '__proto__') continue;
            const existing = Object.hasOwn(next.services, key) ? next.services[key] : undefined;
            current.set(key, {
                name: service.name || service.id,
                state: service.state,
                enabled: service.enabled,
                firstSeen: existing?.firstSeen ?? now,
                lastSeen: now,
            });
        }
        if (!learning && serviceBaseline && usableForDiff(inventory.services, inventory.services.services.length)) {
            for (const [key, entry] of current) {
                const before = Object.hasOwn(previous?.services ?? {}, key)
                    ? (previous as DeviceAgentState).services[key]
                    : undefined;
                if (!before) {
                    changes.push(makeChange(now, 'service_added', entry.name, key));
                } else if (before.state !== 'failed' && entry.state === 'failed') {
                    changes.push(makeChange(now, 'service_failed', entry.name, key));
                }
            }
        }
        if (learning || inventory.services.services.length > 0) {
            next.services = Object.fromEntries(current);
        }
    }

    next.changes = pruneChanges([...next.changes, ...changes], now);
    return { next, changes, findings, learning };
}
