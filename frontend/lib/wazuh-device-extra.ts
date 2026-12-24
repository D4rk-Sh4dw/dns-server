// Extra device-file data: running programs, network interfaces, browser
// extensions, Windows hotfixes, FIM files and one file's change history.
//
// Same rules as wazuh-inventory.ts: parsers never throw on malformed
// answers, fetchers take an injected search function. Command lines are
// masked on the server; only masked text ever reaches the browser.

import { asRecord, cleanText, isFiniteNumber, readPath, scalarTextArray, textArray } from './wazuh-shared.ts';
import { isValidAgentId } from './wazuh-devices.ts';

export const DEVICE_EXTRA_PAGE_SIZE = 25;

export const DEVICE_PROCESSES_SIZE = 2000;
export const DEVICE_INTERFACES_SIZE = 1000;
export const DEVICE_NETWORKS_SIZE = 1000;
export const DEVICE_EXTENSIONS_SIZE = 1000;
export const DEVICE_HOTFIXES_SIZE = 1000;
export const DEVICE_FILES_SIZE = 2000;
export const DEVICE_FILE_HISTORY_SIZE = 100;

const PROCESSES_INDEX = 'wazuh-states-inventory-processes*';
const INTERFACES_INDEX = 'wazuh-states-inventory-interfaces*';
const NETWORKS_INDEX = 'wazuh-states-inventory-networks*';
const EXTENSIONS_INDEX = 'wazuh-states-inventory-browser-extensions*';
const HOTFIXES_INDEX = 'wazuh-states-inventory-hotfixes*';
const FIM_FILES_INDEX = 'wazuh-states-fim-files*';
const FINDINGS_INDEX = 'wazuh-findings-v5*';

export type DeviceSearch = (index: string, body: Record<string, unknown>) => Promise<unknown>;

export interface DeviceSectionMeta {
    present: boolean;
    incomplete: boolean;
}

export interface PagedResult<T> {
    items: T[];
    total: number;
    page: number;
    pageCount: number;
}

export interface DeviceProcess {
    name: string;
    pid: number | null;
    parentPid: number | null;
    commandLine: string;
    start: number | null;
}

export interface DeviceProcessResult extends DeviceSectionMeta {
    processes: DeviceProcess[];
}

export interface DeviceInterface {
    name: string;
    state: string;
    type: string;
    mtu: number | null;
    mac: string;
    ingressBytes: number | null;
    egressBytes: number | null;
    ingressErrors: number | null;
    egressErrors: number | null;
    ingressDrops: number | null;
    egressDrops: number | null;
    ips: string[];
    netmask: string;
    networkType: string;
}

export interface DeviceInterfacesResult extends DeviceSectionMeta {
    interfaces: DeviceInterface[];
    /** veth* / br-* collapsed into one count, never listed individually. */
    dockerCount: number;
}

export interface DeviceBrowserExtension {
    browser: string;
    name: string;
    version: string;
    enabled: boolean | null;
    fromWebstore: boolean | null;
    permissions: string[];
}

export interface DeviceExtensionsResult extends DeviceSectionMeta {
    extensions: DeviceBrowserExtension[];
}

export interface DeviceHotfixesResult extends DeviceSectionMeta {
    hotfixes: string[];
}

export interface DeviceFimFile {
    path: string;
    size: number | null;
    owner: string;
    permissions: string;
    mtime: number | null;
    hashSha256: string;
}

export interface DeviceFilesResult extends DeviceSectionMeta {
    files: DeviceFimFile[];
}

export interface DeviceFileHistoryEntry {
    time: number;
    action: string;
    reason: string;
    /** Only when the finding carries one; never invented. */
    userName: string | null;
    processName: string | null;
}

export interface DeviceFileHistoryResult extends DeviceSectionMeta {
    entries: DeviceFileHistoryEntry[];
}

// ==================== shared parsing ====================

