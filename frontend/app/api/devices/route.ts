import { NextResponse } from 'next/server';

import { audited } from '@/lib/audited';
import { deviceIncidentCounts, incidentCounts } from '@/lib/device-views';
import {
    addressOwner,
    approveAllDevices,
    deleteDevice,
    loadDeviceInventory,
    updateDevice,
    updateDeviceInventory,
    type DeviceUpdateError,
} from '@/lib/device-inventory';
import { listBlocks } from '@/lib/response-actions';
import { restoreDetectorState } from '@/lib/security-rules';
import { loadSecurityState } from '@/lib/security-store';
import { loadWazuhConfig } from '@/lib/wazuh-config';
import { agentLightByAddress, peekWazuhOverview } from '@/lib/wazuh-client';
import { loadWazuhInsightsState } from '@/lib/wazuh-insights-state';
import type { WazuhLight } from '@/lib/wazuh-explain';

export const dynamic = 'force-dynamic';

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

export async function GET() {
    try {
        const [inventory, state, blocks] = await Promise.all([
            loadDeviceInventory(),
            loadSecurityState(restoreDetectorState),
            listBlocks(),
        ]);

        const now = Date.now();

        // Display only: the light of an active Wazuh agent whose IP the device
        // owns right now. A slow or broken Wazuh never delays this route.
        const deviceLights = new Map<string, WazuhLight>();
        try {
            const wazuhConfig = await loadWazuhConfig();
            const mutes = await loadWazuhInsightsState()
                .then(state => state.mutes)
                .catch(() => []);
            const overview = wazuhConfig ? peekWazuhOverview(wazuhConfig, now, { mutes }) : null;
            if (overview) {
                for (const [address, entry] of agentLightByAddress(overview)) {
                    const owner = addressOwner(inventory, address, now);
                    if (owner && !deviceLights.has(owner.key)) {
                        deviceLights.set(owner.key, entry.light);
                    }
                }
            }
        } catch {
            // Wazuh is optional; the device list stays usable without it.
        }

        const counts = incidentCounts(state.incidents);
        const ownerOf = (address: string): string | null =>
            addressOwner(inventory, address, now)?.key ?? null;
        const active = blocks.filter(
            block => block.expiresAt === null || block.expiresAt > now
        );

        const devices = Object.values(inventory.devices).map(device => ({
            ...device,
            openIncidents: deviceIncidentCounts(device, counts, ownerOf),
            blocks: active
                .filter(
                    block =>
                        (block.kind === 'deviceDns' || block.kind === 'deviceInternet') &&
                        block.target === device.key
                )
                .map(block => block.id),
            wazuhLight: deviceLights.get(device.key) ?? null,
        }));

        return NextResponse.json({ devices, createdAt: inventory.createdAt });
    } catch (error) {
        console.error('[API] Failed to read devices:', error);
        return NextResponse.json({ error: 'Failed to read devices' }, { status: 500 });
    }
}

function updateErrorStatus(error: DeviceUpdateError): number {
    return error === 'unknown_device' ? 404 : 400;
}

export const PATCH = audited('device.update', async function (request: Request) {
    const body = await request.json().catch(() => null);
    const data = asRecord(body);
    const key = data?.key;
    if (!data || typeof key !== 'string' || !key) {
        return NextResponse.json({ error: 'invalid_key' }, { status: 400 });
    }

    try {
        const outcome: { error: DeviceUpdateError | null } = { error: null };

        await updateDeviceInventory(inventory => {
            const result = updateDevice(inventory, key, data);
            if ('error' in result) {
                outcome.error = result.error;
                return null;
            }
            return result.inventory === inventory ? null : result.inventory;
        });

        if (outcome.error !== null) {
            return NextResponse.json(
                { error: outcome.error },
                { status: updateErrorStatus(outcome.error) }
            );
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('[API] Failed to update device:', error);
        return NextResponse.json({ error: 'Failed to update device' }, { status: 500 });
    }
});

export const POST = audited('device.update', async function (request: Request) {
    const body = await request.json().catch(() => null);
    if (asRecord(body)?.action !== 'approveAll') {
        return NextResponse.json({ error: 'invalid_action' }, { status: 400 });
    }

    try {
        await updateDeviceInventory(inventory => {
            const next = approveAllDevices(inventory);
            return next === inventory ? null : next;
        });
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('[API] Failed to approve devices:', error);
        return NextResponse.json({ error: 'Failed to update devices' }, { status: 500 });
    }
});

export const DELETE = audited('device.update', async function (request: Request) {
    const body = await request.json().catch(() => null);
    const key = asRecord(body)?.key;
    if (typeof key !== 'string' || !key) {
        return NextResponse.json({ error: 'invalid_key' }, { status: 400 });
    }

    try {
        let removed = false;
        await updateDeviceInventory(inventory => {
            const next = deleteDevice(inventory, key);
            if (next === null) return null;
            removed = true;
            return next;
        });

        if (!removed) {
            return NextResponse.json({ error: 'unknown_device' }, { status: 404 });
        }
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('[API] Failed to delete device:', error);
        return NextResponse.json({ error: 'Failed to delete device' }, { status: 500 });
    }
});
