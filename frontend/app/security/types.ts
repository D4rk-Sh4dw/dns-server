// Client-side mirrors of the server data model.
//
// The definitions are duplicated on purpose: the browser bundle must not pull
// in the server modules. `lib/security-types.ts` stays the source of truth.

export type Severity = 'low' | 'medium' | 'high';

export type IncidentType =
    | 'malware'
    | 'dnsBypass'
    | 'dnsDirect'
    | 'tunneling'
    | 'queryAnomaly'
    | 'nxdomainAnomaly'
    | 'quietDeviceNewDomain'
    | 'newDomainBurst'
    | 'ids'
    | 'loginAttack'
    | 'newOpenPort'
    | 'certificateExpiring'
    | 'newPortForward'
    | 'danglingDns'
    | 'newCertificate'
    | 'honeypotHit'
    | 'syslogLogin'
    | 'uploadSpike'
    | 'wazuhFinding'
    | 'wazuhOffline'
    | 'wazuhNewPort'
    | 'wazuhNewUser'
    | 'wazuhExceptionRemoved'
    | 'wazuhHealth'
    | 'containerLoop'
    | 'diskSpace';

export type Detector =
    | 'malware'
    | 'bypass'
    | 'tunneling'
    | 'anomaly'
    | 'newDomains'
    | 'opnsenseIds'
    | 'opnsenseFirewall';

export interface Incident {
    id: string;
    type: IncidentType;
    severity: Severity;
    deviceKey: string;
    deviceName: string;
    ip: string;
    subject: string;
    details: Record<string, string | number | boolean>;
    count: number;
    firstSeen: number;
    lastSeen: number;
    status: 'open' | 'acknowledged';
    notifiedAt: number | null;
}

export interface MuteRule {
    id: string;
    type: IncidentType;
    deviceKey: string | null;
    deviceName: string;
    subject: string | null;
    createdAt: number;
}

export interface NewDomainEntry {
    domain: string;
    deviceKey: string;
    deviceName: string;
    firstSeen: number;
}

export interface MonitorStatus {
    lastRunAt: number | null;
    lastSuccessAt: number | null;
    lastError: string | null;
    cursorMs: number | null;
    truncated: boolean;
    opnsenseIds: 'ok' | 'error' | 'unconfigured';
    opnsenseFirewall: 'ok' | 'error' | 'unconfigured';
    firewallDigest: string | null;
    idsCursorMs: number | null;
}

/** Browser-safe answer of GET /api/security. */
export interface SecurityOverview {
    enabled: boolean;
    status: MonitorStatus;
    learning: { active: boolean; until: number } | null;
    incidents: Incident[];
    mutes: MuteRule[];
    newDomains: NewDomainEntry[];
    counts: { openHigh: number; openMedium: number; openLow: number };
}

export interface SecurityConfig {
    enabled: boolean;
    detectors: Record<Detector, boolean>;
    learningDays: number;
    quietDeviceMaxDomains: number;
    burstThreshold: number;
    retentionDays: number;
    notifyMinSeverity: Severity;
    ignoredIps: string[];
}

export interface AuditEntry {
    id: string;
    time: number;
    user: string;
    ip: string;
    action: string;
    method: string;
    status: number;
    ok: boolean;
    summary: Record<string, string | number | boolean>;
}

export type PostureStatus = 'ok' | 'warning' | 'critical' | 'unknown';

export type PostureCheckId =
    | 'defaultPassword'
    | 'weakPassword'
    | 'authSecret'
    | 'authDisabled'
    | 'protection'
    | 'safeBrowsing'
    | 'threatList'
    | 'filterAge'
    | 'queryLog'
    | 'dnssec'
    | 'opnsenseTls';

export interface PostureCheck {
    id: PostureCheckId;
    status: PostureStatus;
    detail?: Record<string, string | number>;
}
