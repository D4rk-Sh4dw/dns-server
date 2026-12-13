// Pure mapping for Technitium DHCP leases.
//
// This module must stay importable by `node --test` through Node's type
// stripping, so it has no imports at all.

export interface NormalizedDhcpLease {
    scope: string;
    ipAddress: string;
    hardwareAddress: string;
    hostname: string;
    expiresAt: string;
    isReserved: boolean;
    comments?: string;
}

function asString(value: unknown): string {
    return typeof value === 'string' ? value : '';
}

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

/**
 * Normalizes one lease from the real Technitium API
 * (`scope`, `type`, `hardwareAddress`, `address`, `hostName`,
 * `leaseObtained`, `leaseExpires`) to the shape the dashboard uses.
 *
 * Both spellings are accepted so older responses keep working.
 */
export function normalizeTechnitiumLease(raw: unknown): NormalizedDhcpLease {
    const lease = asRecord(raw);
    if (!lease) {
        return {
            scope: '',
            ipAddress: '',
            hardwareAddress: '',
            hostname: '',
            expiresAt: '',
            isReserved: false,
        };
    }

    const nestedHostname = lease.hostname ?? lease.hostName;
    const hostname = typeof nestedHostname === 'string' ? nestedHostname : '';

    const expires = lease.expiresAt ?? lease.leaseExpires;
    const address = lease.ipAddress ?? lease.address;
    const type = asString(lease.type).trim().toLowerCase();

    const normalized: NormalizedDhcpLease = {
        scope: asString(lease.scope),
        ipAddress: typeof address === 'string' ? address : '',
        hardwareAddress: asString(lease.hardwareAddress),
        hostname,
        expiresAt: typeof expires === 'string' ? expires : '',
        isReserved: type === 'reserved' || lease.isReserved === true,
    };

    const comments = lease.comments;
    if (typeof comments === 'string' && comments) {
        normalized.comments = comments;
    }

    return normalized;
}
