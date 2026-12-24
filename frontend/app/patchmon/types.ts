// Client-side mirrors of the PatchMon API. Only types, no server import.

import type {
    PatchmonDisk,
    PatchmonErrorCode,
    PatchmonHost,
    PatchmonHostDetails,
    PatchmonHostPackages,
    PatchmonHostRun,
    PatchmonPackage,
    PatchmonRun,
    PatchmonRunStatus,
} from '@/lib/patchmon-types';

export type {
    PatchmonDisk,
    PatchmonErrorCode,
    PatchmonHost,
    PatchmonHostDetails,
    PatchmonHostPackages,
    PatchmonHostRun,
    PatchmonPackage,
    PatchmonRun,
    PatchmonRunStatus,
};

export interface PublicPatchmonConfig {
    url: string;
    apiKey: string;
    hasApiSecret: boolean;
    username: string;
    hasPassword: boolean;
    hasCa: boolean;
    skipTlsVerify: boolean;
}

export interface OverviewResponse {
    configured: boolean;
    canUpdate: boolean;
    config: PublicPatchmonConfig;
    hosts: PatchmonHost[];
    total: number;
    error?: string;
}

export interface PatchmonPart {
    ok: boolean;
    code?: PatchmonErrorCode;
    configured?: boolean;
}

export interface TestResponse {
    read: PatchmonPart;
    login: PatchmonPart;
}
