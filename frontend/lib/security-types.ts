// Shared data model of the security monitor. Types and constants only, no
// runtime imports, so it stays loadable by `node --test` type stripping.

export type Severity = 'low' | 'medium' | 'high';

export const INCIDENT_TYPES = [
    'malware', // Safe Browsing or threat-list hit
    'dnsBypass', // lookup of a DoH / VPN / Tor / relay host
    'dnsDirect', // OPNsense: port 53/853 straight to an external resolver
    'tunneling', // many long random subdomains below one domain
    'queryAnomaly', // far more queries than usual for this device
    'nxdomainAnomaly', // far more NXDOMAIN answers than usual
    'quietDeviceNewDomain', // device with a stable domain set asks for a new one
    'newDomainBurst', // many never-seen domains from one device within an hour
    'ids', // OPNsense Suricata alert
    'loginAttack', // repeated failed dashboard logins
    'newOpenPort', // a new port opened on an own device
    'certificateExpiring', // a watched certificate expires soon
    'newPortForward', // a new or changed OPNsense port forward
    'danglingDns', // a CNAME target answered NXDOMAIN twice
    'newCertificate', // a new certificate in certificate transparency
    'honeypotHit', // a connection to one of the dashboard honeypot ports
    'syslogLogin', // failed or successful logins reported by syslog
    'uploadSpike', // a device sent unusually many bytes through the firewall
    'wazuhFinding', // an important, not-yet-normal finding group from Wazuh
    'wazuhOffline', // a Wazuh agent has not reported for more than a day
    'wazuhNewPort', // a new network port opened on a Wazuh agent
    'wazuhNewUser', // a new login-capable user (or a new admin) on a Wazuh agent
    'wazuhExceptionRemoved', // safety watch removed dashboard exceptions in Wazuh
    'wazuhHealth', // Wazuh health problem in two rounds in a row
    'containerLoop', // a container restarts again and again (many new veth cards)
    'diskSpace', // a device mount point is nearly full (df -P)
] as const;
export type IncidentType = (typeof INCIDENT_TYPES)[number];

export const DETECTORS = [
    'malware',
    'bypass',
    'tunneling',
    'anomaly',
    'newDomains',
    'opnsenseIds',
    'opnsenseFirewall',
] as const;
export type Detector = (typeof DETECTORS)[number];

/** One query log entry, normalized and independent of AdGuard's format. */
export interface SecurityQuery {
    timeMs: number;
    /** Stable device key: `mac:<12 hex>` when known, otherwise `ip:<address>`. */
    deviceKey: string;
    deviceName: string;
    ip: string;
    /** Lowercase, without trailing dot. */
    domain: string;
    qtype: string;
    rcode: string;
    /** AdGuard filtering reason, e.g. `FilteredSafeBrowsing`. */
    reason: string;
    filterListIds: number[];
}

/** What a detector reports; the store merges findings into incidents. */
export interface Finding {
    type: IncidentType;
    severity: Severity;
    deviceKey: string;
    deviceName: string;
    ip: string;
    /** Domain, resolver address or IDS signature. Part of the merge key. */
    subject: string;
    /** Small, flat facts for the UI. Never secrets, never raw log lines. */
    details: Record<string, string | number | boolean>;
    timeMs: number;
    /** Events represented by this finding (>= 1). */
    count: number;
}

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
    /** null = not handed to the notification outbox yet. */
    notifiedAt: number | null;
}

/** Suppresses future findings. null = any device / any subject. */
export interface MuteRule {
    id: string;
    type: IncidentType;
    deviceKey: string | null;
    deviceName: string;
    subject: string | null;
    createdAt: number;
}

/** A domain nobody in the network asked for before. */
export interface NewDomainEntry {
    domain: string;
    deviceKey: string;
    deviceName: string;
    firstSeen: number;
}

export interface DeviceProfile {
    /** First query seen from this device. */
    since: number;
    name: string;
    lastSeen: number;
    /** Start of the hour currently being counted. */
    hourStart: number;
    queries: number;
    nxdomain: number;
    /** Finished ACTIVE hours, oldest first, as [queries, nxdomain]. Max 168. */
    history: [number, number][];
    /**
     * Hashes of known domains, only while the device stays "quiet".
     * null once it exceeded the limit: we deliberately stop recording then,
     * so no browsing profile of a normal computer is ever stored.
     */
    quietDomains: string[] | null;
    /** Never-seen-in-network domains within the current hour. */
    newInHour: number;
}

export interface DetectorState {
    version: 1;
    /** Start of the learning phase for new domains; null = not started. */
    learningSince: number | null;
    /** Domain hash -> last seen, as days since epoch. */
    knownDomains: Record<string, number>;
    devices: Record<string, DeviceProfile>;
}

export interface MonitorStatus {
    lastRunAt: number | null;
    lastSuccessAt: number | null;
    /** Short machine-readable code, never a raw backend response. */
    lastError: string | null;
    /** Time of the newest processed query, exclusive cursor for the next run. */
    cursorMs: number | null;
    /** True when the last run could not read back to the cursor. */
    truncated: boolean;
    opnsenseIds: 'ok' | 'error' | 'unconfigured';
    opnsenseFirewall: 'ok' | 'error' | 'unconfigured';
    /** Cursor for the firewall log and the IDS log. */
    firewallDigest: string | null;
    idsCursorMs: number | null;
}

export interface SecurityStateFile {
    version: 1;
    incidents: Incident[];
    mutes: MuteRule[];
    newDomains: NewDomainEntry[];
    detector: DetectorState;
    status: MonitorStatus;
}

export interface SecurityConfig {
    enabled: boolean;
    detectors: Record<Detector, boolean>;
    /** Days before new domains are reported (1-30). */
    learningDays: number;
    /** A device with at most this many known domains counts as quiet (5-200). */
    quietDeviceMaxDomains: number;
    /** Never-seen domains per device and hour that raise an incident (10-500). */
    burstThreshold: number;
    /** Incidents and new domains are deleted after this many days (1-365). */
    retentionDays: number;
    notifyMinSeverity: Severity;
    /** IPs that are never analyzed, e.g. the DNS server host itself. */
    ignoredIps: string[];
}
