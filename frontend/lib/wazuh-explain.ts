// Plain-language helpers for the Wazuh page.
//
// Pure and translation-key only: the texts live in lib/translations.ts, this
// module decides which key applies. It never claims that an attack happened.

import type {
    WazuhAgentStatus,
    WazuhErrorCode,
    WazuhLevel,
    WazuhNoiseKind,
    WazuhTodoKind,
} from './wazuh-types';
import { WAZUH_NOISE_KINDS, WAZUH_TODO_KINDS } from './wazuh-types.ts';

export type WazuhLight = 'red' | 'yellow' | 'green' | 'grey';

export const WAZUH_LIGHTS: readonly WazuhLight[] = ['red', 'yellow', 'green', 'grey'];

/** Runtime copy for tests and UI: the union alone is erased by type stripping. */
export const WAZUH_ERROR_CODES: readonly WazuhErrorCode[] = [
    'not_configured',
    'unreachable',
    'tls_untrusted',
    'tls_wrong_host',
    'bad_credentials',
    'missing_permission',
    'unsupported_version',
    'address_not_in_certificate',
    'rate_limited',
    'invalid_response',
];

/** Every MITRE technique the dashboard explains in its own words. */
export const MITRE_TECHNIQUES = [
    'T1110',
    'T1078',
    'T1059',
    'T1053',
    'T1543',
    'T1136',
    'T1098',
    'T1548',
    'T1562',
    'T1070',
    'T1486',
    'T1190',
    'T1105',
    'T1021',
    'T1204',
    'T1566',
    'T1686',
    'T1565',
    'T1036',
    'T1485',
    'T1040',
    'T1222',
    'T1014',
] as const;

const LEVELS: readonly WazuhLevel[] = [
    'critical',
    'high',
    'medium',
    'low',
    'info',
    'informational',
];

/** Translation key of the one-line error explanation. */
export function wazuhErrorKey(code: WazuhErrorCode | string): string {
    return (WAZUH_ERROR_CODES as readonly string[]).includes(code)
        ? `wazuh.error.${code}`
        : 'wazuh.error.invalid_response';
}

/** Parent technique of a subtechnique id (T1110.001 -> T1110). */
export function parentTechnique(technique: string): string | null {
    const text = typeof technique === 'string' ? technique.trim().toUpperCase() : '';
    if (!/^T\d{4}(?:\.\d{3})?$/.test(text)) return null;
    return text.slice(0, 5);
}

export interface WazuhTechniqueExplanation {
    /** Key of the short explanation. */
    title: string;
    /** Key of the "what to do" sentence. */
    action: string;
    /** The parent technique the keys belong to, or null for an unknown id. */
    technique: string | null;
    known: boolean;
}

/**
 * Which explanation applies to a technique. Unknown ids (and missing ids) fall
 * back to a generic text per severity; the original English rule title is
 * always shown next to it by the UI.
 */
export function explainTechnique(
    technique: string | null | undefined,
    level: WazuhLevel
): WazuhTechniqueExplanation {
    const parent = parentTechnique(technique ?? '');
    if (parent && (MITRE_TECHNIQUES as readonly string[]).includes(parent)) {
        return {
            title: `wazuh.technique.${parent}.title`,
            action: `wazuh.technique.${parent}.action`,
            technique: parent,
            known: true,
        };
    }

    const safeLevel = (LEVELS as readonly string[]).includes(level) ? level : 'medium';
    return {
        title: `wazuh.generic.${safeLevel}.title`,
        action: `wazuh.generic.${safeLevel}.action`,
        technique: null,
        known: false,
    };
}

/**
 * True for a vulnerability-scanner finding: an installed package matched a
 * known vulnerability. "Solved" events do not contain "vulnerability detected".
 */
export function isVulnerabilityFinding(source: {
    integration?: string | null;
    title?: string | null;
}): boolean {
    if (!source) return false;
    return (
        (source.integration ?? '').trim().toLowerCase() === 'wazuh-vd' &&
        /vulnerability detected/i.test(source.title ?? '')
    );
}

/** At least one explanation key per finding; unknown ids included. */
export function findingExplanationKeys(
    techniques: readonly string[],
    level: WazuhLevel,
    source?: { integration?: string | null; title?: string | null }
): WazuhTechniqueExplanation[] {
    // A package inventory match is not an attack: use its own explanation
    // regardless of the techniques Wazuh attached to the rule.
    if (source && isVulnerabilityFinding(source)) {
        return [
            {
                title: 'wazuh.vulnerability_finding.title',
                action: 'wazuh.vulnerability_finding.action',
                technique: null,
                known: false,
            },
        ];
    }
    // A deleted file carries T1070 and T1485; the plain "file deleted" comes first.
    const ordered = [...techniques].sort((x, y) => Number(y === 'T1485') - Number(x === 'T1485'));
    const ids = ordered.length > 0 ? ordered : [null];
    const seen = new Set<string>();
    const result: WazuhTechniqueExplanation[] = [];
    for (const id of ids) {
        const explanation = explainTechnique(id, level);
        const dedupe = `${explanation.title}|${explanation.action}`;
        if (seen.has(dedupe)) continue;
        seen.add(dedupe);
        result.push(explanation);
    }
    return result;
}

