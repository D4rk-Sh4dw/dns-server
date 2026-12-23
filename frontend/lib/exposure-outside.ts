// Pure logic for the outside view: OPNsense port forwards, dangling DNS
// records and certificate transparency.
//
// No I/O and no runtime imports: backends, DNS answers and the clock are all
// injected. Nothing here can change a firewall rule or a DNS record.

import type { Finding, Severity } from './security-types';
import type {
    DanglingRecordState,
    PortForwardState,
    TransparencyCertificateState,
    TransparencyDomainState,
} from './exposure-types';
import { DEVICE_KEY_NETWORK, forwardSeverity } from './exposure-types.ts';

const MAX_FORWARDS = 2000;
const MAX_DANGLING = 500;
const MAX_DOMAIN_CERTIFICATES = 500;

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function text(value: unknown, max = 256): string {
    if (typeof value === 'number' && Number.isFinite(value)) return String(value).slice(0, max);
    if (typeof value !== 'string') return '';
    return value
        .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max);
}

function truthyFlag(value: unknown): boolean {
    if (value === true) return true;
    if (typeof value === 'number') return value !== 0;
    if (typeof value === 'string') {
        const flag = value.trim().toLowerCase();
        return flag === '1' || flag === 'true' || flag === 'yes';
    }
    return false;
}

