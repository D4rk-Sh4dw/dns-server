import { NextResponse } from 'next/server';

import {
    loadSecurityConfig,
    mergeSecurityConfig,
    saveSecurityConfig,
} from '@/lib/security-config';
import { audited } from '@/lib/audited';

// Force dynamic to prevent caching
export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        return NextResponse.json({ config: await loadSecurityConfig() });
    } catch (error) {
        console.error('[API] Failed to read security config:', error);
        return NextResponse.json({ error: 'Failed to read config' }, { status: 500 });
    }
}

export const POST = audited('security.config', async function (request: Request) {
    try {
        const body = await request.json().catch(() => ({}));
        const stored = await loadSecurityConfig();
        const merged = mergeSecurityConfig(stored, body);

        if ('error' in merged) {
            return NextResponse.json({ error: merged.error }, { status: 400 });
        }

        await saveSecurityConfig(merged.config);
        return NextResponse.json({ success: true, config: merged.config });
    } catch (error) {
        console.error('[API] Failed to save security config:', error);
        return NextResponse.json({ error: 'Failed to save config' }, { status: 500 });
    }
});
