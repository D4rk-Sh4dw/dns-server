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

export type { WazuhFindingGroup, WazuhMute, WazuhNoiseCount, WazuhTodo };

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
