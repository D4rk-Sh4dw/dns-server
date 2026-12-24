// Pure UI logic for the device inventory and the manual block actions.
//
// No runtime imports: only `import type`, so `node --test` can load this
// module through type stripping.

import type {
    ActiveBlock,
    BlockKind,
    DeviceApproval,
    DeviceRecord,
    DeviceSource,
    DeviceType,
} from '../../lib/device-types';
import type { Incident } from '../security/types';
import type { DeviceWithMeta, SeverityCounts } from './types';

export type Translate = (key: string, args?: (string | number)[]) => string;

// ==================== devices ====================

export type ApprovalFilter = 'all' | DeviceApproval;
export type TypeFilter = 'all' | DeviceType;

export interface DeviceFilters {
    search: string;
    approval: ApprovalFilter;
    type: TypeFilter;
}

/** A device nobody looked at yet and that was not part of the first run. */
export function isNewDevice(device: Pick<DeviceWithMeta, 'approval' | 'baseline'>): boolean {
    return device.approval === 'new' && !device.baseline;
}

export function countNewDevices(devices: readonly DeviceWithMeta[]): number {
    return devices.filter(isNewDevice).length;
}

export function deviceMac(key: string): string | null {
    if (!key.startsWith('mac:')) return null;
    const hex = key.slice(4).toLowerCase();
    if (!/^[0-9a-f]{12}$/.test(hex)) return null;
    return hex.toUpperCase().replace(/(..)(?=.)/g, '$1:');
}

export function primaryAddress(device: Pick<DeviceRecord, 'key' | 'ips'>): string | null {
    if (device.ips.length > 0) return device.ips[0].address;
    if (device.key.startsWith('ip:')) return device.key.slice(3);
    return null;
}

/** Custom name, then the observed name, then the current address. */
export function deviceDisplayName(device: Pick<DeviceRecord, 'key' | 'customName' | 'observedName' | 'ips'>): string {
    const custom = device.customName.trim();
    if (custom) return custom;
    const observed = device.observedName.trim();
    if (observed) return observed;
    return primaryAddress(device) ?? device.key;
}

/**
 * New, not-baseline devices first, then the most recent activity. The key is
 * the tie-breaker, so the order stays stable between polls.
 */
export function sortDevices(devices: readonly DeviceWithMeta[]): DeviceWithMeta[] {
    return [...devices].sort((a, b) => {
        const rank = Number(isNewDevice(b)) - Number(isNewDevice(a));
        if (rank !== 0) return rank;
        if (a.lastSeen !== b.lastSeen) return b.lastSeen - a.lastSeen;
        return a.key.localeCompare(b.key);
    });
}

/** Search covers name, every address, MAC, vendor and owner. */
export function filterDevices(
    devices: readonly DeviceWithMeta[],
    filters: DeviceFilters
): DeviceWithMeta[] {
    const query = filters.search.trim().toLowerCase();

    return devices.filter(device => {
        if (filters.approval !== 'all' && device.approval !== filters.approval) return false;
        if (filters.type !== 'all' && device.type !== filters.type) return false;
        if (!query) return true;

        const mac = deviceMac(device.key);
        const haystack = [
            device.customName,
            device.observedName,
            device.key,
            device.vendor,
            device.owner,
            mac ?? '',
            ...device.ips.map(entry => entry.address),
        ]
            .join(' ')
            .toLowerCase();

        return haystack.includes(query);
    });
}

export function typeLabel(type: DeviceType | null, t: Translate): string {
    return type ? t(`devices.type.${type}`) : t('devices.type_none');
}

export function sourceLabel(source: DeviceSource, t: Translate): string {
    return t(`devices.source.${source}`);
}

export function incidentSummary(counts: SeverityCounts, t: Translate): string {
    const total = counts.high + counts.medium + counts.low;
    return total === 0 ? t('devices.incidents_none') : t('devices.incidents_count', [total]);
}

// ==================== blocks ====================

export type BlockState =
    | 'active'
    | 'applying'
    | 'remove_failed'
    | 'awaiting_address'
    | 'expired';

export const BLOCK_STATE_KEYS: Readonly<Record<BlockState, string>> = {
    active: 'blocks.state_active',
    applying: 'blocks.state_applying',
    remove_failed: 'blocks.state_remove_failed',
    awaiting_address: 'blocks.state_awaiting_address',
    expired: 'blocks.state_expired',
};

/**
 * A block that is still being applied, a failed removal that will be retried,
 * a device block that waits for a fresh address, or a plain active block.
 */
export function blockState(block: ActiveBlock, now: number): BlockState {
    if (block.lastError === 'remove_failed') return 'remove_failed';
    if (block.expiresAt !== null && block.expiresAt <= now) return 'expired';
    if (block.lastError !== null) return 'applying';
    if (block.kind !== 'domain' && block.applied.length === 0) return 'awaiting_address';
    return 'active';
}

/** A block that still concerns the user: active or with a pending cleanup. */
export function isBlockVisible(block: ActiveBlock, now: number): boolean {
    if (block.lastError === 'remove_failed') return true;
    return block.expiresAt === null || block.expiresAt > now;
}

export function activeDeviceBlocks(
    blocks: readonly ActiveBlock[],
    key: string,
    now: number
): ActiveBlock[] {
    return blocks.filter(
        block =>
            (block.kind === 'deviceDns' || block.kind === 'deviceInternet') &&
            block.target === key &&
            isBlockVisible(block, now)
    );
}