function indexMeta(root: Record<string, unknown> | null): DeviceSectionMeta {
    const shards = asRecord(root?._shards);
    const total = typeof shards?.total === 'number' ? shards.total : null;
    const failed = typeof shards?.failed === 'number' ? shards.failed : 0;
    const timedOut = root?.timed_out === true;
    const hits = asRecord(root?.hits);
    const hitTotal = asRecord(hits?.total)?.value ?? hits?.total;
    const hitCount = Array.isArray(hits?.hits) ? hits.hits.length : 0;
    const capped = typeof hitTotal === 'number' && Number.isFinite(hitTotal) && hitTotal > hitCount;
    return { present: total === null ? true : total > 0, incomplete: timedOut || failed > 0 || capped };
}

function hitsOf(raw: unknown): Record<string, unknown>[] {
    const root = asRecord(raw);
    const hits = asRecord(root?.hits);
    const documents = Array.isArray(hits?.hits) ? hits.hits : [];
    return documents
        .map(document => asRecord(asRecord(document)?._source))
        .filter((source): source is Record<string, unknown> => !!source);
}

function parseTimeValue(value: unknown): number | null {
    if (typeof value !== 'string' || !value.trim()) return null;
    const time = Date.parse(value);
    return Number.isFinite(time) && time > 0 ? time : null;
}

function numberOrNull(value: unknown): number | null {
    return isFiniteNumber(value) ? Math.trunc(value) : null;
}

function byteOrNull(value: unknown): number | null {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.trunc(value) : null;
}

function boolOrNull(value: unknown): boolean | null {
    return typeof value === 'boolean' ? value : null;
}

function cleanOrEmpty(value: unknown, max: number): string {
    return cleanText(value, max);
}

function requireAgentId(agentId: string): void {
    if (!isValidAgentId(agentId)) throw new Error('invalid_id');
}

function agentFilter(agentId: string): Record<string, unknown>[] {
    return [{ term: { 'wazuh.agent.id': agentId } }];
}

function termInsensitive(field: string, value: string): Record<string, unknown> {
    return { term: { [field]: { value, case_insensitive: true } } };
}

export function paginate<T>(items: readonly T[], page: number): PagedResult<T> {
    const safePage = Number.isFinite(page) && page >= 1 ? Math.trunc(page) : 1;
    const pageCount = Math.max(1, Math.ceil(items.length / DEVICE_EXTRA_PAGE_SIZE));
    const current = Math.min(safePage, pageCount);
    const start = (current - 1) * DEVICE_EXTRA_PAGE_SIZE;
    return {
        items: items.slice(start, start + DEVICE_EXTRA_PAGE_SIZE),
        total: items.length,
        page: current,
        pageCount,
    };
}

function filterText(query: string): string {
    return query.slice(0, 80).trim().toLowerCase();
}

// ==================== running programs ====================

const SECRET_KEYWORDS = new Set([
    'password',
    'passwd',
    'passphrase',
    'pass',
    'pwd',
    'token',
    'secret',
    'credential',
    'credentials',
    'auth',
    'apikey',
    'accesskey',
    'privatekey',
]);

function splitKeyName(name: string): string[] {
    return name
        .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
        .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
        .split(/[\s\-_]+/)
        .filter(Boolean)
        .map(component => component.toLowerCase());
}

/**
 * A key is secret when a component split at `-`, `_` and camelCase contains
 * or ends with a secret word (`PGPASSWORD`, `--requirepass`, `--authToken`),
 * or the separator-free name is `apikey` / `accesskey` / `privatekey`.
 */
function isSecretKey(key: string): boolean {
    const name = key.replace(/^-+/, '');
    const components = splitKeyName(name);
    if (components.some(component => SECRET_KEYWORDS.has(component))) return true;
    if (
        components.some(component =>
            [...SECRET_KEYWORDS].some(keyword => component.length > keyword.length && component.endsWith(keyword))
        )
    ) {
        return true;
    }
    const normalized = components.join('');
    return normalized === 'apikey' || normalized === 'accesskey' || normalized === 'privatekey' || normalized.endsWith('apikey') || normalized.endsWith('accesskey') || normalized.endsWith('privatekey');
}

const PATH_FLAG_NAMES = new Set(['key-file', 'keyfile', 'keyring', 'pass-through', 'passthrough']);

