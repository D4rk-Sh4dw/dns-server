import { NextResponse } from 'next/server';

import { readAudit } from '@/lib/audit-log';

// Force dynamic to prevent caching
export const dynamic = 'force-dynamic';

const DEFAULT_LIMIT = 200;
const MAX_LIMIT = 500;

export async function GET(request: Request) {
    const raw = new URL(request.url).searchParams.get('limit');
    const parsed = raw === null ? NaN : Number.parseInt(raw, 10);
    const limit = Number.isFinite(parsed)
        ? Math.min(MAX_LIMIT, Math.max(1, parsed))
        : DEFAULT_LIMIT;

    try {
        return NextResponse.json({ entries: await readAudit(limit) });
    } catch (error) {
        console.error('[API] Failed to read audit log:', error);
        return NextResponse.json({ error: 'Failed to read audit log' }, { status: 500 });
    }
}
