// Manual, reversible response actions: domain rules, per-device DNS blocks and
// per-device internet blocks.
//
// The core is dependency-injected: every backend call and every device or
// config lookup is passed in, so `node --test` can load this module through
// type stripping (only `import type` of local modules). The store file lives on
// the data volume, is written 0600 through a temp file and every operation runs
// under one global promise lock.
//
// Safety rules of this module:
//  - nothing is ever blocked automatically; only create() writes a block;
//  - a block is persisted BEFORE the backend is touched, so a crash can never
//    leave an untracked block behind;
//  - only entries listed in `applied` may ever be removed again, so the user's
//    own rules and access-list entries survive;
//  - an internet block always uses the alias it was created with, even after
//    the configured alias changed;
//  - an entry that the user removed externally is treated as removed and is
//    never added again.

import fs from 'fs/promises';
import { existsSync } from 'fs';
import { randomUUID } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import path from 'path';

import type { ActiveBlock, BlockFile, BlockKind } from './device-types';

const BLOCK_KINDS: readonly BlockKind[] = ['domain', 'deviceDns', 'deviceInternet'];
const DURATIONS: readonly number[] = [60, 480, 1440];

const MAX_ADDRESSES = 5;
const MAX_TARGET_LENGTH = 253;

const DOCKER_DATA_FILE = '/app/data_mount/device-blocks.json';

// ==================== types ====================

/**
 * AdGuard's access lists. The third list is `blocked_hosts` (NOT
 * `disallowed_services`); writing a wrong shape deletes the user's hosts.
 */
export interface AccessList {
    allowed_clients: string[];
    disallowed_clients: string[];
    blocked_hosts: string[];
}

/** Everything the core may do on a backend. All functions may throw. */
export interface BlockBackend {
    getCustomRules(): Promise<string[]>;
    addCustomRule(rule: string): Promise<void>;
    removeCustomRule(rule: string): Promise<void>;
    getAccessList(): Promise<AccessList>;
    setAccessList(list: AccessList): Promise<void>;
    listAliasAddresses(alias: string): Promise<string[]>;
    addAliasAddress(alias: string, address: string): Promise<void>;
    removeAliasAddress(alias: string, address: string): Promise<void>;
}

export interface BlockDevice {
    /** Canonical inventory key; a merged IP-only block follows it. */
    key?: string;
    label: string;
    /** Every address seen within 24 h, even one claimed by another record. */
    seen: string[];
    /** Addresses that may be blocked now (recent and owned). */
    blockable: string[];
    /** Addresses another inventory record claims now. */
    taken: string[];
}

export interface ProtectionInputs {
    ignoredIps: string[];
    /** Addresses of the OPNsense host itself. */
    opnsenseHostIps: string[];
    /** Addresses of all devices of type 'network'. */
    networkIps: string[];
}

export interface ResponseActionsDeps {
    filePath: string | (() => string);
    backend: BlockBackend;
    now?: () => number;
    createId?: () => string;
    normalizeDomain: (input: string) => string | null;
    registrableDomain: (input: string) => string | null;
    lookupDevice: (key: string, now: number) => BlockDevice | null | Promise<BlockDevice | null>;
    getProtection: () => Promise<ProtectionInputs> | ProtectionInputs;
    /** Configured block alias for NEW internet blocks; null when off. */
    getAlias: () => Promise<string | null> | string | null;
    log?: (message: string) => void;
}

export interface CreateBlockInput {
    kind: unknown;
    target: unknown;
    durationMinutes: unknown;
    createdBy: string;
    requesterIp: string;
}

export type BlockErrorCode =
    | 'invalid_kind'
    | 'invalid_target'
    | 'invalid_duration'
    | 'unknown_device'
    | 'no_addresses'
    | 'not_configured'
    | 'allowlist_mode'
    | 'already_blocked'
    | 'already_blocked_elsewhere'
    | 'protected_device'
    | 'requester_unknown'
    | 'backend_failed';

export type CreateBlockResult = { block: ActiveBlock } | { error: BlockErrorCode };

export type RemoveBlockResult =
    | { removed: true }
    | { error: 'unknown_block' | 'backend_failed' };

export interface BlockStore {
    list(): Promise<ActiveBlock[]>;
    create(input: CreateBlockInput): Promise<CreateBlockResult>;
    remove(id: string): Promise<RemoveBlockResult>;
    /** Expiry, retries and DHCP changes; runs every minute. */
    reconcile(now?: number): Promise<void>;
    isInternetEnabled(): Promise<boolean>;
}

type ReconcileOutcome = 'unchanged' | 'changed' | 'drop';
type Persist = () => Promise<void>;

// ==================== address helpers ====================