export function remainingMs(expiresAt: number | null, now: number): number | null {
    if (expiresAt === null) return null;
    return Math.max(0, expiresAt - now);
}

/** Rounded up, so "1 min" never means "already gone". */
export function formatRemaining(expiresAt: number | null, now: number, t: Translate): string {
    if (expiresAt === null) return t('blocks.remaining_forever');
    const ms = remainingMs(expiresAt, now) ?? 0;
    if (ms <= 0) return t('blocks.state_expired');

    const minutes = Math.ceil(ms / 60_000);
    if (minutes < 60) return t('blocks.remaining_minutes', [minutes]);
    const hours = Math.ceil(minutes / 60);
    if (hours < 24) return t('blocks.remaining_hours', [hours]);
    return t('blocks.remaining_days', [Math.ceil(hours / 24)]);
}

export function blockKindLabel(kind: BlockKind, t: Translate): string {
    return t(`blocks.kind_${kind}`);
}

export function blockStateLabel(state: BlockState, t: Translate): string {
    return t(BLOCK_STATE_KEYS[state]);
}

// ==================== API error codes ====================

/**
 * Every code of `BlockErrorCode` in lib/response-actions.ts plus the file and
 * removal codes the routes can answer with. The test checks that each one has
 * a translation in both languages.
 */
export const BLOCK_ERROR_KEYS: Readonly<Record<string, string>> = {
    invalid_kind: 'blocks.error_invalid_kind',
    invalid_target: 'blocks.error_invalid_target',
    invalid_duration: 'blocks.error_invalid_duration',
    unknown_device: 'blocks.error_unknown_device',
    no_addresses: 'blocks.error_no_addresses',
    not_configured: 'blocks.error_not_configured',
    allowlist_mode: 'blocks.error_allowlist_mode',
    already_blocked: 'blocks.error_already_blocked',
    already_blocked_elsewhere: 'blocks.error_already_blocked_elsewhere',
    protected_device: 'blocks.error_protected_device',
    requester_unknown: 'blocks.error_requester_unknown',
    backend_failed: 'blocks.error_backend_failed',
    protection_unavailable: 'blocks.error_protection_unavailable',
    not_found: 'blocks.error_not_found',
    block_file_invalid: 'blocks.error_block_file_invalid',
    unknown_block: 'blocks.error_unknown_block',
};

export function blockErrorKey(code: string): string {
    return BLOCK_ERROR_KEYS[code] ?? 'blocks.error_unknown';
}

/** Codes of `DeviceUpdateError` in lib/device-inventory.ts. */
export const DEVICE_ERROR_KEYS: Readonly<Record<string, string>> = {
    unknown_device: 'devices.error_unknown_device',
    invalid_custom_name: 'devices.error_invalid_custom_name',
    invalid_owner: 'devices.error_invalid_owner',
    invalid_notes: 'devices.error_invalid_notes',
    invalid_type: 'devices.error_invalid_type',
    invalid_approval: 'devices.error_invalid_approval',
};

export function deviceErrorKey(code: string): string {
    return DEVICE_ERROR_KEYS[code] ?? 'devices.error_generic';
}

// ==================== incident domains ====================

const IPV4 =
    /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

/** Browser-side guard; the server validates the domain again. */
export function isIpAddress(value: string): boolean {
    const text = value.trim();
    if (IPV4.test(text)) return true;
    if (!text.includes(':')) return false;
    return /^[0-9a-f:.]+$/i.test(text);
}

/** Browser-side private/local check for incident device addresses. */
export function isLocalPrivateAddress(value: string): boolean {
    const text = value.trim();
    const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(text);
    if (ipv4) {
        const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
        if (a === 10 || a === 127 || a === 169 && b === 254) return true;
        if (a === 100 && b >= 64 && b <= 127) return true;
        if (a === 172 && b >= 16 && b <= 31) return true;
        if (a === 192 && b === 168) return true;
        if (a === 0 || a >= 224) return true;
        return false;
    }
    if (!text.includes(':')) return false;
    const first = text.toLowerCase().split(':')[0];
    if (!first) return false;
    if (/^f[cd]/.test(first)) return true; // ULA fc00::/7
    if (/^fe[89ab]/.test(first)) return true; // link-local fe80::/10
    return text.toLowerCase() === '::1' || text.toLowerCase() === '::';
}

export function isDomainName(value: string): boolean {
    const text = value.trim().replace(/\.$/, '').toLowerCase();
    if (text.length < 3 || text.length > 253) return false;
    if (!text.includes('.') || isIpAddress(text)) return false;
    return /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(
        text
    );
}

/**
 * The subject of an incident is only a domain for the detectors that report a
 * real hostname. Login attacks, IDS signatures and empty subjects never are,
 * and an address is never blocked as a domain.
 */
export function blockableIncidentDomain(
    incident: Pick<Incident, 'type' | 'subject'>
): string | null {
    switch (incident.type) {
        case 'malware':
        case 'dnsBypass':
        case 'dnsDirect':
        case 'tunneling':
        case 'quietDeviceNewDomain':
            break;
        case 'ids':
        case 'loginAttack':
        case 'newOpenPort':
        case 'certificateExpiring':
        case 'newPortForward':
        case 'danglingDns':
        case 'newCertificate':
        default:
            return null;
    }

    const subject = incident.subject.trim().replace(/\.$/, '').toLowerCase();
    return isDomainName(subject) ? subject : null;
}
