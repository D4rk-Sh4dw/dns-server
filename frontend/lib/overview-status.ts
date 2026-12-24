/**
 * Pure status logic for the overview status card.
 *
 * HTTP results are mapped here (see buildOverviewStatusInput) so the
 * meaning of a status code lives in one testable place:
 * - a rejected fetch or 401/403 is "unknown" (not checkable),
 * - a status >= 500 from AdGuard/Technitium is a problem (service down),
 * - a 200 whose parts report failure (Wazuh manager/indexer) is a problem.
 */

export type OverviewCheckState = 'ok' | 'problem' | 'notice' | 'unknown';

export interface OverviewStatusInput {
    /** true = ok, false = problem, null = unknown. */
    adguardReachable: boolean | null;
    /** null = unknown (usually because AdGuard could not be checked). */
    protectionEnabled: boolean | null;
    /** true = ok, false = problem, null = unknown. */
    technitiumReachable: boolean | null;
    /** null = security source could not be checked. */
    openHighIncidents: number | null;
    /** null = security source could not be checked. */
    openMediumIncidents: number | null;
    /** null = devices source could not be checked. */
    newDevices: number | null;
    /** false = not configured: Wazuh is skipped entirely. */
    wazuhConfigured: boolean;
    /** Only evaluated when wazuhConfigured; null = could not be checked. */
    wazuhReachable: boolean | null;
    /** Red Wazuh devices; only evaluated when wazuhReachable is true. */
    wazuhRedDevices: number | null;
    /** Wazuh health problem; null = health could not be checked. Omitted = not fetched. */
    wazuhHealthProblem?: boolean | null;
}

export type OverviewIssueId =
    | 'adguard'
    | 'protection'
    | 'technitium'
    | 'incidents'
    | 'mediumIncidents'
    | 'devices'
    | 'wazuh'
    | 'wazuhDevices'
    | 'wazuhHealth';

export interface OverviewIssue {
    id: OverviewIssueId;
    kind: 'problem' | 'notice' | 'unknown';
    href: string;
    count?: number;
}

export interface OverviewCheck {
    id: OverviewIssueId;
    state: OverviewCheckState;
    href: string;
    count?: number;
}

export interface OverviewStatus {
    state: 'ok' | 'problems' | 'notice' | 'unknown';
    /** Problems first, then notices, then uncheckable sources. */
    issues: OverviewIssue[];
    checks: OverviewCheck[];
}

const HREFS: Record<OverviewIssueId, string> = {
    adguard: '/filtering',
    protection: '/filtering',
    technitium: '/zones',
    incidents: '/security',
    mediumIncidents: '/security',
    devices: '/devices',
    wazuh: '/wazuh',
    wazuhDevices: '/wazuh',
    wazuhHealth: '/wazuh',
};

