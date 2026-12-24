import { NextResponse } from 'next/server';

import { NO_STORE_HEADERS, hasSession } from '@/lib/api-session';
import { audited } from '@/lib/audited';
import {
    PORT_SCAN_MAX_PER_DAY,
    PORT_SCAN_MAX_PER_HOUR,
    countPortScanDecisions,
    mergePortScanConfig,
} from '@/lib/port-scan';
import {
    loadPortScanState,
    updatePortScanState,
} from '@/lib/port-scan-store';
import { loadSecurityConfig } from '@/lib/security-config';
import { restoreDetectorState } from '@/lib/security-rules';
import { loadSecurityState } from '@/lib/security-store';

export const dynamic = 'force-dynamic';

export async function GET() {
    if (!(await hasSession())) {
        return NextResponse.json(
            { error: 'unauthorized' },
            { status: 401, headers: NO_STORE_HEADERS }
        );
    }
    try {
        const [portScanState, securityState, securityConfig] = await Promise.all([
            loadPortScanState(),
            loadSecurityState(restoreDetectorState),
            loadSecurityConfig(),
        ]);
        const now = Date.now();
        return NextResponse.json(
            {
                config: portScanState.config,
                entries: [...portScanState.entries].sort((a, b) => b.lastSeen - a.lastSeen),
                counts: countPortScanDecisions(portScanState.entries, now),
                limits: { hour: PORT_SCAN_MAX_PER_HOUR, day: PORT_SCAN_MAX_PER_DAY },
                source: securityState.status.opnsenseFirewall,
                monitorEnabled: securityConfig.enabled,
            },
            { headers: NO_STORE_HEADERS }
        );
    } catch {
        console.error('[API] Failed to read port scan state');
        return NextResponse.json(
            { error: 'port_scan_state_unreadable' },
            { status: 500, headers: NO_STORE_HEADERS }
        );
    }
}

export const PUT = audited('portScan.config', async function (request: Request) {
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

        const stored = await loadPortScanState();
        const merged = mergePortScanConfig(stored.config, body);
        if ('error' in merged) {
            return NextResponse.json(
                { error: merged.error },
                { status: 400, headers: NO_STORE_HEADERS }
            );
        }

        await updatePortScanState(state => ({ ...state, config: merged.config }));
        return NextResponse.json(
            { success: true, config: merged.config },
            { headers: NO_STORE_HEADERS }
        );
    } catch {
        console.error('[API] Failed to save port scan config');
        return NextResponse.json(
            { error: 'port_scan_state_unreadable' },
            { status: 500, headers: NO_STORE_HEADERS }
        );
    }
});
