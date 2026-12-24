export interface AdGuardStats {
    num_dns_queries?: number;
    num_blocked_filtering?: number;
    avg_processing_time?: number;
    dns_queries?: number[];
    top_queried_domains?: unknown[];
    top_blocked_domains?: unknown[];
    top_clients?: unknown[];
    top_upstreams_avg_time?: { name: string; count: number }[];
    top_upstreams_responses?: { name: string; count: number }[];
}

export interface AdGuardData {
    status?: { protection_enabled?: boolean; version?: string };
    stats?: AdGuardStats;
    clientNames?: Record<string, string>;
}

export interface TechnitiumData {
    status?: { operational?: boolean } | Record<string, unknown>;
    summary?: { version?: string; zones?: number };
}

export type OverviewRecord = Record<string, unknown>;
