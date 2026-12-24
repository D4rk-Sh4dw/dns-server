// Data model of the PatchMon connector. Types and constants only, so
// `node --test` type stripping can load every consumer.

export interface PatchmonConfig {
    /** Base URL without `/api/v1`, e.g. https://192.168.1.20:8443 */
    url: string;
    apiKey: string;
    apiSecret: string;
    /** Separate PatchMon user, only needed to start updates. '' = read only. */
    username: string;
    password: string;
    /** PEM of the PatchMon CA. Preferred over skipTlsVerify. */
    caPem: string;
    skipTlsVerify: boolean;
}

export type PatchmonErrorCode =
    | 'not_configured'
    | 'update_not_configured'
    | 'unauthorized'
    | 'forbidden'
    | 'tfa_required'
    | 'login_failed'
    | 'locked'
    | 'run_active'
    | 'not_found'
    | 'unsupported'
    | 'unreachable'
    | 'timeout'
    | 'tls_error'
    | 'invalid_response'
    | 'unknown_result';

export interface PatchmonHost {
    id: string;
    friendlyName: string;
    hostname: string;
    ip: string;
    osType: string;
    osVersion: string;
    /** Epoch ms of the last report, or null when unknown. */
    lastUpdate: number | null;
    effectiveStatus: string;
    needsReboot: boolean;
    updatesCount: number;
    securityUpdatesCount: number;
    totalPackages: number;
}

export interface PatchmonPackage {
    name: string;
    currentVersion: string;
    availableVersion: string;
    needsUpdate: boolean;
    isSecurityUpdate: boolean;
    description: string;
}

export interface PatchmonHostPackages {
    host: string;
    packages: PatchmonPackage[];
    total: number;
}

export const PATCHMON_RUN_STATUSES = [
    'queued',
    'scheduled',
    'running',
    'agent_disconnected',
    'pending_validation',
    'pending_approval',
    'validated',
    'approved',
    'completed',
    'failed',
    'cancelled',
    'timed_out',
] as const;

export type PatchmonRunStatus = (typeof PATCHMON_RUN_STATUSES)[number];

export const PATCHMON_RUN_TERMINAL_STATUSES = [
    'completed',
    'failed',
    'cancelled',
    'timed_out',
] as const;

export interface PatchmonRun {
    id: string;
    hostId: string;
    status: PatchmonRunStatus | 'unknown';
    errorMessage: string;
    /** Only the last 20000 characters of the raw output. */
    shellOutput: string;
    startedAt: number | null;
    completedAt: number | null;
    rebootRequired: boolean;
    packagesAffected: number;
}

export interface PatchmonDisk {
    mountpoint: string;
    name: string;
    /** Raw size text from PatchMon, e.g. "65.72GB (9.61GB used, …)". */
    sizeText: string;
    /** Percentage used parsed from sizeText, or null when not parseable. */
    usedPercent: number | null;
}

export interface PatchmonHostDetails {
    architecture: string;
    kernelVersion: string;
    installedKernelVersion: string;
    systemUptime: string;
    /** Epoch ms of the last boot, or null when unknown. */
    bootTime: number | null;
    cpuModel: string;
    cpuCores: number;
    /** Installed RAM in GB (float), 0 when unknown. */
    ramInstalled: number;
    needsReboot: boolean;
    /** Raw, cleaned reboot_reason; parse it with parseRebootReason. */
    rebootReason: string;
    disks: PatchmonDisk[];
}

export type PatchmonPatchType = 'patch_all' | 'patch_package' | 'unknown';

export interface PatchmonHostRun {
    id: string;
    hostId: string;
    patchType: PatchmonPatchType;
    status: PatchmonRunStatus | 'unknown';
    errorMessage: string;
    createdAt: number | null;
    startedAt: number | null;
    completedAt: number | null;
    scheduledAt: number | null;
    triggeredByUsername: string;
    /** Number of package_names, or null when PatchMon did not send them. */
    packageCount: number | null;
}

export type RebootReasonPart =
    | { kind: 'flag' }
    | { kind: 'kernel'; running: string; installed: string }
    | { kind: 'unknown'; text: string };

export type PatchmonUpdateScope = 'security' | 'all';

export interface PatchmonTriggerResult {
    runId: string;
    queued: boolean;
    runAt: number | null;
}
