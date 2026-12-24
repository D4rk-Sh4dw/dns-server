'use client';

import { Badge } from '../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import { sortPatchmonHostRuns } from '@/lib/patchmon-parse';
import { isRunTerminal, patchmonErrorText, runStatusText } from './helpers';
import type { PatchmonHostRun } from './types';

interface Props {
    runs?: PatchmonHostRun[];
    loading: boolean;
    error?: string;
}

function formatTime(ms: number | null): string | null {
    return ms === null ? null : new Date(ms).toLocaleString();
}

export default function HostHistory({ runs, loading, error }: Props) {
    const { t } = useTranslation();
    if (!runs && !loading && !error) return null;
    const ordered = runs ? sortPatchmonHostRuns(runs) : [];
    return (
        <section className="mt-4" aria-label={t('patchmon.history.title')}>
            <h3 className="text-sm font-semibold text-white">{t('patchmon.history.title')}</h3>
            {loading && !runs && (
                <p className="mt-2 text-sm text-gray-400">{t('common.loading')}</p>
            )}
            {error && !runs && (
                <p className="mt-2 text-sm text-red-300">
                    {error === 'update_not_configured'
                        ? t('patchmon.history.not_configured')
                        : patchmonErrorText(error, t)}
                </p>
            )}
            {runs && runs.length === 0 && !error && (
                <p className="mt-2 text-sm text-gray-400">{t('patchmon.history.none')}</p>
            )}
            {ordered.map(run => {
                const scheduledPending = run.status === 'scheduled' && !run.startedAt;
                const time = scheduledPending
                    ? formatTime(run.scheduledAt) ?? formatTime(run.createdAt)
                    : formatTime(run.startedAt) ?? formatTime(run.createdAt) ?? formatTime(run.scheduledAt);
                const durationMs =
                    run.startedAt !== null && run.completedAt !== null
                        ? run.completedAt - run.startedAt
                        : null;
                let durationText: string | null = null;
                if (durationMs !== null && durationMs >= 0) {
                    const seconds = Math.round(durationMs / 1000);
                    durationText =
                        seconds < 60
                            ? t('patchmon.history.duration_seconds', [seconds])
                            : t('patchmon.history.duration_minutes', [
                                  Math.floor(seconds / 60),
                                  seconds % 60,
                              ]);
                }
                return (
                    <article
                        key={run.id}
                        className="mt-3 space-y-1 border-t border-gray-800 pt-3"
                    >
                        <div className="flex flex-wrap items-center gap-2">
                            <Badge variant={isRunTerminal(run.status) ? 'neutral' : 'info'}>
                                {runStatusText(run.status, t)}
                            </Badge>
                            <span className="text-sm text-white">
                                {run.patchType === 'patch_all'
                                    ? t('patchmon.history.type_all')
                                    : run.patchType === 'patch_package'
                                      ? t('patchmon.history.type_package')
                                      : t('patchmon.history.type_unknown')}
                            </span>
                        </div>
                        <p className="text-xs text-gray-400">
                            {scheduledPending && time
                                ? t('patchmon.history.scheduled_for', [time])
                                : (time ?? '')}
                            {durationText ? ` · ${t('patchmon.history.duration_label')}: ${durationText}` : ''}
                            {run.triggeredByUsername
                                ? ` · ${t('patchmon.history.triggered_by', [run.triggeredByUsername])}`
                                : ''}
                            {run.packageCount !== null
                                ? ` · ${
                                      run.packageCount === 1
                                          ? t('patchmon.history.packages_one')
                                          : t('patchmon.history.packages', [run.packageCount])
                                  }`
                                : ''}
                        </p>
                        {run.errorMessage && (
                            <p className="text-sm text-red-300">
                                {t('patchmon.run.error')}: {run.errorMessage}
                            </p>
                        )}
                    </article>
                );
            })}
        </section>
    );
}