function isPathFlagValue(key: string, value: string): boolean {
    const normalized = key.replace(/^-+/, '').toLowerCase().replace(/_/g, '-');
    return PATH_FLAG_NAMES.has(normalized) && value.startsWith('/');
}

/** Splits on whitespace, keeping quoted stretches (with spaces) as one token. */
function splitCommandTokens(text: string): string[] {
    const tokens: string[] = [];
    let current = '';
    let quote: string | null = null;
    for (const char of text) {
        if (quote) {
            current += char;
            if (char === quote) quote = null;
            continue;
        }
        if (char === '"' || char === "'") {
            quote = char;
            current += char;
            continue;
        }
        if (/\s/.test(char)) {
            if (current) tokens.push(current);
            current = '';
            continue;
        }
        current += char;
    }
    if (current) tokens.push(current);
    return tokens;
}

function programName(tokens: readonly string[]): string {
    let index = 0;
    while (tokens[index] === 'sudo') index += 1;
    const first = tokens[index] ?? '';
    return first.split('/').pop()?.toLowerCase() ?? '';
}

const MYSQL_LIKE_PROGRAMS = new Set(['mysql', 'mysqldump', 'mariadb', 'sshpass']);

/** Masks secret values in command lines. Runs on the server only. */
export function maskCommandLine(commandLine: unknown): string {
    if (typeof commandLine !== 'string') return '';
    let text = commandLine;
    // URL credentials: scheme://user:pass@host, scheme://:pass@host and
    // scheme://user:pa:ss@host (password may contain colons).
    text = text.replace(
        /([A-Za-z][A-Za-z0-9+.-]*:\/\/)([^\s/:@]*):[^\s/@]+@/g,
        '$1$2:***@'
    );
    text = text.replace(/\b(Authorization:\s*)(Bearer|Basic)\s+\S+/gi, '$1$2 ***');
    text = text.replace(/\b(Bearer|Basic)\s+\S+/gi, '$1 ***');
    const tokens = splitCommandTokens(text);
    const program = programName(tokens);
    const masked: string[] = [];
    for (let index = 0; index < tokens.length; index++) {
        const token = tokens[index];
        if (token.startsWith('--')) {
            const eq = token.indexOf('=');
            if (eq >= 0) {
                const key = token.slice(0, eq);
                const value = token.slice(eq + 1);
                masked.push(isSecretKey(key) && !isPathFlagValue(key, value) ? `${key}=***` : token);
                continue;
            }
            if (isSecretKey(token) && index + 1 < tokens.length && !isPathFlagValue(token, tokens[index + 1])) {
                masked.push(token);
                masked.push('***');
                index += 1;
                continue;
            }
            masked.push(token);
            continue;
        }
        if (token.startsWith('-') && token.length > 1) {
            if (MYSQL_LIKE_PROGRAMS.has(program) && token.startsWith('-p') && token.length > 2 && !token.startsWith('-p=')) {
                masked.push('-p***');
                continue;
            }
            if (MYSQL_LIKE_PROGRAMS.has(program) && token === '-p' && index + 1 < tokens.length) {
                masked.push(token);
                masked.push('***');
                index += 1;
                continue;
            }
            if (program === 'redis-cli' && token === '-a' && index + 1 < tokens.length) {
                masked.push(token);
                masked.push('***');
                index += 1;
                continue;
            }
            const eq = token.indexOf('=');
            if (eq >= 0) {
                const key = token.slice(0, eq);
                if (isSecretKey(key)) {
                    masked.push(`${key}=***`);
                    continue;
                }
            }
            if (/^-[A-Za-z][A-Za-z0-9_-]*$/.test(token) && isSecretKey(token) && index + 1 < tokens.length) {
                masked.push(token);
                masked.push('***');
                index += 1;
                continue;
            }
            masked.push(token);
            continue;
        }
        const eq = token.indexOf('=');
        if (eq >= 0 && isSecretKey(token.slice(0, eq))) {
            masked.push(`${token.slice(0, eq)}=***`);
            continue;
        }
        masked.push(token);
    }
    return cleanText(masked.join(' '), 1000);
}