function finiteCount(value: number | null): number | null {
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

export function evaluateOverviewStatus(input: OverviewStatusInput): OverviewStatus {
    const checks: OverviewCheck[] = [];

    checks.push({
        id: 'adguard',
        state: input.adguardReachable === null ? 'unknown' : input.adguardReachable ? 'ok' : 'problem',
        href: HREFS.adguard,
    });
    // Protection is only meaningful when AdGuard answered; a down or
    // uncheckable AdGuard must not add a second, duplicate entry.
    if (input.adguardReachable === true) {
        checks.push({
            id: 'protection',
            state: input.protectionEnabled === null ? 'unknown' : input.protectionEnabled ? 'ok' : 'problem',
            href: HREFS.protection,
        });
    }
    checks.push({
        id: 'technitium',
        state: input.technitiumReachable === null ? 'unknown' : input.technitiumReachable ? 'ok' : 'problem',
        href: HREFS.technitium,
    });

    const incidents = finiteCount(input.openHighIncidents);
    checks.push({
        id: 'incidents',
        state: input.openHighIncidents === null ? 'unknown' : incidents ? 'problem' : 'ok',
        href: HREFS.incidents,
        ...(incidents ? { count: incidents } : {}),
    });

    const medium = finiteCount(input.openMediumIncidents);
    checks.push({
        id: 'mediumIncidents',
        state: input.openMediumIncidents === null ? 'unknown' : medium ? 'notice' : 'ok',
        href: HREFS.mediumIncidents,
        ...(medium ? { count: medium } : {}),
    });

    const devices = finiteCount(input.newDevices);
    checks.push({
        id: 'devices',
        state: input.newDevices === null ? 'unknown' : devices ? 'problem' : 'ok',
        href: HREFS.devices,
        ...(devices ? { count: devices } : {}),
    });

    if (input.wazuhConfigured) {
        checks.push({
            id: 'wazuh',
            state: input.wazuhReachable === null ? 'unknown' : input.wazuhReachable ? 'ok' : 'problem',
            href: HREFS.wazuh,
        });
        if (input.wazuhReachable === true) {
            const red = finiteCount(input.wazuhRedDevices);
            checks.push({
                id: 'wazuhDevices',
                state: input.wazuhRedDevices === null ? 'unknown' : red ? 'problem' : 'ok',
                href: HREFS.wazuhDevices,
                ...(red ? { count: red } : {}),
            });
        }
        if (input.wazuhHealthProblem !== undefined) {
            checks.push({
                id: 'wazuhHealth',
                state:
                    input.wazuhHealthProblem === null
                        ? 'unknown'
                        : input.wazuhHealthProblem
                          ? 'problem'
                          : 'ok',
                href: HREFS.wazuhHealth,
            });
        }
    }

    const rank = (state: OverviewCheckState) => (state === 'problem' ? 0 : state === 'notice' ? 1 : 2);
    const issues: OverviewIssue[] = checks
        .filter(check => check.state !== 'ok')
        .sort((a, b) => rank(a.state) - rank(b.state))
        .map(check => ({
            id: check.id,
            kind: check.state === 'problem' ? ('problem' as const) : check.state === 'notice' ? ('notice' as const) : ('unknown' as const),
            href: check.href,
            ...(check.count !== undefined ? { count: check.count } : {}),
        }));

    const state: OverviewStatus['state'] = issues.some(issue => issue.kind === 'problem')
        ? 'problems'
        : issues.some(issue => issue.kind === 'unknown')
          ? 'unknown'
          : issues.length > 0
            ? 'notice'
            : 'ok';

    return { state, issues, checks };
}

/** One HTTP fetch outcome: `status: null` means the fetch was rejected. */
export interface HttpResult {
    status: number | null;
    data: Record<string, unknown> | null;
}

export interface OverviewFetchResults {
    adguard: HttpResult;
    technitium: HttpResult;
    security: HttpResult;
    devices: HttpResult;
    wazuhConfig: HttpResult;
    /** Only present when the config said Wazuh is configured. */
    wazuhOverview?: HttpResult;
    /** Only present when the config said Wazuh is configured. */
    wazuhHealth?: HttpResult;
}

type Classification = 'ok' | 'problem' | 'unknown';

function classify(result: HttpResult): Classification {
    if (result.status === null) return 'unknown';
    if (result.status >= 500) return 'problem';
    if (result.status === 401 || result.status === 403) return 'unknown';
    return result.status >= 200 && result.status < 300 ? 'ok' : 'unknown';
}

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function numberField(record: Record<string, unknown> | null, key: string): number | null {
    const value = record?.[key];
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function wazuhConfiguredFrom(config: Record<string, unknown> | null): boolean {
    return Boolean(config?.apiUrl && config?.hasApiPassword && config?.agentAddress);
}

function wazuhIndexerConfiguredFrom(config: Record<string, unknown> | null): boolean {
    return Boolean(config?.indexerUrl && config?.indexerUser && config?.hasIndexerPassword);
}

function countRedAgents(data: Record<string, unknown> | null): number | null {
    const agents = data?.agents;
    if (!Array.isArray(agents)) return null;
    return agents.filter(agent => asRecord(agent)?.light === 'red').length;
}

export function buildOverviewStatusInput(results: OverviewFetchResults): OverviewStatusInput {
    // AdGuard
    let adguardReachable: boolean | null = null;
    let protectionEnabled: boolean | null = null;
    const adguardClass = classify(results.adguard);
    if (adguardClass === 'ok') {
        const status = asRecord(results.adguard.data?.status);
        if (status) {
            adguardReachable = true;
            protectionEnabled = typeof status.protection_enabled === 'boolean' ? status.protection_enabled : null;
        }
    } else if (adguardClass === 'problem') {
        adguardReachable = false;
    }

    // Technitium
    let technitiumReachable: boolean | null = null;
    const technitiumClass = classify(results.technitium);
    if (technitiumClass === 'ok' && (results.technitium.data?.summary ?? results.technitium.data?.status)) {
        technitiumReachable = true;
    } else if (technitiumClass === 'problem') {
        technitiumReachable = false;
    }

    // Security: counts.openHigh / counts.openMedium
    let openHighIncidents: number | null = null;
    let openMediumIncidents: number | null = null;
    if (classify(results.security) === 'ok') {
        const counts = asRecord(results.security.data?.counts);
        openHighIncidents = numberField(counts, 'openHigh');
        openMediumIncidents = numberField(counts, 'openMedium');
    }

    const newDevices = classify(results.devices) === 'ok' ? countNewDevices(results.devices.data) : null;

    // Wazuh: a failed config fetch still shows Wazuh, as unknown.
    let wazuhConfigured = false;
    let wazuhReachable: boolean | null = null;
    let wazuhRedDevices: number | null = null;
    let wazuhHealthProblem: boolean | null | undefined;
    const wazuhConfigClass = classify(results.wazuhConfig);
    if (wazuhConfigClass !== 'ok') {
        wazuhConfigured = true;
    } else if (wazuhConfiguredFrom(results.wazuhConfig.data)) {
        wazuhConfigured = true;
        const overview = results.wazuhOverview;
        if (overview && classify(overview) === 'ok' && overview.data) {
            const manager = asRecord(overview.data.manager);
            const indexer = asRecord(overview.data.indexer);
            const managerOk = manager?.ok === true;
            const indexerConfigured = indexer?.configured === true || wazuhIndexerConfiguredFrom(results.wazuhConfig.data);
            const indexerOk = !indexerConfigured || indexer?.ok === true;
            wazuhReachable = managerOk && indexerOk;
            wazuhRedDevices = countRedAgents(overview.data);
        }
        const health = results.wazuhHealth;
        if (health) {
            if (classify(health) === 'ok' && health.data) {
                const problems = health.data.problems;
                wazuhHealthProblem = Array.isArray(problems) ? problems.length > 0 : null;
            } else {
                wazuhHealthProblem = null;
            }
        }
    }

    return {
        adguardReachable,
        protectionEnabled,
        technitiumReachable,
        openHighIncidents,
        openMediumIncidents,
        newDevices,
        wazuhConfigured,
        wazuhReachable,
        wazuhRedDevices,
        ...(wazuhHealthProblem !== undefined ? { wazuhHealthProblem } : {}),
    };
}

/** New (approval === 'new' and not baseline) devices in an /api/devices payload. */
export function countNewDevices(raw: unknown): number {
    if (!raw || typeof raw !== 'object') return 0;
    const devices = (raw as { devices?: unknown }).devices;
    if (!Array.isArray(devices)) return 0;
    let count = 0;
    for (const entry of devices) {
        if (!entry || typeof entry !== 'object') continue;
        const device = entry as { approval?: unknown; baseline?: unknown };
        if (device.approval === 'new' && device.baseline !== true) count++;
    }
    return count;
}
