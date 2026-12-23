// Server-only readers for the outside view.
//
// OPNsense and Cloudflare are read-only here. A failed or partial read is
// reported as a short code and never replaces a good stored list.

import { listRecords, listZones } from './cloudflare';
import { loadCloudflareConfig } from './cloudflare-config';
import { fetchPortForwardRules, OpnsenseApiError } from './opnsense';
import { loadOpnsenseConfig } from './opnsense-config';
import {
    collectDanglingCandidates as collectCandidates,
    normalizePortForwardRow,
    opnsenseErrorCode,
    type DanglingCandidates,
    type DanglingZoneInput,
    type PortForwardRead,
} from './exposure-outside';

const MAX_CNAME_RECORDS = 500;

/**
 * Reads every page of the OPNsense port-forward table. Older installations
 * answer 404 (`not_supported`), a missing privilege becomes
 * `missing_permission`. Everything else is a plain `error`.
 */
export async function readPortForwards(): Promise<PortForwardRead> {
    let config;
    try {
        config = await loadOpnsenseConfig();
    } catch {
        return { ok: false, code: 'error' };
    }
    if (!config) return { ok: false, code: 'not_configured' };

    try {
        const raw = await fetchPortForwardRules(config);
        const rows = [];
        for (const item of raw) {
            const normalized = normalizePortForwardRow(item);
            if (normalized) rows.push(normalized);
        }
        return { ok: true, rows };
    } catch (error) {
        if (error instanceof OpnsenseApiError) {
            return { ok: false, code: opnsenseErrorCode(error.status) };
        }
        return { ok: false, code: 'error' };
    }
}

/** All CNAME records of every Cloudflare zone of the configured account. */
export async function readDanglingCandidates(): Promise<
    { ok: true; value: DanglingCandidates } | { ok: false; code: string }
> {
    const credentials = await loadCloudflareConfig();
    if (!credentials) return { ok: false, code: 'not_configured' };

    let zones;
    try {
        zones = await listZones(credentials);
    } catch {
        return { ok: false, code: 'error' };
    }

    const inputs: DanglingZoneInput[] = [];
    for (const zone of zones) {
        let zoneRecords;
        try {
            zoneRecords = await listRecords(credentials, zone.id);
        } catch {
            // A partial zone read must not look complete.
            return { ok: false, code: 'error' };
        }
        inputs.push({ name: zone.name, records: zoneRecords });
    }

    return {
        ok: true,
        value: collectCandidates(inputs, MAX_CNAME_RECORDS),
    };
}
