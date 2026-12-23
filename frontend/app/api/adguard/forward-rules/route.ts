import { NextResponse } from 'next/server';
import * as adguard from '@/lib/adguard';
import { audited } from '@/lib/audited';
import { parseForwardRule } from '@/lib/dns-diagnosis';
import type { ForwardRule } from '@/lib/dns-diagnosis';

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

async function getUpstreams(): Promise<string[]> {
    const config = await adguard.getDnsConfig();
    return Array.isArray(config?.upstream_dns)
        ? config.upstream_dns.filter(
              (entry: unknown): entry is string => typeof entry === 'string'
          )
        : [];
}

export async function GET() {
    try {
        const upstreams = await getUpstreams();
        const rules: ForwardRule[] = [];
        for (const line of upstreams) {
            const rule = parseForwardRule(line);
            if (rule) rules.push(rule);
        }

        return NextResponse.json({ rules });
    } catch (error) {
        console.error('[api/adguard/forward-rules] GET failed:', error);
        return NextResponse.json(
            { error: 'Failed to load forwarding rules' },
            { status: 502 }
        );
    }
}

export const POST = audited('adguard.forward_rule', async function (request: Request) {
    const parsed = await parseBody(request);
    if (!parsed.ok) {
        return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
    }

    const rawDomains = Array.isArray(parsed.body.domains) ? parsed.body.domains : [];
    const rawServers = Array.isArray(parsed.body.servers) ? parsed.body.servers : [];

    const domains = rawDomains
        .filter((value): value is string => typeof value === 'string')
        .map(value => value.trim())
        .filter(Boolean);
    const servers = rawServers
        .filter((value): value is string => typeof value === 'string')
        .map(value => value.trim())
        .filter(Boolean);

    if (domains.length === 0 || servers.length === 0) {
        return NextResponse.json(
            { error: 'At least one domain and one server are required' },
            { status: 400 }
        );
    }

    if (domains.some(domain => /[\s/\[\]]/.test(domain))) {
        return NextResponse.json(
            { error: 'Domains must not contain whitespace, "/", "[" or "]"' },
            { status: 400 }
        );
    }

    if (servers.some(server => /\s/.test(server))) {
        return NextResponse.json(
            { error: 'Servers must not contain whitespace' },
            { status: 400 }
        );
    }

    const rule = `[/${domains.join('/')}/]${servers.join(' ')}`;

    try {
        const upstreams = await getUpstreams();
        if (upstreams.includes(rule)) {
            return NextResponse.json(
                { error: 'This forwarding rule already exists', rule },
                { status: 409 }
            );
        }

        await adguard.updateDnsConfig({ upstream_dns: [rule, ...upstreams] });

        return NextResponse.json({ success: true, rule });
    } catch (error) {
        console.error('[api/adguard/forward-rules] POST failed:', error);
        return NextResponse.json(
            {
                error:
                    error instanceof Error
                        ? error.message
                        : 'Failed to add forwarding rule',
            },
            { status: 502 }
        );
    }
});

export const DELETE = audited('adguard.forward_rule', async function (request: Request) {
    const parsed = await parseBody(request);
    if (!parsed.ok) {
        return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
    }

    const raw =
        typeof parsed.body.raw === 'string' ? parsed.body.raw.trim() : '';
    if (!raw) {
        return NextResponse.json({ error: 'Rule is required' }, { status: 400 });
    }

    try {
        const upstreams = await getUpstreams();
        const remaining = upstreams.filter(line => line.trim() !== raw);
        if (remaining.length === upstreams.length) {
            return NextResponse.json(
                { error: 'Forwarding rule not found' },
                { status: 404 }
            );
        }

        await adguard.updateDnsConfig({ upstream_dns: remaining });

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('[api/adguard/forward-rules] DELETE failed:', error);
        return NextResponse.json(
            {
                error:
                    error instanceof Error
                        ? error.message
                        : 'Failed to remove forwarding rule',
            },
            { status: 502 }
        );
    }
});
