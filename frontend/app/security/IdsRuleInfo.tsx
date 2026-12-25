'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { Button } from '../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import type { IdsRuleFacts } from '@/lib/ids-explain';
import { getJson } from './helpers';

type LoadState = 'idle' | 'loading' | 'error' | 'missing' | 'success';

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function asText(value: unknown): string {
    return typeof value === 'string' ? value : '';
}

/** Defensively re-checks the API answer before anything is rendered or linked. */
function parseClientFacts(value: unknown): IdsRuleFacts | null {
    const data = asRecord(value);
    if (!data) return null;
    const cves = Array.isArray(data.cves)
        ? data.cves.filter(
              (item): item is string =>
                  typeof item === 'string' && /^CVE-\d{4}-\d{4,7}$/.test(item)
          )
        : [];
    const references = Array.isArray(data.references)
        ? data.references.flatMap(item => {
              const reference = asRecord(item);
              return reference &&
                  typeof reference.label === 'string' &&
                  typeof reference.url === 'string' &&
                  /^https:\/\/\S+$/.test(reference.url)
                  ? [{ label: reference.label, url: reference.url }]
                  : [];
          })
        : [];
    const mitreRecord = asRecord(data.mitre);
    const mitre =
        mitreRecord &&
        typeof mitreRecord.id === 'string' &&
        /^T\d{4}(?:\.\d{3})?$/.test(mitreRecord.id)
            ? { id: mitreRecord.id, name: asText(mitreRecord.name) }
            : null;
    return {
        sid: asText(data.sid),
        classtype: asText(data.classtype),
        severity: asText(data.severity),
        confidence: asText(data.confidence),
        malwareFamily: asText(data.malwareFamily),
        affectedProduct: asText(data.affectedProduct),
        attackTarget: asText(data.attackTarget),
        createdAt: asText(data.createdAt),
        updatedAt: asText(data.updatedAt),
        cves,
        references,
        mitre,
    };
}

function hasAnyFact(facts: IdsRuleFacts): boolean {
    return (
        facts.classtype !== '' ||
        facts.severity !== '' ||
        facts.confidence !== '' ||
        facts.malwareFamily !== '' ||
        facts.affectedProduct !== '' ||
        facts.attackTarget !== '' ||
        facts.createdAt !== '' ||
        facts.updatedAt !== '' ||
        facts.cves.length > 0 ||
        facts.references.length > 0 ||
        facts.mitre !== null
    );
}

interface IdsRuleInfoProps {
    incidentId: string;
    /** True from the first time the Details block is opened. */
    opened: boolean;
}