/** Small deterministic hash (FNV-1a) so equal rules get equal ids. */
export function hashPortForward(parts: readonly string[]): string {
    let hash = 0x811c9dc5;
    const input = parts.join('\u0000');
    for (let index = 0; index < input.length; index++) {
        hash ^= input.charCodeAt(index);
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash.toString(16).padStart(8, '0');
}

export interface NormalizedPortForward {
    id: string;
    hash: string;
    protocol: string;
    destinationPort: string;
    target: string;
    localPort: string;
    source: string;
    description: string;
}

function readLocalPort(value: string): number {
    return /^\d{1,5}$/.test(value) ? Number(value) : Number.NaN;
}

/**
 * Parses one flat `d_nat/search_rule` row. Disabled rules, `nordr` (no
 * redirect) and automatic rules are ignored completely.
 */
export function normalizePortForwardRow(raw: unknown): NormalizedPortForward | null {
    const row = asRecord(raw);
    if (!row) return null;
    if (truthyFlag(row.disabled)) return null;
    if (truthyFlag(row.nordr)) return null;
    if (truthyFlag(row.is_automatic)) return null;

    const protocol = text(row.protocol || row['%protocol'], 16).toLowerCase();
    const destinationPort = text(row['destination.port'], 32);
    const target = text(row.target, 253);
    const localPort = text(row['local-port'], 32);
    const source = text(row['source.network'], 64);
    const description = text(row.descr, 128);
    const uuid = text(row.uuid, 128);

    const hash = hashPortForward([protocol, destinationPort, target, localPort, source]);
    if (!target && !localPort && !destinationPort) return null;

    return {
        id: uuid || hash,
        hash,
        protocol,
        destinationPort,
        target,
        localPort,
        source,
        description,
    };
}

export interface PortForwardApplyResult {
    baselineAt: number | null;
    entries: PortForwardState[];
    findings: Finding[];
}

function forwardFinding(rule: NormalizedPortForward, now: number): Finding {
    const localPort = readLocalPort(rule.localPort);
    const severity: Severity = Number.isFinite(localPort)
        ? forwardSeverity(localPort)
        : 'medium';
    return {
        type: 'newPortForward',
        severity,
        deviceKey: DEVICE_KEY_NETWORK,
        deviceName: '',
        ip: '',
        subject: `portForward/${rule.target}:${rule.localPort}`,
        details: {
            protocol: rule.protocol,
            destinationPort: rule.destinationPort,
            target: rule.target,
            localPort: rule.localPort,
        },
        timeMs: now,
        count: 1,
    };
}

/**
 * Compares a complete read with the stored list. The first successful read is
 * the baseline; later a new or changed rule creates a finding. Removed rules
 * simply disappear.
 */
export function applyPortForwardSnapshot(params: {
    stored: { baselineAt: number | null; entries: PortForwardState[] };
    rows: readonly NormalizedPortForward[];
    now: number;
}): PortForwardApplyResult {
    const { stored, rows, now } = params;
    const unique = new Map<string, NormalizedPortForward>();
    for (const row of rows) {
        if (!unique.has(row.id)) unique.set(row.id, row);
    }

    if (stored.baselineAt === null) {
        const entries: PortForwardState[] = [...unique.values()]
            .slice(0, MAX_FORWARDS)
            .map(row => ({
                id: row.id,
                hash: row.hash,
                protocol: row.protocol,
                destinationPort: row.destinationPort,
                target: row.target,
                localPort: row.localPort,
                source: row.source,
                description: row.description,
                firstSeen: now,
                lastSeen: now,
            }));
        return { baselineAt: now, entries, findings: [] };
    }

    const previous = new Map(stored.entries.map(entry => [entry.id, entry]));
    const findings: Finding[] = [];
    const entries: PortForwardState[] = [];

    for (const row of unique.values()) {
        if (entries.length >= MAX_FORWARDS) break;
        const existing = previous.get(row.id);
        if (!existing || existing.hash !== row.hash) findings.push(forwardFinding(row, now));
        entries.push({
            id: row.id,
            hash: row.hash,
            protocol: row.protocol,
            destinationPort: row.destinationPort,
            target: row.target,
            localPort: row.localPort,
            source: row.source,
            description: row.description,
            firstSeen: existing?.firstSeen ?? now,
            lastSeen: now,
        });
    }

    return { baselineAt: stored.baselineAt, entries, findings };
}

export type PortForwardRead =
    | { ok: true; rows: NormalizedPortForward[] }
    | { ok: false; code: string };

/** Maps the OPNsense HTTP status to the short code shown in the UI. */
export function opnsenseErrorCode(status: number | null): string {
    if (status === 404) return 'not_supported';
    if (status === 401 || status === 403) return 'missing_permission';
    return 'error';
}

/**
 * A failed or partial read never changes the stored list; it only reports the
 * short error code.
 */
export function applyPortForwardRead(params: {
    stored: { baselineAt: number | null; entries: PortForwardState[] };
    read: PortForwardRead;
    now: number;
}): PortForwardApplyResult & { error: string | null } {
    if (!params.read.ok) {
        return {
            baselineAt: params.stored.baselineAt,
            entries: params.stored.entries.map(entry => ({ ...entry })),
            findings: [],
            error: params.read.code,
        };
    }
    const applied = applyPortForwardSnapshot({
        stored: params.stored,
        rows: params.read.rows,
        now: params.now,
    });
    return { ...applied, error: null };
}

// ==================== dangling DNS ====================

export type DnsProbe = 'nxdomain' | 'exists' | 'unknown';

export interface CnameRecord {
    name: string;
    target: string;
    zone: string;
}

export interface DanglingZoneRecordInput {
    name?: unknown;
    type?: unknown;
    content?: unknown;
}

export interface DanglingZoneInput {
    name: string;
    records: readonly DanglingZoneRecordInput[];
}

export interface DanglingCandidates {
    records: CnameRecord[];
    ownZones: string[];
    ownRecordNames: string[];
}

/**
 * Collects CNAME candidates across all zones. The CNAME list is capped, but
 * every record name is still collected, so a target beyond the cap is still
 * recognised as one of the user's own records.
 */
export function collectDanglingCandidates(
    zones: readonly DanglingZoneInput[],
    maxCnameRecords = 500
): DanglingCandidates {
    const records: CnameRecord[] = [];
    const ownZones: string[] = [];
    const ownRecordNames: string[] = [];
    const seenRecords = new Set<string>();

    for (const zone of zones) {
        ownZones.push(zone.name);
        for (const record of zone.records) {
            const name = text(record.name, 253).toLowerCase().replace(/\.$/, '');
            if (name) ownRecordNames.push(name);

            if (text(record.type, 16).toUpperCase() !== 'CNAME') continue;
            const target = text(record.content, 253).toLowerCase().replace(/\.$/, '');
            if (!name || !target) continue;
            const key = `${name}\u0000${target}`;
            if (seenRecords.has(key) || records.length >= maxCnameRecords) continue;
            seenRecords.add(key);
            records.push({ name, target, zone: zone.name });
        }
    }

    return { records, ownZones, ownRecordNames };
}

function normalizeName(value: string): string {
    return value.trim().toLowerCase().replace(/\.$/, '');
}

function isInsideZone(target: string, zone: string): boolean {
    const host = normalizeName(target);
    const suffix = normalizeName(zone);
    if (!host || !suffix) return false;
    return host === suffix || host.endsWith(`.${suffix}`);
}

export interface DanglingApplyResult {
    entries: DanglingRecordState[];
    findings: Finding[];
}

/**
 * A CNAME target counts as dangling only after a definite NXDOMAIN in two
 * consecutive runs. ENODATA, SERVFAIL and timeouts are reported as `unknown`
 * by the caller and reset the streak. Targets inside the user's own zones that
 * exist as records are skipped.
 */
export function evaluateDanglingRecords(params: {
    stored: readonly DanglingRecordState[];
    records: readonly CnameRecord[];
    resolution: ReadonlyMap<string, DnsProbe>;
    ownZones: readonly string[];
    ownRecordNames: readonly string[];
    now: number;
}): DanglingApplyResult {
    const { records, resolution, now } = params;
    const zones = params.ownZones.map(normalizeName).filter(Boolean);
    const ownNames = new Set(params.ownRecordNames.map(normalizeName).filter(Boolean));
    const previous = new Map(
        params.stored.map(entry => [`${normalizeName(entry.name)}\u0000${normalizeName(entry.target)}`, entry])
    );

    const entries: DanglingRecordState[] = [];
    const findings: Finding[] = [];
    const seen = new Set<string>();

    for (const record of records) {
        if (entries.length >= MAX_DANGLING) break;
        const name = normalizeName(record.name);
        const target = normalizeName(record.target);
        if (!name || !target) continue;

        const key = `${name}\u0000${target}`;
        if (seen.has(key)) continue;
        seen.add(key);

        // A target that is one of the user's own records is not dangling.
        if (zones.some(zone => isInsideZone(target, zone)) && ownNames.has(target)) {
            continue;
        }

        const probe = resolution.get(target) ?? 'unknown';
        if (probe === 'exists') continue;

        const existing = previous.get(key);
        if (probe === 'unknown') {
            // A confirmed entry stays as it is; an unconfirmed one only loses
            // its streak. "Unknown" never deletes a dangling record.
            if (existing?.confirmed === true) {
                entries.push({ ...existing });
            } else if (existing) {
                entries.push({
                    ...existing,
                    nxdomainCount: 0,
                    confirmed: false,
                });
            }
            continue;
        }

        const count = (existing?.nxdomainCount ?? 0) + 1;
        const confirmed = existing?.confirmed === true || count >= 2;

        entries.push({
            name,
            target,
            zone: normalizeName(record.zone),
            nxdomainCount: Math.min(count, 100),
            confirmed,
            firstSeen: existing?.firstSeen ?? now,
            lastSeen: now,
        });

        if (count >= 2 && !(existing?.confirmed === true)) {
            findings.push({
                type: 'danglingDns',
                severity: 'medium',
                deviceKey: DEVICE_KEY_NETWORK,
                deviceName: '',
                ip: '',
                subject: name,
                details: { target, zone: normalizeName(record.zone) },
                timeMs: now,
                count: 1,
            });
        }
    }

    return { entries, findings };
}

// ==================== certificate transparency ====================

export interface CrtEntry {
    serial: string;
    issuer: string;
    issuerOrganization: string;
    commonName: string;
    /** Milliseconds; 0 when the field is missing or invalid. */
    notBefore: number;
    notAfter: number;
    entryTimestamp: number;
}

function issuerOrganization(issuer: string): string {
    const match = /(?:^|,)\s*O=([^,]+)/i.exec(issuer);
    if (match && match[1].trim()) return text(match[1], 128);
    return text(issuer, 128) || 'unknown';
}

/**
 * Parses a crt.sh JSON answer. Anything that is not an array (HTML, an error
 * object) is an error; the stored state is kept by the caller.
 */
export function parseCrtShRows(raw: unknown): CrtEntry[] {
    if (!Array.isArray(raw)) throw new Error('invalid_response');
    const entries: CrtEntry[] = [];
    const seen = new Set<string>();

    for (const item of raw) {
        const row = asRecord(item);
        if (!row) continue;
        const serial = text(row.serial_number, 128);
        const issuer = text(row.issuer_name, 256);
        if (!serial || !issuer) continue;
        const id = `${serial}\u0000${issuer}`;
        if (seen.has(id)) continue;
        seen.add(id);
        entries.push({
            serial,
            issuer,
            issuerOrganization: issuerOrganization(issuer),
            commonName: text(row.common_name, 253),
            notBefore: parseDate(row.not_before),
            notAfter: parseDate(row.not_after),
            entryTimestamp: parseDate(row.entry_timestamp),
        });
    }

    // crt.sh sometimes answers [] by mistake. That is not a valid baseline.
    if (entries.length === 0) throw new Error('no_certificates');

    return entries;
}

function parseDate(value: unknown): number {
    if (typeof value !== 'string' || !value.trim()) return 0;
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
}

export interface TransparencyApplyResult {
    next: TransparencyDomainState;
    findings: Finding[];
}

function transparencyStateFromEntry(
    entry: CrtEntry,
    now: number
): TransparencyCertificateState {
    return {
        id: `${entry.serial}\u0000${entry.issuer}`,
        serial: entry.serial,
        issuer: entry.issuer,
        issuerOrganization: entry.issuerOrganization,
        commonName: entry.commonName,
        notBefore: entry.notBefore,
        notAfter: entry.notAfter,
        entryTimestamp: entry.entryTimestamp,
        firstSeen: now,
    };
}

function certificateSortKey(certificate: TransparencyCertificateState): number {
    return certificate.notBefore || certificate.entryTimestamp || certificate.firstSeen;
}

function isExpiredCertificate(
    certificate: { notAfter: number },
    now: number
): boolean {
    return certificate.notAfter > 0 && certificate.notAfter <= now;
}

function newestCertificates(
    certificates: TransparencyCertificateState[]
): TransparencyCertificateState[] {
    return [...certificates]
        .sort((a, b) => certificateSortKey(b) - certificateSortKey(a))
        .slice(0, MAX_DOMAIN_CERTIFICATES);
}

/**
 * The first successful query is the baseline. A later certificate whose issuer
 * organisation was never seen for this domain is reported; from a known issuer
 * a new certificate is only listed. Expired certificates are ignored, only the
 * newest 500 are kept, and a certificate whose entry_timestamp is older than
 * the baseline is never treated as new.
 */
export function applyTransparencySnapshot(params: {
    previous: TransparencyDomainState | null;
    domain: string;
    entries: readonly CrtEntry[];
    now: number;
}): TransparencyApplyResult {
    const { previous, domain, entries, now } = params;
    const baseline = previous?.baselineAt ?? null;
    const current = entries.filter(entry => !(entry.notAfter > 0 && entry.notAfter <= now));

    if (baseline === null) {
        const certificates = newestCertificates(
            current.map(entry => transparencyStateFromEntry(entry, now))
        );
        const issuers = [
            ...new Set(certificates.map(certificate => certificate.issuerOrganization)),
        ];
        return {
            next: {
                baselineAt: now,
                lastQueriedAt: now,
                lastError: null,
                issuers,
                certificates,
            },
            findings: [],
        };
    }

    const knownIds = new Set<string>();
    const merged: TransparencyCertificateState[] = [];
    for (const certificate of previous?.certificates ?? []) {
        if (isExpiredCertificate(certificate, now)) continue;
        if (knownIds.has(certificate.id)) continue;
        knownIds.add(certificate.id);
        merged.push({ ...certificate });
    }

    const issuers = new Set(previous?.issuers ?? []);
    const findings: Finding[] = [];

    for (const entry of current) {
        const id = `${entry.serial}\u0000${entry.issuer}`;
        if (knownIds.has(id)) continue;
        knownIds.add(id);

        merged.push(transparencyStateFromEntry(entry, now));

        // An entry older than the baseline was already there when the baseline
        // was created; it must not be announced as new.
        const olderThanBaseline =
            entry.entryTimestamp > 0 && baseline > 0 && entry.entryTimestamp < baseline;
        if (olderThanBaseline) continue;

        if (!issuers.has(entry.issuerOrganization)) {
            issuers.add(entry.issuerOrganization);
            findings.push({
                type: 'newCertificate',
                severity: 'medium',
                deviceKey: DEVICE_KEY_NETWORK,
                deviceName: '',
                ip: '',
                subject: domain,
                details: {
                    issuer: entry.issuerOrganization,
                    commonName: entry.commonName,
                },
                timeMs: now,
                count: 1,
            });
        }
    }

    return {
        next: {
            baselineAt: baseline,
            lastQueriedAt: now,
            lastError: null,
            issuers: [...issuers],
            certificates: newestCertificates(merged),
        },
        findings,
    };
}

/** Keeps the state and records only the short error code. */
export function applyTransparencyFailure(params: {
    previous: TransparencyDomainState | null;
    domain: string;
    code: string;
    now: number;
}): TransparencyDomainState {
    const previous = params.previous;
    return {
        baselineAt: previous?.baselineAt ?? null,
        lastQueriedAt: params.now,
        lastError: text(params.code, 64) || 'error',
        issuers: [...(previous?.issuers ?? [])],
        certificates: (previous?.certificates ?? []).map(entry => ({ ...entry })),
    };
}

/** Ports that are "high" when forwarded, used by the UI wording. */
export function forwardedPortIsRisky(localPort: number): boolean {
    return forwardSeverity(localPort) === 'high';
}
