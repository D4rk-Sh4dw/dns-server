import { NextResponse } from 'next/server';

import { audited, sessionUser } from '@/lib/audited';
import { clientIpFromHeaders } from '@/lib/login-guard';
import {
    createBlock,
    extractRemoteIp,
    isBlockFileError,
    isInternetBlockingAvailable,
    isRemoteIpBlockingAvailable,
    listBlocks,
    removeBlock,
    type BlockErrorCode,
} from '@/lib/response-actions';
import { restoreDetectorState } from '@/lib/security-rules';
import { loadSecurityState } from '@/lib/security-store';

export const dynamic = 'force-dynamic';

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function errorStatus(code: BlockErrorCode): number {
    switch (code) {
        case 'invalid_kind':
        case 'invalid_target':
        case 'invalid_duration':
        case 'not_configured':
            return 400;
        case 'unknown_device':
            return 404;
        case 'backend_failed':
            return 502;
        case 'allowlist_mode':
        case 'no_addresses':
        case 'already_blocked':
        case 'already_blocked_elsewhere':
        case 'protected_device':
        case 'requester_unknown':
        case 'protection_unavailable':
            return 409;
        default:
            return 409;
    }
}

export async function GET() {
    try {
        const [blocks, internet, remoteIp] = await Promise.all([
            listBlocks(),
            isInternetBlockingAvailable(),
            isRemoteIpBlockingAvailable(),
        ]);
        return NextResponse.json({ blocks, capabilities: { internet, remoteIp } });
    } catch (error) {
        console.error('[API] Failed to read blocks:', error);
        return NextResponse.json({ error: 'Failed to read blocks' }, { status: 500 });
    }
}

export const POST = audited('device.block', async function (request: Request) {
    const body = await request.json().catch(() => null);
    const data = asRecord(body);
    if (!data) {
        return NextResponse.json({ error: 'invalid_target' }, { status: 400 });
    }

    const requesterIp = clientIpFromHeaders({
        'x-real-ip': request.headers.get('x-real-ip') ?? undefined,
    });

    let target: unknown = data.target;
    if (data.kind === 'remoteIp') {
        // The address comes only from the stored incident, never from the browser.
        const incidentId = typeof data.incidentId === 'string' ? data.incidentId.trim() : '';
        if (!incidentId) {
            return NextResponse.json({ error: 'invalid_target' }, { status: 400 });
        }
        let state;
        try {
            state = await loadSecurityState(restoreDetectorState);
        } catch {
            console.error('[API] Failed to read security state');
            return NextResponse.json({ error: 'backend_failed' }, { status: 502 });
        }
        const incident = state.incidents.find(candidate => candidate.id === incidentId);
        if (!incident) {
            return NextResponse.json({ error: 'not_found' }, { status: 404 });
        }
        const remote = extractRemoteIp(incident);
        if (!remote) {
            return NextResponse.json({ error: 'invalid_target' }, { status: 400 });
        }
        target = remote;
    }

    try {
        const result = await createBlock({
            kind: data.kind,
            target,
            durationMinutes: data.durationMinutes === undefined ? null : data.durationMinutes,
            createdBy: await sessionUser(),
            requesterIp,
        });

        if ('error' in result) {
            return NextResponse.json(
                { error: result.error },
                { status: errorStatus(result.error) }
            );
        }

        return NextResponse.json({ success: true, block: result.block });
    } catch (error) {
        if (isBlockFileError(error)) {
            console.error('[API] The block file is unreadable');
            return NextResponse.json({ error: 'block_file_invalid' }, { status: 500 });
        }
        console.error('[API] Failed to create block:', error);
        return NextResponse.json({ error: 'backend_failed' }, { status: 502 });
    }
});

export const DELETE = audited('device.block', async function (request: Request) {
    const body = await request.json().catch(() => null);
    const id = asRecord(body)?.id;
    if (typeof id !== 'string' || !id) {
        return NextResponse.json({ error: 'unknown_block' }, { status: 404 });
    }

    try {
        const result = await removeBlock(id);
        if ('error' in result) {
            return NextResponse.json(
                { error: result.error },
                { status: result.error === 'unknown_block' ? 404 : 502 }
            );
        }
        return NextResponse.json({ success: true });
    } catch (error) {
        if (isBlockFileError(error)) {
            console.error('[API] The block file is unreadable');
            return NextResponse.json({ error: 'block_file_invalid' }, { status: 500 });
        }
        console.error('[API] Failed to remove block:', error);
        return NextResponse.json({ error: 'backend_failed' }, { status: 502 });
    }
});