/** Validates and normalizes an address (brackets and zone ids removed). */
export function normalizeAddress(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    let text = value.trim();
    if (text.startsWith('[') && text.endsWith(']')) text = text.slice(1, -1);
    const zone = text.indexOf('%');
    if (zone !== -1) text = text.slice(0, zone);
    if (!text) return null;
    const family = isIP(text);
    if (family === 0) return null;
    return family === 6 ? text.toLowerCase() : text;
}

function ipv4ToNumber(address: string): number | null {
    const parts = address.split('.');
    if (parts.length !== 4) return null;
    let result = 0;
    for (const part of parts) {
        if (!/^\d{1,3}$/.test(part)) return null;
        const octet = Number(part);
        if (octet > 255) return null;
        result = result * 256 + octet;
    }
    return result >>> 0;
}

function ipv4InNetwork(address: string, base: string, bits: number): boolean {
    const value = ipv4ToNumber(address);
    const baseValue = ipv4ToNumber(base);
    if (value === null || baseValue === null) return false;
    if (bits <= 0) return true;
    const mask = bits >= 32 ? 0xffffffff : (0xffffffff << (32 - bits)) >>> 0;
    return (value & mask) === (baseValue & mask);
}

const PRIVATE_IPV4: ReadonlyArray<readonly [string, number]> = [
    ['10.0.0.0', 8],
    ['172.16.0.0', 12],
    ['192.168.0.0', 16],
    ['100.64.0.0', 10],
    ['169.254.0.0', 16],
    ['127.0.0.0', 8],
];

function isPrivateIpv4(address: string): boolean {
    return PRIVATE_IPV4.some(([base, bits]) => ipv4InNetwork(address, base, bits));
}

function isPrivateIpv6(address: string): boolean {
    const text = address.toLowerCase();
    if (text === '::' || text === '::1') return true;

    const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(text);
    if (mapped) return isPrivateIpv4(mapped[1]);

    const first = text.split(':')[0];
    if (!first) return false;
    if (/^f[cd][0-9a-f]{0,2}$/.test(first)) return true; // fc00::/7 (ULA)
    if (/^fe[89ab][0-9a-f]{0,2}$/.test(first)) return true; // fe80::/10 (link local)
    return false;
}

/** RFC1918, CGNAT, link local, loopback and ULA. */
export function isPrivateAddress(value: unknown): boolean {
    const address = normalizeAddress(value);
    if (!address) return false;
    return isIP(address) === 4 ? isPrivateIpv4(address) : isPrivateIpv6(address);
}

function isLoopbackAddress(address: string): boolean {
    if (isIP(address) === 6) return address === '::1' || address === '::';
    return ipv4InNetwork(address, '127.0.0.0', 8);
}

export interface ProtectionInput {
    address: string;
    ignoredIps: readonly string[];
    /** Client address of the request; 'unknown' is handled by the caller. */
    requesterIp: string;
    opnsenseHostIps: readonly string[];
    networkIps: readonly string[];
}

/**
 * True when blocking this address could cut the dashboard, the DNS servers or
 * the firewall itself off. Fails closed for unparsable input.
 */
export function isProtectedAddress(input: ProtectionInput): boolean {
    const address = normalizeAddress(input.address);
    if (!address) return true;

    if (isLoopbackAddress(address)) return true;
    if (isIP(address) === 4 && ipv4InNetwork(address, '172.25.0.0', 24)) return true;

    const requester = normalizeAddress(input.requesterIp);
    if (requester && requester === address) return true;

    const guarded = [...input.ignoredIps, ...input.opnsenseHostIps, ...input.networkIps];
    return guarded.some(candidate => normalizeAddress(candidate) === address);
}

/**
 * Resolves the OPNsense host to addresses. A failed lookup or an unreadable
 * config THROWS: protection must fail closed, never open.
 */
export async function opnsenseHostIps(
    config: { url: string } | null,
    resolve: (host: string) => Promise<string[]> = async host => {
        const resolved = await lookup(host, { all: true });
        return resolved.map(entry => entry.address);
    }
): Promise<string[]> {
    if (!config) return [];

    let hostname: string;
    try {
        hostname = new URL(config.url).hostname.replace(/^\[|\]$/g, '');
    } catch {
        throw new Error('invalid opnsense url');
    }
    if (!hostname) throw new Error('invalid opnsense url');
    if (isIP(hostname) !== 0) return [hostname];

    return resolve(hostname);
}

// ==================== block file ====================

export function getBlockFilePath(): string {
    if (typeof window !== 'undefined') {
        throw new Error('Blocks can only be accessed server-side');
    }
    if (existsSync('/app/data_mount')) {
        return DOCKER_DATA_FILE;
    }
    return path.resolve(process.cwd(), '..', 'data', 'device-blocks.json');
}

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

