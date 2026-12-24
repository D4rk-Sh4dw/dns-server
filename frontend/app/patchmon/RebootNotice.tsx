'use client';

import { ExternalLink } from 'lucide-react';

import { useTranslation } from '@/lib/i18n-context';
import { parseRebootReason } from '@/lib/patchmon-parse';
import type { PatchmonHost, PatchmonHostDetails } from './types';

interface Props {
    host: PatchmonHost;
    details?: PatchmonHostDetails;
    configUrl: string | null;
}

export default function RebootNotice({ host, details, configUrl }: Props) {
    const { t } = useTranslation();
    if (!host.needsReboot) return null;
    const reasons = details ? parseRebootReason(details.rebootReason) : [];
    const hostUrl = configUrl
        ? `${configUrl.replace(/\/+$/, '')}/hosts/${encodeURIComponent(host.id)}`
        : null;
    return (
        <div className="mb-4 rounded-lg border border-amber-900/60 bg-amber-950/30 px-4 py-3">
            <p className="text-sm font-semibold text-amber-200">{t('patchmon.reboot.title')}</p>
            {reasons.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-100">
                    {reasons.map((reason, index) =>
                        reason.kind === 'flag' ? (
                            <li key={index}>{t('patchmon.reboot.reason_flag')}</li>
                        ) : reason.kind === 'kernel' ? (
                            <li key={index}>
                                {t('patchmon.reboot.reason_kernel', [reason.installed, reason.running])}
                            </li>
                        ) : (
                            <li key={index}>{reason.text}</li>
                        )
                    )}
                </ul>
            )}
            <p className="mt-2 text-sm text-amber-100">{t('patchmon.reboot.on_device')}</p>
            {hostUrl && (
                <p className="mt-2 text-sm">
                    <a
                        href={hostUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-blue-300 hover:text-blue-200"
                    >
                        <ExternalLink size={14} />
                        {t('patchmon.reboot.open_host')}
                    </a>
                    <span className="block text-amber-100">{t('patchmon.reboot.terminal_hint')}</span>
                </p>
            )}
        </div>
    );
}
