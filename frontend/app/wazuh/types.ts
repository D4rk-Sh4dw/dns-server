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

export interface WazuhOverview {
    generatedAt: number;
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

export interface DeviceResponse {
    agent: WazuhAgent;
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
