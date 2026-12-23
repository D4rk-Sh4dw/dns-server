import { NextResponse } from 'next/server';

import { collectPosture } from '@/lib/security-posture';

// Force dynamic to prevent caching
export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        return NextResponse.json({ checks: await collectPosture() });
    } catch (error) {
        console.error('[API] Failed to evaluate security posture:', error);
        return NextResponse.json({ error: 'Failed to evaluate posture' }, { status: 500 });
    }
}
