'use client';

import { EXPOSURE_PORTS } from '@/lib/exposure-types';
import type { DeviceChange } from '@/lib/wazuh-device-state';
import type { Translate } from '../helpers';

export { formatBytes } from '@/lib/format-bytes';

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

