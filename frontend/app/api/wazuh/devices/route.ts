import { NextResponse } from 'next/server';

import { audited } from '@/lib/audited';
import { loadWazuhConfig } from '@/lib/wazuh-config';
import {
    addWazuhAgentToGroup,
    agentIdsInGroup,
    createWazuhGroup,
    deleteWazuhAgent,
    deleteWazuhGroup,
    fetchWazuhAgents,
    fetchWazuhGroupList,
    fetchWazuhOutdatedIds,
    removeWazuhAgentFromGroup,
    restartWazuhAgent,
    toWazuhCode,
    upgradeWazuhAgent,
} from '@/lib/wazuh-client';
import {
    deleteGroupRefusal,
    isUpgradeSupportedPlatform,
    parseDeviceAction,
    sortGroupsDefaultFirst,
} from '@/lib/wazuh-devices';

export const dynamic = 'force-dynamic';

function statusFor(error: string): number {
    switch (error) {
        case 'invalid_agent_id':
        case 'invalid_group':
        case 'manager_agent':
        case 'name_mismatch':
        case 'invalid_input':
            return 400;
        case 'agent_not_found':
        case 'group_not_found':
            return 404;
        case 'group_protected':
        case 'group_not_empty':
        case 'not_outdated':
        case 'already_member':
        case 'not_member':
        case 'group_exists':
        case 'upgrade_unsupported':
            return 409;
        default:
            return 502;
    }
}

function fail(error: string, status = statusFor(error)) {
    return NextResponse.json({ error }, { status });
}

/** Paged device list with outdated flags and group membership. */
export async function GET(request: Request) {
    try {
        const config = await loadWazuhConfig();
        if (!config) return NextResponse.json({ error: 'not_configured' }, { status: 400 });
        const params = new URL(request.url).searchParams;
        const limit = Math.min(Math.max(Number(params.get('limit')) || 20, 1), 100);
        const offset = Math.max(Number(params.get('offset')) || 0, 0);

        // Membership comes from the `group` field of GET /agents. A failed
        // outdated/groups read is reported, not silently shown as empty.
        const [agents, outdatedResult, groupsResult] = await Promise.all([
            fetchWazuhAgents(config),
            fetchWazuhOutdatedIds(config).then(
                value => ({ ok: true as const, value }),
                () => ({ ok: false as const, value: [] as string[] })
            ),
            fetchWazuhGroupList(config).then(
                value => ({ ok: true as const, value }),
                () => ({ ok: false as const, value: [] as string[] })
            ),
        ]);
        const outdatedSet = new Set(outdatedResult.value);
        const enriched = agents.map(agent => ({
            ...agent,
            outdated: outdatedResult.ok && outdatedSet.has(agent.id),
            groups: sortGroupsDefaultFirst(agent.groups),
        }));
        const page = enriched.slice(offset, offset + limit);
        return NextResponse.json({
            agents: page,
            total: enriched.length,
            limit,
            offset,
            groups: groupsResult.value,
            groupsError: !groupsResult.ok,
            outdatedError: !outdatedResult.ok,
            outdatedCount: outdatedResult.ok ? outdatedSet.size : 0,
        });
    } catch (error) {
        return NextResponse.json({ error: toWazuhCode(error) }, { status: 502 });
    }
}

export const POST = audited('wazuh.devices', async function (request: Request) {
    try {
        const config = await loadWazuhConfig();
        if (!config) return fail('not_configured', 400);
        const input = parseDeviceAction(await request.json().catch(() => null));
        if (!input) return fail('invalid_input');

        if (input.action === 'restart') {
            const agents = await fetchWazuhAgents(config);
            if (!agents.some(agent => agent.id === input.agentId)) {
                return fail('agent_not_found');
            }
            await restartWazuhAgent(config, input.agentId);
            const after = await fetchWazuhAgents(config);
            if (!after.some(agent => agent.id === input.agentId)) {
                return fail('agent_not_found');
            }
            return NextResponse.json({ ok: true, action: input.action, agentId: input.agentId });
        }

        if (input.action === 'upgrade') {
            const agents = await fetchWazuhAgents(config);
            const agent = agents.find(entry => entry.id === input.agentId);
            if (!agent) return fail('agent_not_found');
            if (!isUpgradeSupportedPlatform(agent.platform)) {
                return fail('upgrade_unsupported');
            }
            const outdated = await fetchWazuhOutdatedIds(config);
            if (!outdated.includes(input.agentId)) return fail('not_outdated');
            const taskId = await upgradeWazuhAgent(config, input.agentId);
            return NextResponse.json({
                ok: true,
                action: input.action,
                agentId: input.agentId,
                taskId,
                started: true,
            });
        }

        if (input.action === 'delete') {
            const agents = await fetchWazuhAgents(config);
            const agent = agents.find(entry => entry.id === input.agentId);
            if (!agent) return fail('agent_not_found');
            if (agent.name !== input.confirmName) return fail('name_mismatch');
            await deleteWazuhAgent(config, input.agentId);
            const after = await fetchWazuhAgents(config);
            if (after.some(entry => entry.id === input.agentId)) {
                return NextResponse.json({ error: 'invalid_response' }, { status: 502 });
            }
            return NextResponse.json({ ok: true, action: input.action, agentId: input.agentId });
        }

        if (input.action === 'create_group') {
            const groups = await fetchWazuhGroupList(config);
            if (groups.includes(input.group)) return fail('group_exists');
            await createWazuhGroup(config, input.group);
            const after = await fetchWazuhGroupList(config);
            if (!after.includes(input.group)) {
                return NextResponse.json({ error: 'invalid_response' }, { status: 502 });
            }
            return NextResponse.json({ ok: true, action: input.action, group: input.group });
        }

        if (input.action === 'delete_group') {
            if (input.group !== input.confirmName) return fail('name_mismatch');
            const groups = await fetchWazuhGroupList(config);
            if (!groups.includes(input.group)) return fail('group_not_found');
            const refusal = deleteGroupRefusal(
                input.group,
                agentIdsInGroup(await fetchWazuhAgents(config), input.group).length
            );
            if (refusal) return fail(refusal);
            await deleteWazuhGroup(config, input.group);
            const after = await fetchWazuhGroupList(config);
            if (after.includes(input.group)) {
                return NextResponse.json({ error: 'invalid_response' }, { status: 502 });
            }
            return NextResponse.json({ ok: true, action: input.action, group: input.group });
        }

        // add_group / remove_group
        const groups = await fetchWazuhGroupList(config);
        if (!groups.includes(input.group)) return fail('group_not_found');
        const members = agentIdsInGroup(await fetchWazuhAgents(config), input.group);
        if (input.action === 'add_group') {
            if (members.includes(input.agentId)) return fail('already_member');
            await addWazuhAgentToGroup(config, input.agentId, input.group);
            const after = agentIdsInGroup(await fetchWazuhAgents(config), input.group);
            if (!after.includes(input.agentId)) {
                return NextResponse.json({ error: 'invalid_response' }, { status: 502 });
            }
        } else {
            if (!members.includes(input.agentId)) return fail('not_member');
            await removeWazuhAgentFromGroup(config, input.agentId, input.group);
            const after = agentIdsInGroup(await fetchWazuhAgents(config), input.group);
            if (after.includes(input.agentId)) {
                return NextResponse.json({ error: 'invalid_response' }, { status: 502 });
            }
        }
        return NextResponse.json({
            ok: true,
            action: input.action,
            agentId: input.agentId,
            group: input.group,
        });
    } catch (error) {
        console.error('[API] Wazuh devices action failed');
        return fail(toWazuhCode(error));
    }
});
