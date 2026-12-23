import { NextResponse } from 'next/server';

import { NO_STORE_HEADERS, hasSession } from '@/lib/api-session';
import { audited } from '@/lib/audited';
import { loadSensorsConfig, mergeSensorsConfig, saveSensorsConfig } from '@/lib/sensors-config';

export const dynamic = 'force-dynamic';

export async function GET() {
    if (!(await hasSession())) {
        return NextResponse.json(
            { error: 'unauthorized' },
            { status: 401, headers: NO_STORE_HEADERS }
        );
    }
    try {
        return NextResponse.json(
            { config: await loadSensorsConfig() },
            { headers: NO_STORE_HEADERS }
        );
    } catch {
        console.error('[API] Failed to read sensors config');
        return NextResponse.json(
            { error: 'sensors_config_unreadable' },
            { status: 500, headers: NO_STORE_HEADERS }
        );
    }
}

export const PUT = audited('sensors.config', async function (request: Request) {
    if (!(await hasSession())) {
        return NextResponse.json(
            { error: 'unauthorized' },
            { status: 401, headers: NO_STORE_HEADERS }
        );
    }
    try {
        const body = await request.json().catch(() => null);
        if (body === null) {
            return NextResponse.json(
                { error: 'invalid_config' },
                { status: 400, headers: NO_STORE_HEADERS }
            );
        }

        const stored = await loadSensorsConfig();
        const merged = mergeSensorsConfig(stored, body);
        if ('error' in merged) {
            return NextResponse.json(
                { error: merged.error },
                { status: 400, headers: NO_STORE_HEADERS }
            );
        }

        await saveSensorsConfig(merged.config);
        return NextResponse.json(
            { success: true, config: merged.config },
            { headers: NO_STORE_HEADERS }
        );
    } catch {
        console.error('[API] Failed to save sensors config');
        return NextResponse.json(
            { error: 'sensors_config_unwritable' },
            { status: 500, headers: NO_STORE_HEADERS }
        );
    }
});
