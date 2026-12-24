'use client';

import { Badge, type BadgeVariant } from '../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import type { WazuhLevel } from '@/lib/wazuh-types';

export const LEVEL_VARIANTS: Record<WazuhLevel, BadgeVariant> = {
    critical: 'danger',
    high: 'warning',
    medium: 'neutral',
    low: 'neutral',
    info: 'info',
    informational: 'info',
};

/** Small pill with the translated Wazuh level. */
export default function LevelBadge({ level }: { level: WazuhLevel }) {
    const { t } = useTranslation();
    return <Badge variant={LEVEL_VARIANTS[level]}>{t(`wazuh.level.${level}`)}</Badge>;
}
