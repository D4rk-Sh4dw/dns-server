// Client-side mirrors of the Wazuh API. Only types, no server import.

import type {
    WazuhAgent,
    WazuhConfigOwner,
    WazuhErrorCode,
    WazuhFailedCheck,
    WazuhFeatureSettings,
    WazuhFinding,
    WazuhFindingGroup,
    WazuhMute,
    WazuhNoiseCount,
    WazuhTodo,
    WazuhVulnerablePackage,
} from '@/lib/wazuh-types';
import type { WazuhLight } from '@/lib/wazuh-explain';
import type {
    DeviceLogin,
    DeviceLoginEvent,
    DevicePackage,
    DevicePort,
    DeviceService,
    DeviceSystemFacts,
    DeviceUser,
} from '@/lib/wazuh-inventory';
import type { DeviceChange } from '@/lib/wazuh-device-state';
import type {
    DeviceBrowserExtension,
    DeviceFimFile,
    DeviceFileHistoryEntry,
    DeviceInterface,
    DeviceProcess,
} from '@/lib/wazuh-device-extra';
import type { SearchHistogramBucket, WazuhSearchHit } from '@/lib/wazuh-search';
import type {
    AcceptedRisk,
    CompletedVulnerabilityTask,
    VulnerabilityTask,
} from '@/lib/wazuh-vulnerabilities';

export type { WazuhFindingGroup, WazuhMute, WazuhNoiseCount, WazuhTodo };

export type WazuhExceptionStatus = 'pending' | 'active' | 'error';

export interface WazuhExceptionEntryView {
    id: string;
    filterId: string | null;
    filterName: string;
    check: string;
    title: string;
    agentId: string;
    ruleId: string;
    fields: {
        agentId: string;
        integration: string;
        action: string;
        processExecutable?: string;
        userName?: string;
        folder?: string;
    };
    createdAt: number;
    createdBy: string;
    status: WazuhExceptionStatus;
    baselineCount?: number;
    errorReason?: string;
    zeroStreak?: number;
}

export interface WazuhExceptionPreview {
    agentId: string;
    ruleId: string;
    folder: string | null;
    fields: WazuhExceptionEntryView['fields'];
    check: string;
    title: string;
    level: string;
    available: { process: string | null; user: string | null };
    count24h: number;
    otherRules: Array<{ ruleId: string; title: string; count: number }>;
    coversImportant: boolean;
}
export type {
    DeviceLogin,
    DevicePackage,
    DevicePort,
    DeviceService,
    DeviceSystemFacts,
    DeviceUser,
} from '@/lib/wazuh-inventory';
export type { DeviceChange } from '@/lib/wazuh-device-state';
export type {
    DeviceBrowserExtension,
    DeviceFimFile,
    DeviceFileHistoryEntry,
    DeviceInterface,
    DeviceProcess,
} from '@/lib/wazuh-device-extra';
export type { SearchHistogramBucket, WazuhSearchHit } from '@/lib/wazuh-search';
export type { FindingContextResult } from '@/lib/wazuh-finding-context';
export type { AcceptedRisk, CompletedVulnerabilityTask, VulnerabilityTask } from '@/lib/wazuh-vulnerabilities';

export interface VulnerabilitiesResponse {
    configured?: boolean;
    available?: boolean;
    error?: string;
    generatedAt: number;
    total: number;
    bySeverity: Record<string, number> | null;
    incomplete: boolean;
    taskCount: number;
    tasks: VulnerabilityTask[];
    page: number;
    pageSize: number;
    pageCount: number;
    accepted: AcceptedRisk[];
    acceptedTasks?: VulnerabilityTask[];
    criticalAcceptedTasks?: VulnerabilityTask[];
    completed: CompletedVulnerabilityTask[];
}

export interface DevicePagedListResponse {
    agentId: string;
    list: 'processes' | 'interfaces' | 'extensions' | 'hotfixes' | 'files' | 'file-history';
    present: boolean;
    incomplete: boolean;
    items: DeviceProcess[] | DeviceInterface[] | DeviceBrowserExtension[] | string[] | DeviceFimFile[] | DeviceFileHistoryEntry[];
    total: number;
    page: number;
    pageCount: number;
    dockerCount?: number;
}

export interface SearchResponse {
    hits: WazuhSearchHit[];
    total: number;
    totalCapped: boolean;
    nextSearchAfter: [number, string] | null;
    histogram: SearchHistogramBucket[];
    histogramError: boolean;
}

export interface WazuhPart {
    ok: boolean;
    code?: WazuhErrorCode;
    apiVersion?: string;
    configured?: boolean;
}

export interface OverviewAgent extends WazuhAgent {
    light: WazuhLight;
    sentenceKey: string;
    sentenceCount: number;
    criticalFindings: number;
    highFindings: number;
    criticalVulnerabilities: number;
    highVulnerabilities: number;
}

export interface OpsWarningLine {
    kind: 'disk' | 'container' | 'silent';
    agentId: string;
    agentName: string;
    mount?: string;
    usedPercent?: number;
    perHour?: number;
    features?: string[];
}

export interface WazuhOverview {
    generatedAt: number;
    opsWarnings?: OpsWarningLine[];
    manager: WazuhPart;
    indexer: WazuhPart;
    agents: OverviewAgent[];
    counts: {
        agents: number;
        red: number;
        yellow: number;
        green: number;
        grey: number;
        criticalFindings: number;
        highFindings: number;
        criticalVulnerabilities: number;
        highVulnerabilities: number;
    };
    topFindings: WazuhFinding[];
    vulnerablePackages: WazuhVulnerablePackage[];
    failedChecks: WazuhFailedCheck[];
    groups: WazuhFindingGroup[];
    groupsTruncated: boolean;
    noise: WazuhNoiseCount[];
    mutedCount: number;
    mutes: WazuhMute[];
    todos: WazuhTodo[];
}

