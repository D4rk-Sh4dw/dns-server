// Folder scope of one finding group.
//
// A group folder contains only direct children, unless the folder was cut to
// four segments or ends at a Docker volume's `_data` directory: those groups
// stand for everything below. The same rule decides the mute filter, so the
// confirmation text and the stored mute never disagree.

const LUCENE_SPECIAL = new Set('.?+*|{}[]()"\\#@&<>~'.split(''));

const MAX_FOLDER_SEGMENTS = 4;

/** Escapes every Lucene regexp metacharacter, folder "/" stays "/". */
export function escapeLuceneRegexp(value: string): string {
    let result = '';
    for (const char of value) result += LUCENE_SPECIAL.has(char) ? `\\${char}` : char;
    return result;
}

/** True when the folder was cut (four segments) or is a volume data root. */
export function folderCoversSubfolders(folder: string): boolean {
    if (typeof folder !== 'string' || !folder.startsWith('/')) return false;
    if (folder === '/_data' || folder.endsWith('/_data')) return true;
    const segments = folder.split('/').filter(Boolean);
    return segments.length === MAX_FOLDER_SEGMENTS;
}

/**
 * The path clause of one mute. Direct children are matched with a regexp
 * (`/etc/<one segment>`), a cut folder or a data root with a prefix.
 */
export function mutePathClause(folder: string): Record<string, unknown> {
    if (folderCoversSubfolders(folder)) {
        return { prefix: { 'file.path': `${folder}/` } };
    }
    const base = folder === '/' ? '' : escapeLuceneRegexp(folder);
    return { regexp: { 'file.path': `${base}/[^/]+` } };
}
