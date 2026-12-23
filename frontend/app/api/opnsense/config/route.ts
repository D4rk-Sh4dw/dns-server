import { NextResponse } from 'next/server';

import { audited } from '@/lib/audited';
import {
    loadOpnsenseConfig,
    mergeOpnsenseConfig,
    saveOpnsenseConfig,
    toPublicOpnsenseConfig,
} from '@/lib/opnsense-config';

// Force dynamic to prevent caching
export const dynamic = 'force-dynamic';

/**
 * Only the browser-safe view is returned. The API key and secret never leave
 * the server, not even to the settings form.
 */
export async function GET() {
    try {
        const config = await loadOpnsenseConfig();
        return NextResponse.json(toPublicOpnsenseConfig(config));
    } catch (error) {
        console.error('[API] Failed to read OPNsense config:', error);
        return NextResponse.json({ error: 'Failed to read config' }, { status: 500 });
    }
}

export const POST = audited('opnsense.config', async function (request: Request) {
    try {
        const body = await request.json().catch(() => ({}));
        const stored = await loadOpnsenseConfig();
        const merged = mergeOpnsenseConfig(stored, body);

        if ('error' in merged) {
            return NextResponse.json({ error: merged.error }, { status: 400 });
        }

        await saveOpnsenseConfig(merged.config);
        return NextResponse.json(toPublicOpnsenseConfig(merged.config));
    } catch (error) {
        console.error('[API] Failed to save OPNsense config:', error);
        return NextResponse.json({ error: 'Failed to save config' }, { status: 500 });
    }
});
