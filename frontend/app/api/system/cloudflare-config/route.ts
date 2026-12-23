import { NextResponse } from 'next/server';
import {
    isConfigured,
    readStoredCloudflareConfig,
    saveCloudflareConfig,
    type CloudflareCredentials,
} from '@/lib/cloudflare-config';
import { audited } from '@/lib/audited';

export async function GET() {
    try {
        const cfg = await readStoredCloudflareConfig();
        return NextResponse.json({
            configured: isConfigured(cfg),
            authType: cfg.authType,
            email: cfg.email ?? '',
            hasApiToken: !!cfg.apiToken,
            hasApiKey: !!cfg.apiKey,
        });
    } catch (err) {
        console.error('Failed to read Cloudflare config:', err);
        return NextResponse.json({ error: 'Failed to read config' }, { status: 500 });
    }
}

export const POST = audited('system.cloudflare_config', async function (request: Request) {
    try {
        const body = (await request.json()) as {
            authType?: string;
            email?: string;
            apiToken?: string;
            apiKey?: string;
            clearSecrets?: boolean;
        };

        const stored = await readStoredCloudflareConfig();

        if (body.clearSecrets === true) {
            // Wipe both secrets but keep the selected auth type / email.
            await saveCloudflareConfig({
                authType: stored.authType,
                email: stored.email,
            });
            return NextResponse.json({ success: true, configured: false });
        }

        const authType: CloudflareCredentials['authType'] = body.authType === 'key' ? 'key' : 'token';
        const email = typeof body.email === 'string' && body.email ? body.email : undefined;
        // Empty / absent secrets keep the currently stored value.
        const apiToken = typeof body.apiToken === 'string' && body.apiToken ? body.apiToken : stored.apiToken;
        const apiKey = typeof body.apiKey === 'string' && body.apiKey ? body.apiKey : stored.apiKey;

        const cfg: CloudflareCredentials = { authType, email, apiToken, apiKey };
        await saveCloudflareConfig(cfg);

        return NextResponse.json({ success: true, configured: isConfigured(cfg) });
    } catch (err) {
        console.error('Failed to save Cloudflare config:', err);
        return NextResponse.json({ error: 'Failed to save config' }, { status: 500 });
    }
});
