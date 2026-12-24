// Route wrapper that writes one audit entry per mutating request.
//
// Kept apart from audit-log.ts because it needs next-auth; the storage and the
// summary helper stay free of next imports so `node --test` can load them.

import { randomUUID } from 'node:crypto';

import { getServerSession } from 'next-auth/next';

import { appendAudit, summarizeBody, type AuditEntry } from './audit-log';
import { clientIpFromHeaders } from './login-guard';

const MAX_BODY_BYTES = 64 * 1024;

type AuditSummary = Record<string, string | number | boolean>;
type RouteHandler<Args extends unknown[]> = (...args: Args) => Promise<Response>;

function mergeSummaries(base: AuditSummary, extra: AuditSummary): AuditSummary {
    const merged: AuditSummary = { ...base };
    for (const [key, value] of Object.entries(extra)) {
        if (key === 'otherFields') {
            const current = typeof merged.otherFields === 'number' ? merged.otherFields : 0;
            merged.otherFields = current + (value as number);
            continue;
        }
        merged[key] = value;
    }
    return merged;
}

/** Summarizes DELETE query parameters with the same allowlist as bodies. */
function summarizeQuery(url: URL): AuditSummary {
    const params: Record<string, string> = {};
    for (const [key, value] of url.searchParams) {
        if (!(key in params)) params[key] = value;
    }
    return summarizeBody(params);
}

/**
 * Reads a JSON body through a clone of the request, only when the content type
 * is JSON and a content-length header of at most 64 KB is present. Failures
 * leave the summary empty.
 */
async function summarizeRequest(request: Request | undefined): Promise<AuditSummary> {
    if (!request) return {};

    let summary: AuditSummary = {};
    if (request.method === 'DELETE') {
        try {
            summary = summarizeQuery(new URL(request.url));
        } catch {
            summary = {};
        }
    }

    const contentType = request.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().includes('application/json')) return summary;

    const rawLength = request.headers.get('content-length');
    if (rawLength === null) return summary;
    const length = Number(rawLength);
    if (!Number.isFinite(length) || length < 0 || length > MAX_BODY_BYTES) return summary;

    try {
        const parsed: unknown = await request.clone().json();
        return mergeSummaries(summary, summarizeBody(parsed));
    } catch {
        return summary;
    }
}

/** Session user of the current request, for routes that need to record it. */
export async function sessionUser(): Promise<string> {
    if (process.env.AUTH_DISABLED === 'true') return 'auth-disabled';
    try {
        const session = await getServerSession();
        const name = session?.user?.name;
        return typeof name === 'string' && name ? name : 'anonymous';
    } catch {
        return 'anonymous';
    }
}

function requestHeaders(request: Request | undefined): Record<string, unknown> {
    if (!request) return {};
    const headers: Record<string, unknown> = {};
    request.headers.forEach((value, key) => {
        headers[key] = value;
    });
    return headers;
}

async function writeEntry(params: {
    action: string;
    request: Request | undefined;
    status: number;
    ok: boolean;
    summary: AuditSummary;
}): Promise<void> {
    try {
        const entry: AuditEntry = {
            id: randomUUID(),
            time: Date.now(),
            user: await sessionUser(),
            ip: clientIpFromHeaders(requestHeaders(params.request)),
            action: params.action,
            method: params.request?.method ?? 'GET',
            status: params.status,
            ok: params.ok,
            summary: params.summary,
        };
        await appendAudit(entry);
    } catch (error) {
        // Auditing must never break or change the response.
        console.error('[Audit] Failed to append entry:', error);
    }
}

/**
 * Wraps a route handler with auditing and keeps its signature. The request is
 * inspected before the handler runs, the entry is written afterwards; a thrown
 * handler is logged as 500 and rethrown.
 *
 * `extraSummary` runs after the handler and merges values the body alone
 * cannot carry (for example a derived package count); it must only return
 * allowlisted, secret-free values.
 */
export function audited<Args extends unknown[]>(
    action: string,
    handler: RouteHandler<Args>,
    extraSummary?: (request: Request | undefined, response: Response) => AuditSummary | Promise<AuditSummary>
): RouteHandler<Args> {
    return async (...args: Args) => {
        const request = args[0] instanceof Request ? args[0] : undefined;
        let summary = await summarizeRequest(request);

        let response: Response;
        try {
            response = await handler(...args);
        } catch (error) {
            await writeEntry({ action, request, status: 500, ok: false, summary });
            throw error;
        }

        if (extraSummary) {
            try {
                summary = mergeSummaries(summary, await extraSummary(request, response));
            } catch {
                // Auditing must never break or change the response.
            }
        }

        await writeEntry({
            action,
            request,
            status: response.status,
            ok: response.ok,
            summary,
        });
        return response;
    };
}
