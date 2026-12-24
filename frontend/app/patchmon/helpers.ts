import { PATCHMON_RUN_TERMINAL_STATUSES, type PatchmonRunStatus } from '@/lib/patchmon-types';

export type Translate = (key: string, args?: (string | number)[]) => string;

const ERROR_CODES: ReadonlySet<string> = new Set([
    'not_configured',
    'update_not_configured',
    'unauthorized',
    'forbidden',
    'tfa_required',
    'login_failed',
    'locked',
    'run_active',
    'not_found',
    'unsupported',
    'unreachable',
    'timeout',
    'tls_error',
    'invalid_response',
    'invalid_url',
    'invalid_api_key',
    'invalid_username',
    'invalid_ca',
    'invalid_id',
    'invalid_input',
    'packages_changed',
    'nothing_to_update',
    'invalid_package',
    'too_many_packages',
    'unknown_result',
]);

export function patchmonErrorText(code: string, t: Translate): string {
    return ERROR_CODES.has(code) ? t(`patchmon.error.${code}`) : t('patchmon.load_failed');
}

export function runStatusText(status: PatchmonRunStatus | 'unknown', t: Translate): string {
    return t(`patchmon.run.status.${status}`);
}

export function isRunTerminal(status: PatchmonRunStatus | 'unknown'): boolean {
    return (PATCHMON_RUN_TERMINAL_STATUSES as readonly string[]).includes(status);
}

export function hostDisplayName(host: { friendlyName: string; hostname: string; id: string }): string {
    return host.friendlyName || host.hostname || host.id.slice(0, 8);
}

export function isStale(lastUpdate: number | null, now: number = Date.now()): boolean {
    return lastUpdate !== null && now - lastUpdate > 24 * 60 * 60 * 1000;
}

export function formatLastReport(lastUpdate: number | null, t: Translate): string {
    if (lastUpdate === null) return t('patchmon.host.never');
    return new Date(lastUpdate).toLocaleString();
}
