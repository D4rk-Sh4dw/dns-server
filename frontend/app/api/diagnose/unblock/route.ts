import { NextResponse } from 'next/server';
import { buildUnblockRule, isValidClient, normalizeDomain } from '@/lib/dns-diagnosis';
import { resolvePersistentClient } from '@/lib/diagnose';
import { listUnblocks, revokeUnblock, unblockDomain } from '@/lib/temporary-unblocks';
import { audited } from '@/lib/audited';

export async function GET() {
    try {
        const unblocks = await listUnblocks();
        return NextResponse.json({ unblocks });
    } catch (error) {
        console.error('[api/diagnose/unblock] GET failed:', error);
        return NextResponse.json(
            { error: error instanceof Error ? error.message : 'Failed to load unblocks' },
            { status: 500 }
        );
    }
}

export const POST = audited('diagnose.unblock', async function (request: Request) {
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

    const domain = normalizeDomain(typeof input.domain === 'string' ? input.domain : '');
    if (!domain) {
        return NextResponse.json({ error: 'invalid_domain' }, { status: 400 });
    }

    const client = typeof input.client === 'string' ? input.client.trim() : '';
    if (client && !isValidClient(client)) {
        return NextResponse.json({ error: 'invalid_client' }, { status: 400 });
    }

    const duration = input.duration === '1h' ? '1h' : input.duration === 'permanent' ? 'permanent' : null;
    if (!duration) {
        return NextResponse.json({ error: 'invalid_duration' }, { status: 400 });
    }

    try {
        let clientLabel: string | null = null;
        let rule: string;

        if (client) {
            const persistentClient = await resolvePersistentClient(client);
            const name = persistentClient?.name ?? null;
            clientLabel = name ?? client;
            rule = buildUnblockRule(
                domain,
                name ? { address: client, name } : { address: client }
            );
        } else {
            rule = buildUnblockRule(domain);
        }

        const result = await unblockDomain({
            rule,
            domain,
            clientLabel,
            durationMinutes: duration === '1h' ? 60 : null,
        });

        return NextResponse.json({ success: true, rule, ...result });
    } catch (error) {
        console.error('[api/diagnose/unblock] POST failed:', error);
        return NextResponse.json(
            {
                error:
                    error instanceof Error
                        ? error.message
                        : 'Failed to unblock domain',
            },
            { status: 502 }
        );
    }
});

export const DELETE = audited('diagnose.unblock', async function (request: Request) {
    const id = new URL(request.url).searchParams.get('id');
    if (!id) {
        return NextResponse.json({ error: 'missing_id' }, { status: 400 });
    }

    try {
        const removed = await revokeUnblock(id);
        if (!removed) {
            return NextResponse.json({ error: 'not_found' }, { status: 404 });
        }
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('[api/diagnose/unblock] DELETE failed:', error);
        return NextResponse.json(
            {
                error:
                    error instanceof Error
                        ? error.message
                        : 'Failed to remove unblock',
            },
            { status: 502 }
        );
    }
});
