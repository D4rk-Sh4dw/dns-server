import { NextResponse } from 'next/server';

import { loadWazuhConfig } from '@/lib/wazuh-config';
import { fetchWazuhAgents, toWazuhCode, wazuhIndexerSearch } from '@/lib/wazuh-client';
import type { WazuhErrorCode } from '@/lib/wazuh-types';
import {
    fetchDeviceHardware,
    fetchDeviceLoginEvents,
    fetchDeviceLogins,
    fetchDevicePackages,
    fetchDevicePorts,
    fetchDeviceServices,
    fetchDeviceSystemFacts,
    fetchDeviceUsers,
    filterDevicePackages,
    filterDeviceServices,
    type DeviceSearch,
} from '@/lib/wazuh-inventory';
import {
    DEVICE_LEARNING_MS,
    emptyWazuhDeviceState,
    loadWazuhDeviceState,
} from '@/lib/wazuh-device-state';
import { isOldAgentVersion } from '@/lib/wazuh-explain';
import { loadWazuhOpsState } from '@/lib/wazuh-ops-state';
import {
    fetchDeviceExtensions,
    fetchDeviceFileHistory,
    fetchDeviceFiles,
    fetchDeviceHotfixes,
    fetchDeviceInterfaces,
    fetchDeviceProcesses,
    filterDeviceExtensions,
    filterDeviceHotfixes,
    filterDeviceInterfaces,
    filterDeviceProcesses,
    paginate,
} from '@/lib/wazuh-device-extra';

export const dynamic = 'force-dynamic';

type Settled<T> = PromiseSettledResult<T>;

function settledValue<T>(result: Settled<T>, fallback: T): T {
    return result.status === 'fulfilled' ? result.value : fallback;
}

function settledCode(result: Settled<unknown>): WazuhErrorCode | null {
    return result.status === 'rejected' ? toWazuhCode(result.reason) : null;
}

type HardwareValue = Awaited<ReturnType<typeof fetchDeviceHardware>>;

function emptyHardware(): HardwareValue {
    return {
        present: false,
        incomplete: false,
        memoryTotalBytes: null,
        memoryUsedBytes: null,
        cpuName: '',
        cpuCores: null,
    };
}