function isBlockKind(value: unknown): value is BlockKind {
    return typeof value === 'string' && (BLOCK_KINDS as readonly string[]).includes(value);
}

function parseBlock(value: unknown): ActiveBlock | null {
    const data = asRecord(value);
    if (!data) return null;

    if (typeof data.id !== 'string' || !data.id) return null;
    if (!isBlockKind(data.kind)) return null;
    if (typeof data.target !== 'string' || !data.target) return null;
    if (typeof data.label !== 'string') return null;
    if (!isFiniteNumber(data.createdAt)) return null;
    if (data.expiresAt !== null && !isFiniteNumber(data.expiresAt)) return null;
    if (typeof data.createdBy !== 'string') return null;
    if (data.lastError !== null && typeof data.lastError !== 'string') return null;

    const applied: string[] = [];
    if (Array.isArray(data.applied)) {
        for (const item of data.applied) {
            if (typeof item !== 'string' || !item) continue;
            if (applied.includes(item)) continue;
            applied.push(item);
        }
    }

    return {
        id: data.id,
        kind: data.kind,
        target: data.target,
        label: data.label,
        applied,
        alias: typeof data.alias === 'string' ? data.alias : '',
        createdAt: data.createdAt,
        expiresAt: data.expiresAt,
        createdBy: data.createdBy,
        lastError: data.lastError,
    };
}

/**
 * The block file exists but cannot be read. Treating it as empty would lose
 * the tracking of every active block, so routes must answer 500 instead.
 */
export class BlockFileError extends Error {
    constructor() {
        super('Unsupported block file');
        this.name = 'BlockFileError';
    }
}

export function isBlockFileError(error: unknown): boolean {
    return error instanceof BlockFileError || (error instanceof Error && error.name === 'BlockFileError');
}

export function createEmptyBlockFile(): BlockFile {
    return { version: 1, blocks: [] };
}

/**
 * Validates a persisted block file. A file with an unknown version is an
 * error: treating it as empty would silently lose every active block.
 */
export function restoreBlockFile(raw: unknown): BlockFile {
    const data = asRecord(raw);
    if (!data || data.version !== 1 || !Array.isArray(data.blocks)) {
        throw new BlockFileError();
    }

    const blocks: ActiveBlock[] = [];
    for (const item of data.blocks) {
        const block = parseBlock(item);
        if (block) blocks.push(block);
    }
    return { version: 1, blocks };
}

function cloneBlock(block: ActiveBlock): ActiveBlock {
    return { ...block, applied: [...block.applied] };
}

type LockMap = Map<string, Promise<void>>;

function getLocks(): LockMap {
    const scoped = globalThis as typeof globalThis & {
        __responseActionLocks?: LockMap;
    };
    if (!scoped.__responseActionLocks) {
        scoped.__responseActionLocks = new Map();
    }
    return scoped.__responseActionLocks;
}

async function withLock<T>(key: string, task: () => Promise<T>): Promise<T> {
    const locks = getLocks();
    const previous = locks.get(key) ?? Promise.resolve();

    const run = previous.then(task, task);
    const settled = run.then(
        () => undefined,
        () => undefined
    );
    locks.set(key, settled);

    try {
        return await run;
    } finally {
        if (locks.get(key) === settled) locks.delete(key);
    }
}

async function loadBlocks(filePath: string): Promise<BlockFile> {
    let raw: string;
    try {
        raw = await fs.readFile(filePath, 'utf-8');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return createEmptyBlockFile();
        throw error;
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        // Never log the parser error: it carries a snippet of the file.
        console.error('[Blocks] Block file is not valid JSON');
        throw new BlockFileError();
    }

    return restoreBlockFile(parsed);
}