export default function IdsRuleInfo({ incidentId, opened }: IdsRuleInfoProps) {
    const { t } = useTranslation();
    const [status, setStatus] = useState<LoadState>('idle');
    const [facts, setFacts] = useState<IdsRuleFacts | null>(null);
    const startedRef = useRef(false);

    const fetchFacts = useCallback(async () => {
        try {
            const data = await getJson(
                `/api/security/ids-rules/info?incidentId=${encodeURIComponent(incidentId)}`
            );
            const parsed = parseClientFacts(asRecord(data)?.facts);
            if (!parsed) {
                setStatus('error');
                return;
            }
            setFacts(parsed);
            setStatus('success');
        } catch (error) {
            // The rule is no longer installed: retrying would not help.
            const missing = error instanceof Error && error.message === 'not_found';
            setStatus(missing ? 'missing' : 'error');
        }
    }, [incidentId]);

    const load = useCallback(async () => {
        setStatus('loading');
        await fetchFacts();
    }, [fetchFacts]);

    // Load once, on first opening only — never on page load.
    useEffect(() => {
        if (!opened || startedRef.current) return;
        startedRef.current = true;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot fetch on first open
        void fetchFacts();
    }, [opened, fetchFacts]);

    if (!opened) return null;

    if (status === 'idle' || status === 'loading') {
        return (
            <div className="mt-2 border-t border-gray-900 pt-2">
                <p className="text-xs text-gray-400">{t('security.ids_rule_info.loading')}</p>
            </div>
        );
    }

    if (status === 'error') {
        return (
            <div className="mt-2 flex flex-wrap items-center gap-3 border-t border-gray-900 pt-2">
                <p className="text-xs text-gray-400">
                    {t('security.ids_rule_info.load_failed')}
                </p>
                <Button variant="secondary" size="sm" onClick={() => void load()}>
                    {t('common.retry')}
                </Button>
            </div>
        );
    }

    if (status === 'missing' || !facts || !hasAnyFact(facts)) {
        return (
            <p className="mt-2 border-t border-gray-900 pt-2 text-xs text-gray-400">
                {t('security.ids_rule_info.empty')}
            </p>
        );
    }

    const rows: Array<{ label: string; value: React.ReactNode }> = [];
    if (facts.classtype) {
        rows.push({
            label: t('security.ids_rule_info.label_classtype'),
            value: <span className="font-mono">{facts.classtype}</span>,
        });
    }
    if (facts.severity)
        rows.push({ label: t('security.ids_rule_info.label_severity'), value: facts.severity });
    if (facts.confidence)
        rows.push({
            label: t('security.ids_rule_info.label_confidence'),
            value: facts.confidence,
        });
    if (facts.malwareFamily)
        rows.push({
            label: t('security.ids_rule_info.label_malware_family'),
            value: facts.malwareFamily,
        });
    if (facts.affectedProduct)
        rows.push({
            label: t('security.ids_rule_info.label_affected_product'),
            value: facts.affectedProduct,
        });
    if (facts.attackTarget)
        rows.push({
            label: t('security.ids_rule_info.label_attack_target'),
            value: facts.attackTarget,
        });
    if (facts.createdAt)
        rows.push({ label: t('security.ids_rule_info.label_created'), value: facts.createdAt });
    if (facts.updatedAt)
        rows.push({ label: t('security.ids_rule_info.label_updated'), value: facts.updatedAt });
    if (facts.mitre)
        rows.push({
            label: t('security.ids_rule_info.label_mitre'),
            value: facts.mitre.name ? `${facts.mitre.id} ${facts.mitre.name}` : facts.mitre.id,
        });
    if (facts.cves.length > 0) {
        rows.push({
            label: t('security.ids_rule_info.label_cves'),
            value: (
                <>
                    {facts.cves.map((cve, index) => (
                        <span key={cve}>
                            {index > 0 && ', '}
                            <a
                                href={`https://nvd.nist.gov/vuln/detail/${cve}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-blue-300 hover:text-blue-200"
                            >
                                {cve}
                            </a>
                        </span>
                    ))}
                </>
            ),
        });
    }
    if (facts.references.length > 0) {
        rows.push({
            label: t('security.ids_rule_info.label_references'),
            value: (
                <>
                    {facts.references.map((reference, index) => (
                        <span key={reference.url}>
                            {index > 0 && ', '}
                            <a
                                href={reference.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-blue-300 hover:text-blue-200"
                            >
                                {reference.label}
                            </a>
                        </span>
                    ))}
                </>
            ),
        });
    }

    return (
        <div className="mt-2">
            <p className="text-xs font-medium text-gray-300">
                {t('security.ids_rule_info.title')}
            </p>
            <dl className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 border-t border-gray-900 pt-2 text-xs sm:grid-cols-2">
                {rows.map(row => (
                    <div key={row.label} className="flex min-w-0 justify-between gap-3">
                        <dt className="flex-shrink-0 text-gray-500">{row.label}</dt>
                        <dd
                            className="min-w-0 break-all text-right font-mono text-gray-300"
                            title={typeof row.value === 'string' ? row.value : undefined}
                        >
                            {row.value}
                        </dd>
                    </div>
                ))}
            </dl>
        </div>
    );
}
