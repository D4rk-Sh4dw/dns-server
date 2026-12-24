'use client';

import { EXPOSURE_PORTS } from '@/lib/exposure-types';
import type { DeviceChange } from '@/lib/wazuh-device-state';
import type { Translate } from '../helpers';

const EXPOSURE_KEYS = new Map(EXPOSURE_PORTS.map(definition => [definition.port, definition.key]));

/** Extra well-known ports not (yet) in the exposure table. */
const EXTRA_PORT_KEYS: Record<number, string> = {
    514: 'wazuh.device.port.514',
    5433: 'wazuh.device.port.5433',
    9001: 'wazuh.device.port.9001',
};

export function portServiceName(port: number, t: Translate): string {
    const key = EXPOSURE_KEYS.get(port) ?? EXTRA_PORT_KEYS[port];
    // Without a known name the process next to it says more than "unknown".
    return key ? t(key) : '';
}

export const SENSITIVE_NETWORK_PORTS = new Set([
    111, 139, 445, 1433, 1521, 2049, 3306, 5432, 5433, 6379, 27017,
]);

export function changeText(change: DeviceChange, t: Translate): string {
    return t(`wazuh.device.change.${change.kind}`, [change.label]);
}

export function formatBytes(bytes: number | null): string {
    if (bytes === null || !Number.isFinite(bytes)) return '—';
    if (bytes < 1024) return `${bytes} B`;
    const units = ['KiB', 'MiB', 'GiB', 'TiB'];
    const index = Math.min(Math.floor(Math.log2(bytes) / 10) - 1, units.length - 1);
    const value = bytes / 1024 ** (index + 1);
    return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[index]}`;
}
