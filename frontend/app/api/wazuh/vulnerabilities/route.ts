import { randomUUID } from 'node:crypto';

import { NextResponse } from 'next/server';

import { audited } from '@/lib/audited';
import { loadWazuhConfig } from '@/lib/wazuh-config';
import {
    fetchVulnerabilityRecords,
    fetchVulnerabilityTotals,
    fetchWazuhAgents,
    toWazuhCode,
    wazuhIndexerSearch,
} from '@/lib/wazuh-client';
import {
    buildVulnerabilityTasks,
    createAcceptedRisk,
    diffVulnerabilityTasks,
    parseAcceptedRiskInput,
    pruneCompleted,
    removeAcceptedRisk,
    upsertAcceptedRisk,
    type AcceptedRisk,
    type VulnerabilityTask,
} from '@/lib/wazuh-vulnerabilities';
import { fetchRunningKernels } from '@/lib/wazuh-inventory';
import type { WazuhConfig } from '@/lib/wazuh-types';
import {
    loadWazuhVulnerabilityState,
    updateWazuhVulnerabilityState,
} from '@/lib/wazuh-vulnerability-state';

export const dynamic = 'force-dynamic';

const MAX_PAGE_SIZE = 50;

function parsePage(value: string | null, fallback: number): number {
    const parsed = Number(value);
    return Number.isInteger(parsed) && parsed >= 1 ? parsed : fallback;
}

function parsePageSize(value: string | null): number {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1) return 20;
    return Math.min(MAX_PAGE_SIZE, parsed);
}

interface LoadedTasks {
    ok: boolean;
    code: string | null;
    tasks: VulnerabilityTask[];
    allTasks: VulnerabilityTask[];
    acceptedTasks: VulnerabilityTask[];
    criticalAcceptedTasks: VulnerabilityTask[];
    accepted: AcceptedRisk[];
    total: number;
    bySeverity: Record<string, number> | null;
    incomplete: boolean;
}

async function loadTasks(
    config: WazuhConfig,
    agentId: string | null,
    now: number
): Promise<LoadedTasks> {
    const state = await loadWazuhVulnerabilityState().catch(() => null);
    const [agentsResult, recordsResult, kernelsResult, totalsResult] = await Promise.allSettled([
        fetchWazuhAgents(config).catch(() => []),
        fetchVulnerabilityRecords(config, agentId),
        fetchRunningKernels(wazuhIndexerSearch(config)).catch(() => ({} as Record<string, string>)),
        fetchVulnerabilityTotals(config, agentId),
    ]);
    if (recordsResult.status === 'rejected') {
        return {
            ok: false,
            code: toWazuhCode(recordsResult.reason),
            tasks: [],
            allTasks: [],
            acceptedTasks: [],
            criticalAcceptedTasks: [],
            accepted: state?.acceptedRisks ?? [],
            total: 0,
            bySeverity: null,
            incomplete: true,
        };
    }
    const agents = agentsResult.status === 'fulfilled' ? agentsResult.value : [];
    const runningKernels =
        kernelsResult.status === 'fulfilled' ? kernelsResult.value : {};
    const built = buildVulnerabilityTasks(recordsResult.value.records, {
        agents,
        runningKernels,
        acceptedRisks: state?.acceptedRisks ?? [],
        now,
    });
    // Only a successful fetch may retire tasks: a failed fetch would otherwise
    // mark every task as completed.
    if (state) {
        await updateWazuhVulnerabilityState(current => {
            const diff = diffVulnerabilityTasks(current.seen, built.allTasks, now);
            return {
                ...current,
                seen: diff.seen,
                completed: pruneCompleted([...diff.completed, ...current.completed], now),
            };
        }).catch(() => undefined);
    }
    return {
        ok: true,
        code: null,
        tasks: built.tasks,
        allTasks: built.allTasks,
        acceptedTasks: built.acceptedTasks,
        criticalAcceptedTasks: built.criticalAcceptedTasks,
        accepted: state?.acceptedRisks ?? [],
        total: totalsResult.status === 'fulfilled' ? totalsResult.value.total : recordsResult.value.total,
        bySeverity: totalsResult.status === 'fulfilled' ? totalsResult.value.bySeverity : null,
        incomplete:
            recordsResult.value.incomplete ||
            (totalsResult.status === 'fulfilled' && totalsResult.value.incomplete),
    };
}

