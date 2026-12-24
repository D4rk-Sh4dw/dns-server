import { randomUUID } from 'node:crypto';

import { NextResponse } from 'next/server';

import { audited } from '@/lib/audited';
import { loadWazuhConfig } from '@/lib/wazuh-config';
import { loadWazuhOverview } from '@/lib/wazuh-client';
import {
    addWazuhMute,
    findWazuhMute,
    loadWazuhInsightsState,
    parseWazuhMuteInput,
    removeWazuhMute,
    updateWazuhInsightsState,
} from '@/lib/wazuh-insights-state';

export const dynamic = 'force-dynamic';

/**
 * Marks one group of the current overview as normal. Only a group the overview
 * really returned is accepted; the title comes from that group, never from the
 * browser. A critical group is never mutable.
 */
export const POST = audited('wazuh.mute', async function (request: Request) {
    const body = await request.json().catch(() => null);
    const input = parseWazuhMuteInput(body);
    if (!input) return NextResponse.json({ error: 'invalid_mute' }, { status: 400 });

    let config;
    try {
        config = await loadWazuhConfig();
    } catch {
        return NextResponse.json({ error: 'invalid_response' }, { status: 500 });
    }
    if (!config) return NextResponse.json({ error: 'not_configured' }, { status: 400 });

    try {
        const state = await loadWazuhInsightsState();

        // Adding an identical mute is idempotent, even while it is already active.
        const existing = findWazuhMute(state.mutes, input);
        if (existing) return NextResponse.json({ success: true, mute: existing });

        const overview = await loadWazuhOverview(config, Date.now(), { mutes: state.mutes });
        const group = overview.groups.find(
            entry =>
                entry.agentId === input.agentId &&
                entry.ruleId === input.ruleId &&
                (entry.folder ?? null) === input.folder
        );
        if (!group) return NextResponse.json({ error: 'unknown_group' }, { status: 404 });
        if (group.level === 'critical') {
            return NextResponse.json({ error: 'critical_not_mutable' }, { status: 409 });
        }
        if (!group.mutable) {
            // A leftover bucket stands for the whole rule; muting it would hide
            // every folder of that rule.
            return NextResponse.json({ error: 'not_mutable' }, { status: 409 });
        }

        let mute = null;
        await updateWazuhInsightsState(current => {
            const next = addWazuhMute(
                current,
                input,
                group.title || group.ruleId,
                Date.now(),
                () => randomUUID()
            );
            if (next === current) return null;
            mute = findWazuhMute(next.mutes, input);
            return next;
        });

        if (!mute) return NextResponse.json({ error: 'unknown_group' }, { status: 404 });
        return NextResponse.json({ success: true, mute });
    } catch {
        console.error('[API] Wazuh mute failed');
        return NextResponse.json({ error: 'invalid_response' }, { status: 502 });
    }
});

/** Removes one mute by id. */
export const DELETE = audited('wazuh.unmute', async function (request: Request) {
    const id = new URL(request.url).searchParams.get('id') ?? '';
    if (!id || id.length > 120) {
        return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
    }

    try {
        let removed = false;
        await updateWazuhInsightsState(current => {
            const next = removeWazuhMute(current, id);
            if (!next) return null;
            removed = true;
            return next;
        });

        if (!removed) return NextResponse.json({ error: 'unknown_mute' }, { status: 404 });
        return NextResponse.json({ success: true });
    } catch {
        console.error('[API] Wazuh unmute failed');
        return NextResponse.json({ error: 'invalid_response' }, { status: 500 });
    }
});
