import { NextResponse } from 'next/server';

import { loadWazuhConfig } from '@/lib/wazuh-config';
import { toWazuhCode, wazuhIndexerSearch } from '@/lib/wazuh-client';
import {
    buildSearchCsv,
    fetchSearchExport,
    fetchWazuhSearch,
    fetchWazuhSearchHistogram,
    parseSearchBody,
} from '@/lib/wazuh-search';

export const dynamic = 'force-dynamic';

// POST only: user, IP and free text must never travel in the URL.
export async function POST(request: Request) {
    const body = await request.json().catch(() => null);
    const parsed = parseSearchBody(body, Date.now());
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

    let config;
    try {
        config = await loadWazuhConfig();
    } catch {
        return NextResponse.json({ error: 'invalid_response' }, { status: 500 });
    }
    if (!config) return NextResponse.json({ error: 'not_configured' }, { status: 400 });

    const search = wazuhIndexerSearch(config);

    if (parsed.export) {
        try {
            const rows = await fetchSearchExport(search, parsed.filters);
            return new Response(buildSearchCsv(rows), {
                headers: {
                    'Content-Type': 'text/csv; charset=utf-8',
                    'Content-Disposition': 'attachment; filename="wazuh-search.csv"',
                    'Cache-Control': 'no-store',
                },
            });
        } catch (error) {
            return NextResponse.json({ error: toWazuhCode(error) }, { status: 502 });
        }
    }

    try {
        const [result, histogramResult] = await Promise.allSettled([
            fetchWazuhSearch(search, parsed.filters, parsed.searchAfter),
            fetchWazuhSearchHistogram(search, parsed.filters),
        ]);
        if (result.status === 'rejected') {
            return NextResponse.json({ error: toWazuhCode(result.reason) }, { status: 502 });
        }
        return NextResponse.json({
            ...result.value,
            histogram: histogramResult.status === 'fulfilled' ? histogramResult.value : [],
            histogramError: histogramResult.status === 'rejected',
        });
    } catch (error) {
        return NextResponse.json({ error: toWazuhCode(error) }, { status: 502 });
    }
}