/** The Geräteakte of one agent. Sections fail independently. */
export async function GET(request: Request) {
    const params = new URL(request.url).searchParams;
    const id = params.get('id') ?? '';
    if (!/^\d{1,8}$/.test(id)) {
        return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
    }
    const list = params.get('list');
    // 'files' and 'file-history' are POST-only (path stays out of the URL).
    const EXTRA_LISTS = ['processes', 'interfaces', 'extensions', 'hotfixes'] as const;
    if (list !== null && list !== 'software' && list !== 'services' && !EXTRA_LISTS.includes(list as (typeof EXTRA_LISTS)[number])) {
        return NextResponse.json({ error: 'invalid_list' }, { status: 400 });
    }
    const query = (params.get('q') ?? '').slice(0, 80);
    const page = Number(params.get('page') ?? '1');
    const safePage = Number.isFinite(page) && page >= 1 ? Math.trunc(page) : 1;

    let config;
    try {
        config = await loadWazuhConfig();
    } catch {
        return NextResponse.json({ error: 'invalid_response' }, { status: 500 });
    }
    if (!config) return NextResponse.json({ error: 'not_configured' }, { status: 400 });

    let agents;
    try {
        agents = await fetchWazuhAgents(config);
    } catch (error) {
        return NextResponse.json({ error: toWazuhCode(error) }, { status: 502 });
    }
    const agent = agents.find(entry => entry.id === id);
    if (!agent) return NextResponse.json({ error: 'unknown_agent' }, { status: 404 });

    const search: DeviceSearch = wazuhIndexerSearch(config);
    const now = Date.now();

    if (list === 'software') {
        try {
            const result = await fetchDevicePackages(search, id);
            const items = filterDevicePackages(result.packages, query);
            return NextResponse.json({
                agentId: id,
                list,
                present: result.present,
                incomplete: result.incomplete,
                items,
                truncated: items.length >= 100 && result.packages.length > items.length,
            });
        } catch (error) {
            return NextResponse.json({ error: toWazuhCode(error) }, { status: 502 });
        }
    }
    if (list === 'services') {
        try {
            const result = await fetchDeviceServices(search, id);
            const items = filterDeviceServices(result.services, query);
            return NextResponse.json({
                agentId: id,
                list,
                present: result.present,
                incomplete: result.incomplete,
                items,
                truncated: items.length >= 100 && result.services.length > items.length,
            });
        } catch (error) {
            return NextResponse.json({ error: toWazuhCode(error) }, { status: 502 });
        }
    }

    if (list === 'processes' || list === 'interfaces' || list === 'extensions' || list === 'hotfixes') {
        if (!/^\d{3,10}$/.test(id)) return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
        try {
            if (list === 'hotfixes' && agent.platform !== 'windows') {
                return NextResponse.json({ agentId: id, list, present: false, incomplete: false, items: [], total: 0, page: 1, pageCount: 1 });
            }
            if (list === 'processes') {
                const result = await fetchDeviceProcesses(search, id);
                const paged = filterDeviceProcesses(result.processes, query, safePage);
                return NextResponse.json({ agentId: id, list, present: result.present, incomplete: result.incomplete, ...paged });
            }
            if (list === 'interfaces') {
                const result = await fetchDeviceInterfaces(search, id);
                const paged = filterDeviceInterfaces(result, query, safePage);
                return NextResponse.json({ agentId: id, list, present: result.present, incomplete: result.incomplete, ...paged });
            }
            if (list === 'extensions') {
                const result = await fetchDeviceExtensions(search, id);
                const paged = filterDeviceExtensions(result.extensions, query, safePage);
                return NextResponse.json({ agentId: id, list, present: result.present, incomplete: result.incomplete, ...paged });
            }
            const result = await fetchDeviceHotfixes(search, id);
            const paged = filterDeviceHotfixes(result.hotfixes, query, safePage);
            return NextResponse.json({ agentId: id, list, present: result.present, incomplete: result.incomplete, ...paged });
        } catch (error) {
            return NextResponse.json({ error: toWazuhCode(error) }, { status: 502 });
        }
    }
    const oldAgent = isOldAgentVersion(agent.version);
    const opsState = await loadWazuhOpsState().catch(() => null);
    const ops = opsState
        ? {
              checkedAt: opsState.opsCheckedAt,
              diskMounts: opsState.diskLatest[id] ?? [],
              silentChecks: opsState.silentChecks[id] ?? [],
              containerLoop: opsState.containerLoops[id] ?? null,
          }
        : null;
    const state = await loadWazuhDeviceState().catch(() => emptyWazuhDeviceState());
    const entry = state.agents[id];
    const changes = entry
        ? [...entry.changes].sort((a, b) => b.at - a.at).slice(0, 100)
        : [];
    const learningUntil =
        entry && now - entry.learningSince < DEVICE_LEARNING_MS
            ? entry.learningSince + DEVICE_LEARNING_MS
            : null;

    if (oldAgent) {
        return NextResponse.json({
            agent,
            ops,
            generatedAt: now,
            noInventory: true,
            system: { present: false, incomplete: false, facts: null },
            ports: { present: false, incomplete: false, ports: [] },
            users: { present: false, incomplete: false, users: [] },
            logins: { present: false, incomplete: false, logins: [] },
            loginEvents: [],
            services: {
                present: false,
                incomplete: false,
                services: [],
                summary: { running: 0, failed: [], enabled: 0 },
            },
            software: { present: false, incomplete: false, count: 0, recent: [] },
            changes,
            learningUntil,
            codes: {
                system: null,
                ports: null,
                users: null,
                software: null,
                services: null,
                logins: null,
            },
        });
    }

    const [systemFacts, hardware, ports, users, packages, services, logins, loginEvents] =
        await Promise.allSettled([
            fetchDeviceSystemFacts(search, id),
            fetchDeviceHardware(search, id),
            fetchDevicePorts(search, id),
            fetchDeviceUsers(search, id),
            fetchDevicePackages(search, id),
            fetchDeviceServices(search, id),
            fetchDeviceLogins(search, id, now),
            fetchDeviceLoginEvents(search, id, now),
        ]);

    const systemValue = settledValue(systemFacts, {
        present: false,
        incomplete: false,
        facts: null,
    });
    const hardwareValue = settledValue(hardware, emptyHardware());
    const facts = systemValue.facts
        ? {
              ...systemValue.facts,
              memoryTotalBytes: hardwareValue.memoryTotalBytes,
              memoryUsedBytes: hardwareValue.memoryUsedBytes,
              cpuName: hardwareValue.cpuName,
              cpuCores: hardwareValue.cpuCores,
          }
        : hardwareValue.present
          ? {
                hostname: '',
                os: '',
                kernel: '',
                architecture: '',
                memoryTotalBytes: hardwareValue.memoryTotalBytes,
                memoryUsedBytes: hardwareValue.memoryUsedBytes,
                cpuName: hardwareValue.cpuName,
                cpuCores: hardwareValue.cpuCores,
            }
          : null;
    const system = {
        present: systemValue.present || hardwareValue.present,
        incomplete: systemValue.incomplete || hardwareValue.incomplete,
        facts,
    };
    const portsValue = settledValue(ports, { present: false, incomplete: false, ports: [] });
    const usersValue = settledValue(users, { present: false, incomplete: false, users: [] });
    const packagesValue = settledValue(packages, {
        present: false,
        incomplete: false,
        packages: [],
    });
    const servicesValue = settledValue(services, {
        present: false,
        incomplete: false,
        services: [],
    });
    const loginsValue = settledValue(logins, { present: false, incomplete: false, logins: [] });
    const loginEventsValue = settledValue(loginEvents, []);

    const failedServices = servicesValue.services.filter(service => service.state === 'failed');
    const recentSoftware = changes
        .filter(change => change.kind.startsWith('software_'))
        .slice(0, 10);

    const anyPresent =
        system.present ||
        portsValue.present ||
        usersValue.present ||
        packagesValue.present ||
        servicesValue.present ||
        loginsValue.present;

    return NextResponse.json({
        agent,
        ops,
        generatedAt: now,
        noInventory: !anyPresent,
        system,
        ports: portsValue,
        users: usersValue,
        logins: loginsValue,
        loginEvents: loginEventsValue,
        services: {
            present: servicesValue.present,
            incomplete: servicesValue.incomplete,
            services: servicesValue.services,
            summary: {
                running: servicesValue.services.filter(service => service.state === 'running')
                    .length,
                failed: failedServices,
                enabled: servicesValue.services.filter(service => service.enabled === true).length,
            },
        },
        software: {
            present: packagesValue.present,
            incomplete: packagesValue.incomplete,
            count: packagesValue.packages.length,
            recent: recentSoftware,
        },
        changes,
        learningUntil,
        codes: {
            system: settledCode(systemFacts) ?? settledCode(hardware),
            ports: settledCode(ports),
            users: settledCode(users),
            software: settledCode(packages),
            services: settledCode(services),
            logins: settledCode(logins),
        },
    });
}


