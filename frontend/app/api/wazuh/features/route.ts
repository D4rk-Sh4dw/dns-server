import { NextResponse } from 'next/server';

import { audited } from '@/lib/audited';
import { loadWazuhConfig } from '@/lib/wazuh-config';
import {
    fetchWazuhGroupList,
    getWazuhAgentConf,
    putWazuhAgentConf,
    toWazuhCode,
} from '@/lib/wazuh-client';
import {
    buildWazuhFeaturesView,
    parseAgentConf,
    parseWazuhFeatureSettings,
    validateIgnorePaths,
} from '@/lib/wazuh-features';
import { writeWazuhFeatures } from '@/lib/wazuh-feature-service';
import { hashForGroup, loadWazuhState, updateWazuhState, withGroupHash } from '@/lib/wazuh-state';
import { isValidGroupId } from '@/lib/wazuh-devices';

export const dynamic = 'force-dynamic';

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function groupFromQuery(request: Request): string {
    const group = new URL(request.url).searchParams.get('group') ?? 'default';
    return group;
}

/** Current switches plus who owns the remote file, for one group. */
export async function GET(request: Request) {
    const group = groupFromQuery(request);
    if (!isValidGroupId(group)) {
        return NextResponse.json({ error: 'invalid_group' }, { status: 400 });
    }
    try {
        const config = await loadWazuhConfig();
        if (!config) return NextResponse.json({ error: 'not_configured' }, { status: 400 });

        let groups: string[] = ['default'];
        try {
            groups = await fetchWazuhGroupList(config);
            if (!groups.includes(group)) groups = [...groups, group];
        } catch {
            groups = ['default'];
        }
        const [xml, state] = await Promise.all([
            getWazuhAgentConf(config, group),
            loadWazuhState(),
        ]);
        return NextResponse.json({
            group,
            groups,
            ...buildWazuhFeaturesView(xml, hashForGroup(state, group)),
        });
    } catch (error) {
        return NextResponse.json({ error: toWazuhCode(error) }, { status: 502 });
    }
}

/** Writes the switches for one group. Foreign content is never overwritten. */
export const PUT = audited('wazuh.features', async function (request: Request) {
    try {
        const config = await loadWazuhConfig();
        if (!config) return NextResponse.json({ error: 'not_configured' }, { status: 400 });

        const body = asRecord(await request.json().catch(() => null));
        const group = typeof body?.group === 'string' ? body.group : 'default';
        if (!isValidGroupId(group)) {
            return NextResponse.json({ error: 'invalid_group' }, { status: 400 });
        }
        const rawSettings = asRecord(body?.settings);
        if (rawSettings?.ignorePaths !== undefined) {
            const checked = validateIgnorePaths(rawSettings.ignorePaths);
            if (!checked.ok) {
                return NextResponse.json({ error: checked.error }, { status: 400 });
            }
        }
        // An omitted ignorePaths keeps the stored list: read the current
        // document first, so an older tab cannot clear it.
        const fallbackIgnorePaths =
            rawSettings?.ignorePaths === undefined
                ? parseAgentConf(await getWazuhAgentConf(config, group)).ignorePaths
                : undefined;
        const settings = parseWazuhFeatureSettings(rawSettings, fallbackIgnorePaths);
        if (!settings) {
            return NextResponse.json({ error: 'invalid_settings' }, { status: 400 });
        }

        const result = await writeWazuhFeatures(settings, {
            read: () => getWazuhAgentConf(config, group),
            write: xml => putWazuhAgentConf(config, xml, group),
            loadHash: async () => hashForGroup(await loadWazuhState(), group),
            saveHash: async hash => {
                await updateWazuhState(current => withGroupHash(current, group, hash));
            },
        });

        if (!result.ok) {
            return NextResponse.json({ error: 'foreign_config' }, { status: 409 });
        }

        return NextResponse.json({ owner: 'managed', group, settings });
    } catch (error) {
        console.error('[API] Wazuh features save failed');
        return NextResponse.json({ error: toWazuhCode(error) }, { status: 502 });
    }
});
