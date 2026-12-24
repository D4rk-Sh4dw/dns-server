// Read-only count of active manual blocks for the weekly report.
//
// This module deliberately does NOT import response-actions: the report may
// never be able to create, change or remove a block. It only reads the block
// file and counts entries it can recognize, and never writes anything.

import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';

const DOCKER_DATA_FILE = '/app/data_mount/device-blocks.json';
const BLOCK_KINDS = ['domain', 'deviceDns', 'deviceInternet', 'remoteIp'];

export function getBlockCountPath(): string {
    if (typeof window !== 'undefined') {
        throw new Error('The block file can only be read server-side');
    }
    if (existsSync('/app/data_mount')) return DOCKER_DATA_FILE;
    return path.resolve(process.cwd(), '..', 'data', 'device-blocks.json');
}

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

/** Validates the loose shape only; an unknown version is an error, not 0. */
export function countActiveBlocks(raw: unknown): number {
    const data = asRecord(raw);
    if (!data || data.version !== 1 || !Array.isArray(data.blocks)) {
        throw new Error('block_file_invalid');
    }
    let count = 0;
    for (const item of data.blocks) {
        const block = asRecord(item);
        if (!block) continue;
        if (typeof block.id !== 'string' || !block.id) continue;
        if (typeof block.kind !== 'string' || !BLOCK_KINDS.includes(block.kind)) continue;
        if (typeof block.target !== 'string' || !block.target) continue;
        count += 1;
    }
    return count;
}

export async function readActiveBlockCount(filePath: string = getBlockCountPath()): Promise<number> {
    let raw: string;
    try {
        raw = await fs.readFile(filePath, 'utf-8');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return 0;
        throw error;
    }
    return countActiveBlocks(JSON.parse(raw));
}
