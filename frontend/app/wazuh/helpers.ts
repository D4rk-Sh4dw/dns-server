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
    'invalid_settings',
    'foreign_config',
    'unknown_agent',
    'invalid_id',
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

/** Manager version without the API's leading `v`. */
export function cleanVersion(value: string | undefined): string | null {
    const text = (value ?? '').trim().replace(/^v/i, '');
    return /^5\.\d+\.\d+$/.test(text) ? text : null;
}
