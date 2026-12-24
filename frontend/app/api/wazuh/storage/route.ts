import { NextResponse } from 'next/server';

import { audited } from '@/lib/audited';
import { loadWazuhConfig } from '@/lib/wazuh-config';
import {
    countFindingsOlderThan,
    deleteWazuhIndex,
    fetchWazuhFindingsStreams,
    fetchWazuhStorage,
    toWazuhCode,
} from '@/lib/wazuh-client';
import { loadWazuhOpsState, updateWazuhOpsState } from '@/lib/wazuh-ops-state';
import {
    cancelDeleteByQueryTaskAndWait,
    runWazuhRetentionLocked,
    withWazuhRetentionLock,
} from '@/lib/wazuh-retention';
import {
    isOldIndexDateConfirm,
    isOldIndex,
    isPreviewFresh,
    isValidRetentionDays,
    parseRetentionInput,
    retentionCutoffMs,
} from '@/lib/wazuh-storage';

export const dynamic = 'force-dynamic';

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function emptyRetention() {
    return {
        enabled: false,
        days: 90,
        lastRunAt: null,
        lastPreviewCount: null,
        lastPreviewAt: null,
        lastPreviewDays: null,
        lastPreviewCutoffMs: null,
        queue: [],
        queueCutoffMs: null,
        currentTaskId: null,
        currentStream: null,
        lastError: null,
        runErrors: [],
    };
}

export async function GET() {
    try {
        const config = await loadWazuhConfig();
        if (!config) return NextResponse.json({ error: 'not_configured' }, { status: 400 });
        const [storage, ops] = await Promise.all([
            fetchWazuhStorage(config),
            loadWazuhOpsState().catch(() => null),
        ]);
        return NextResponse.json({
            ...storage,
            retention: ops?.retention ?? emptyRetention(),
        });
    } catch (error) {
        return NextResponse.json({ error: toWazuhCode(error) }, { status: 502 });
    }
}

