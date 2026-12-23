import { NextResponse } from 'next/server';

import { loadWazuhConfig, mergeWazuhConfig } from '@/lib/wazuh-config';
import { testWazuhIndexer, testWazuhManager } from '@/lib/wazuh-client';

export const dynamic = 'force-dynamic';

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

/**
 * Tests the manager and the indexer separately. The form values are merged
 * with the stored config by the same function the save route uses, so a blank
 * password only works for the same host. Nothing is saved.
 *
 * Step 1 of the setup wizard has no agent address yet, so a placeholder is
 * used for the merge only; the answer never contains it.
 */
export async function POST(request: Request) {
    try {
        const body = asRecord(await request.json().catch(() => ({}))) ?? {};
        const stored = await loadWazuhConfig();
        const input: Record<string, unknown> = { ...body };
        if (!input.agentAddress) {
            if (stored?.agentAddress) delete input.agentAddress;
            else input.agentAddress = 'localhost';
        }

        const merged = mergeWazuhConfig(stored, input);
        if ('error' in merged) {
            return NextResponse.json({ error: merged.error }, { status: 400 });
        }

        const [manager, indexer] = await Promise.all([
            testWazuhManager(merged.config),
            testWazuhIndexer(merged.config),
        ]);

        return NextResponse.json({ manager, indexer });
    } catch {
        console.error('[API] Wazuh connection test failed');
        return NextResponse.json({ error: 'invalid_response' }, { status: 502 });
    }
}
