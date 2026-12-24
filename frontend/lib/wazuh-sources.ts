// Pure parsing and validation for log sources (integrations).
//
// The identity of an integration is its title (`document.metadata.title`);
// `document.id` is always a uuid and is only used for the content-manager
// URL. The stored document is the only source of truth for a toggle: the PUT
// body is `_source.document` unchanged except for `enabled`, and
// `metadata.date` is dropped because the content manager rejects it.
// Every read filters `space.name = standard`. No I/O here.

import { asRecord, cleanText } from './wazuh-shared.ts';

export interface WazuhIntegration {
    /** The uuid (`document.id`) for the content-manager URL. */
    id: string;
    /** The human name (`document.metadata.title`). */
    title: string;
    category: string;
    enabled: boolean;
}

/** Suggested first, in this order; everything else sits behind the search. */
export const WAZUH_SUGGESTED_SOURCES: readonly string[] = [
    'docker',
    'nginx',
    'apache-http',
    'postgresql',
    'mysql',
    'redis',
    'suricata',
    'pfsense',
    'keycloak',
    'clamav',
];

const INTEGRATION_ID = /^[A-Za-z0-9._-]{1,128}$/;

export function isValidIntegrationId(value: unknown): value is string {
    return typeof value === 'string' && INTEGRATION_ID.test(value);
}

/** Built-in integrations are locked: they belong to Wazuh itself. */
export function isLockedIntegrationTitle(title: string): boolean {
    return title.startsWith('wazuh-') || title.startsWith('normalized-');
}

/** Backwards-compatible name; the check is on the title, never the uuid. */
export const isLockedIntegration = isLockedIntegrationTitle;

/** Titles that protect the basics: switching them off needs an explicit warning. */
export function isProtectedIntegrationTitle(title: string): boolean {
    const lower = title.trim().toLowerCase();
    return (
        lower === 'linux' ||
        lower === 'system-auth' ||
        lower === 'macos' ||
        lower === 'auditd' ||
        lower === 'cloud-detection' ||
        lower.startsWith('windows')
    );
}

/**
 * Parses a wazuh-threatintel-integrations search answer. Only documents
 * from `space.name = standard` are shown; the same uuid in another space is
 * ignored. Missing fields are dropped, never invented.
 */
export function parseIntegrations(raw: unknown): WazuhIntegration[] {
    const hits = asRecord(asRecord(raw)?.hits);
    const documents = Array.isArray(hits?.hits) ? hits.hits : [];
    const result: WazuhIntegration[] = [];
    const seen = new Set<string>();
    for (const document of documents) {
        const source = asRecord(asRecord(document)?._source);
        if (!source) continue;
        if (asRecord(source.space)?.name !== 'standard') continue;
        const doc = asRecord(source.document);
        if (!doc) continue;
        const id = cleanText(doc.id, 128);
        if (!isValidIntegrationId(id) || seen.has(id)) continue;
        const title = cleanText(asRecord(doc.metadata)?.title, 200);
        if (!title) continue;
        seen.add(id);
        result.push({
            id,
            title,
            category: cleanText(doc.category, 120),
            enabled: doc.enabled === true,
        });
    }
    return result;
}

export function sortIntegrations(integrations: readonly WazuhIntegration[]): WazuhIntegration[] {
    const suggested = new Map(WAZUH_SUGGESTED_SOURCES.map((title, index) => [title, index]));
    return integrations.slice().sort((a, b) => {
        const aRank = suggested.get(a.title);
        const bRank = suggested.get(b.title);
        if (aRank !== undefined && bRank !== undefined) return aRank - bRank;
        if (aRank !== undefined) return -1;
        if (bRank !== undefined) return 1;
        return a.title.localeCompare(b.title);
    });
}

/** In-memory search over all documents (title, uuid, category). */
export function filterIntegrations(integrations: readonly WazuhIntegration[], query: string): WazuhIntegration[] {
    const needle = query.trim().toLowerCase();
    if (!needle) return sortIntegrations(integrations);
    return sortIntegrations(
        integrations.filter(item =>
            [item.id, item.title, item.category].some(value =>
                value.toLowerCase().includes(needle)
            )
        )
    );
}

/**
 * The PUT body for an integration toggle. The content manager only accepts
 * metadata (without `date`), category, enabled, rules, decoders and kvdbs:
 * exactly those keys, taken from `_source.document`. `id`, `mode` and every
 * unknown field are never sent. Returns null when unusable.
 */
export function buildIntegrationUpdate(
    stored: unknown,
    enabled: boolean
): { resource: Record<string, unknown> } | null {
    const source = asRecord(stored);
    const doc = asRecord(source?.document);
    if (!doc || !asRecord(doc.metadata)) return null;
    const metadata: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(asRecord(doc.metadata) as Record<string, unknown>)) {
        if (key === 'date') continue;
        metadata[key] = value;
    }
    const resource: Record<string, unknown> = { metadata, enabled };
    for (const key of ['category', 'rules', 'decoders', 'kvdbs'] as const) {
        if (key in doc && doc[key] !== undefined) resource[key] = doc[key];
    }
    return { resource };
}

export type SourceToggleInput = { id: string; enabled: boolean; confirmProtected: boolean };

/**
 * Validates a POST /api/wazuh/sources body. The lock and the protected
 * warning are decided server-side against the re-read title, not here.
 */
export function parseSourceToggleInput(value: unknown): SourceToggleInput | null {
    const data = asRecord(value);
    if (!data || !isValidIntegrationId(data.id) || typeof data.enabled !== 'boolean') {
        return null;
    }
    return {
        id: data.id,
        enabled: data.enabled,
        confirmProtected: data.confirmProtected === true,
    };
}