/** A 4.x agent keeps reporting but delivers no inventory to a 5.x manager. */
export function isOldAgentVersion(version: string | undefined): boolean {
    const text = (version ?? '').trim();
    return /^v?4\./.test(text);
}

/** Translation key of the plain sentence of one to-do kind. */
export function todoTitleKey(kind: WazuhTodoKind): string {
    return (WAZUH_TODO_KINDS as readonly string[]).includes(kind)
        ? `wazuh.todo.${kind}`
        : 'wazuh.todos.empty_missing';
}

/** Translation key of the "how" line; null for kinds without one. */
export function todoHowKey(kind: WazuhTodoKind): string | null {
    return kind === 'update_kernel' || kind === 'config_checks' || kind === 'update_agent' || kind === 'silent_monitoring'
        ? `wazuh.todo.${kind}_how`
        : null;
}

/** Translation key of the one-sentence explanation of a noise kind. */
export function noiseKindKey(kind: WazuhNoiseKind): string {
    return (WAZUH_NOISE_KINDS as readonly string[]).includes(kind)
        ? `wazuh.noise.${kind}`
        : 'wazuh.noise.intro';
}

const DAY = 24 * 60 * 60 * 1000;

export interface WazuhLightInput {
    status: WazuhAgentStatus;
    lastSeen: number | null;
    now: number;
    /** False when the indexer is off or any indexer query failed. */
    hasIndexerData: boolean;
    /** True when an indexer is configured (chooses the missing-data sentence). */
    indexerConfigured?: boolean;
    /** Agent version; a 4.x agent sends no inventory to a 5.x manager. */
    version?: string;
    criticalFindings: number;
    highFindings: number;
    criticalVulnerabilities: number;
    highVulnerabilities: number;
}

/**
 * red: a critical finding in the last 7 days or a critical vulnerability.
 * yellow: a high finding/vulnerability, or the agent is not active.
 * green: active, connected and nothing above.
 * grey: never connected, or no indexer data at all. Missing data is never green.
 */
export function wazuhLight(input: WazuhLightInput): WazuhLight {
    if (input.status === 'never_connected' || input.status === 'pending') return 'grey';

    // Known evidence wins over missing other data: a critical finding is never
    // hidden just because the vulnerability query failed.
    if (input.criticalFindings > 0 || input.criticalVulnerabilities > 0) return 'red';
    if (input.highFindings > 0 || input.highVulnerabilities > 0) return 'yellow';

    const offlineLong =
        input.status === 'disconnected' &&
        input.lastSeen !== null &&
        input.now - input.lastSeen > DAY;
    if (offlineLong) return 'yellow';

    // Missing data is never green.
    if (!input.hasIndexerData) return 'grey';
    if (input.status !== 'active') return 'yellow';
    return 'green';
}

/** Chooses the singular translation for a count of exactly one. */
function sentenceKey(base: string, count: number): string {
    return count === 1 ? `${base}_one` : base;
}

/** The translation key of the sentence shown next to a device. */
export function wazuhAgentSentence(input: WazuhLightInput): {
    key: string;
    count: number;
} {
    if (input.status === 'never_connected' || input.status === 'pending') {
        return { key: 'wazuh.sentence.never_connected', count: 0 };
    }
    if (input.criticalFindings > 0) {
        return {
            key: sentenceKey('wazuh.sentence.critical_findings', input.criticalFindings),
            count: input.criticalFindings,
        };
    }
    if (input.criticalVulnerabilities > 0) {
        return {
            key: sentenceKey(
                'wazuh.sentence.critical_vulnerabilities',
                input.criticalVulnerabilities
            ),
            count: input.criticalVulnerabilities,
        };
    }
    if (input.highFindings > 0) {
        return {
            key: sentenceKey('wazuh.sentence.high_findings', input.highFindings),
            count: input.highFindings,
        };
    }
    if (input.highVulnerabilities > 0) {
        return {
            key: sentenceKey(
                'wazuh.sentence.high_vulnerabilities',
                input.highVulnerabilities
            ),
            count: input.highVulnerabilities,
        };
    }

    const offline =
        input.status === 'disconnected' && input.lastSeen !== null
            ? Math.floor((input.now - input.lastSeen) / DAY)
            : 0;
    if (offline > 1) {
        return {
            key: sentenceKey('wazuh.sentence.disconnected', offline),
            count: offline,
        };
    }
    if (!input.hasIndexerData) {
        // A 4.x agent reports fine but its inventory never reaches a 5.x manager.
        if (input.indexerConfigured === true && isOldAgentVersion(input.version)) {
            return { key: 'wazuh.sentence.old_agent', count: 0 };
        }
        return {
            key:
                input.indexerConfigured === true
                    ? 'wazuh.sentence.no_data'
                    : 'wazuh.sentence.no_indexer_data',
            count: 0,
        };
    }
    if (input.status !== 'active') {
        return { key: 'wazuh.sentence.not_active', count: 0 };
    }
    return { key: 'wazuh.sentence.green', count: 0 };
}
