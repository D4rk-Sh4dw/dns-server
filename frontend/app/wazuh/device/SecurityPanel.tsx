'use client';

import { useState } from 'react';

import { Button } from '../../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import { absoluteTime } from '../../security/helpers';
import { isOldAgentVersion } from '@/lib/wazuh-explain';
import type { WazuhFindingGroup } from '@/lib/wazuh-types';
import type { AgentDetailResponse } from '../types';
import { wazuhErrorText } from '../helpers';
import WazuhGroupRow from '../WazuhGroupRow';
import LevelBadge from '../LevelBadge';
import WazuhResponseAction from './WazuhResponseAction';

const VISIBLE_CHECKS = 10;

/** The previous detail content: groups, vulnerable packages, failed checks. */
export default function SecurityPanel({
    detail,
    indexerConfigured,
    onMute,
    onException,
    onIgnoreFolder,
    muteBusyKey,
}: {
    detail: AgentDetailResponse;
    indexerConfigured: boolean;
    onMute: (group: WazuhFindingGroup) => void;
    onException?: (group: WazuhFindingGroup) => void;
    onIgnoreFolder?: (group: WazuhFindingGroup) => void;
    muteBusyKey: string | null;
}) {
    const { t } = useTranslation();
    const [showAllChecks, setShowAllChecks] = useState(false);

    const bannerKey = !detail.hasIndexerData
        ? indexerConfigured
            ? isOldAgentVersion(detail.agent.version)
                ? 'wazuh.sentence.old_agent'
                : 'wazuh.sentence.no_data'
            : 'wazuh.sentence.no_indexer_data'
        : null;
    const checks = showAllChecks
        ? detail.failedChecks
        : detail.failedChecks.slice(0, VISIBLE_CHECKS);
    const actionableFindings = detail.findings.filter(
        finding => finding.index && (finding.sourceIp || finding.userName)
    );

    return (
        <div className="space-y-4">
            {bannerKey && (
                <p className="break-words rounded-lg border border-amber-900/60 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
                    {t(bannerKey)}
                </p>
            )}
            <div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    {t('wazuh.overview.findings')}
                </h4>
                {detail.groups.length === 0 ? (
                    <p className="mt-1 break-words text-xs text-gray-500">
                        {detail.findingsCode
                            ? wazuhErrorText(detail.findingsCode, t)
                            : t('wazuh.overview.no_findings')}
                    </p>
                ) : (
                    <ul className="mt-2 space-y-2">
                        {detail.groups.map(group => (
                            <WazuhGroupRow
                                key={group.key}
                                group={group}
                                onMute={onMute}
                                onException={onException}
                                onIgnoreFolder={onIgnoreFolder}
                                muteBusy={muteBusyKey === group.key}
                            />
                        ))}
                    </ul>
                )}
            </div>
            {actionableFindings.length > 0 && (
                <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                        {t('wazuh.overview.respond')}
                    </h4>
                    <ul className="mt-2 space-y-2">
                        {actionableFindings.map(finding => (
                                <li
                                    key={`${finding.index}:${finding.id}`}
                                    className="rounded-lg border border-gray-900 bg-gray-950/60 p-3"
                                >
                                    <div className="flex flex-wrap items-center gap-2">
                                        <LevelBadge level={finding.level} />
                                        <span className="min-w-0 break-words text-sm text-white">
                                            {finding.title}
                                        </span>
                                    </div>
                                    <p className="mt-1 break-words text-xs text-gray-400">
                                        {finding.time > 0 ? absoluteTime(finding.time) : null}
                                        {finding.sourceIp && (
                                            <>
                                                {' · '}
                                                <span className="break-all font-mono">
                                                    {finding.sourceIp}
                                                </span>
                                            </>
                                        )}
                                        {finding.userName && (
                                            <>
                                                {' · '}
                                                <span className="break-all font-mono">
                                                    {finding.userName}
                                                </span>
                                            </>
                                        )}
                                    </p>
                                    <div className="mt-2 flex flex-wrap items-center gap-2">
                                        {finding.sourceIp && finding.index && (
                                            <WazuhResponseAction
                                                action="blockIp"
                                                findingIndex={finding.index}
                                                findingId={finding.id}
                                                valueLabel={finding.sourceIp}
                                            />
                                        )}
                                        {finding.userName && finding.index && (
                                            <WazuhResponseAction
                                                action="lockAccount"
                                                findingIndex={finding.index}
                                                findingId={finding.id}
                                                valueLabel={finding.userName}
                                            />
                                        )}
                                    </div>
                                </li>
                            ))}
                    </ul>
                </div>
            )}
            <div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    {t('wazuh.overview.vulnerable_packages')}
                </h4>
                {detail.vulnerabilities.length === 0 ? (
                    <p className="mt-1 break-words text-xs text-gray-500">
                        {detail.vulnerabilitiesCode
                            ? wazuhErrorText(detail.vulnerabilitiesCode, t)
                            : t('wazuh.overview.no_vulnerabilities')}
                    </p>
                ) : (
                    <ul className="mt-2 space-y-2">
                        {detail.vulnerabilities.map(pkg => (
                            <li
                                key={`${pkg.packageName}:${pkg.packageVersion}`}
                                className="rounded-lg border border-gray-900 bg-gray-950/60 p-3"
                            >
                                <div className="flex flex-wrap items-center gap-2">
                                    <LevelBadge level={pkg.worst} />
                                    <span className="min-w-0 break-words text-sm text-white">
                                        {pkg.packageName}
                                    </span>
                                    {pkg.packageVersion && (
                                        <span className="break-all font-mono text-xs text-gray-400">
                                            {pkg.packageVersion}
                                        </span>
                                    )}
                                    <span className="text-xs text-gray-500">
                                        {t('wazuh.overview.count')}: {pkg.count}
                                    </span>
                                </div>
                                {pkg.cveIds.length > 0 && (
                                    <p className="mt-1 break-all font-mono text-xs text-gray-400">
                                        {pkg.cveIds.join(', ')}
                                    </p>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </div>
            <div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                    {t('wazuh.overview.failed_checks')}
                </h4>
                {detail.failedChecks.length === 0 ? (
                    <p className="mt-1 break-words text-xs text-gray-500">
                        {detail.scaCode
                            ? wazuhErrorText(detail.scaCode, t)
                            : t('wazuh.overview.no_checks')}
                    </p>
                ) : (
                    <>
                        <ul className="mt-2 space-y-1">
                            {checks.map((check, index) => (
                                <li
                                    key={`${check.checkId}:${index}`}
                                    className="break-words text-xs text-gray-400"
                                >
                                    <span className="break-all font-mono text-gray-500">
                                        {check.checkId || '—'}
                                    </span>{' '}
                                    {check.title}
                                    {check.remediation && (
                                        <span className="block text-gray-500">
                                            {t('wazuh.overview.what_to_do')}: {check.remediation}
                                        </span>
                                    )}
                                </li>
                            ))}
                        </ul>
                        {detail.failedChecks.length > VISIBLE_CHECKS && (
                            <Button
                                variant="ghost"
                                size="sm"
                                className="mt-2"
                                aria-expanded={showAllChecks}
                                onClick={() => setShowAllChecks(value => !value)}
                            >
                                {showAllChecks
                                    ? t('wazuh.groups.show_less')
                                    : t('wazuh.groups.show_all')}
                            </Button>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