export interface OverviewResponse extends Partial<WazuhOverview> {
    configured: boolean;
    error?: string;
}

export interface FeaturesResponse {
    owner: WazuhConfigOwner;
    settings: WazuhFeatureSettings;
    saved: boolean;
    group: string;
    groups: string[];
}

export interface DeviceRow extends WazuhAgent {
    outdated: boolean;
    groups: string[];
}

export interface DevicesResponse {
    agents: DeviceRow[];
    total: number;
    limit: number;
    offset: number;
    groups: string[];
    groupsError: boolean;
    outdatedError: boolean;
    outdatedCount: number;
}

export interface HealthResponse {
    generatedAt: number;
    manager: { state: string; detail: string };
    indexer: { state: string; detail: string };
    disk: { usedBytes: number | null; totalBytes: number | null; usedPercent: number | null; state: string };
    growth: { available: boolean; bytesPerDay: number | null; daysUntilFull: number | null };
    rules: {
        state: string;
        status: string | null;
        localOffset: number | null;
        remoteOffset: number | null;
        updatedAt: number | null;
        pendingSyncPhases: number | null;
    };
    lastEventByAgent: Record<string, number>;
    quietAgents: string[];
    problems: string[];
}

export interface IntegrationRow {
    id: string;
    title: string;
    category: string;
    enabled: boolean;
}

export interface SourcesResponse {
    integrations: IntegrationRow[];
    suggested: string[];
    query: string;
}

export interface StorageResponse {
    families: Array<{ family: string; indices: number; storeBytes: number }>;
    totalBytes: number;
    old: { indices: Array<{ name: string; storeBytes: number; docs: number | null; date: string }>; totalBytes: number };
    findingsStreams: string[];
    disk: { usedBytes: number | null; totalBytes: number | null; usedPercent: number | null; state: string };
    retention: {
        enabled: boolean;
        days: number;
        lastRunAt: number | null;
        lastPreviewCount: number | null;
        lastPreviewAt: number | null;
        lastPreviewDays: number | null;
        lastPreviewCutoffMs: number | null;
        queue: string[];
        queueCutoffMs: number | null;
        currentTaskId: string | null;
        currentStream: string | null;
        lastError: string | null;
        runErrors: Array<{ stream: string; error: string }>;
    };
}

export interface AgentDetailResponse {
    agent: WazuhAgent;
    light: WazuhLight;
    hasIndexerData: boolean;
    findings: WazuhFinding[];
    vulnerabilities: WazuhVulnerablePackage[];
    failedChecks: WazuhFailedCheck[];
    findingsCode: WazuhErrorCode | null;
    vulnerabilitiesCode: WazuhErrorCode | null;
    scaCode: WazuhErrorCode | null;
    groups: WazuhFindingGroup[];
    noise: WazuhNoiseCount[];
}

export interface DeviceSectionMeta {
    present: boolean;
    incomplete: boolean;
}

export interface DeviceDiskMountRow {
    agentId: string;
    device: string;
    mount: string;
    kind: 'local' | 'network';
    totalBytes: number;
    usedBytes: number;
    freeBytes: number;
    usedPercent: number;
    at: number;
    daysUntilFull: number | null;
}

export interface DeviceSilentCheckRow {
    feature: 'docker' | 'fileIntegrity' | 'inventory' | 'rootkit' | 'configCheck';
    status: 'delivering' | 'silent' | 'unknown' | 'off' | 'not_applicable';
    reason: 'none' | 'no_data' | 'no_state' | 'source_off' | 'source_unknown' | 'python_module_missing' | 'check_unavailable';
    dockerIntegrationId: string | null;
    checkedAt: number;
}

export interface DeviceOps {
    checkedAt: number | null;
    diskMounts: DeviceDiskMountRow[];
    silentChecks: DeviceSilentCheckRow[];
    containerLoop: { active: boolean; peakPerHour: number; since: number | null } | null;
}

export interface DeviceResponse {
    agent: WazuhAgent;
    ops: DeviceOps | null;
    generatedAt: number;
    noInventory: boolean;
    system: DeviceSectionMeta & { facts: DeviceSystemFacts | null };
    ports: DeviceSectionMeta & { ports: DevicePort[] };
    users: DeviceSectionMeta & { users: DeviceUser[] };
    logins: DeviceSectionMeta & { logins: DeviceLogin[] };
    /** Raw authentication events, newest first; carries finding index/id. */
    loginEvents: DeviceLoginEvent[];
    services: DeviceSectionMeta & {
        services: DeviceService[];
        summary: { running: number; failed: DeviceService[]; enabled: number };
    };
    software: DeviceSectionMeta & { count: number; recent: DeviceChange[] };
    changes: DeviceChange[];
    learningUntil: number | null;
    codes: Record<'system' | 'ports' | 'users' | 'software' | 'services' | 'logins', WazuhErrorCode | null>;
}

export interface DeviceListResponse {
    agentId: string;
    list: 'software' | 'services';
    present: boolean;
    incomplete: boolean;
    items: DevicePackage[] | DeviceService[];
    truncated: boolean;
}

export interface PublicConfig {
    apiUrl: string;
    apiUser: string;
    hasApiPassword: boolean;
    indexerUrl: string;
    indexerUser: string;
    hasIndexerPassword: boolean;
    hasCa: boolean;
    skipTlsVerify: boolean;
    agentAddress: string;
    dashboardUrl: string;
}

export interface EnrollResponse {
    token: string;
    expires: string | null;
    address: string;
}

export interface TestResponse {
    manager: WazuhPart;
    indexer: WazuhPart;
}
