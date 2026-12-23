import { NextResponse } from 'next/server';

import { audited } from '@/lib/audited';
import { loadExposureConfig } from '@/lib/exposure-config';
import { loadSecurityConfig } from '@/lib/security-config';
import { startExposurePart } from '@/lib/exposure-runner';
import { EXPOSURE_PARTS, type ExposurePart } from '@/lib/exposure-types';

export const dynamic = 'force-dynamic';

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

export const POST = audited('exposure.run', async function (request: Request) {
    const body = await request.json().catch(() => null);
    const part = asRecord(body)?.part;

    if (typeof part !== 'string' || !(EXPOSURE_PARTS as readonly string[]).includes(part)) {
        return NextResponse.json({ error: 'invalid_part' }, { status: 400 });
    }

    try {
        const security = await loadSecurityConfig();
        if (!security.enabled) {
            return NextResponse.json({ error: 'monitor_disabled' }, { status: 400 });
        }

        const config = await loadExposureConfig();
        const enabled =
            part === 'portScan'
                ? config.portScan.enabled
                : part === 'certificates'
                  ? config.certificates.enabled
                  : part === 'portForwards'
                    ? config.portForwards.enabled
                    : part === 'danglingDns'
                      ? config.danglingDns.enabled
                      : config.transparency.enabled;

        if (!enabled) {
            return NextResponse.json({ error: 'disabled' }, { status: 400 });
        }

        const result = startExposurePart(part as ExposurePart);
        if (result === 'running') {
            return NextResponse.json({ error: 'running' }, { status: 409 });
        }

        return NextResponse.json({ started: true }, { status: 202 });
    } catch {
        console.error('[API] Failed to start exposure run');
        return NextResponse.json({ error: 'exposure_unavailable' }, { status: 500 });
    }
});
