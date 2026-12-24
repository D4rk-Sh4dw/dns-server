// Top folders with the most file findings in the last 24 hours.
//
// Runtime-free: no OpenSearch aggregation. A bounded sample (max 5,000 file
// findings) is grouped in plain code by the first four path parts, except
// Docker volume paths, which go down to the `_data` directory (five parts
// in the usual `/var/lib/docker/volumes/<name>/_data` shape).

import { asRecord, cleanText, readPath } from './wazuh-shared.ts';

export const TOP_FOLDERS_SAMPLE_SIZE = 5000;
export const TOP_FOLDERS_LIMIT = 10;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_FOLDER_SEGMENTS = 4;

export interface TopFolder {
    folder: string;
    count: number;
    /** Share of the sampled file findings, in percent (rounded). */
    share: number;
}

export interface TopFoldersResult {
    folders: TopFolder[];
    /** Number of file findings the sample was taken from. */
    sampled: number;
    /** True when more findings existed than the sample holds. */
    truncated: boolean;
}

/** Grouping key of one file path: first four parts of its directory, or down to a volume's `_data`. */
export function topFolderKey(filePath: string): string | null {
    const cleaned = typeof filePath === 'string' ? filePath.trim() : '';
    if (!cleaned.startsWith('/')) return null;
    // Group by the directory, not the file itself.
    const segments = cleaned.split('/').filter(Boolean).slice(0, -1);
    if (segments.length === 0) return '/';
    for (let index = segments.length - 1; index >= 1; index--) {
        if (segments[index] !== '_data') continue;
        if (index - 2 >= 0 && segments[index - 2] === 'volumes') {
            return `/${segments.slice(0, index + 1).join('/')}`;
        }
    }
    return `/${segments.slice(0, MAX_FOLDER_SEGMENTS).join('/')}`;
}

/** Sample query: file findings of the last 24 hours, path only. */
export function buildTopFoldersQuery(nowMs: number): Record<string, unknown> {
    return {
        size: TOP_FOLDERS_SAMPLE_SIZE,
        track_total_hits: true,
        _source: ['file.path'],
        // Random sample: the newest findings alone often come from one busy folder.
        query: {
            function_score: {
                query: {
                    bool: {
                        filter: [
                            { range: { '@timestamp': { gte: nowMs - DAY_MS, lte: nowMs } } },
                            { term: { 'wazuh.integration.name': 'wazuh-fim' } },
                            { exists: { field: 'file.path' } },
                        ],
                    },
                },
                random_score: {},
                boost_mode: 'replace',
            },
        },
    };
}

function hitTotal(raw: unknown): number {
    const hits = asRecord(asRecord(raw)?.hits);
    if (typeof hits?.total === 'number') return hits.total;
    const total = asRecord(hits?.total);
    return typeof total?.value === 'number' ? total.value : 0;
}

/** Groups the sampled hits by folder, most findings first, top ten. */
export function parseTopFolders(raw: unknown): TopFoldersResult {
    const documents = Array.isArray(asRecord(asRecord(raw)?.hits)?.hits)
        ? (asRecord(asRecord(raw)?.hits)?.hits as unknown[])
        : [];
    const counts = new Map<string, number>();
    let sampled = 0;
    for (const document of documents) {
        const source = asRecord(asRecord(document)?._source);
        const folder = topFolderKey(cleanText(readPath(source, 'file.path'), 1000));
        if (!folder) continue;
        sampled += 1;
        counts.set(folder, (counts.get(folder) ?? 0) + 1);
    }
    const folders = [...counts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, TOP_FOLDERS_LIMIT)
        .map(([folder, count]) => ({
            folder,
            count,
            share: sampled > 0 ? Math.round((count / sampled) * 100) : 0,
        }));
    return { folders, sampled, truncated: hitTotal(raw) > sampled };
}