async function saveBlocks(filePath: string, file: BlockFile): Promise<void> {
    await fs.mkdir(path.dirname(filePath), { recursive: true });

    const tempPath = `${filePath}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
    await fs.writeFile(tempPath, JSON.stringify(file), {
        encoding: 'utf-8',
        mode: 0o600,
    });
    await fs.chmod(tempPath, 0o600).catch(() => undefined);
    await fs.rename(tempPath, filePath);
    await fs.chmod(filePath, 0o600).catch(() => undefined);
}

// ==================== backend state ====================

/**
 * Current backend entries of one block kind. `add`/`remove` return only the
 * entries that really changed, so a partial failure is visible.
 */
interface KindState {
    present: string[];
    /** The access list only honours disallowed clients without an allowlist. */
    allowlistMode: boolean;
    add(entries: string[]): Promise<string[]>;
    remove(entries: string[]): Promise<string[]>;
}

function unique(values: string[]): string[] {
    const result: string[] = [];
    for (const value of values) {
        if (!value || result.includes(value)) continue;
        result.push(value);
    }
    return result;
}

function normalizeStrings(value: unknown): string[] {
    return Array.isArray(value)
        ? value.filter((item): item is string => typeof item === 'string' && item.length > 0)
        : [];
}

function normalizeAccessList(value: AccessList): AccessList {
    return {
        allowed_clients: normalizeStrings(value.allowed_clients),
        disallowed_clients: normalizeStrings(value.disallowed_clients),
        blocked_hosts: normalizeStrings(value.blocked_hosts),
    };
}

export function createResponseActions(deps: ResponseActionsDeps): BlockStore {
    const clock = deps.now ?? (() => Date.now());
    const createId = deps.createId ?? (() => randomUUID());
    const log = deps.log ?? ((message: string) => console.warn(message));

    const resolvePath = (): string =>
        typeof deps.filePath === 'function' ? deps.filePath() : deps.filePath;

    /**
     * null = the protection rules could not be read. Device blocks then fail
     * closed: an unverified address is never blocked.
     */
    async function safeProtection(): Promise<ProtectionInputs | null> {
        try {
            const value = await deps.getProtection();
            return {
                ignoredIps: normalizeStrings(value.ignoredIps),
                opnsenseHostIps: normalizeStrings(value.opnsenseHostIps),
                networkIps: normalizeStrings(value.networkIps),
            };
        } catch {
            log('[Blocks] Protection data unavailable');
            return null;
        }
    }

    /**
     * A failed lookup is NOT "device gone": the block must stay untouched.
     * The promise is awaited inside the try, otherwise a rejection escapes.
     */
    async function safeLookup(
        key: string,
        now: number
    ): Promise<{ ok: true; device: BlockDevice | null } | { ok: false }> {
        try {
            const device = await deps.lookupDevice(key, now);
            return { ok: true, device };
        } catch {
            log('[Blocks] Device lookup failed');
            return { ok: false };
        }
    }

    async function safeAlias(): Promise<string | null> {
        try {
            const alias = await deps.getAlias();
            return typeof alias === 'string' && alias ? alias : null;
        } catch {
            log('[Blocks] Block alias unavailable');
            return null;
        }
    }

    function protectedAddress(
        address: string,
        requesterIp: string,
        protection: ProtectionInputs
    ): boolean {
        return isProtectedAddress({
            address,
            ignoredIps: protection.ignoredIps,
            requesterIp,
            opnsenseHostIps: protection.opnsenseHostIps,
            networkIps: protection.networkIps,
        });
    }

    function domainState(rules: string[]): KindState {
        const present = unique(rules);
        return {
            present,
            allowlistMode: false,
            add: async entries => {
                const rule = entries[0];
                if (!rule) return [];
                if (present.includes(rule)) return [rule];
                try {
                    await deps.backend.addCustomRule(rule);
                } catch {
                    log('[Blocks] Adding the domain rule failed');
                    return [];
                }
                present.push(rule);
                return [rule];
            },
            remove: async entries => {
                const rule = entries[0];
                if (!rule) return [];
                try {
                    await deps.backend.removeCustomRule(rule);
                } catch {
                    log('[Blocks] Removing the domain rule failed');
                    return [];
                }
                const index = present.indexOf(rule);
                if (index !== -1) present.splice(index, 1);
                return [rule];
            },
        };
    }

    function accessListState(list: AccessList): KindState {
        const present = unique(list.disallowed_clients);

        const write = async (next: string[]): Promise<void> => {
            // All three lists go back unchanged, only our addresses differ.
            await deps.backend.setAccessList({
                allowed_clients: [...list.allowed_clients],
                disallowed_clients: next,
                blocked_hosts: [...list.blocked_hosts],
            });
            present.length = 0;
            present.push(...next);
        };

        return {
            present,
            allowlistMode: list.allowed_clients.length > 0,
            add: async entries => {
                const added = entries.filter(entry => !present.includes(entry));
                if (added.length === 0) return [];
                try {
                    await write(unique([...present, ...added]));
                } catch {
                    log('[Blocks] Updating the AdGuard access list failed');
                    return [];
                }
                return added;
            },
            remove: async entries => {
                if (!entries.some(entry => present.includes(entry))) return [...entries];
                try {
                    await write(present.filter(entry => !entries.includes(entry)));
                } catch {
                    log('[Blocks] Updating the AdGuard access list failed');
                    return [];
                }
                return [...entries];
            },
        };
    }

    function aliasState(alias: string, addresses: string[]): KindState {
        const present = unique(addresses);

        return {
            present,
            allowlistMode: false,
            add: async entries => {
                const added: string[] = [];
                for (const address of entries) {
                    if (present.includes(address)) {
                        added.push(address);
                        continue;
                    }
                    try {
                        await deps.backend.addAliasAddress(alias, address);
                    } catch {
                        log('[Blocks] Adding a firewall alias address failed');
                        continue;
                    }
                    present.push(address);
                    added.push(address);
                }
                return added;
            },
            remove: async entries => {
                const removed: string[] = [];
                for (const address of entries) {
                    if (!present.includes(address)) {
                        // Already gone: counts as removed.
                        removed.push(address);
                        continue;
                    }
                    try {
                        await deps.backend.removeAliasAddress(alias, address);
                    } catch {
                        log('[Blocks] Removing a firewall alias address failed');
                        continue;
                    }
                    const index = present.indexOf(address);
                    if (index !== -1) present.splice(index, 1);
                    removed.push(address);
                }
                return removed;
            },
        };
    }

    /** Reads the state of the backend a block writes to; null = unavailable. */
    async function readKindState(block: ActiveBlock): Promise<KindState | null> {
        try {
            if (block.kind === 'domain') {
                return domainState(normalizeStrings(await deps.backend.getCustomRules()));
            }
            if (block.kind === 'deviceDns') {
                return accessListState(normalizeAccessList(await deps.backend.getAccessList()));
            }
            // An internet block always uses the alias it was created with.
            if (!block.alias) return null;
            const addresses = await deps.backend.listAliasAddresses(block.alias);
            return aliasState(block.alias, normalizeStrings(addresses));
        } catch {
            log('[Blocks] Backend state unavailable');
            return null;
        }
    }

    async function removeEntries(block: ActiveBlock): Promise<boolean> {
        if (block.applied.length === 0) return true;

        const state = await readKindState(block);
        if (!state) return false;

        const removed = await state.remove([...block.applied]);
        return removed.length === block.applied.length;
    }

    function blockableAddresses(device: BlockDevice, kind: BlockKind): string[] {
        const addresses: string[] = [];
        for (const candidate of device.blockable) {
            const address = normalizeAddress(candidate);
            if (!address || addresses.includes(address)) continue;
            if (kind === 'deviceInternet' && !isPrivateAddress(address)) continue;
            addresses.push(address);
            if (addresses.length >= MAX_ADDRESSES) break;
        }
        return addresses;
    }

    function parseDuration(
        value: unknown
    ): { ok: true; value: number | null } | { ok: false } {
        if (value === undefined || value === null) return { ok: true, value: null };
        if (typeof value === 'number' && DURATIONS.includes(value)) {
            return { ok: true, value };
        }
        return { ok: false };
    }

    function findActive(file: BlockFile, now: number): ActiveBlock[] {
        return file.blocks.filter(
            block => block.expiresAt === null || block.expiresAt > now
        );
    }

    async function create(input: CreateBlockInput): Promise<CreateBlockResult> {
        const filePath = resolvePath();

        return withLock(filePath, async () => {
            const now = clock();
            const file = await loadBlocks(filePath);
            const active = findActive(file, now);

            const kind = isBlockKind(input.kind) ? input.kind : null;
            if (!kind) return { error: 'invalid_kind' };

            const duration = parseDuration(input.durationMinutes);
            if (!duration.ok) return { error: 'invalid_duration' };
            const expiresAt =
                duration.value === null ? null : now + duration.value * 60_000;

            const targetText = typeof input.target === 'string' ? input.target.trim() : '';
            if (!targetText || targetText.length > MAX_TARGET_LENGTH) {
                return { error: 'invalid_target' };
            }

            let target: string;
            let label: string;
            let desired: string[];
            let alias = '';

            if (kind === 'domain') {
                const domain = deps.normalizeDomain(targetText);
                // A single label or a public suffix can never be a filter rule.
                if (!domain || !domain.includes('.') || deps.registrableDomain(domain) === null) {
                    return { error: 'invalid_target' };
                }
                if (active.some(block => block.kind === 'domain' && block.target === domain)) {
                    return { error: 'already_blocked' };
                }
                target = domain;
                label = domain;
                desired = [`||${domain}^$important`];
            } else {
                const key = targetText;
                const requester = normalizeAddress(input.requesterIp);
                if (!requester) return { error: 'requester_unknown' };

                const lookupResult = await safeLookup(key, now);
                if (!lookupResult.ok) return { error: 'backend_failed' };
                const device = lookupResult.device;
                if (!device) return { error: 'unknown_device' };

                if (active.some(block => block.kind === kind && block.target === key)) {
                    return { error: 'already_blocked' };
                }

                // Self protection: the requester must not be this device, even
                // when the matching address is not the one that gets blocked.
                if (
                    device.seen.some(
                        candidate => normalizeAddress(candidate) === requester
                    )
                ) {
                    return { error: 'protected_device' };
                }

                desired = blockableAddresses(device, kind);
                if (desired.length === 0) return { error: 'no_addresses' };

                const protection = await safeProtection();
                if (!protection) return { error: 'backend_failed' };
                if (desired.some(address => protectedAddress(address, '', protection))) {
                    return { error: 'protected_device' };
                }

                target = key;
                label = device.label || key;

                if (kind === 'deviceInternet') {
                    const configured = await safeAlias();
                    if (!configured) return { error: 'not_configured' };
                    alias = configured;
                }
            }

            // Read the backend first: only entries that were absent before may
            // ever be removed again, and an existing entry is not our block.
            const probe: ActiveBlock = {
                id: 'probe',
                kind,
                target,
                label,
                applied: [],
                alias,
                createdAt: now,
                expiresAt,
                createdBy: input.createdBy,
                lastError: null,
            };
            const state = await readKindState(probe);
            if (!state) return { error: 'backend_failed' };
            // AdGuard ignores the denied clients while an allowlist is active.
            if (state.allowlistMode) return { error: 'allowlist_mode' };

            const present = state.present;
            const applied = desired.filter(entry => !present.includes(entry));
            if (applied.length === 0) return { error: 'already_blocked_elsewhere' };

            const block: ActiveBlock = {
                id: createId(),
                kind,
                target,
                label,
                applied,
                alias,
                createdAt: now,
                expiresAt,
                createdBy: input.createdBy,
                // Persist BEFORE touching the backend.
                lastError: 'pending',
            };

            await saveBlocks(filePath, { version: 1, blocks: [...file.blocks, block] });

            const added = await state.add([...block.applied]);
            if (added.length === block.applied.length) {
                block.lastError = null;
                await saveBlocks(filePath, { version: 1, blocks: [...file.blocks, block] });
                return { block: cloneBlock(block) };
            }

            // The request may have timed out but succeeded: only a FRESH read
            // decides whether anything has to be cleaned up.
            const fresh = await readKindState(block);
            const presentNow = fresh
                ? block.applied.filter(entry => fresh.present.includes(entry))
                : null;

            if (presentNow !== null && presentNow.length === 0) {
                // Nothing reached the backend: drop the block again.
                await saveBlocks(filePath, { version: 1, blocks: [...file.blocks] });
                return { error: 'backend_failed' };
            }

            // Part of it may be live: keep the block so that only its cleanup
            // is retried, never the apply.
            block.lastError = 'remove_failed';
            await saveBlocks(filePath, { version: 1, blocks: [...file.blocks, block] });
            return { error: 'backend_failed' };
        });
    }

    async function remove(id: string): Promise<RemoveBlockResult> {
        const filePath = resolvePath();

        return withLock(filePath, async () => {
            const file = await loadBlocks(filePath);
            const block = file.blocks.find(candidate => candidate.id === id);
            if (!block) return { error: 'unknown_block' };

            const removed = await removeEntries(block);
            if (!removed) {
                block.lastError = 'remove_failed';
                await saveBlocks(filePath, { version: 1, blocks: file.blocks });
                return { error: 'backend_failed' };
            }

            await saveBlocks(filePath, {
                version: 1,
                blocks: file.blocks.filter(candidate => candidate.id !== id),
            });
            return { removed: true };
        });
    }

    async function reconcile(at?: number): Promise<void> {
        const filePath = resolvePath();

        await withLock(filePath, async () => {
            const file = await loadBlocks(filePath);
            if (file.blocks.length === 0) return;

            const now = typeof at === 'number' && Number.isFinite(at) ? at : clock();
            const protection = await safeProtection();
            const blocks = file.blocks;
            // Progress is saved per block: one broken block must not roll back
            // the work already done for the others.
            const persist: Persist = () => saveBlocks(filePath, { version: 1, blocks });

            for (let index = 0; index < blocks.length; ) {
                const block = blocks[index];
                let outcome: ReconcileOutcome;
                try {
                    outcome = await reconcileOne(block, now, protection, persist);
                } catch {
                    log('[Blocks] Reconciling a block failed');
                    outcome = 'unchanged';
                }

                if (outcome === 'drop') {
                    blocks.splice(index, 1);
                    await persist();
                    continue;
                }
                if (outcome === 'changed') await persist();
                index++;
            }
        });
    }

    async function reconcileOne(
        block: ActiveBlock,
        now: number,
        protection: ProtectionInputs | null,
        persist: Persist
    ): Promise<ReconcileOutcome> {
        // Expiry first: a block past its deadline is removed, never extended.
        if (block.expiresAt !== null && block.expiresAt <= now) {
            if (await removeEntries(block)) return 'drop';
            block.lastError = 'remove_failed';
            return 'changed';
        }

        // A removal the user asked for keeps failing: retry it, never re-add.
        if (block.lastError === 'remove_failed') {
            return (await removeEntries(block)) ? 'drop' : 'unchanged';
        }

        const state = await readKindState(block);
        if (!state) return 'unchanged';

        if (block.kind === 'domain') {
            const rule = block.applied[0];
            if (!rule) return 'unchanged';
            const present = state.present.includes(rule);

            if (block.lastError !== null) {
                if (present) {
                    block.lastError = null;
                    return 'changed';
                }
                const added = await state.add([rule]);
                if (added.length === 0) return 'unchanged';
                block.lastError = null;
                return 'changed';
            }

            // Removed by hand: counts as removed and is not re-added.
            if (!present) return 'drop';
            return 'unchanged';
        }

        // ---- device blocks ----
        const lookupResult = await safeLookup(block.target, now);
        // A failed lookup says nothing about the device: keep the block as is.
        if (!lookupResult.ok) return 'unchanged';
        const device = lookupResult.device;
        if (!device) {
            // The device really is gone: remove our entries and drop the block.
            if (await removeEntries(block)) return 'drop';
            block.lastError = 'remove_failed';
            return 'changed';
        }

        let changed = false;

        // An IP-only record merged into its MAC record: the block follows the
        // device instead of being lost.
        if (device.key && device.key !== block.target) {
            block.target = device.key;
            changed = true;
        }

        // An applied address that another record claims now would hit the wrong
        // device: remove it immediately, even if nothing usable is left.
        const taken = block.applied.filter(entry =>
            device.taken.some(candidate => normalizeAddress(candidate) === normalizeAddress(entry))
        );
        if (taken.length > 0) {
            const removed = await state.remove(taken);
            if (removed.length > 0) {
                block.applied = block.applied.filter(entry => !removed.includes(entry));
                changed = true;
            }
        }

        // An entry that disappeared from the backend was removed by the user:
        // the block counts as lifted (and is cleaned up) instead of being
        // re-added on the next pass. An empty `applied` is a valid state.
        if (block.lastError === null) {
            const missing = block.applied.filter(entry => !state.present.includes(entry));
            if (missing.length > 0) {
                const remaining = block.applied.filter(entry => state.present.includes(entry));
                if (remaining.length > 0) {
                    const removed = await state.remove(remaining);
                    if (removed.length !== remaining.length) {
                        block.lastError = 'remove_failed';
                        return 'changed';
                    }
                }
                return 'drop';
            }
        }

        const desired = blockableAddresses(device, block.kind);
        const candidates =
            block.lastError === null
                ? desired.filter(
                      entry =>
                          !block.applied.includes(entry) && !state.present.includes(entry)
                  )
                : unique([
                      ...block.applied.filter(entry => !state.present.includes(entry)),
                      ...desired.filter(
                          entry =>
                              !block.applied.includes(entry) && !state.present.includes(entry)
                      ),
                  ]);

        // Without protection data nothing new is blocked; expiry, removal and
        // the stale handling above still run.
        const allowed = protection
            ? candidates.filter(entry => !protectedAddress(entry, '', protection))
            : [];
        const refused = protection
            ? candidates.filter(entry => protectedAddress(entry, '', protection))
            : [];

        if (refused.length > 0) {
            // Never add a protected address; an entry that was never applied
            // is dropped from the block instead of retrying it forever.
            const dropped = block.applied.filter(
                entry => refused.includes(entry) && !state.present.includes(entry)
            );
            if (dropped.length > 0) {
                block.applied = block.applied.filter(entry => !dropped.includes(entry));
                changed = true;
            }
        }

        if (allowed.length > 0) {
            // Persist the new addresses BEFORE they reach the backend, so a
            // crash cannot leave an untracked entry behind.
            block.applied = unique([...block.applied, ...allowed]);
            block.lastError = 'pending';
            await persist();

            const added = await state.add(allowed);
            block.lastError = added.length === allowed.length ? null : 'apply_failed';
            changed = true;
        }

        if (block.lastError !== null) {
            const settled = block.applied.every(entry => state.present.includes(entry));
            if (settled) {
                block.lastError = null;
                changed = true;
            }
        }

        return changed ? 'changed' : 'unchanged';
    }

    return {
        list: async () => {
            const filePath = resolvePath();
            return withLock(filePath, async () => {
                const file = await loadBlocks(filePath);
                return file.blocks.map(cloneBlock);
            });
        },
        create,
        remove,
        reconcile,
        isInternetEnabled: async () => (await safeAlias()) !== null,
    };
}

// ==================== default wiring ====================

let defaultStore: Promise<BlockStore> | null = null;

async function createDefaultStore(): Promise<BlockStore> {
    const [adguard, opnsense, config, inventory, diagnosis, hosts, securityConfig] =
        await Promise.all([
            import('./adguard'),
            import('./opnsense'),
            import('./opnsense-config'),
            import('./device-inventory'),
            import('./dns-diagnosis'),
            import('./security-hosts'),
            import('./security-config'),
        ]);

    async function loadConfig() {
        return config.loadOpnsenseConfig();
    }

    async function alias(): Promise<string | null> {
        const stored = await loadConfig();
        const value = stored?.blockAlias ?? '';
        return value ? value : null;
    }

    /** The stored connection only: the alias comes from the block itself. */
    async function connection() {
        const stored = await loadConfig();
        if (!stored) throw new Error('opnsense_unconfigured');
        return stored;
    }

    async function protection(): Promise<ProtectionInputs> {
        const [security, currentInventory, stored] = await Promise.all([
            securityConfig.loadSecurityConfig(),
            inventory.loadDeviceInventory(),
            loadConfig(),
        ]);

        // A failed lookup THROWS: protection fails closed.
        const hostIps = await opnsenseHostIps(stored);

        const networkIps: string[] = [];
        for (const device of Object.values(currentInventory.devices)) {
            if (device.type !== 'network') continue;
            for (const entry of device.ips) networkIps.push(entry.address);
        }

        return {
            ignoredIps: [...security.ignoredIps],
            opnsenseHostIps: hostIps,
            networkIps,
        };
    }

    return createResponseActions({
        filePath: getBlockFilePath,
        backend: {
            getCustomRules: async () => {
                const rules: unknown = await adguard.getCustomRules();
                return normalizeStrings(rules);
            },
            addCustomRule: async rule => {
                await adguard.addCustomRule(rule);
            },
            removeCustomRule: async rule => {
                await adguard.removeCustomRule(rule);
            },
            getAccessList: () => adguard.getAccessList(),
            setAccessList: async list => {
                await adguard.setAccessList(list);
            },
            listAliasAddresses: async aliasName => {
                return opnsense.listAliasAddresses(await connection(), aliasName);
            },
            addAliasAddress: async (aliasName, address) => {
                await opnsense.addAliasAddress(await connection(), aliasName, address);
            },
            removeAliasAddress: async (aliasName, address) => {
                await opnsense.removeAliasAddress(await connection(), aliasName, address);
            },
        },
        normalizeDomain: diagnosis.normalizeDomain,
        registrableDomain: hosts.registrableDomain,
        lookupDevice: async (key, now) => {
            const currentInventory = await inventory.loadDeviceInventory();
            let record = inventory.getDeviceRecord(currentInventory, key);
            if (!record && key.startsWith('ip:')) {
                // The IP-only record may have merged into its MAC record.
                const address = key.slice(3);
                record =
                    Object.values(currentInventory.devices).find(
                        candidate =>
                            candidate.key.startsWith('mac:') &&
                            candidate.ips.some(entry => entry.address === address)
                    ) ?? null;
            }
            if (!record) return null;

            const view = inventory.deviceAddressView(currentInventory, record.key, now);
            if (!view) return null;

            return {
                key: record.key,
                label: record.customName || record.observedName || record.key,
                seen: view.seen,
                blockable: view.blockable,
                taken: view.taken,
            };
        },
        getProtection: protection,
        getAlias: alias,
    });
}

export function getBlockStore(): Promise<BlockStore> {
    if (!defaultStore) {
        defaultStore = createDefaultStore().catch(error => {
            // A failed wiring must not be cached forever.
            defaultStore = null;
            throw error;
        });
    }
    return defaultStore;
}

export async function listBlocks(): Promise<ActiveBlock[]> {
    return (await getBlockStore()).list();
}

export async function createBlock(input: CreateBlockInput): Promise<CreateBlockResult> {
    return (await getBlockStore()).create(input);
}

export async function removeBlock(id: string): Promise<RemoveBlockResult> {
    return (await getBlockStore()).remove(id);
}

export async function reconcile(now?: number): Promise<void> {
    return (await getBlockStore()).reconcile(now);
}

/** Alias used by the background job. */
export { reconcile as reconcileBlocks };

export async function isInternetBlockingAvailable(): Promise<boolean> {
    return (await getBlockStore()).isInternetEnabled();
}