export function parseProcessesResponse(raw: unknown): DeviceProcessResult {
    const root = asRecord(raw);
    const meta = indexMeta(root);
    const processes: DeviceProcess[] = [];
    for (const source of hitsOf(raw)) {
        const name = cleanOrEmpty(readPath(source, 'process.name'), 200);
        if (!name) continue;
        processes.push({
            name,
            pid: numberOrNull(readPath(source, 'process.pid')),
            parentPid: numberOrNull(readPath(source, 'process.parent.pid')),
            commandLine: maskCommandLine(readPath(source, 'process.command_line')),
            start:
                parseTimeValue(readPath(source, 'process.start_time')) ??
                parseTimeValue(readPath(source, 'process.start')),
        });
    }
    processes.sort(
        (a, b) => a.name.localeCompare(b.name) || (a.pid ?? Number.MAX_SAFE_INTEGER) - (b.pid ?? Number.MAX_SAFE_INTEGER)
    );
    return { ...meta, processes };
}

export function buildProcessesQuery(agentId: string): Record<string, unknown> {
    return {
        size: DEVICE_PROCESSES_SIZE,
        _source: ['process.name', 'process.pid', 'process.parent.pid', 'process.command_line', 'process.start_time', 'process.start'],
        query: { bool: { filter: agentFilter(agentId) } },
    };
}

export async function fetchDeviceProcesses(
    search: DeviceSearch,
    agentId: string
): Promise<DeviceProcessResult> {
    requireAgentId(agentId);
    return parseProcessesResponse(await search(PROCESSES_INDEX, buildProcessesQuery(agentId)));
}

export function filterDeviceProcesses(
    processes: readonly DeviceProcess[],
    query: string,
    page = 1
): PagedResult<DeviceProcess> {
    const needle = filterText(query);
    const matches = needle
        ? processes.filter(
              process =>
                  process.name.toLowerCase().includes(needle) ||
                  process.commandLine.toLowerCase().includes(needle) ||
                  (process.pid !== null && String(process.pid).includes(needle)) ||
                  (process.parentPid !== null && String(process.parentPid).includes(needle))
          )
        : [...processes];
    return paginate(matches, page);
}

// ==================== network interfaces ====================

export function isDockerInterface(name: string): boolean {
    return name.startsWith('veth') || name.startsWith('br-');
}

export function parseInterfacesResponse(raw: unknown): DeviceInterfacesResult {
    const root = asRecord(raw);
    const meta = indexMeta(root);
    const interfaces: DeviceInterface[] = [];
    let dockerCount = 0;
    for (const source of hitsOf(raw)) {
        const name = cleanOrEmpty(readPath(source, 'interface.name'), 200);
        if (!name) continue;
        if (isDockerInterface(name)) {
            dockerCount += 1;
            continue;
        }
        const macs =
            scalarTextArray(readPath(source, 'host.mac'), 40).length > 0
                ? scalarTextArray(readPath(source, 'host.mac'), 40)
                : scalarTextArray(readPath(source, 'interface.mac'), 40);
        interfaces.push({
            name,
            state: cleanOrEmpty(readPath(source, 'interface.state'), 40),
            type: cleanOrEmpty(readPath(source, 'interface.type'), 80),
            mtu: numberOrNull(readPath(source, 'interface.mtu')),
            mac: macs.join(', '),
            ingressBytes: byteOrNull(readPath(source, 'host.network.ingress.bytes')),
            egressBytes: byteOrNull(readPath(source, 'host.network.egress.bytes')),
            ingressErrors: byteOrNull(readPath(source, 'host.network.ingress.errors')),
            egressErrors: byteOrNull(readPath(source, 'host.network.egress.errors')),
            ingressDrops: byteOrNull(readPath(source, 'host.network.ingress.drops')),
            egressDrops: byteOrNull(readPath(source, 'host.network.egress.drops')),
            ips: [],
            netmask: '',
            networkType: '',
        });
    }
    interfaces.sort((a, b) => a.name.localeCompare(b.name));
    return { ...meta, interfaces, dockerCount };
}

interface NetworkRow {
    interfaceName: string;
    ip: string;
    netmask: string;
    type: string;
}