export const POST = audited('wazuh.storage', async function (request: Request) {
    try {
        const config = await loadWazuhConfig();
        if (!config) return NextResponse.json({ error: 'not_configured' }, { status: 400 });
        const body = asRecord(await request.json().catch(() => null));
        const action = typeof body?.action === 'string' ? body.action : '';

        if (action === 'delete_old') {
            const index = typeof body?.index === 'string' ? body.index : '';
            if (!isOldIndex(index)) {
                return NextResponse.json({ error: 'invalid_index' }, { status: 400 });
            }
            // The user typed the date shown for this index; the server
            // compares it with the date in the index name.
            if (!isOldIndexDateConfirm(body?.confirm, index)) {
                return NextResponse.json({ error: 'name_mismatch' }, { status: 400 });
            }
            // Re-check right before deleting: the index must still be listed
            // and must still match the exact old-index pattern.
            const storage = await fetchWazuhStorage(config);
            if (!storage.old.indices.some(row => row.name === index)) {
                return NextResponse.json({ error: 'invalid_index' }, { status: 404 });
            }
            await deleteWazuhIndex(config, index);
            const after = await fetchWazuhStorage(config);
            if (after.old.indices.some(row => row.name === index)) {
                return NextResponse.json({ error: 'invalid_response' }, { status: 502 });
            }
            return NextResponse.json({ ok: true, deleted: index });
        }

        if (action === 'retention') {
            return withWazuhRetentionLock(async () => {
                const input = parseRetentionInput({
                    enabled: body?.enabled,
                    days: body?.days,
                    confirmCount: body?.confirmCount,
                });
                if (!input) {
                    return NextResponse.json({ error: 'invalid_retention' }, { status: 400 });
                }
                if (!input.enabled) {
                    const current = await loadWazuhOpsState().catch(() => null);
                    if (current?.retention.currentTaskId) {
                        const taskId = current.retention.currentTaskId;
                        const outcome = await cancelDeleteByQueryTaskAndWait(config, taskId);
                        if (outcome.outcome === 'finished') {
                            const next = await updateWazuhOpsState(state => ({
                                ...state,
                                retention: {
                                    ...state.retention,
                                    enabled: false,
                                    days: input.days,
                                    queue: [],
                                    queueCutoffMs: null,
                                    currentTaskId: null,
                                    currentStream: null,
                                    lastError: null,
                                    runErrors: [],
                                },
                            }));
                            return NextResponse.json({ ok: true, retention: next?.retention ?? null });
                        }
                        if (outcome.outcome === 'cancel_failed') {
                            // Keep the task id: it is not known to be finished.
                            // The next round cancels again while enabled is false.
                            const next = await updateWazuhOpsState(state => ({
                                ...state,
                                retention: {
                                    ...state.retention,
                                    enabled: false,
                                    days: input.days,
                                    lastError: 'cancel_failed',
                                },
                            }));
                            return NextResponse.json(
                                { error: 'cancel_failed', retention: next?.retention ?? null },
                                { status: 502 }
                            );
                        }
                        const next = await updateWazuhOpsState(state => ({
                            ...state,
                            retention: {
                                ...state.retention,
                                enabled: false,
                                days: input.days,
                                lastError: 'retention_running',
                            },
                        }));
                        return NextResponse.json(
                            { error: 'retention_running', retention: next?.retention ?? null },
                            { status: 409 }
                        );
                    }
                    const next = await updateWazuhOpsState(state => ({
                        ...state,
                        retention: {
                            ...state.retention,
                            enabled: false,
                            days: input.days,
                            queue: [],
                            queueCutoffMs: null,
                            currentTaskId: null,
                            currentStream: null,
                            lastError: null,
                            runErrors: [],
                        },
                    }));
                    return NextResponse.json({ ok: true, retention: next?.retention ?? null });
                }
                // Enabling (or changing the days) needs a fresh preview for
                // the same number of days, re-counted with THE SAME cutoff.
                const current = await loadWazuhOpsState().catch(() => null);
                const cutoffMs = current?.retention.lastPreviewCutoffMs ?? null;
                if (
                    !current ||
                    current.retention.lastPreviewDays !== input.days ||
                    current.retention.lastPreviewCount === null ||
                    cutoffMs === null ||
                    !isPreviewFresh(current.retention.lastPreviewAt, Date.now())
                ) {
                    return NextResponse.json({ error: 'count_changed' }, { status: 409 });
                }
                if (current.retention.currentTaskId) {
                    const outcome = await cancelDeleteByQueryTaskAndWait(
                        config,
                        current.retention.currentTaskId
                    );
                    if (outcome.outcome === 'cancel_failed') {
                        return NextResponse.json({ error: 'cancel_failed' }, { status: 502 });
                    }
                    if (outcome.outcome === 'running') {
                        return NextResponse.json({ error: 'retention_running' }, { status: 409 });
                    }
                    await updateWazuhOpsState(state => ({
                        ...state,
                        retention: {
                            ...state.retention,
                            queue: [],
                            queueCutoffMs: null,
                            currentTaskId: null,
                            currentStream: null,
                        },
                    }));
                }
                const recount = await countFindingsOlderThan(config, cutoffMs);
                if (recount !== input.confirmCount || recount !== current.retention.lastPreviewCount) {
                    return NextResponse.json({ error: 'count_changed' }, { status: 409 });
                }
                const queue = await fetchWazuhFindingsStreams(config);
                const next = await updateWazuhOpsState(state => ({
                    ...state,
                    retention: {
                        ...state.retention,
                        enabled: true,
                        days: input.days,
                        lastRunAt: null,
                        queue,
                        queueCutoffMs: cutoffMs,
                        currentTaskId: null,
                        currentStream: null,
                        lastError: null,
                        runErrors: [],
                    },
                }));
                // The job starts at once, not at the next five-minute round.
                // The lock is already held, so use the locked variant.
                await runWazuhRetentionLocked(Date.now()).catch(() => undefined);
                const after = await loadWazuhOpsState().catch(() => null);
                return NextResponse.json({ ok: true, retention: after?.retention ?? next?.retention ?? null });
            });
        }

        if (action === 'preview') {
            const days = body?.days;
            if (!isValidRetentionDays(days)) {
                return NextResponse.json({ error: 'invalid_retention' }, { status: 400 });
            }
            // Fix one absolute cutoff; the count, the stored preview and the
            // first deletion all use exactly this value.
            const now = Date.now();
            const cutoffMs = retentionCutoffMs(days, now);
            const count = await countFindingsOlderThan(config, cutoffMs);
            await updateWazuhOpsState(current => ({
                ...current,
                retention: {
                    ...current.retention,
                    days,
                    lastPreviewCount: count,
                    lastPreviewAt: now,
                    lastPreviewDays: days,
                    lastPreviewCutoffMs: cutoffMs,
                },
            }));
            return NextResponse.json({ ok: true, days, count, cutoffMs });
        }

        return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
    } catch (error) {
        console.error('[API] Wazuh storage action failed');
        return NextResponse.json({ error: toWazuhCode(error) }, { status: 502 });
    }
});
