'use client';

import { ArrowRight } from 'lucide-react';

import { Button, Card } from '../components/ui';
import { useTranslation } from '@/lib/i18n-context';
import { todoHowKey, todoTitleKey } from '@/lib/wazuh-explain';
import type { WazuhTodo } from '@/lib/wazuh-types';
import type { WazuhOverview } from './types';
import type { Translate } from './helpers';
import LevelBadge from './LevelBadge';

/** The one plain sentence of a to-do. */
function todoSentence(todo: WazuhTodo, t: Translate): string {
    switch (todo.kind) {
        case 'update_kernel':
            return t(todoTitleKey(todo.kind), [todo.agentName, todo.count]);
        case 'update_packages':
            return t(
                todo.count === 1 ? 'wazuh.todo.update_packages_one' : todoTitleKey(todo.kind),
                [todo.count, todo.agentName, todo.names.join(', ')]
            );
        case 'check_finding':
            return t(todoTitleKey(todo.kind), [
                todo.names[0] || todo.agentId,
                todo.agentName,
                todo.count,
            ]);
        case 'agent_offline':
            return todo.count === 1
                ? t('wazuh.todo.agent_offline_one', [todo.agentName])
                : t('wazuh.todo.agent_offline', [todo.agentName, todo.count]);
        case 'config_checks': {
            // The SCA query stops at 200 checks.
            const count = todo.count >= 200 ? t('wazuh.todo.at_least', [200]) : todo.count;
            return t(todoTitleKey(todo.kind), [count, todo.agentName]);
        }
        case 'update_agent':
            return t(todoTitleKey(todo.kind), [todo.agentName, todo.names[0] ?? '']);
        case 'silent_monitoring':
            return t(todoTitleKey(todo.kind), [
                todo.agentName,
                todo.names.map(name => t(`wazuh.ops.feature.${name}`, [])).join(', ') || todo.names[0] || '',
            ]);
        default:
            return t(todoTitleKey(todo.kind));
    }
}

interface TodosCardProps {
    overview: WazuhOverview;
    onOpenGroup: (groupKey: string) => void;
    /** Program to-dos jump to the tab that holds their list. */
    onOpenTab?: (tab: 'vulnerabilities' | 'storage') => void;
}

/** "What you should do": the short list from the overview, most urgent first. */
export default function TodosCard({ overview, onOpenGroup, onOpenTab }: TodosCardProps) {
    const { t } = useTranslation();
    const dataComplete =
        overview.manager.ok && overview.indexer.configured && overview.indexer.ok;
    const todos = overview.todos;

    return (
        <Card title={t('wazuh.todos.title')}>
            {todos.length === 0 ? (
                <p className="break-words text-sm text-gray-400">
                    {dataComplete
                        ? t('wazuh.todos.empty_ok')
                        : t('wazuh.todos.empty_missing')}
                </p>
            ) : (
                <ul className="space-y-3">
                    {todos.map(todo => {
                        const howKey = todoHowKey(todo.kind);
                        const groupKey = todo.kind === 'check_finding' ? todo.groupKey : undefined;
                        return (
                            <li
                                key={todo.id}
                                className="flex flex-wrap items-start gap-2 sm:flex-nowrap sm:gap-3"
                            >
                                <span className="pt-0.5">
                                    <LevelBadge level={todo.level} />
                                </span>
                                <div className="min-w-0 flex-1 space-y-1">
                                    <p className="break-words text-sm text-white">
                                        {todoSentence(todo, t)}
                                    </p>
                                    {todo.kind === 'update_kernel' && todo.runningKernel && (
                                        <>
                                            <p className="break-words text-xs text-gray-400">
                                                {t('wazuh.todo.update_kernel_detail', [todo.runningKernel])}
                                            </p>
                                            {(todo.unusedKernels ?? []).length > 0 && (
                                                <p className="break-words text-xs text-gray-400">
                                                    {t('wazuh.todo.update_kernel_old', [
                                                        (todo.unusedKernels ?? []).join(', '),
                                                    ])}
                                                </p>
                                            )}
                                            {(todo.newerKernels ?? []).length > 0 && (
                                                <p className="break-words text-xs text-gray-400">
                                                    {t('wazuh.todo.update_kernel_newer', [
                                                        (todo.newerKernels ?? []).join(', '),
                                                    ])}
                                                </p>
                                            )}
                                            {(todo.otherFlavourKernels ?? []).length > 0 && (
                                                <p className="break-words text-xs text-gray-400">
                                                    {t('wazuh.todo.update_kernel_other', [
                                                        (todo.otherFlavourKernels ?? []).join(', '),
                                                    ])}
                                                </p>
                                            )}
                                        </>
                                    )}
                                    {howKey && (
                                        <p className="break-words text-xs text-gray-400">
                                            <span className="text-gray-500">
                                                {t('wazuh.overview.what_to_do')}:{' '}
                                            </span>
                                            {t(howKey)}
                                        </p>
                                    )}
                                </div>
                                {todo.kind === 'check_finding' && groupKey && (
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        icon={<ArrowRight size={14} />}
                                        onClick={() => onOpenGroup(groupKey)}
                                    >
                                        {t('wazuh.todo.view')}
                                    </Button>
                                )}
                                {(todo.kind === 'update_kernel' || todo.kind === 'update_packages') &&
                                    onOpenTab && (
                                        <Button
                                            variant="secondary"
                                            size="sm"
                                            icon={<ArrowRight size={14} />}
                                            onClick={() => onOpenTab('vulnerabilities')}
                                        >
                                            {t('wazuh.todo.view')}
                                        </Button>
                                    )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </Card>
    );
}
