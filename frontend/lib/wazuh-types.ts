// Data model of the Wazuh 5 connector. Types and constants only, so
// `node --test` type stripping can load every consumer.

export interface WazuhConfig {
    /** Manager API, e.g. https://192.168.1.20:55000 */
    apiUrl: string;
    apiUser: string;
    apiPassword: string;
    /** Indexer, e.g. https://192.168.1.20:9200. '' = no findings/vulnerabilities. */
    indexerUrl: string;
    indexerUser: string;
    indexerPassword: string;
    /** PEM of the Wazuh root CA. Preferred over skipTlsVerify. */
    caPem: string;
    skipTlsVerify: boolean;
    /** Address the agents dial; must be in the manager certificate. */
    agentAddress: string;
    /** Optional link to the Wazuh web interface. '' = not set. Never requested. */
    dashboardUrl: string;
}

export type WazuhErrorCode =
    | 'not_configured'
    | 'unreachable'
    | 'tls_untrusted'
    | 'tls_wrong_host'
    | 'bad_credentials'
    | 'missing_permission'
    | 'unsupported_version'
    | 'address_not_in_certificate'
    | 'rate_limited'
    | 'invalid_response'
    | 'invalid_agent_id'
    | 'invalid_group'
    | 'manager_agent'
    | 'agent_not_found'
    | 'group_not_found'
    | 'group_protected'
    | 'group_not_empty'
    | 'not_outdated'
    | 'name_mismatch'
    | 'already_member'
    | 'not_member'
    | 'group_exists'
    | 'not_supported'
    | 'not_verified'
    | 'invalid_retention'
    | 'invalid_index'
    | 'disk_full'
    | 'locked_source'
    | 'protected_integration'
    | 'count_changed'
    | 'upgrade_unsupported';

export type WazuhAgentStatus = 'active' | 'disconnected' | 'pending' | 'never_connected';
export type WazuhPlatform = 'windows' | 'linux' | 'macos' | 'other';

export interface WazuhAgent {
    id: string;
    name: string;
    ip: string;
    status: WazuhAgentStatus;
    platform: WazuhPlatform;
    osName: string;
    version: string;
    lastSeen: number | null;
    /** Group names from GET /agents (field `group`). */
    groups: string[];
}

export const WAZUH_LEVELS = ['critical', 'high', 'medium', 'low', 'info', 'informational'] as const;
export type WazuhLevel = (typeof WAZUH_LEVELS)[number];

export interface WazuhFinding {
    id: string;
    /** Index the document was read from; '' when the answer had none. */
    index: string;
    time: number;
    agentId: string;
    agentName: string;
    level: WazuhLevel;
    /** Original English rule title; always shown in the details. */
    title: string;
    ruleId: string;
    category: string;
    /** MITRE technique ids, the key for the plain-language explanation. */
    techniques: string[];
    /** Attacker address from the event, when the document carries one. */
    sourceIp: string | null;
    /** Account from the event, when the document carries one. */
    userName: string | null;
}

export interface WazuhVulnerablePackage {
    agentId: string;
    packageName: string;
    packageVersion: string;
    worst: WazuhLevel;
    cveIds: string[];
    count: number;
}

export interface WazuhFailedCheck {
    agentId: string;
    checkId: string;
    title: string;
    remediation: string;
}

/** Known noise families; the order is the order the dashboard counts them. */
export const WAZUH_NOISE_KINDS = [
    'docker_firewall',
    'docker_network',
    'docker_files',
    'database_files',
    'efi_rootcheck',
] as const;
export type WazuhNoiseKind = (typeof WAZUH_NOISE_KINDS)[number];

/** Noise documents per agent and kind (a document counts once). */
export interface WazuhNoiseCount {
    agentId: string;
    kind: WazuhNoiseKind;
    count: number;
}

/**
 * A finding group the user marked as normal. `folder: null` covers the whole
 * rule for that agent; a folder narrows it to files below one directory.
 */
export interface WazuhMute {
    id: string;
    agentId: string;
    ruleId: string;
    folder: string | null;
    title: string;
    createdAt: number;
}

/** One rule (or one folder of a rule) per agent, over the last seven days. */
export interface WazuhFindingGroup {
    key: string;
    agentId: string;
    agentName: string;
    ruleId: string;
    /** English rule title, without the " - /path" suffix of file findings. */
    title: string;
    level: WazuhLevel;
    techniques: string[];
    integration: string;
    folder: string | null;
    examplePaths: string[];
    count: number;
    firstSeen: number;
    lastSeen: number;
    /** False for critical groups and for leftover buckets that stood for a whole rule. */
    mutable: boolean;
    /** True when the folder group also contains files below subfolders. */
    coversSubfolders: boolean;
}

export const WAZUH_TODO_KINDS = [
    'update_kernel',
    'update_packages',
    'check_finding',
    'agent_offline',
    'config_checks',
    'update_agent',
    'silent_monitoring',
] as const;
export type WazuhTodoKind = (typeof WAZUH_TODO_KINDS)[number];

export interface WazuhTodo {
    id: string;
    kind: WazuhTodoKind;
    agentId: string;
    agentName: string;
    level: WazuhLevel;
    count: number;
    names: string[];
    groupKey?: string;
    /** Running kernel, only for update_kernel when known. */
    runningKernel?: string;
    /** Installed releases older than the running one (same flavour), only for update_kernel. */
    unusedKernels?: string[];
    /** Installed releases newer than the running one, waiting for a restart. */
    newerKernels?: string[];
    /** Installed releases of a different flavour; check by hand. */
    otherFlavourKernels?: string[];
}

/** The switches of the setup page. They map to one generated agent.conf. */
export const WAZUH_FEATURES = [
    'fileIntegrity', // <syscheck>
    'watchDownloads', // realtime <directories> of the download folders
    'rootkit', // <rootcheck>
    'configCheck', // <sca>
    'inventory', // <wodle name="syscollector">, needed for vulnerabilities
    'docker', // <wodle name="docker-listener">, Linux only, default off
] as const;
export type WazuhFeature = (typeof WAZUH_FEATURES)[number];
export interface WazuhFeatureSettings {
    fileIntegrity: boolean;
    watchDownloads: boolean;
    rootkit: boolean;
    configCheck: boolean;
    inventory: boolean;
    docker: boolean;
    /** Absolute paths excluded from file monitoring (`<ignore>` in syscheck). */
    ignorePaths: string[];
}

/**
 * Who owns the agent.conf of the `default` group:
 * - empty:   nothing in it, the dashboard may write
 * - managed: exactly what the dashboard wrote last, may be replaced
 * - foreign: edited by hand, the dashboard must never overwrite it
 */
export type WazuhConfigOwner = 'empty' | 'managed' | 'foreign';