export function parseNetworksResponse(raw: unknown): NetworkRow[] {
    const rows: NetworkRow[] = [];
    for (const source of hitsOf(raw)) {
        const ips = scalarTextArray(readPath(source, 'network.ip'), 64);
        if (ips.length === 0) continue;
        const interfaceName = cleanOrEmpty(
            readPath(source, 'interface.name') ?? readPath(source, 'network.interface_name') ?? readPath(source, 'network.interface'),
            200
        );
        if (!interfaceName) continue;
        const netmasks = scalarTextArray(readPath(source, 'network.netmask'), 40);
        const rawType = cleanOrEmpty(readPath(source, 'network.type'), 80);
        const type = rawType === '0' ? '' : rawType;
        ips.forEach((ip, ipIndex) => {
            rows.push({
                interfaceName,
                ip,
                netmask: netmasks[ipIndex] ?? netmasks[0] ?? '',
                type,
            });
        });
    }
    return rows;
}

export function combineInterfaces(
    result: DeviceInterfacesResult,
    networks: readonly NetworkRow[]
): DeviceInterfacesResult {
    const byName = new Map<string, DeviceInterface>();
    for (const iface of result.interfaces) byName.set(iface.name, { ...iface, ips: [...iface.ips] });
    for (const network of networks) {
        const iface = byName.get(network.interfaceName);
        if (!iface) continue;
        if (!iface.ips.includes(network.ip)) iface.ips.push(network.ip);
        if (network.netmask && !iface.netmask.split(', ').includes(network.netmask)) {
            iface.netmask = iface.netmask ? `${iface.netmask}, ${network.netmask}` : network.netmask;
        }
        if (!iface.networkType && network.type && network.type !== '0') iface.networkType = network.type;
    }
    const interfaces = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
    return { ...result, interfaces };
}

export function buildInterfacesQuery(agentId: string): Record<string, unknown> {
    return {
        size: DEVICE_INTERFACES_SIZE,
        _source: [
            'interface.name',
            'interface.state',
            'interface.type',
            'interface.mtu',
            'host.mac',
            'interface.mac',
            'host.network.ingress.bytes',
            'host.network.egress.bytes',
            'host.network.ingress.errors',
            'host.network.egress.errors',
            'host.network.ingress.drops',
            'host.network.egress.drops',
        ],
        query: { bool: { filter: agentFilter(agentId) } },
    };
}

export function buildNetworksQuery(agentId: string): Record<string, unknown> {
    return {
        size: DEVICE_NETWORKS_SIZE,
        _source: ['interface.name', 'network.interface_name', 'network.interface', 'network.ip', 'network.netmask', 'network.type'],
        query: { bool: { filter: agentFilter(agentId) } },
    };
}

export async function fetchDeviceInterfaces(
    search: DeviceSearch,
    agentId: string
): Promise<DeviceInterfacesResult> {
    requireAgentId(agentId);
    const [interfaces, networks] = await Promise.allSettled([
        search(INTERFACES_INDEX, buildInterfacesQuery(agentId)),
        search(NETWORKS_INDEX, buildNetworksQuery(agentId)),
    ]);
    if (interfaces.status === 'rejected') throw interfaces.reason;
    const parsed = parseInterfacesResponse(interfaces.value);
    if (networks.status === 'rejected') {
        return { ...parsed, incomplete: true };
    }
    const combined = combineInterfaces(parsed, parseNetworksResponse(networks.value));
    return { ...combined, incomplete: parsed.incomplete || indexMeta(asRecord(networks.value)).incomplete };
}

export function filterDeviceInterfaces(
    result: DeviceInterfacesResult,
    query: string,
    page = 1
): PagedResult<DeviceInterface> & { dockerCount: number } {
    const needle = filterText(query);
    const matches = needle
        ? result.interfaces.filter(
              iface =>
                  iface.name.toLowerCase().includes(needle) ||
                  iface.ips.some(ip => ip.toLowerCase().includes(needle)) ||
                  iface.mac.toLowerCase().includes(needle) ||
                  iface.type.toLowerCase().includes(needle)
          )
        : [...result.interfaces];
    return { ...paginate(matches, page), dockerCount: result.dockerCount };
}

