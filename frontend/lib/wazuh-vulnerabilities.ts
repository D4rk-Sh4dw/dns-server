// Vulnerability task list for the Wazuh page.
//
// Pure: every value (raw indexer hits, agents, running kernels, accepted
// risks) is passed in, so `node --test` can cover it with missing and null
// fields. The dashboard never runs the commands it shows; they are copyable
// text only, and only for package names that pass a strict pattern.

import type { WazuhLevel } from './wazuh-types';
import { asLevel, asRecord, cleanText, readPath } from './wazuh-shared.ts';

export const PACKAGE_NAME_PATTERN = /^[a-z0-9][a-z0-9+.-]*$/;
export const CVE_PATTERN = /^CVE-\d{4}-\d{4,}$/i;
export const ACCEPTED_RISK_DAYS = [30, 90, 180] as const;
export type AcceptedRiskDays = (typeof ACCEPTED_RISK_DAYS)[number];

export const DAY_MS = 24 * 60 * 60 * 1000;
export const COMPLETED_RETENTION_MS = 30 * DAY_MS;

export type VulnerabilityFixStatus = 'fix_available' | 'no_fix' | 'unknown';

export interface VulnerabilityRecord {
    agentId: string;
    agentName: string;
    cveId: string;
    /** null = not rated ("-" in the indexer). */
    severity: WazuhLevel | null;
    scoreBase: number | null;
    condition: string;
    detectedAt: number | null;
    publishedAt: number | null;
    packageName: string;
    packageVersion: string;
    /** `vulnerability.under_evaluation`: kept, shown as still being evaluated. */
    underEvaluation: boolean;
    /** `host.os.kernel` of the document; fallback only, inventory wins. */
    hostKernel: string;
}

export interface VulnerabilityFix {
    status: VulnerabilityFixStatus;
    /** Highest fixed version as shown by Wazuh, only for fix_available. */
    fixedVersion: string | null;
    /** The fix needs Ubuntu Pro (condition contains "+esm"). */
    needsPro: boolean;
}

export interface VulnerabilityTaskAgent {
    id: string;
    name: string;
    platform: string;
    osName: string;
}

export type VulnerabilityTaskKind =
    | 'package'
    | 'kernel_update'
    | 'kernel_remove'
    | 'kernel_reboot';

export interface VulnerabilityTask {
    /** Stable key: `agent:package` or `kernel:agent`. */
    key: string;
    kind: VulnerabilityTaskKind;
    agentId: string;
    agentName: string;
    platform: string;
    packageName: string;
    /** For kernel tasks: the distinct kernel package names involved. */
    packageNames: string[];
    packageVersion: string;
    /** Worst severity, null when every CVE is unrated. */
    severity: WazuhLevel | null;
    scoreBase: number | null;
    cveIds: string[];
    count: number;
    /** Earliest detected_at among the CVEs, null when unknown. */
    detectedAt: number | null;
    fix: VulnerabilityFix;
    /** Copyable command, null when there is no fix or no safe command. */
    command: string | null;
    runningKernel: string | null;
    /** Only releases older than the running one, same flavour. */
    unusedKernels: string[];
    /** Same-flavour releases newer than the running one (installed, waiting). */
    newerKernels: string[];
    /** Releases of a different flavour (e.g. generic while azure runs). */
    otherFlavourKernels: string[];
    /** True when every record of the task is still under evaluation. */
    underEvaluation: boolean;
    /** Hint for systems without a safe command (e.g. zypper), else null. */
    hint: VulnerabilityHint | null;
    /** Steps as codes with values; the UI translates them. The restart is a step, never a command. */
    steps: VulnerabilityStep[];
}

export type VulnerabilityHint = 'zypper';

export type VulnerabilityStepCode =
    | 'remove_old'
    | 'reboot_newer'
    | 'other_flavour'
    | 'unknown_running'
    | 'restart_after_update';

export interface VulnerabilityStep {
    code: VulnerabilityStepCode;
    /** Kernel releases the step refers to; empty for running-kernel steps. */
    releases: string[];
}

export interface AcceptedRisk {
    id: string;
    agentId: string;
    packageName: string;
    /** Only the CVEs known when the risk was accepted. */
    cveIds: string[];
    reason: string;
    days: AcceptedRiskDays;
    acceptedAt: number;
    expiresAt: number;
}

