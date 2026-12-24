// Addresses of real users from the audit log (last 7 days). Shared by the
// response-action protections and the Wazuh active-response protections so
// both refuse the same addresses. A throw means the log cannot be read and
// the caller must fail closed.

import { normalizeAddress } from './response-actions.ts';
import { getAuditLogPath, readAudit } from './audit-log.ts';

/**
 * IPs of successful actions/logins by real users. `auth-disabled` counts:
 * those logins are handled by a proxy and are real people. The dashboard's
 * own automation and anonymous entries do not.
 */
export async function getAdminAddresses(
    logPath: string = getAuditLogPath(),
    now: number = Date.now()
): Promise<string[]> {
    const entries = await readAudit(2000, logPath);
    const cutoff = now - 7 * 24 * 60 * 60 * 1000;
    const addresses: string[] = [];
    for (const entry of entries) {
        if (!entry.ok || entry.time < cutoff) continue;
        if (!entry.user || entry.user === 'automation' || entry.user === 'anonymous') continue;
        if (!entry.ip || entry.ip === 'unknown') continue;
        const normalized = normalizeAddress(entry.ip);
        if (normalized && !addresses.includes(normalized)) addresses.push(normalized);
    }
    return addresses;
}
