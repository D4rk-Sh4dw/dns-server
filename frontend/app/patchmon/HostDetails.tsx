'use client';

import { useTranslation } from '@/lib/i18n-context';
import { patchmonErrorText } from './helpers';
import type { PatchmonHostDetails } from './types';

interface Props {
    details?: PatchmonHostDetails;
    loading: boolean;
    error?: string;
}

function formatNumber(value: number): string {
    return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function Row({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
            <dt className="min-w-0 text-gray-400">{label}</dt>
            <dd className="min-w-0 break-words text-right text-white">{value}</dd>
        </div>
    );
}

export default function HostDetails({ details, loading, error }: Props) {
    const { t } = useTranslation();
    if (!details && !loading && !error) return null;
    return (
        <section className="mt-4" aria-label={t('patchmon.details.title')}>
            <h3 className="text-sm font-semibold text-white">{t('patchmon.details.title')}</h3>
            {loading && !details && (
                <p className="mt-2 text-sm text-gray-400">{t('common.loading')}</p>
            )}
            {error && !details && (
                <p className="mt-2 text-sm text-red-300">{patchmonErrorText(error, t)}</p>
            )}
            {details && (
                <>
                    <dl className="mt-2 space-y-1 text-sm">
                        {details.architecture && (
                            <Row label={t('patchmon.details.architecture')} value={details.architecture} />
                        )}
                        {details.kernelVersion && (
                            <Row label={t('patchmon.details.running_kernel')} value={details.kernelVersion} />
                        )}
                        {details.installedKernelVersion &&
                            details.installedKernelVersion !== details.kernelVersion && (
                                <Row
                                    label={t('patchmon.details.installed_kernel')}
                                    value={details.installedKernelVersion}
                                />
                            )}
                        {details.systemUptime && (
                            <Row label={t('patchmon.details.uptime')} value={details.systemUptime} />
                        )}
                        <Row
                            label={t('patchmon.details.last_boot')}
                            value={
                                details.bootTime !== null
                                    ? new Date(details.bootTime).toLocaleString()
                                    : t('patchmon.host.never')
                            }
                        />
                        {(details.cpuModel || details.cpuCores > 0) && (
                            <Row
                                label={t('patchmon.details.cpu')}
                                value={[
                                    details.cpuModel,
                                    details.cpuCores > 0
                                        ? details.cpuCores === 1
                                            ? t('patchmon.details.core_one')
                                            : t('patchmon.details.cores', [details.cpuCores])
                                        : '',
                                ]
                                    .filter(Boolean)
                                    .join(' · ')}
                            />
                        )}
                        {details.ramInstalled > 0 && (
                            <Row
                                label={t('patchmon.details.ram')}
                                value={t('patchmon.details.ram_value', [formatNumber(details.ramInstalled)])}
                            />
                        )}
                    </dl>
                    {!details.architecture &&
                        !details.kernelVersion &&
                        !details.systemUptime &&
                        !details.cpuModel &&
                        details.cpuCores === 0 &&
                        details.ramInstalled === 0 &&
                        details.disks.length === 0 && (
                            <p className="mt-2 text-sm text-gray-400">{t('patchmon.details.no_data')}</p>
                        )}
                    {details.disks.length > 0 && (
                        <>
                            <h4 className="mt-3 text-xs font-medium text-gray-400">
                                {t('patchmon.details.disks')}
                            </h4>
                            <ul className="mt-1 space-y-1">
                                {details.disks.map((disk, index) => (
                                    <li
                                        key={`${disk.mountpoint}-${index}`}
                                        className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 text-sm"
                                    >
                                        <span className="min-w-0 break-words font-medium text-white">
                                            {disk.mountpoint || disk.name}
                                        </span>
                                        <span className="min-w-0 text-right">
                                            {disk.usedPercent !== null ? (
                                                <span
                                                    className={
                                                        disk.usedPercent >= 95
                                                            ? 'text-red-300'
                                                            : disk.usedPercent >= 85
                                                              ? 'text-amber-300'
                                                              : 'text-gray-300'
                                                    }
                                                >
                                                    {t('patchmon.details.used', [formatNumber(disk.usedPercent)])}
                                                </span>
                                            ) : (
                                                <span className="text-gray-300">{disk.sizeText}</span>
                                            )}
                                        </span>
                                        {disk.usedPercent !== null && disk.sizeText && (
                                            <span className="w-full break-words text-xs text-gray-400">{disk.sizeText}</span>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </>
                    )}
                </>
            )}
        </section>
    );
}