// ==================== browser extensions ====================

export function parseExtensionsResponse(raw: unknown): DeviceExtensionsResult {
    const root = asRecord(raw);
    const meta = indexMeta(root);
    const extensions: DeviceBrowserExtension[] = [];
    for (const source of hitsOf(raw)) {
        const name =
            cleanOrEmpty(readPath(source, 'package.name'), 200) ||
            cleanOrEmpty(readPath(source, 'browser.extension.name'), 200);
        if (!name) continue;
        extensions.push({
            browser: cleanOrEmpty(readPath(source, 'browser.name'), 120),
            name,
            version:
                cleanOrEmpty(readPath(source, 'package.version'), 120) ||
                cleanOrEmpty(readPath(source, 'browser.extension.version'), 120),
            enabled:
                boolOrNull(readPath(source, 'browser.extension.enabled')) ?? boolOrNull(readPath(source, 'enabled')),
            fromWebstore:
                boolOrNull(readPath(source, 'browser.extension.from_webstore')) ??
                boolOrNull(readPath(source, 'from_webstore')),
            permissions: textArray(
                readPath(source, 'browser.extension.permissions') ?? readPath(source, 'permissions'),
                120
            ),
        });
    }
    extensions.sort(
        (a, b) => a.browser.localeCompare(b.browser) || a.name.localeCompare(b.name) || a.version.localeCompare(b.version)
    );
    return { ...meta, extensions };
}

export function buildExtensionsQuery(agentId: string): Record<string, unknown> {
    return {
        size: DEVICE_EXTENSIONS_SIZE,
        _source: [
            'browser.name',
            'browser.extension.name',
            'browser.extension.version',
            'browser.extension.enabled',
            'browser.extension.from_webstore',
            'browser.extension.permissions',
            'package.name',
            'package.version',
            'enabled',
            'from_webstore',
            'permissions',
        ],
        query: { bool: { filter: agentFilter(agentId) } },
    };
}

export async function fetchDeviceExtensions(
    search: DeviceSearch,
    agentId: string
): Promise<DeviceExtensionsResult> {
    requireAgentId(agentId);
    return parseExtensionsResponse(await search(EXTENSIONS_INDEX, buildExtensionsQuery(agentId)));
}

export function filterDeviceExtensions(
    extensions: readonly DeviceBrowserExtension[],
    query: string,
    page = 1
): PagedResult<DeviceBrowserExtension> {
    const needle = filterText(query);
    const matches = needle
        ? extensions.filter(
              extension =>
                  extension.browser.toLowerCase().includes(needle) ||
                  extension.name.toLowerCase().includes(needle) ||
                  extension.version.toLowerCase().includes(needle) ||
                  extension.permissions.some(permission => permission.toLowerCase().includes(needle))
          )
        : [...extensions];
    return paginate(matches, page);
}

// ==================== Windows hotfixes ====================

export function parseHotfixesResponse(raw: unknown): DeviceHotfixesResult {
    const root = asRecord(raw);
    const meta = indexMeta(root);
    const names = new Set<string>();
    for (const source of hitsOf(raw)) {
        const name =
            cleanOrEmpty(readPath(source, 'package.hotfix.name'), 200) ||
            cleanOrEmpty(readPath(source, 'package.name'), 200);
        if (name) names.add(name);
    }
    return { ...meta, hotfixes: [...names].sort((a, b) => a.localeCompare(b)) };
}

export function buildHotfixesQuery(agentId: string): Record<string, unknown> {
    return {
        size: DEVICE_HOTFIXES_SIZE,
        _source: ['package.hotfix.name', 'package.name'],
        query: { bool: { filter: agentFilter(agentId) } },
    };
}

export async function fetchDeviceHotfixes(
    search: DeviceSearch,
    agentId: string
): Promise<DeviceHotfixesResult> {
    requireAgentId(agentId);
    return parseHotfixesResponse(await search(HOTFIXES_INDEX, buildHotfixesQuery(agentId)));
}

