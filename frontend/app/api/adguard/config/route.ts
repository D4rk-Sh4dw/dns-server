import { NextResponse } from 'next/server';
import * as adguard from '@/lib/adguard';
import { audited } from '@/lib/audited';

export async function GET() {
    try {
        const config = await adguard.getDnsConfig();
        return NextResponse.json(config);
    } catch (error) {
        return NextResponse.json({ error: 'Failed to fetch config' }, { status: 500 });
    }
}

export const POST = audited('adguard.config', async function (request: Request) {
    try {
        const body = await request.json();
        // Body should contain the partial config updates
        // Body should contain the partial config updates
        await adguard.updateDnsConfig(body);
        return NextResponse.json({ success: true });
    } catch (error) {
        return NextResponse.json({ error: 'Failed to update config' }, { status: 500 });
    }
});
