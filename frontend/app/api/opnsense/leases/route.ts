import { NextResponse } from 'next/server';

import { getDHCPLeases } from '@/lib/opnsense';
import { loadOpnsenseConfig, mergeOpnsenseConfig } from '@/lib/opnsense-config';

export const dynamic = 'force-dynamic';

/**
 * Tests a connection without ever sending a stored secret to a foreign host:
 * the body is merged with the stored config by the same function the settings
 * route uses. A blank secret therefore only works for the same origin, and an
 * empty body simply means "the stored config".
 *
 * The error text of OPNsense is never part of the response.
 */
export async function POST(request: Request) {
    try {
        const body = await request.json().catch(() => ({}));
        const stored = await loadOpnsenseConfig();
        const merged = mergeOpnsenseConfig(stored, body);

        if ('error' in merged) {
            return NextResponse.json({ error: merged.error }, { status: 400 });
        }

        const config = merged.config;
        if (!config.key || !config.secret) {
            return NextResponse.json({ error: 'opnsense_not_configured' }, { status: 400 });
        }

        const leases = await getDHCPLeases(config);
        return NextResponse.json({ leases });
    } catch {
        // Never return the OPNsense response text (it may contain the URL).
        console.error('[API] OPNsense lease test failed');
        return NextResponse.json({ error: 'opnsense_unreachable' }, { status: 502 });
    }
}
