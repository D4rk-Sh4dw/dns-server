'use client';

import { useTranslation } from '@/lib/i18n-context';
import { relativeTime } from '../../security/helpers';
import type { DeviceResponse } from '../types';
import WazuhResponseAction from './WazuhResponseAction';

export default function LoginsPanel({ device }: { device: DeviceResponse }) {
    const { t } = useTranslation();
    if (device.codes.logins) {
        return (
            <p className="break-words text-xs text-gray-400">{t('wazuh.device.section_error')}</p>
        );
    }
    if (device.logins.logins.length === 0) {
        return <p className="break-words text-xs text-gray-500">{t('wazuh.device.logins_empty')}</p>;
    }
    return (
        <ul className="space-y-1">
            {device.logins.logins.map((login, index) => (
                <li
                    key={`${login.user}:${login.source ?? 'local'}:${login.outcome}:${index}`}
                    className={`flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border px-3 py-2 text-xs ${
                        login.outcome === 'failure'
                            ? 'border-red-900/60 bg-red-950/30'
                            : 'border-gray-900 bg-gray-950/60'
                    }`}
                >
                    <span className="min-w-0 break-words font-medium text-white">{login.user}</span>
                    <span
                        className={`rounded-full border px-2 py-0.5 ${
                            login.outcome === 'failure'
                                ? 'border-red-800 text-red-200'
                                : 'border-gray-800 text-gray-300'
                        }`}
                    >
                        {t(
                            login.outcome === 'failure'
                                ? 'wazuh.device.logins_failure'
                                : 'wazuh.device.logins_success'
                        )}
                    </span>
                    <span className="min-w-0 break-words text-gray-400">
                        {t('wazuh.device.logins_from')}:{' '}
                        <span className="break-all">{login.source ?? t('wazuh.device.logins_local')}</span>
                    </span>
                    <span className="text-gray-400">{t('wazuh.device.logins_count', [login.count])}</span>
                    <span className="text-gray-500">
                        {t('wazuh.device.logins_last')}: {relativeTime(login.last, t)}
                    </span>
                    {(() => {
                        const event = (device.loginEvents ?? []).find(
                            candidate =>
                                candidate.user === login.user &&
                                candidate.source === login.source &&
                                candidate.outcome === login.outcome
                        );
                        if (!event) return null;
                        return (
                            <span className="flex flex-wrap items-center gap-2">
                                {event.source && (
                                    <WazuhResponseAction
                                        action="blockIp"
                                        findingIndex={event.index}
                                        findingId={event.id}
                                        valueLabel={event.source}
                                    />
                                )}
                                <WazuhResponseAction
                                    action="lockAccount"
                                    findingIndex={event.index}
                                    findingId={event.id}
                                    valueLabel={event.user}
                                />
                            </span>
                        );
                    })()}
                </li>
            ))}
        </ul>
    );
}
