import { NextResponse } from 'next/server';

import { getSecurityOverview } from '@/lib/security-monitor';

// Force dynamic to prevent caching
export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        return NextResponse.json(await getSecurityOverview());
    } catch (error) {
        console.error('[API] Failed to read security status:', error);
        return NextResponse.json({ error: 'Failed to read security status' }, { status: 500 });
    }
}
