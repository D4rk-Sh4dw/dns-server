import { NextResponse } from 'next/server';
import * as adguard from '@/lib/adguard';
import { audited } from '@/lib/audited';

async function parseBody(
    request: Request
): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false }> {
    try {
        const parsed: unknown = await request.json();
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
            return { ok: false };
        }
        return { ok: true, body: parsed as Record<string, unknown> };
    } catch {
        return { ok: false };
    }
}

export async function GET() {
    try {
        const rewrites: unknown = await adguard.getRewrites();
        return NextResponse.json({
            rewrites: Array.isArray(rewrites) ? rewrites : [],
        });
    } catch (error) {
        console.error('[api/adguard/rewrites] GET failed:', error);
        return NextResponse.json(
            { error: 'Failed to load DNS rewrites' },
            { status: 502 }
        );
    }
}

export const POST = audited('adguard.rewrite', async function (request: Request) {
    const parsed = await parseBody(request);
    if (!parsed.ok) {
        return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
    }

    const domain =
        typeof parsed.body.domain === 'string' ? parsed.body.domain.trim() : '';
    const answer =
        typeof parsed.body.answer === 'string' ? parsed.body.answer.trim() : '';
    if (!domain || !answer) {
        return NextResponse.json(
            { error: 'Domain and answer are required' },
            { status: 400 }
        );
    }

    try {
        await adguard.addRewrite(domain, answer);
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('[api/adguard/rewrites] POST failed:', error);
        return NextResponse.json(
            {
                error:
                    error instanceof Error
                        ? error.message
                        : 'Failed to add DNS rewrite',
            },
            { status: 502 }
        );
    }
});

export const DELETE = audited('adguard.rewrite', async function (request: Request) {
    const parsed = await parseBody(request);
    if (!parsed.ok) {
        return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
    }

    const domain =
        typeof parsed.body.domain === 'string' ? parsed.body.domain.trim() : '';
    const answer =
        typeof parsed.body.answer === 'string' ? parsed.body.answer.trim() : '';
    if (!domain || !answer) {
        return NextResponse.json(
            { error: 'Domain and answer are required' },
            { status: 400 }
        );
    }

    try {
        await adguard.deleteRewrite(domain, answer);
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('[api/adguard/rewrites] DELETE failed:', error);
        return NextResponse.json(
            {
                error:
                    error instanceof Error
                        ? error.message
                        : 'Failed to remove DNS rewrite',
            },
            { status: 502 }
        );
    }
});