/** POST only for the file lists: path prefix and file path travel in the body. */
export async function POST(request: Request) {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return NextResponse.json({ error: 'invalid_request' }, { status: 400 });
    }
    const input = body as Record<string, unknown>;
    const id = typeof input.id === 'string' ? input.id : '';
    const list = input.list;
    if (!/^\d{1,8}$/.test(id) || (list !== 'files' && list !== 'file-history')) {
        return NextResponse.json({ error: 'invalid_list' }, { status: 400 });
    }
    const page = typeof input.page === 'number' && Number.isFinite(input.page) && input.page >= 1 ? Math.trunc(input.page) : 1;

    let config;
    try {
        config = await loadWazuhConfig();
    } catch {
        return NextResponse.json({ error: 'invalid_response' }, { status: 500 });
    }
    if (!config) return NextResponse.json({ error: 'not_configured' }, { status: 400 });

    let agents;
    try {
        agents = await fetchWazuhAgents(config);
    } catch (error) {
        return NextResponse.json({ error: toWazuhCode(error) }, { status: 502 });
    }
    const agent = agents.find(entry => entry.id === id);
    if (!agent) return NextResponse.json({ error: 'unknown_agent' }, { status: 404 });
    if (!/^\d{3,10}$/.test(id)) return NextResponse.json({ error: 'invalid_id' }, { status: 400 });

    const search: DeviceSearch = wazuhIndexerSearch(config);
    if (list === 'files') {
        try {
            const prefix = typeof input.q === 'string' ? input.q.slice(0, 1000) : '';
            const result = await fetchDeviceFiles(search, id, prefix);
            return NextResponse.json({ agentId: id, list, present: result.present, incomplete: result.incomplete, ...paginate(result.files, page) });
        } catch (error) {
            return NextResponse.json({ error: toWazuhCode(error) }, { status: 502 });
        }
    }
    const path = typeof input.path === 'string' ? input.path.slice(0, 1000) : '';
    if (!path) return NextResponse.json({ error: 'invalid_path' }, { status: 400 });
    try {
        const result = await fetchDeviceFileHistory(search, id, path);
        return NextResponse.json({ agentId: id, list, present: result.present, incomplete: result.incomplete, ...paginate(result.entries, page) });
    } catch (error) {
        return NextResponse.json({ error: toWazuhCode(error) }, { status: 502 });
    }
}