export function filterDeviceHotfixes(
    hotfixes: readonly string[],
    query: string,
    page = 1
): PagedResult<string> {
    const needle = filterText(query);
    return paginate(needle ? hotfixes.filter(name => name.toLowerCase().includes(needle)) : [...hotfixes], page);
}

// ==================== FIM files ====================

export function parseFilesResponse(raw: unknown): DeviceFilesResult {
    const root = asRecord(raw);
    const meta = indexMeta(root);
    const files: DeviceFimFile[] = [];
    for (const source of hitsOf(raw)) {
        const path = cleanOrEmpty(readPath(source, 'file.path'), 1000);
        if (!path) continue;
        files.push({
            path,
            size: byteOrNull(readPath(source, 'file.size')),
            owner: cleanOrEmpty(readPath(source, 'file.owner'), 120),
            permissions: scalarTextArray(readPath(source, 'file.permissions'), 40).join(', '),
            mtime: parseTimeValue(readPath(source, 'file.mtime')),
            hashSha256: cleanOrEmpty(readPath(source, 'file.hash.sha256'), 128),
        });
    }
    files.sort((a, b) => a.path.localeCompare(b.path));
    return { ...meta, files };
}

export function buildFilesQuery(agentId: string, prefix: string): Record<string, unknown> {
    const filter: Record<string, unknown>[] = agentFilter(agentId);
    if (prefix) filter.push({ prefix: { 'file.path': prefix } });
    return {
        size: DEVICE_FILES_SIZE,
        _source: ['file.path', 'file.size', 'file.owner', 'file.permissions', 'file.mtime', 'file.hash.sha256'],
        query: { bool: { filter } },
    };
}

export async function fetchDeviceFiles(
    search: DeviceSearch,
    agentId: string,
    prefix: string
): Promise<DeviceFilesResult> {
    requireAgentId(agentId);
    const cleanPrefix = typeof prefix === 'string' ? prefix.slice(0, 1000) : '';
    if (/[\u0000-\u001F\u007F]/.test(cleanPrefix)) throw new Error('invalid_path');
    return parseFilesResponse(await search(FIM_FILES_INDEX, buildFilesQuery(agentId, cleanPrefix)));
}

// ==================== one file's history ====================

export function buildFileHistoryQuery(agentId: string, filePath: string): Record<string, unknown> {
    return {
        size: DEVICE_FILE_HISTORY_SIZE,
        _source: ['@timestamp', 'event.action', 'event.reason', 'user.name', 'process.name'],
        sort: [{ '@timestamp': { order: 'desc', unmapped_type: 'date' } }],
        query: {
            bool: {
                filter: [
                    ...agentFilter(agentId),
                    termInsensitive('wazuh.integration.name', 'wazuh-fim'),
                    { term: { 'file.path': filePath } },
                ],
            },
        },
    };
}

export function parseFileHistoryResponse(raw: unknown): DeviceFileHistoryResult {
    const root = asRecord(raw);
    const meta = indexMeta(root);
    const entries: DeviceFileHistoryEntry[] = [];
    for (const source of hitsOf(raw)) {
        const user = cleanOrEmpty(readPath(source, 'user.name'), 120);
        const process = cleanOrEmpty(readPath(source, 'process.name'), 200);
        entries.push({
            time: parseTimeValue(source['@timestamp']) ?? 0,
            action: cleanOrEmpty(readPath(source, 'event.action'), 120),
            reason: cleanOrEmpty(readPath(source, 'event.reason'), 1000),
            // Only when present: an absent user/process is never guessed.
            userName: user || null,
            processName: process || null,
        });
    }
    entries.sort((a, b) => b.time - a.time);
    return { ...meta, entries };
}

export async function fetchDeviceFileHistory(
    search: DeviceSearch,
    agentId: string,
    filePath: string
): Promise<DeviceFileHistoryResult> {
    requireAgentId(agentId);
    if (!filePath || filePath.length > 1000 || /[\u0000-\u001F\u007F]/.test(filePath)) {
        throw new Error('invalid_path');
    }
    return parseFileHistoryResponse(await search(FINDINGS_INDEX, buildFileHistoryQuery(agentId, filePath)));
}
