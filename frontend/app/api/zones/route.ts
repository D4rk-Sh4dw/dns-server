import { NextResponse } from 'next/server';
import * as technitium from '@/lib/technitium';
import * as adguard from '@/lib/adguard';
import { audited } from '@/lib/audited';

// Unified Zone Management - orchestrates both AdGuard and Technitium

export async function GET() {
    try {
        let technitiumError = false;
        // Get zones from Technitium and forwarding rules from AdGuard
        const [techZones, dnsConfig] = await Promise.all([
            technitium.listZones().catch((error) => {
                console.error('Failed to fetch Technitium zones:', error);
                technitiumError = true;
                return { zones: [] };
            }),
            adguard.getDnsConfig().catch(() => ({ upstream_dns: [] })),
        ]);

        // Parse forwarding rules to extract domains and their targets
        const forwardingRules: { domain: string; target: string; isAD: boolean }[] = [];
        const upstreams: string[] = dnsConfig.upstream_dns || [];

        for (const upstream of upstreams) {
            const match = upstream.match(/\[\/([^/]+)\/\](.+)/);
            if (match) {
                const domains = match[1].split('/').filter(Boolean);
                const target = match[2];
                const isAD = !target.includes('dns-technitium') && !target.includes('172.25.0.101'); // If not pointing to Technitium, it's AD/external

                for (const domain of domains) {
                    forwardingRules.push({ domain, target, isAD });
                }
            }
        }

        // Merge zones with forwarding info
        const technitiumZones = (techZones.zones || []).map((zone: any) => ({
            ...zone,
            source: 'technitium',
            forwardingEnabled: forwardingRules.some(r => r.domain === zone.name),
        }));

        // Add AD-only zones (forwarding rules not backed by Technitium zones)
        const adZones = forwardingRules
            .filter(r => r.isAD && !technitiumZones.some((z: any) => z.name === r.domain))
            .map(r => ({
                name: r.domain,
                type: 'Forwarder',
                source: 'active-directory',
                forwardingEnabled: true,
                dcServers: r.target,
            }));

        return NextResponse.json({
            zones: [...technitiumZones, ...adZones],
            forwardingRules,
            ...(technitiumError ? { technitiumError: true } : {}),
        });
    } catch (error) {
        console.error('Unified zones error:', error);
        return NextResponse.json({ error: 'Failed to fetch zones' }, { status: 500 });
    }
}

export const POST = audited('zones.zone', async function (request: Request) {
    try {
        const body = await request.json();
        const { action, zone, type, isActiveDirectory, dcServers } = body;

        switch (action) {
            case 'create':
                if (isActiveDirectory && dcServers) {
                    // AD Domain: Just add forwarding rule to DC's DNS - no Technitium zone needed
                    const servers = dcServers.split(',').map((s: string) => s.trim()).filter(Boolean);
                    if (servers.length === 0) {
                        return NextResponse.json({ error: 'At least one DC IP is required' }, { status: 400 });
                    }

                    // Add forwarding rule for each DC (AdGuard will load-balance)
                    await adguard.addZoneForwarding(zone, servers[0], servers.slice(1));

                    return NextResponse.json({
                        success: true,
                        message: `AD domain ${zone} forwarding to ${servers.join(', ')}`
                    });
                } else {
                    // Regular zone: Create in Technitium + add forwarding in AdGuard
                    const { forwarder, protocol } = body;

                    // Map UI type to Technitium type
                    // UI 'ConditionalForwarder' -> Technitium 'Forwarder'
                    const techType = type === 'ConditionalForwarder' ? 'Forwarder' : (type || 'Primary');

                    // Based on plan: Create zone, then add FWD record if needed.

                    // If it's a Conditional Forwarder, we pass the forwarder option to createZone
                    // The 'forwarder' string should be the full IP or URL (handled by frontend now)
                    await technitium.createZone(zone, techType, { forwarder });

                    // We let createZone handle the forwarder setup. If it fails, it throws.
                    // We don't need manual addRecord('FWD') if the API accepts 'forwarder' param for 'Forwarder' zone type.
                    // But if protocol is 'Udp'/'Tcp', createZone might expect just IP?
                    // Frontend now sends full string provided by user. Technitium API is flexible.

                    if (type === 'ConditionalForwarder') {
                        // Zone created successfully
                    }


                    await adguard.addZoneForwarding(zone);

                    return NextResponse.json({
                        success: true,
                        message: `Zone ${zone} created and forwarding configured`
                    });
                }

            case 'delete':
                // Remove forwarding rule from AdGuard
                await adguard.removeZoneForwarding(zone);

                // Try to delete zone from Technitium (might not exist for AD-only zones)
                try {
                    await technitium.deleteZone(zone);
                } catch (err) {
                    // Ignore if zone doesn't exist in Technitium (AD-only zones)
                }

                return NextResponse.json({
                    success: true,
                    message: `Zone ${zone} deleted`
                });

            default:
                return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
        }
    } catch (error) {
        console.error('Unified zone action error:', error);
        return NextResponse.json({
            error: error instanceof Error ? error.message : 'Action failed'
        }, { status: 500 });
    }
});
