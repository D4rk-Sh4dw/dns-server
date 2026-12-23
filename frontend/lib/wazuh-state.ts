// Small state file of the Wazuh connector: the hash of the agent.conf the
// dashboard wrote last. Kept on the data volume, 0600, temp file + rename.

import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';

export interface WazuhState {
    version: 1;
    lastWrittenHash: string | null;
}

const DOCKER_STATE_PATH = '/app/data_mount/wazuh-state.json';

export function getWazuhStatePath(): string {
    if (typeof window !== 'undefined') {
        throw new Error('Wazuh state can only be accessed server-side');
    }
    if (existsSync('/app/data_mount')) return DOCKER_STATE_PATH;
    return path.resolve(process.cwd(), '..', 'data', 'wazuh-state.json');
}

export function emptyWazuhState(): WazuhState {
    return { version: 1, lastWrittenHash: null };
}

export function restoreWazuhState(raw: unknown): WazuhState {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
        return emptyWazuhState();
    }
    const data = raw as Record<string, unknown>;
    if (data.version !== 1) return emptyWazuhState();

    const hash = data.lastWrittenHash;
    if (typeof hash !== 'string' || !/^[0-9a-f]{64}$/.test(hash)) {
        return emptyWazuhState();
    }
    return { version: 1, lastWrittenHash: hash };
}

export async function loadWazuhState(
    filePath: string = getWazuhStatePath()
): Promise<WazuhState> {
    let raw: string;
    try {
        raw = await fs.readFile(filePath, 'utf-8');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return emptyWazuhState();
        throw error;
    }

    try {
        return restoreWazuhState(JSON.parse(raw));
    } catch {
        return emptyWazuhState();
    }
}

export async function saveWazuhState(
    state: WazuhState,
    filePath: string = getWazuhStatePath()
): Promise<void> {
    await fs.mkdir(path.dirname(filePath), { recursive: true });

    const tempPath = `${filePath}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
    await fs.writeFile(tempPath, JSON.stringify(state, null, 2), {
        encoding: 'utf-8',
        mode: 0o600,
    });
    await fs.chmod(tempPath, 0o600).catch(() => undefined);
    await fs.rename(tempPath, filePath);
    await fs.chmod(filePath, 0o600).catch(() => undefined);
}
