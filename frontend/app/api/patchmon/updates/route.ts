import { NextResponse } from 'next/server';

import { NO_STORE_HEADERS, hasSession } from '@/lib/api-session';
import { audited } from '@/lib/audited';
import { isPatchmonUpdateConfigured, loadPatchmonConfig } from '@/lib/patchmon-config';
import {
    fetchPatchmonPackages,
    PatchmonError,
    selectPatchmonPackages,
    triggerPatchmonUpdate,
} from '@/lib/patchmon-client';

export const dynamic = 'force-dynamic';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ALLOWED_FIELDS = new Set(['hostId', 'scope', 'confirm', 'expected']);

// Package counts derived by the handler, keyed by request: the audit summary
// needs the count of the server-side selection, which is not in the body.
const updateSummaries = new WeakMap<Request, { hostId: string; packageCount: number }>();

function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function statusForCode(code: string): number {
    if (code === 'run_active') return 409;
    if (code === 'not_configured' || code === 'update_not_configured') return 503;
    if (code === 'forbidden') return 403;
    if (code === 'unsupported') return 400;
    if (code === 'not_found') return 404;
    return 502;
}

async function handler(request: Request) {
    if (!(await hasSession())) {
        return NextResponse.json(
            { error: 'unauthorized' },
            { status: 401, headers: NO_STORE_HEADERS }
        );
    }

    const body: unknown = await request.json().catch(() => null);
    if (!isRecord(body)) {
        return NextResponse.json(
            { error: 'invalid_input' },
            { status: 400, headers: NO_STORE_HEADERS }
        );
    }
    if (Object.keys(body).some(key => !ALLOWED_FIELDS.has(key))) {
        return NextResponse.json(
            { error: 'invalid_input' },
            { status: 400, headers: NO_STORE_HEADERS }
        );
    }
    const { hostId, scope, confirm, expected } = body;
    if (
        typeof hostId !== 'string' ||
        !UUID_PATTERN.test(hostId) ||
        (scope !== 'security' && scope !== 'all') ||
        confirm !== true ||
        !Array.isArray(expected) ||
        expected.some(name => typeof name !== 'string')
    ) {
        return NextResponse.json(
            { error: 'invalid_input' },
            { status: 400, headers: NO_STORE_HEADERS }
        );
    }

    try {
        const config = await loadPatchmonConfig();
        if (!config) {
            return NextResponse.json(
                { error: 'not_configured' },
                { status: 503, headers: NO_STORE_HEADERS }
            );
        }
        if (!isPatchmonUpdateConfigured(config)) {
            return NextResponse.json(
                { error: 'update_not_configured' },
                { status: 503, headers: NO_STORE_HEADERS }
            );
        }

        // Reload the package list server-side; never trust the client's list.
        const { packages } = await fetchPatchmonPackages(config, hostId);
        const selection = selectPatchmonPackages(packages, scope, expected);
        if (!selection.ok) {
            const status =
                selection.error === 'packages_changed' || selection.error === 'nothing_to_update'
                    ? 409
                    : 400;
            return NextResponse.json(
                { error: selection.error },
                { status, headers: NO_STORE_HEADERS }
            );
        }

        updateSummaries.set(request, {
            hostId,
            packageCount: scope === 'security' ? selection.names.length : packages.filter(p => p.needsUpdate).length,
        });

        const result = await triggerPatchmonUpdate(config, {
            hostId,
            scope,
            names: selection.names,
        });
        return NextResponse.json({ runId: result.runId }, { headers: NO_STORE_HEADERS });
    } catch (error) {
        if (error instanceof PatchmonError) {
            // The client already decided `unknown_result` for ambiguous
            // trigger failures (502 -> 502 here); a timeout while loading
            // packages or logging in stays `timeout`.
            return NextResponse.json(
                { error: error.code },
                { status: statusForCode(error.code), headers: NO_STORE_HEADERS }
            );
        }
        console.error('[API] Failed to start PatchMon update');
        return NextResponse.json(
            { error: 'invalid_response' },
            { status: 500, headers: NO_STORE_HEADERS }
        );
    }
}

export const POST = audited(
    'patchmon.update',
    handler,
    request => {
        const summary = request ? updateSummaries.get(request) : undefined;
        if (!summary) return {};
        updateSummaries.delete(request as Request);
        return summary;
    }
);
