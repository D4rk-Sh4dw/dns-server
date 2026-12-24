import { WAZUH_ERROR_CODES, type WazuhLight } from '@/lib/wazuh-explain';

export type Translate = (key: string, args?: (string | number)[]) => string;

const EXTRA_CODES: ReadonlySet<string> = new Set([
    'invalid_api_url',
    'invalid_indexer_url',
    'invalid_api_user',
    'invalid_indexer_user',
    'invalid_indexer_credentials',
    'invalid_agent_address',
    'invalid_ca',
    'invalid_dashboard_url',
    'invalid_settings',
    'foreign_config',
    'unknown_agent',
    'invalid_id',
    'invalid_input',
    'no_findings',
    'not_uniform',
    'level_too_high',
    'unknown_level',
    'protected_source',
    'unsupported_value',
    'missing_folder',
    'covers_important',
    'limit_reached',
    'name_mismatch',
    'invalid_state_file',
    'invalid_ignore_path',
    'protected_path',
    'too_many_ignore_paths',
    'invalid_agent_id',
    'invalid_group',
    'manager_agent',
    'agent_not_found',
    'group_not_found',
    'group_protected',
    'group_not_empty',
    'not_outdated',
    'already_member',
    'not_member',
    'group_exists',
    'not_supported',
    'not_verified',
    'invalid_retention',
    'invalid_index',
    'disk_full',
    'locked_source',
    'protected_integration',
    'count_changed',
    'retention_running',
    'cancel_failed',
    'upgrade_unsupported',
    'invalid_input',
]);

export function wazuhErrorText(code: string, t: Translate): string {
    if (
        (WAZUH_ERROR_CODES as readonly string[]).includes(code) ||
        EXTRA_CODES.has(code)
    ) {
        return t(`wazuh.error.${code}`);
    }
    return t('wazuh.load_failed');
}

export const LIGHT_DOT_CLASSES: Record<WazuhLight, string> = {
    red: 'bg-red-500',
    yellow: 'bg-amber-400',
    green: 'bg-emerald-500',
    grey: 'bg-gray-500',
};

export const LIGHT_TEXT_CLASSES: Record<WazuhLight, string> = {
    red: 'text-red-300',
    yellow: 'text-amber-200',
    green: 'text-emerald-300',
    grey: 'text-gray-400',
};

const PROTECTED_IGNORE_EXACT = new Set([
    '/',
    '/etc',
    '/bin',
    '/sbin',
    '/lib',
    '/lib64',
    '/usr',
    '/usr/bin',
    '/usr/sbin',
    '/usr/local',
    '/usr/local/bin',
    '/usr/local/sbin',
    '/boot',
    '/root',
    '/home',
    '/var',
    '/opt',
    '/srv',
    '/mnt',
    '/proc',
    '/sys',
    '/dev',
    '/var/ossec',
]);

/** Ancestors of a folder that the server would accept as an ignore path. */
export function ignoreFolderCandidates(folder: string): string[] {
    const segments = folder.split('/').filter(Boolean);
    const candidates: string[] = [];
    for (let length = segments.length; length >= 1; length--) {
        const candidate = `/${segments.slice(0, length).join('/')}`;
        if (PROTECTED_IGNORE_EXACT.has(candidate)) continue;
        if (
            ['/etc', '/bin', '/sbin', '/usr/bin', '/usr/sbin', '/boot', '/proc', '/sys', '/dev', '/var/ossec'].some(
                prefix => candidate === prefix || candidate.startsWith(`${prefix}/`)
            )
        ) {
            continue;
        }
        if (candidate.split('/').includes('.ssh')) continue;
        candidates.push(candidate);
    }
    return candidates;
}

/** Manager version without the API's leading `v`. */
export function cleanVersion(value: string | undefined): string | null {
    const text = (value ?? '').trim().replace(/^v/i, '');
    return /^5\.\d+\.\d+$/.test(text) ? text : null;
}
