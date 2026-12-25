'use client';

import { useId, useState } from 'react';
import { ChevronDown, EyeOff, MoreHorizontal } from 'lucide-react';

import { Button } from '../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import { findingExplanationKeys } from '@/lib/wazuh-explain';
import type { WazuhFindingGroup } from '@/lib/wazuh-types';
import { absoluteTime, relativeTime } from '../security/helpers';
import FindingContext from './FindingContext';
import LevelBadge from './LevelBadge';

interface WazuhGroupRowProps {
    group: WazuhFindingGroup;
    /** Omitted = no "Ist normal" button (e.g. inside the device details). */
    onMute?: (group: WazuhFindingGroup) => void;
    onException?: (group: WazuhFindingGroup) => void;
    onIgnoreFolder?: (group: WazuhFindingGroup) => void;
    muteBusy?: boolean;
    highlighted?: boolean;
    /** Anchor for the to-do "Ansehen" jump. */
    id?: string;
    /** Group window; the context is loaded only while the row is open. */
    sinceMs?: number;
    untilMs?: number;
}

/** One rule/folder group: plain explanation first, technical part collapsed. */
export default function WazuhGroupRow({
    group,
    onMute,
    onException,
    onIgnoreFolder,
    muteBusy = false,
    highlighted = false,
    id,
    sinceMs,
    untilMs,
}: WazuhGroupRowProps) {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);
    const menuId = useId();
    const panelId = useId();
    const explanations = findingExplanationKeys(group.techniques, group.level, group);
    const primary = explanations[0];
    const device = group.agentName || `#${group.agentId}`;

    return (
        <li
            id={id}
            className={`rounded-lg border bg-gray-950/60 p-3 ${
                highlighted ? 'border-blue-700 ring-1 ring-blue-800' : 'border-gray-900'
            }`}
        >
            <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <LevelBadge level={group.level} />
                        <span className="min-w-0 break-words text-sm font-medium text-white">
                            {primary && !primary.known
                                ? group.title || t('wazuh.overview.unknown_rule')
                                : primary
                                  ? t(primary.title)
                                  : group.title || t('wazuh.overview.unknown_rule')}
                        </span>
                    </div>
                    {primary && !primary.known && (
                        <p className="break-words text-xs text-gray-500">{t(primary.title)}</p>
                    )}
                    <p className="break-words text-xs text-gray-400">
                        <span className="text-gray-300">{device}</span>
                        {' · '}
                        {t('wazuh.groups.count', [group.count])}
                        {' · '}
                        {t('wazuh.overview.last_seen')}: {relativeTime(group.lastSeen, t)}
                    </p>
                    {group.folder && (
                        <p
                            className="break-all font-mono text-xs text-gray-500"
                            title={group.folder}
                        >
                            {group.folder}
                        </p>
                    )}
                </div>
                <div className="flex flex-shrink-0 flex-wrap items-center gap-1.5">
                    {onMute && group.mutable && (
                        <Button
                            variant="ghost"
                            size="sm"
                            icon={<EyeOff size={14} />}
                            loading={muteBusy}
                            disabled={muteBusy}
                            onClick={() => onMute(group)}
                        >
                            {t('wazuh.groups.is_normal')}
                        </Button>
                    )}
                    {((onException && group.level !== 'critical' && group.level !== 'high') ||
                        (onIgnoreFolder && group.folder && group.integration === 'wazuh-fim')) && (
                        <div className="relative">
                            <Button
                                variant="ghost"
                                size="sm"
                                aria-expanded={menuOpen}
                                aria-haspopup="menu"
                                aria-controls={menuId}
                                icon={<MoreHorizontal size={14} />}
                                onClick={() => setMenuOpen(value => !value)}
                            >
                                {t('wazuh.groups.more_actions')}
                            </Button>
                            {menuOpen && (
                                <div
                                    id={menuId}
                                    role="menu"
                                    className="absolute right-0 top-full z-20 mt-1 w-56 overflow-hidden rounded-lg border border-gray-700 bg-gray-800 py-1 shadow-xl"
                                >
                                    {onException &&
                                        group.level !== 'critical' &&
                                        group.level !== 'high' && (
                                            <button
                                                type="button"
                                                role="menuitem"
                                                className="block w-full px-3 py-2 text-left text-xs text-gray-200 hover:bg-gray-700"
                                                onClick={() => {
                                                    setMenuOpen(false);
                                                    onException(group);
                                                }}
                                            >
                                                {t('wazuh.groups.stop_recording')}
                                            </button>
                                        )}
                                    {onIgnoreFolder && group.folder && group.integration === 'wazuh-fim' && (
                                        <button
                                            type="button"
                                            role="menuitem"
                                            className="block w-full px-3 py-2 text-left text-xs text-gray-200 hover:bg-gray-700"
                                            onClick={() => {
                                                setMenuOpen(false);
                                                onIgnoreFolder(group);
                                            }}
                                        >
                                            {t('wazuh.groups.stop_monitoring_folder')}
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    )}
                    <Button
                        variant="ghost"
                        size="sm"
                        aria-expanded={open}
                        aria-controls={panelId}
                        icon={
                            <ChevronDown
                                size={14}
                                className={open ? 'rotate-180 transition-transform' : 'transition-transform'}
                            />
                        }
                        onClick={() => setOpen(value => !value)}
                    >
                        {open
                            ? t('wazuh.overview.hide_details')
                            : t('wazuh.overview.details')}
                    </Button>
                </div>
            </div>

            {open && (
                <div
                    id={panelId}
                    className="mt-2 space-y-1.5 break-words border-t border-gray-900 pt-2 text-xs text-gray-400"
                >
                    <FindingContext key={group.key} group={group} sinceMs={sinceMs} untilMs={untilMs} />
                    {explanations.map((explanation, index) => (
                        <p key={`${explanation.title}:${index}`}>
                            {index > 0 && (
                                <span className="text-gray-300">{t(explanation.title)} </span>
                            )}
                            <span className="text-gray-500">
                                {t('wazuh.overview.what_to_do')}:{' '}
                            </span>
                            {t(explanation.action)}
                        </p>
                    ))}
                    <p>
                        {t('wazuh.overview.original_title')}:{' '}
                        <span className="break-words text-gray-300">{group.title || '—'}</span>
                    </p>
                    <p>
                        {t('wazuh.overview.rule')}:{' '}
                        <span className="break-all font-mono text-gray-300">
                            {group.ruleId || '—'}
                        </span>
                    </p>
                    {group.techniques.length > 0 && (
                        <p className="break-all">
                            {t('wazuh.overview.technique')}: {group.techniques.join(', ')}
                        </p>
                    )}
                    {group.examplePaths.length > 0 && (
                        <div>
                            <p className="text-gray-500">{t('wazuh.groups.examples')}:</p>
                            <ul className="mt-0.5 space-y-0.5">
                                {group.examplePaths.slice(0, 3).map(path => (
                                    <li
                                        key={path}
                                        className="break-all font-mono text-gray-300"
                                        title={path}
                                    >
                                        {path}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                    <p>
                        {t('wazuh.groups.first_seen')}:{' '}
                        {group.firstSeen ? absoluteTime(group.firstSeen) : '—'}
                    </p>
                </div>
            )}
        </li>
    );
}
