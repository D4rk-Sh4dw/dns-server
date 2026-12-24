import { NextResponse } from 'next/server';

import { audited, sessionUser } from '@/lib/audited';
import { loadWazuhConfig } from '@/lib/wazuh-config';
import {
    getWazuhExceptionStore,
    parseWazuhExceptionInput,
} from '@/lib/wazuh-exceptions';

export const dynamic = 'force-dynamic';

function statusForError(error: string): number {
    if (error === 'invalid_input' || error === 'unsupported_value' || error === 'missing_folder') {
        return 400;
    }
    if (error === 'not_found' || error === 'no_findings') return 404;
    if (
        error === 'not_uniform' ||
        error === 'level_too_high' ||
        error === 'unknown_level' ||
        error === 'protected_source' ||
        error === 'covers_important' ||
        error === 'limit_reached' ||
        error === 'name_mismatch'
    ) {
        return 409;
    }
    if (error === 'not_configured') return 400;
    return 502;
}

function fail(error: string, status?: number) {
    return NextResponse.json({ error }, { status: status ?? statusForError(error) });
}

function inputFromQuery(params: URLSearchParams) {
    const narrow = params.get('narrow');
    return parseWazuhExceptionInput({
        agentId: params.get('agentId') ?? '',
        ruleId: params.get('ruleId') ?? '',
        folder: params.get('folder') || null,
        narrow: narrow ? narrow.split(',').filter(Boolean) : [],
    });
}

export async function GET(request: Request) {
    const params = new URL(request.url).searchParams;
    if (params.has('preview')) {
        const input = inputFromQuery(params);
        if (!input) return fail('invalid_input');
        try {
            const config = await loadWazuhConfig();
            if (!config) return fail('not_configured');
            const store = await getWazuhExceptionStore();
            const result = await store.preview(input);
            if (!result.ok) return fail(result.error);
            return NextResponse.json({ preview: result.preview });
        } catch {
            console.error('[API] Wazuh exception preview failed');
            return fail('invalid_response');
        }
    }
    try {
        const store = await getWazuhExceptionStore();
        return NextResponse.json({ exceptions: await store.list() });
    } catch {
        console.error('[API] Wazuh exception list failed');
        return fail('invalid_state_file', 500);
    }
}

export const POST = audited('wazuh.exception', async function (request: Request) {
    const input = parseWazuhExceptionInput(await request.json().catch(() => null));
    if (!input) return fail('invalid_input');
    try {
        const config = await loadWazuhConfig();
        if (!config) return fail('not_configured');
        const store = await getWazuhExceptionStore();
        const result = await store.create(input, await sessionUser());
        if (!result.ok) return fail(result.error);
        return NextResponse.json({ success: true, exception: result.exception });
    } catch {
        console.error('[API] Wazuh exception create failed');
        return fail('invalid_response');
    }
});

export const DELETE = audited('wazuh.exception_remove', async function (request: Request) {
    const id = new URL(request.url).searchParams.get('id') ?? '';
    if (!id || id.length > 120) return fail('invalid_input');
    try {
        const store = await getWazuhExceptionStore();
        const result = await store.remove(id);
        if (!result.ok) return fail(result.error);
        return NextResponse.json({ success: true });
    } catch {
        console.error('[API] Wazuh exception remove failed');
        return fail('invalid_response');
    }
});