export async function GET(request: Request) {
    const url = new URL(request.url);
    const agentId = url.searchParams.get('agentId');
    if (agentId !== null && !/^\d{3,10}$/.test(agentId)) {
        return NextResponse.json({ error: 'invalid_agent_id' }, { status: 400 });
    }
    const page = parsePage(url.searchParams.get('page'), 1);
    const pageSize = parsePageSize(url.searchParams.get('pageSize'));

    try {
        const config = await loadWazuhConfig();
        if (!config) return NextResponse.json({ configured: false });
        const now = Date.now();
        const loaded = await loadTasks(config, agentId, now);
        const state = await loadWazuhVulnerabilityState().catch(() => null);
        const pageCount = Math.max(1, Math.ceil(loaded.tasks.length / pageSize));
        const safePage = Math.min(page, pageCount);
        const tasks = loaded.tasks.slice((safePage - 1) * pageSize, safePage * pageSize);
        return NextResponse.json({
            configured: true,
            available: loaded.ok,
            ...(loaded.ok ? {} : { error: loaded.code ?? 'invalid_response' }),
            generatedAt: now,
            total: loaded.total,
            bySeverity: loaded.bySeverity,
            incomplete: loaded.incomplete,
            taskCount: loaded.tasks.length,
            tasks,
            page: safePage,
            pageSize,
            pageCount,
            accepted: state?.acceptedRisks ?? [],
            acceptedTasks: loaded.acceptedTasks,
            criticalAcceptedTasks: loaded.criticalAcceptedTasks,
            completed: pruneCompleted(state?.completed ?? [], now),
        });
    } catch {
        console.error('[API] Wazuh vulnerabilities failed');
        return NextResponse.json({ error: 'invalid_response' }, { status: 502 });
    }
}

export const POST = audited('wazuh.accept_risk', async function (request: Request) {
    const body = await request.json().catch(() => null);
    const input = parseAcceptedRiskInput(body);
    if (!input) return NextResponse.json({ error: 'invalid_input' }, { status: 400 });

    try {
        const config = await loadWazuhConfig();
        if (!config) return NextResponse.json({ error: 'not_configured' }, { status: 400 });
        const now = Date.now();
        const loaded = await loadTasks(config, input.agentId, now);
        if (!loaded.ok) {
            return NextResponse.json({ error: loaded.code ?? 'invalid_response' }, { status: 502 });
        }
        const task = loaded.allTasks.find(
            entry =>
                entry.kind === 'package' &&
                entry.agentId === input.agentId &&
                entry.packageName === input.packageName
        );
        if (!task) return NextResponse.json({ error: 'unknown_task' }, { status: 404 });

        let risk: AcceptedRisk | null = null;
        await updateWazuhVulnerabilityState(current => {
            const created = createAcceptedRisk(input, task.cveIds, now, () => randomUUID());
            if (!created) return null;
            risk = created;
            return { ...current, acceptedRisks: upsertAcceptedRisk(current.acceptedRisks, created) };
        });
        // Verify by re-reading instead of trusting the write.
        const state = await loadWazuhVulnerabilityState();
        const verified = risk ? state.acceptedRisks.find(entry => entry.id === risk?.id) : null;
        if (!verified) return NextResponse.json({ error: 'invalid_response' }, { status: 502 });
        return NextResponse.json({ success: true, risk: verified });
    } catch {
        console.error('[API] Accepting a vulnerability risk failed');
        return NextResponse.json({ error: 'invalid_response' }, { status: 502 });
    }
});

export const DELETE = audited('wazuh.accept_risk_remove', async function (request: Request) {
    const id = new URL(request.url).searchParams.get('id') ?? '';
    if (!id || id.length > 120) return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
    try {
        let removed = false;
        await updateWazuhVulnerabilityState(current => {
            const next = removeAcceptedRisk(current.acceptedRisks, id);
            if (!next) return null;
            removed = true;
            return { ...current, acceptedRisks: next };
        });
        if (!removed) return NextResponse.json({ error: 'unknown_risk' }, { status: 404 });
        const state = await loadWazuhVulnerabilityState();
        if (state.acceptedRisks.some(risk => risk.id === id)) {
            return NextResponse.json({ error: 'invalid_response' }, { status: 502 });
        }
        return NextResponse.json({ success: true });
    } catch {
        console.error('[API] Removing an accepted risk failed');
        return NextResponse.json({ error: 'invalid_response' }, { status: 500 });
    }
});