export interface SeenVulnerabilityTask {
    key: string;
    agentId: string;
    packageName: string;
    severity: WazuhLevel | null;
    cveIds: string[];
    firstSeenAt: number;
    lastSeenAt: number;
}

export interface CompletedVulnerabilityTask {
    key: string;
    agentId: string;
    packageName: string;
    severity: WazuhLevel | null;
    cveIds: string[];
    /** When Wazuh stopped reporting the task. */
    resolvedAt: number;
}

export const LEVEL_RANK: Record<WazuhLevel, number> = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
    info: 4,
    informational: 5,
};

function severityRank(severity: WazuhLevel | null): number {
    return severity === null ? 6 : LEVEL_RANK[severity];
}

function parseTime(value: unknown): number | null {
    if (typeof value !== 'string' || !value.trim()) return null;
    const time = Date.parse(value);
    return Number.isFinite(time) && time > 0 ? time : null;
}

function scoreOf(value: unknown): number | null {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

/** Parses one page of `wazuh-states-vulnerabilities*` hits. Wrong types are skipped. */
export function parseVulnerabilityHits(raw: unknown): VulnerabilityRecord[] {
    const documents = Array.isArray(asRecord(asRecord(raw)?.hits)?.hits)
        ? (asRecord(asRecord(raw)?.hits)?.hits as unknown[])
        : [];
    const records: VulnerabilityRecord[] = [];
    for (const document of documents) {
        const source = asRecord(asRecord(document)?._source);
        if (!source) continue;
        const agentId = cleanText(readPath(source, 'wazuh.agent.id'), 10);
        if (!/^\d{1,10}$/.test(agentId)) continue;
        const packageName = cleanText(readPath(source, 'package.name'), 200);
        if (!packageName) continue;
        const cveId = cleanText(readPath(source, 'vulnerability.id'), 40).toUpperCase();
        if (!CVE_PATTERN.test(cveId)) continue;
        const rawSeverity = cleanText(readPath(source, 'vulnerability.severity'), 20);
        const underEvaluation = readPath(source, 'vulnerability.under_evaluation') === true;
        // Real shape: score 0 with version "-" means not rated (null).
        const scoreVersion = cleanText(readPath(source, 'vulnerability.score.version'), 10);
        records.push({
            agentId,
            agentName: cleanText(readPath(source, 'wazuh.agent.name'), 120),
            cveId,
            severity:
                underEvaluation || !rawSeverity || rawSeverity === '-' ? null : asLevel(rawSeverity),
            scoreBase: scoreVersion === '-' ? null : scoreOf(readPath(source, 'vulnerability.score.base')),
            condition: cleanText(readPath(source, 'vulnerability.scanner.condition'), 300),
            detectedAt: parseTime(readPath(source, 'vulnerability.detected_at')),
            publishedAt: parseTime(readPath(source, 'vulnerability.published_at')),
            packageName,
            packageVersion: cleanText(readPath(source, 'package.version'), 120),
            underEvaluation,
            hostKernel: cleanText(readPath(source, 'host.os.kernel'), 120),
        });
    }
    return records;
}

/** Classifies `scanner.condition`. Unknown wording stays unknown. */
export function classifyCondition(condition: unknown): VulnerabilityFix {
    const text = typeof condition === 'string' ? condition.trim() : '';
    const needsPro = text.toLowerCase().includes('+esm');
    const fixed = /^Fixed in\s+(\S.*)$/i.exec(text);
    if (fixed) {
        const fixedVersion = fixed[1].trim().split(/\s+/)[0];
        return {
            status: 'fix_available',
            fixedVersion: fixedVersion || null,
            needsPro,
        };
    }
    const lower = text.toLowerCase();
    if (lower.includes('all versions affected') && lower.includes('no fixed version')) {
        return { status: 'no_fix', fixedVersion: null, needsPro };
    }
    return { status: 'unknown', fixedVersion: null, needsPro };
}

export function isKernelPackage(packageName: string): boolean {
    return (
        /^linux-(image|headers|modules)-/.test(packageName) ||
        /^linux-(azure|aws|gcp|generic|oracle|kvm|virtual|lowlatency|hwe|raspi|snapdragon)\b/.test(
            packageName
        )
    );
}

/** Release of a real `linux-image-*` package, or null for meta packages. */
export function kernelReleaseFromPackage(packageName: string): string | null {
    const match = /^linux-image-(?:unsigned-)?(\d.*)$/i.exec(packageName);
    return match ? match[1] : null;
}

/** Flavour suffix of a release: `azure` in `7.0.0-1020-azure`, '' when none. */
export function kernelFlavour(release: string): string {
    const last = release.split('-').at(-1) ?? '';
    return /^[a-z][a-z0-9]*$/i.test(last) ? last.toLowerCase() : '';
}

export type KernelReleaseClass = 'running' | 'old' | 'newer' | 'other_flavour' | 'unknown';

/**
 * Only a release of the same flavour that compares lower than the running
 * one is old. A newer same-flavour release waits for a restart, another
 * flavour is a different kernel series, unknown running means unknown.
 */
export function classifyKernelRelease(release: string, runningKernel: string): KernelReleaseClass {
    const running = runningKernel.trim();
    if (!running) return 'unknown';
    if (release === running) return 'running';
    if (kernelFlavour(release) !== kernelFlavour(running)) return 'other_flavour';
    const compared = compareVersions(release, running);
    if (compared < 0) return 'old';
    if (compared > 0) return 'newer';
    return 'running';
}

/** Old releases only: same flavour, lower than the running one, sorted. */
export function unusedKernelReleases(
    packageNames: readonly string[],
    runningKernel: string
): string[] {
    const unused = new Set<string>();
    for (const name of packageNames) {
        const release = kernelReleaseFromPackage(name);
        if (release && classifyKernelRelease(release, runningKernel) === 'old') {
            unused.add(release);
        }
    }
    return [...unused].sort();
}

function versionParts(version: string): Array<number | string> {
    return version
        .split(/[.\-~+_:/]+/)
        .filter(part => part !== '')
        .map(part => (/^\d+$/.test(part) ? Number(part) : part.toLowerCase()));
}

/** Numeric-aware version comparison; string parts fall back to text order. */
export function compareVersions(a: string, b: string): number {
    const left = versionParts(a);
    const right = versionParts(b);
    const length = Math.max(left.length, right.length);
    for (let index = 0; index < length; index++) {
        const x = left[index];
        const y = right[index];
        if (x === undefined) return -1;
        if (y === undefined) return 1;
        if (typeof x === 'number' && typeof y === 'number') {
            if (x !== y) return x < y ? -1 : 1;
        } else if (String(x) !== String(y)) {
            return String(x) < String(y) ? -1 : 1;
        }
    }
    return 0;
}

export function highestFixedVersion(versions: readonly (string | null)[]): string | null {
    let best: string | null = null;
    for (const version of versions) {
        if (!version) continue;
        if (best === null || compareVersions(version, best) > 0) best = version;
    }
    return best;
}

export function isValidPackageName(name: string): boolean {
    return PACKAGE_NAME_PATTERN.test(name);
}

export function packageManagerFor(
    platform: string,
    osName: string
): 'apt' | 'dnf' | null {
    if (platform !== 'linux') return null;
    const os = osName.toLowerCase();
    // SUSE uses zypper, not dnf: no command is offered for it.
    if (os.includes('suse') || os.includes('opensuse')) return null;
    if (
        os.includes('fedora') ||
        os.includes('red hat') ||
        os.includes('rhel') ||
        os.includes('centos') ||
        os.includes('rocky') ||
        os.includes('alma') ||
        os.includes('oracle linux')
    ) {
        return 'dnf';
    }
    if (
        os.includes('ubuntu') ||
        os.includes('debian') ||
        os.includes('mint') ||
        os.includes('pop') ||
        os.includes('kali') ||
        os.includes('raspbian') ||
        os.includes('elementary')
    ) {
        return 'apt';
    }
    // Unknown Linux systems (Arch, Alpine, ...): no command, never a guess.
    return null;
}

/** Hint code for a system without a safe command, e.g. zypper on SUSE. */
export function packageManagerHint(platform: string, osName: string): VulnerabilityHint | null {
    if (platform !== 'linux') return null;
    const os = osName.toLowerCase();
    if (os.includes('suse') || os.includes('opensuse')) return 'zypper';
    return null;
}

function safePackages(names: readonly string[]): string[] {
    const seen = new Set<string>();
    for (const name of names) {
        if (isValidPackageName(name) && !seen.has(name)) seen.add(name);
    }
    return [...seen].sort();
}

function updateCommand(manager: 'apt' | 'dnf', packages: readonly string[]): string | null {
    const names = safePackages(packages);
    if (names.length === 0) return null;
    // --only-upgrade upgrades just these packages; no -y, so apt/dnf ask first.
    return manager === 'apt'
        ? `sudo apt update && sudo apt install --only-upgrade ${names.join(' ')}`
        : `sudo dnf upgrade ${names.join(' ')}`;
}

function removeCommand(manager: 'apt' | 'dnf', packages: readonly string[]): string | null {
    const names = safePackages(packages);
    if (names.length === 0) return null;
    return manager === 'apt'
        ? `sudo apt purge ${names.join(' ')}`
        : `sudo dnf remove ${names.join(' ')}`;
}

function combineFixes(fixes: readonly VulnerabilityFix[]): VulnerabilityFix {
    const available = fixes.filter(fix => fix.status === 'fix_available');
    if (available.length > 0) {
        return {
            status: 'fix_available',
            fixedVersion: highestFixedVersion(available.map(fix => fix.fixedVersion)),
            needsPro: available.some(fix => fix.needsPro),
        };
    }
    if (fixes.length > 0 && fixes.every(fix => fix.status === 'no_fix')) {
        return { status: 'no_fix', fixedVersion: null, needsPro: fixes.some(fix => fix.needsPro) };
    }
    return { status: 'unknown', fixedVersion: null, needsPro: fixes.some(fix => fix.needsPro) };
}

function worstOf(records: readonly VulnerabilityRecord[]): WazuhLevel | null {
    let worst: WazuhLevel | null = null;
    for (const record of records) {
        if (record.underEvaluation === true || !record.severity) continue;
        if (worst === null || LEVEL_RANK[record.severity] < LEVEL_RANK[worst]) {
            worst = record.severity;
        }
    }
    return worst;
}

function maxScore(records: readonly VulnerabilityRecord[]): number | null {
    let max: number | null = null;
    for (const record of records) {
        if (record.underEvaluation === true) continue;
        if (record.scoreBase !== null && (max === null || record.scoreBase > max)) {
            max = record.scoreBase;
        }
    }
    return max;
}

function earliest(values: readonly (number | null)[]): number | null {
    const present = values.filter((value): value is number => value !== null);
    return present.length > 0 ? Math.min(...present) : null;
}

interface BuildOptions {
    agents?: readonly VulnerabilityTaskAgent[];
    runningKernels?: Readonly<Record<string, string>>;
    acceptedRisks?: readonly AcceptedRisk[];
    now?: number;
}

export interface BuildVulnerabilityTasksResult {
    /** All tasks, before accepted risks are hidden. */
    allTasks: VulnerabilityTask[];
    /** Tasks the user still has to look at. */
    tasks: VulnerabilityTask[];
    /** Accepted tasks (non-critical and critical, in task order). */
    acceptedTasks: VulnerabilityTask[];
    /** Accepted critical tasks: always listed separately. */
    criticalAcceptedTasks: VulnerabilityTask[];
}

/** Is this accepted risk still active and covering every current CVE? */
export function isRiskAccepted(
    risk: AcceptedRisk,
    task: VulnerabilityTask,
    now: number
): boolean {
    if (risk.agentId !== task.agentId || risk.packageName !== task.packageName) return false;
    if (risk.expiresAt <= now) return false;
    if (task.cveIds.length === 0) return false;
    const covered = new Set(risk.cveIds.map(id => id.toUpperCase()));
    return task.cveIds.every(id => covered.has(id.toUpperCase()));
}

/** Most frequent host.os.kernel among the records, '' when none is known. */
function mostCommonHostKernel(records: readonly VulnerabilityRecord[]): string {
    const counts = new Map<string, number>();
    for (const record of records) {
        const kernel = record.hostKernel?.trim();
        if (kernel) counts.set(kernel, (counts.get(kernel) ?? 0) + 1);
    }
    let best = '';
    let bestCount = 0;
    for (const [kernel, count] of counts) {
        if (count > bestCount) {
            best = kernel;
            bestCount = count;
        }
    }
    return best;
}

/**
 * Groups raw records by agent + package (kernel packages into one task per
 * device) and sorts: critical with a fix first.
 */
export function buildVulnerabilityTasks(
    records: readonly VulnerabilityRecord[],
    options: BuildOptions = {}
): BuildVulnerabilityTasksResult {
    const now = options.now ?? Date.now();
    const agentById = new Map((options.agents ?? []).map(agent => [agent.id, agent]));
    const agentName = (id: string, fallback: string): string =>
        agentById.get(id)?.name || fallback || id;

    const kernelByAgent = new Map<string, VulnerabilityRecord[]>();
    const otherByKey = new Map<string, VulnerabilityRecord[]>();
    for (const record of records) {
        if (isKernelPackage(record.packageName)) {
            const list = kernelByAgent.get(record.agentId) ?? [];
            list.push(record);
            kernelByAgent.set(record.agentId, list);
        } else {
            const key = `${record.agentId}\u0000${record.packageName}`;
            const list = otherByKey.get(key) ?? [];
            list.push(record);
            otherByKey.set(key, list);
        }
    }

    const allTasks: VulnerabilityTask[] = [];

    for (const group of otherByKey.values()) {
        const first = group[0];
        const agent = agentById.get(first.agentId);
        const manager = agent ? packageManagerFor(agent.platform, agent.osName) : null;
        const evaluated = group.filter(record => record.underEvaluation !== true);
        const fix = combineFixes(evaluated.map(record => classifyCondition(record.condition)));
        allTasks.push({
            key: `package:${first.agentId}:${first.packageName}`,
            kind: 'package',
            agentId: first.agentId,
            agentName: agentName(first.agentId, first.agentName),
            platform: agent?.platform ?? 'other',
            packageName: first.packageName,
            packageNames: [first.packageName],
            packageVersion: first.packageVersion,
            severity: worstOf(group),
            scoreBase: maxScore(group),
            cveIds: [...new Set(group.map(record => record.cveId))].sort(),
            count: group.length,
            detectedAt: earliest(group.map(record => record.detectedAt)),
            fix,
            command:
                fix.status === 'fix_available' && manager
                    ? updateCommand(manager, [first.packageName])
                    : null,
            runningKernel: null,
            unusedKernels: [],
            newerKernels: [],
            otherFlavourKernels: [],
            underEvaluation: evaluated.length === 0,
            hint: agent ? packageManagerHint(agent.platform, agent.osName) : null,
            steps: [],
        });
    }

    for (const [agentId, group] of kernelByAgent) {
        const agent = agentById.get(agentId);
        const manager = agent ? packageManagerFor(agent.platform, agent.osName) : null;
        // Inventory wins; host.os.kernel of the documents is only a fallback
        // when the inventory has no running kernel for this agent.
        const running =
            options.runningKernels?.[agentId]?.trim() ||
            mostCommonHostKernel(group);
        const packageNames = [...new Set(group.map(record => record.packageName))].sort();
        const releases = [
            ...new Set(
                packageNames
                    .map(kernelReleaseFromPackage)
                    .filter((release): release is string => release !== null)
            ),
        ].sort();
        const oldReleases = releases.filter(
            release => classifyKernelRelease(release, running) === 'old'
        );
        const newerReleases = releases.filter(
            release => classifyKernelRelease(release, running) === 'newer'
        );
        const otherFlavourReleases = releases.filter(
            release => classifyKernelRelease(release, running) === 'other_flavour'
        );
        const kind: VulnerabilityTaskKind =
            oldReleases.length > 0
                ? 'kernel_remove'
                : newerReleases.length > 0
                  ? 'kernel_reboot'
                  : 'kernel_update';
        const evaluated = group.filter(record => record.underEvaluation !== true);
        const fix = combineFixes(evaluated.map(record => classifyCondition(record.condition)));
        const removeNames = packageNames.filter(name => {
            const release = kernelReleaseFromPackage(name);
            return release !== null && oldReleases.includes(release);
        });
        const steps: VulnerabilityStep[] = [];
        if (oldReleases.length > 0) {
            steps.push({ code: 'remove_old', releases: oldReleases });
        }
        for (const release of newerReleases) {
            steps.push({ code: 'reboot_newer', releases: [release] });
        }
        for (const release of otherFlavourReleases) {
            steps.push({ code: 'other_flavour', releases: [release] });
        }
        if (!running) {
            steps.push({ code: 'unknown_running', releases: [] });
        } else if (kind === 'kernel_update' && fix.status === 'fix_available') {
            steps.push({ code: 'restart_after_update', releases: [] });
        }
        const command =
            oldReleases.length > 0
                ? manager
                    ? removeCommand(manager, removeNames)
                    : null
                : newerReleases.length > 0 || otherFlavourReleases.length > 0
                  ? null
                  : fix.status === 'fix_available' && manager
                    ? updateCommand(manager, packageNames)
                    : null;
        allTasks.push({
            key: `kernel:${agentId}`,
            kind,
            agentId,
            agentName: agentName(agentId, group[0]?.agentName ?? ''),
            platform: agent?.platform ?? 'other',
            packageName: 'linux-image',
            packageNames,
            packageVersion: '',
            severity: worstOf(group),
            scoreBase: maxScore(group),
            cveIds: [...new Set(group.map(record => record.cveId))].sort(),
            count: group.length,
            detectedAt: earliest(group.map(record => record.detectedAt)),
            fix,
            command,
            runningKernel: running || null,
            unusedKernels: oldReleases,
            newerKernels: newerReleases,
            otherFlavourKernels: otherFlavourReleases,
            underEvaluation: evaluated.length === 0,
            hint: agent ? packageManagerHint(agent.platform, agent.osName) : null,
            steps,
        });
    }

    allTasks.sort((a, b) => {
        // Critical with a fix first, then any critical, then by severity.
        const aPriority = a.severity === 'critical' && a.fix.status === 'fix_available' ? 0 : 1;
        const bPriority = b.severity === 'critical' && b.fix.status === 'fix_available' ? 0 : 1;
        if (aPriority !== bPriority) return aPriority - bPriority;
        if (a.severity === 'critical' && b.severity !== 'critical') return -1;
        if (b.severity === 'critical' && a.severity !== 'critical') return 1;
        return (
            severityRank(a.severity) - severityRank(b.severity) ||
            Number(b.fix.status === 'fix_available') - Number(a.fix.status === 'fix_available') ||
            (b.scoreBase ?? -1) - (a.scoreBase ?? -1) ||
            b.cveIds.length - a.cveIds.length ||
            a.agentId.localeCompare(b.agentId) ||
            a.packageName.localeCompare(b.packageName) ||
            a.key.localeCompare(b.key)
        );
    });

    const acceptedRisks = options.acceptedRisks ?? [];
    const acceptedTasks: VulnerabilityTask[] = [];
    const criticalAcceptedTasks: VulnerabilityTask[] = [];
    const tasks: VulnerabilityTask[] = [];
    for (const task of allTasks) {
        const accepted =
            task.kind === 'package' &&
            acceptedRisks.some(risk => isRiskAccepted(risk, task, now));
        if (accepted) {
            acceptedTasks.push(task);
            if (task.severity === 'critical') criticalAcceptedTasks.push(task);
        } else {
            tasks.push(task);
        }
    }
    return { allTasks, tasks, acceptedTasks, criticalAcceptedTasks };
}

export function taskKeyOf(task: Pick<VulnerabilityTask, 'key'>): string {
    return task.key;
}

/**
 * Compares the previously seen tasks with the current ones. A task that
 * Wazuh no longer reports becomes "completed" (resolvedAt = now) and is
 * kept for 30 days; the seen list is rebuilt from the current tasks.
 */
export function diffVulnerabilityTasks(
    previousSeen: readonly SeenVulnerabilityTask[],
    currentTasks: readonly VulnerabilityTask[],
    now: number
): { seen: SeenVulnerabilityTask[]; completed: CompletedVulnerabilityTask[] } {
    const currentByKey = new Map(currentTasks.map(task => [task.key, task]));
    const seen: SeenVulnerabilityTask[] = [];
    for (const task of currentTasks) {
        const previous = previousSeen.find(entry => entry.key === task.key);
        seen.push({
            key: task.key,
            agentId: task.agentId,
            packageName: task.packageName,
            severity: task.severity,
            cveIds: [...task.cveIds],
            firstSeenAt: previous?.firstSeenAt ?? now,
            lastSeenAt: now,
        });
    }
    const completed: CompletedVulnerabilityTask[] = [];
    for (const entry of previousSeen) {
        if (currentByKey.has(entry.key)) continue;
        completed.push({
            key: entry.key,
            agentId: entry.agentId,
            packageName: entry.packageName,
            severity: entry.severity,
            cveIds: [...entry.cveIds],
            resolvedAt: now,
        });
    }
    return { seen, completed };
}

export function pruneCompleted(completed: readonly CompletedVulnerabilityTask[], now: number): CompletedVulnerabilityTask[] {
    return completed
        .filter(entry => now - entry.resolvedAt <= COMPLETED_RETENTION_MS)
        .slice()
        .sort((a, b) => b.resolvedAt - a.resolvedAt);
}

export interface AcceptedRiskInput {
    agentId: string;
    packageName: string;
    reason: string;
    days: AcceptedRiskDays;
}

/** Validates the browser input for accepting a risk. The CVE list never comes from the browser. */
export function parseAcceptedRiskInput(value: unknown): AcceptedRiskInput | null {
    const data = asRecord(value);
    if (!data) return null;
    const agentId = typeof data.agentId === 'string' ? data.agentId.trim() : '';
    if (!/^\d{3,10}$/.test(agentId)) return null;
    const packageName = typeof data.packageName === 'string' ? data.packageName.trim() : '';
    if (!isValidPackageName(packageName)) return null;
    const reason = typeof data.reason === 'string' ? cleanText(data.reason, 200) : '';
    if (!reason) return null;
    if (
        typeof data.days !== 'number' ||
        !(ACCEPTED_RISK_DAYS as readonly number[]).includes(data.days)
    ) {
        return null;
    }
    return { agentId, packageName, reason, days: data.days as AcceptedRiskDays };
}

export function createAcceptedRisk(
    input: AcceptedRiskInput,
    cveIds: readonly string[],
    now: number,
    createId: () => string
): AcceptedRisk | null {
    const unique = [...new Set(cveIds.map(id => id.toUpperCase()).filter(id => CVE_PATTERN.test(id)))].sort();
    if (unique.length === 0) return null;
    return {
        id: createId(),
        agentId: input.agentId,
        packageName: input.packageName,
        cveIds: unique,
        reason: input.reason,
        days: input.days,
        acceptedAt: now,
        expiresAt: now + input.days * DAY_MS,
    };
}

export function upsertAcceptedRisk(
    risks: readonly AcceptedRisk[],
    risk: AcceptedRisk
): AcceptedRisk[] {
    return [
        ...risks.filter(
            existing =>
                !(existing.agentId === risk.agentId && existing.packageName === risk.packageName)
        ),
        risk,
    ];
}

export function removeAcceptedRisk(
    risks: readonly AcceptedRisk[],
    id: string
): AcceptedRisk[] | null {
    if (!risks.some(risk => risk.id === id)) return null;
    return risks.filter(risk => risk.id !== id);
}

export function parseAcceptedRisk(value: unknown): AcceptedRisk | null {
    const data = asRecord(value);
    if (!data) return null;
    const agentId = typeof data.agentId === 'string' ? data.agentId.trim() : '';
    if (!/^\d{3,10}$/.test(agentId)) return null;
    const packageName = typeof data.packageName === 'string' ? data.packageName.trim() : '';
    if (!isValidPackageName(packageName)) return null;
    const reason = typeof data.reason === 'string' ? cleanText(data.reason, 200) : '';
    if (!reason) return null;
    if (
        typeof data.days !== 'number' ||
        !(ACCEPTED_RISK_DAYS as readonly number[]).includes(data.days)
    ) {
        return null;
    }
    if (!isFiniteNumber(data.acceptedAt) || !isFiniteNumber(data.expiresAt)) return null;
    const cveIds = Array.isArray(data.cveIds)
        ? [...new Set(data.cveIds.filter((id): id is string => typeof id === 'string' && CVE_PATTERN.test(id)).map(id => id.toUpperCase()))].sort()
        : [];
    if (cveIds.length === 0) return null;
    return {
        id: typeof data.id === 'string' ? cleanText(data.id, 120) : '',
        agentId,
        packageName,
        cveIds,
        reason,
        days: data.days as AcceptedRiskDays,
        acceptedAt: data.acceptedAt,
        expiresAt: data.expiresAt,
    };
}

function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}
