'use client';

import { useTranslation } from '@/lib/i18n-context';
import { relativeTime } from '../../security/helpers';
import type { DeviceResponse, DeviceUser } from '../types';

function UserRow({ user, t }: { user: DeviceUser; t: (key: string, args?: (string | number)[]) => string }) {
    return (
        <li className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-gray-900 bg-gray-950/60 px-3 py-2 text-xs">
            <span className="min-w-0 break-words font-medium text-white">{user.name}</span>
            {user.isAdmin && (
                <span className="rounded-full border border-amber-800 px-2 py-0.5 text-amber-200">
                    {t('wazuh.device.users_admin')}
                </span>
            )}
            {user.hidden && (
                <span className="rounded-full border border-gray-800 px-2 py-0.5 text-gray-400">
                    {t('wazuh.device.users_hidden')}
                </span>
            )}
            {user.id && (
                <span className="text-gray-500">
                    {t('wazuh.device.users_id')}: <span className="font-mono">{user.id}</span>
                </span>
            )}
            {user.shell && (
                <span className="min-w-0 break-all font-mono text-gray-500">{user.shell}</span>
            )}
            {user.lastLogin !== null && (
                <span className="text-gray-500">
                    {t('wazuh.device.users_last_login')}: {relativeTime(user.lastLogin, t)}
                </span>
            )}
        </li>
    );
}

export default function UsersPanel({ device }: { device: DeviceResponse }) {
    const { t } = useTranslation();
    if (device.codes.users) {
        return (
            <p className="break-words text-xs text-gray-400">{t('wazuh.device.section_error')}</p>
        );
    }
    if (device.users.users.length === 0) {
        return <p className="break-words text-xs text-gray-500">{t('wazuh.device.users_empty')}</p>;
    }
    const loginCapable = device.users.users.filter(user => user.canLogin);
    const system = device.users.users.filter(user => !user.canLogin);
    return (
        <div className="space-y-4">
            {loginCapable.length > 0 && (
                <ul className="space-y-1">
                    {loginCapable.map(user => (
                        <UserRow key={user.name} user={user} t={t} />
                    ))}
                </ul>
            )}
            {system.length > 0 && (
                <details className="rounded-lg border border-gray-900 bg-gray-950/60 px-3 py-2">
                    <summary className="cursor-pointer break-words text-xs font-medium text-gray-300">
                        {t('wazuh.device.users_system_count', [system.length])}
                    </summary>
                    <ul className="mt-2 space-y-1">
                        {system.map(user => (
                            <UserRow key={user.name} user={user} t={t} />
                        ))}
                    </ul>
                </details>
            )}
        </div>
    );
}
