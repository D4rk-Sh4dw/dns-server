// Safe write of the generated agent.conf.
//
// Pure orchestration with injected I/O so the "foreign config is never
// overwritten" rule is testable, including a file that changes between the
// first read and the write. The route re-reads the remote file right before
// writing and refuses on any difference.

import {
    buildAgentConf,
    detectOwner,
    hashAgentConf,
    normalizeAgentConf,
} from './wazuh-features.ts';
import type { WazuhFeatureSettings } from './wazuh-types';

export interface WazuhFeatureWriteDeps {
    /** Current agent.conf from Wazuh. */
    read: () => Promise<string>;
    /** Replaces agent.conf on Wazuh. */
    write: (xml: string) => Promise<void>;
    /** Last hash the dashboard stored. */
    loadHash: () => Promise<string | null>;
    /** Persists the new hash. */
    saveHash: (hash: string) => Promise<void>;
}

export type WazuhFeatureWriteResult =
    | { ok: true; hash: string; xml: string }
    | { ok: false; error: 'foreign_config' };

/**
 * Writes the switches as one fixed document, but only when the remote file is
 * empty or still exactly what the dashboard wrote last. Anything else -
 * including a change that happens between the first read and the write - is
 * refused with `foreign_config` and left untouched.
 */
export async function writeWazuhFeatures(
    settings: WazuhFeatureSettings,
    deps: WazuhFeatureWriteDeps
): Promise<WazuhFeatureWriteResult> {
    const hashBefore = await deps.loadHash();
    const first = await deps.read();

    if (detectOwner(first, hashBefore) === 'foreign') {
        return { ok: false, error: 'foreign_config' };
    }

    // Re-read immediately before writing: someone may have edited the file in
    // the meantime, and there is no conditional PUT in the Wazuh API.
    const second = await deps.read();
    if (normalizeAgentConf(second) !== normalizeAgentConf(first)) {
        return { ok: false, error: 'foreign_config' };
    }
    if (detectOwner(second, hashBefore) === 'foreign') {
        return { ok: false, error: 'foreign_config' };
    }

    const xml = buildAgentConf(settings);
    const hash = hashAgentConf(xml);

    await deps.write(xml);
    await deps.saveHash(hash);

    return { ok: true, hash, xml };
}
