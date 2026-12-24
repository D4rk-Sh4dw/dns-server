import { NextResponse } from 'next/server';

import { audited, sessionUser } from '@/lib/audited';
import { clientIpFromHeaders } from '@/lib/login-guard';
import {
    createWazuhResponse,
    isWazuhResponseFileError,
    listWazuhResponses,
    type WazuhResponseErrorCode,
} from '@/lib/wazuh-response';

export const dynamic = 'force-dynamic';

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function errorStatus(code: WazuhResponseErrorCode): number {
    switch (code) {
        case 'invalid_action':
        case 'invalid_index':
        case 'invalid_id':
        case 'invalid_duration':
        case 'invalid_address':
        case 'invalid_user':
            return 400;
        case 'finding_not_found':
        case 'unknown_user':
            return 404;
        case 'backend_failed':
            return 502;
        default:
            return 409;
    }
}

export async function GET() {
    try {
        const responses = await listWazuhResponses();
        return NextResponse.json({ responses });
    } catch (error) {
        if (isWazuhResponseFileError(error)) {
            console.error('[API] The Wazuh response file is unreadable');
            return NextResponse.json({ error: 'response_file_invalid' }, { status: 500 });
        }
        console.error('[API] Failed to read Wazuh responses:', error);
        return NextResponse.json({ error: 'Failed to read Wazuh responses' }, { status: 500 });
    }
}

export const POST = audited('wazuh.response', async function (request: Request) {
    const body = await request.json().catch(() => null);
    const data = asRecord(body);
    if (!data) {
        return NextResponse.json({ error: 'invalid_action' }, { status: 400 });
    }

    const requesterIp = clientIpFromHeaders({
        'x-real-ip': request.headers.get('x-real-ip') ?? undefined,
    });

    try {
        const result = await createWazuhResponse({
            action: data.action,
            findingIndex: data.findingIndex,
            findingId: data.findingId,
            minutes: data.minutes,
            confirmPrivate: data.confirmPrivate,
            createdBy: await sessionUser(),
            requesterIp,
        });
        if ('error' in result) {
            return NextResponse.json(
                { error: result.error },
                { status: errorStatus(result.error) }
            );
        }
        return NextResponse.json({ success: true, response: result.response });
    } catch (error) {
        if (isWazuhResponseFileError(error)) {
            console.error('[API] The Wazuh response file is unreadable');
            return NextResponse.json({ error: 'response_file_invalid' }, { status: 500 });
        }
        console.error('[API] Failed to create Wazuh response:', error);
        return NextResponse.json({ error: 'backend_failed' }, { status: 502 });
    }
});
