import { NextResponse } from 'next/server';
import { diagnose } from '@/lib/diagnose';
import { isValidClient, normalizeDomain } from '@/lib/dns-diagnosis';

const ALLOWED_TYPES = new Set(['A', 'AAAA', 'CNAME', 'MX', 'TXT']);

export async function POST(request: Request) {
    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
    }

    const input =
        body !== null && typeof body === 'object' && !Array.isArray(body)
            ? (body as Record<string, unknown>)
            : {};

    const rawDomain = typeof input.domain === 'string' ? input.domain : '';
    const domain = normalizeDomain(rawDomain);
    if (!domain) {
        return NextResponse.json({ error: 'invalid_domain' }, { status: 400 });
    }

    const client = typeof input.client === 'string' ? input.client.trim() : '';
    if (client && !isValidClient(client)) {
        return NextResponse.json({ error: 'invalid_client' }, { status: 400 });
    }

    const rawType = typeof input.qtype === 'string' ? input.qtype.trim().toUpperCase() : '';
    const qtype = rawType || 'A';
    if (!ALLOWED_TYPES.has(qtype)) {
        return NextResponse.json({ error: 'invalid_type' }, { status: 400 });
    }

    try {
        const result = await diagnose({
            domain,
            client: client || null,
            qtype,
        });
        return NextResponse.json(result);
    } catch (error) {
        console.error('[api/diagnose] failed:', error);
        return NextResponse.json(
            {
                error:
                    error instanceof Error
                        ? error.message
                        : 'Diagnosis failed',
            },
            { status: 502 }
        );
    }
}
