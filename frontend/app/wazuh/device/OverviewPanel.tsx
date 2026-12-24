'use client';

import { useTranslation } from '@/lib/i18n-context';
import { relativeTime } from '../../security/helpers';
import type { DeviceResponse } from '../types';
import { changeText, formatBytes } from './helpers';

export default function OverviewPanel({ device }: { device: DeviceResponse }) {
    const { t } = useTranslation();
    const facts = device.system.facts;
    const rows: [string, string][] = facts
        ? [
              [t('wazuh.device.hostname'), facts.hostname || '—'],
              [t('wazuh.device.os'), facts.os || '—'],
              [t('wazuh.device.kernel'), facts.kernel || '—'],
              [t('wazuh.device.architecture'), facts.architecture || '—'],
              [
                  t('wazuh.device.cpu'),
                  facts.cpuName
                      ? facts.cpuCores
                          ? `${facts.cpuName} · ${t('wazuh.device.cores', [facts.cpuCores])}`
                          : facts.cpuName
                      : '—',
              ],
          ]
        : [];
    return (
        <div className="space-y-4">
            {device.codes.system ? (
                <p className="break-words text-xs text-gray-400">{t('wazuh.device.section_error')}</p>
            ) : facts ? (
                <dl className="space-y-1">
                    {rows.map(([label, value]) => (
                        <div key={label} className="flex min-w-0 flex-wrap gap-x-2 text-xs">
                            <dt className="text-gray-500">{label}:</dt>
                            <dd className="min-w-0 break-words text-gray-300">{value}</dd>
                        </div>
                    ))}
                    <div className="flex min-w-0 flex-wrap gap-x-2 text-xs">
                        <dt className="text-gray-500">{t('wazuh.device.memory')}:</dt>
                        <dd className="min-w-0 break-words text-gray-300">
                            {facts.memoryUsedBytes !== null && facts.memoryTotalBytes !== null
                                ? t('wazuh.device.memory_of', [
                                      formatBytes(facts.memoryUsedBytes),
                                      formatBytes(facts.memoryTotalBytes),
                                  ])
                                : '—'}
                        </dd>
                    </div>
                </dl>
            ) : (
                <p className="break-words text-xs text-gray-500">{t('wazuh.device.no_inventory')}</p>
            )}
            <div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    {t('wazuh.device.recent_changes')}
                </h4>
                {device.changes.length === 0 ? (
                    <p className="mt-1 break-words text-xs text-gray-500">
                        {t('wazuh.device.no_changes')}
                    </p>
                ) : (
                    <ul className="mt-2 space-y-1">
                        {device.changes.slice(0, 10).map((change, index) => (
                            <li
                                key={`${change.at}:${change.kind}:${index}`}
                                className="break-words text-xs text-gray-300"
                            >
                                {changeText(change, t)}
                                {change.detail ? ` (${change.detail})` : ''}{' '}
                                <span className="text-gray-500">
                                    {relativeTime(change.at, t)}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}
