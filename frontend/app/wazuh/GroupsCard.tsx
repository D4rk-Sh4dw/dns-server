'use client';

import { useEffect, useState } from 'react';

import { Button, Card } from '../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import type { WazuhFindingGroup } from '@/lib/wazuh-types';
import type { WazuhOverview } from './types';
import WazuhGroupRow from './WazuhGroupRow';

const COLLAPSED_COUNT = 10;

interface GroupsCardProps {
    overview: WazuhOverview;
    /** Group key a to-do wants to scroll to. */
    focusKey: string | null;
    onMute: (group: WazuhFindingGroup) => void;
    onException?: (group: WazuhFindingGroup) => void;
    onIgnoreFolder?: (group: WazuhFindingGroup) => void;
    muteBusyKey: string | null;
}

/** Repeated findings of the last seven days, grouped per rule and folder. */
export default function GroupsCard({
    overview,
    focusKey,
    onMute,
    onException,
    onIgnoreFolder,
    muteBusyKey,
}: GroupsCardProps) {
    const { t } = useTranslation();
    const [showAll, setShowAll] = useState(false);
    const groups = overview.groups;
    const visible = showAll ? groups : groups.slice(0, COLLAPSED_COUNT);

    // A to-do opens its group: expand the list and scroll the row into view.
    useEffect(() => {
        if (!focusKey) return;
        const index = groups.findIndex(group => group.key === focusKey);
        if (index === -1) return;
        const needsExpansion = index >= COLLAPSED_COUNT && !showAll;
        const timer = window.setTimeout(() => {
            if (needsExpansion) {
                setShowAll(true);
                return;
            }
            document
                .getElementById(`wazuh-group-${index}`)
                ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 30);
        return () => window.clearTimeout(timer);
    }, [focusKey, showAll, groups]);

    return (
        <Card
            title={t('wazuh.groups.title')}
            actions={
                groups.length > COLLAPSED_COUNT ? (
                    <Button
                        variant="secondary"
                        size="sm"
                        aria-expanded={showAll}
                        onClick={() => setShowAll(value => !value)}
                    >
                        {showAll ? t('wazuh.groups.show_less') : t('wazuh.groups.show_all')}
                    </Button>
                ) : undefined
            }
        >
            {groups.length === 0 ? (
                <p className="text-sm text-gray-400">{t('wazuh.groups.empty')}</p>
            ) : (
                <ul className="space-y-2">
                    {visible.map((group, index) => (
                        <WazuhGroupRow
                            key={group.key}
                            id={`wazuh-group-${index}`}
                            group={group}
                            onMute={onMute}
                            onException={onException}
                            onIgnoreFolder={onIgnoreFolder}
                            muteBusy={muteBusyKey === group.key}
                            highlighted={focusKey === group.key}
                            sinceMs={overview.generatedAt - 7 * 24 * 60 * 60 * 1000}
                            untilMs={overview.generatedAt}
                        />
                    ))}
                </ul>
            )}
            {overview.groupsTruncated && (
                <p className="mt-3 text-xs text-amber-200">
                    {t('wazuh.groups.truncated')}
                </p>
            )}
        </Card>
    );
}
