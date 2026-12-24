import { NextResponse } from 'next/server';

import { audited } from '@/lib/audited';
import { loadWazuhConfig } from '@/lib/wazuh-config';
import {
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
import { loadWazuhState, saveWazuhState } from '@/lib/wazuh-state';

export const dynamic = 'force-dynamic';

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

/** Current switches plus who owns the remote file. */
export async function GET() {
    try {
        const config = await loadWazuhConfig();
        if (!config) return NextResponse.json({ error: 'not_configured' }, { status: 400 });

        const [xml, state] = await Promise.all([getWazuhAgentConf(config), loadWazuhState()]);
        return NextResponse.json(buildWazuhFeaturesView(xml, state.lastWrittenHash));
    } catch (error) {
        return NextResponse.json({ error: toWazuhCode(error) }, { status: 502 });
    }
}

/** Writes the switches. Foreign content is never overwritten. */
export const PUT = audited('wazuh.features', async function (request: Request) {
    try {
        const config = await loadWazuhConfig();
        if (!config) return NextResponse.json({ error: 'not_configured' }, { status: 400 });

        const body = asRecord(await request.json().catch(() => null));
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
                ? parseAgentConf(await getWazuhAgentConf(config)).ignorePaths
                : undefined;
        const settings = parseWazuhFeatureSettings(rawSettings, fallbackIgnorePaths);
        if (!settings) {
            return NextResponse.json({ error: 'invalid_settings' }, { status: 400 });
        }

        const result = await writeWazuhFeatures(settings, {
            read: () => getWazuhAgentConf(config),
            write: xml => putWazuhAgentConf(config, xml),
            loadHash: async () => (await loadWazuhState()).lastWrittenHash,
            saveHash: hash => saveWazuhState({ version: 1, lastWrittenHash: hash }),
        });

        if (!result.ok) {
            return NextResponse.json({ error: 'foreign_config' }, { status: 409 });
        }

        return NextResponse.json({ owner: 'managed', settings });
    } catch (error) {
        console.error('[API] Wazuh features save failed');
        return NextResponse.json({ error: toWazuhCode(error) }, { status: 502 });
    }
});
