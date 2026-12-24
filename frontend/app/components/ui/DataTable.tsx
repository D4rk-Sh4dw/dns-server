'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { useTranslation } from '@/lib/i18n-context';
import { cn } from './cn';
import EmptyState from './EmptyState';
import { SkeletonRows } from './Skeleton';

export interface DataColumn<T> {
    key: string;
    header: ReactNode;
    render: (row: T) => ReactNode;
    /** Provide this to make the column sortable. */
    sortValue?: (row: T) => string | number;
    className?: string;
    hideBelow?: 'md' | 'lg';
}

export interface DataTableProps<T> {
    columns: DataColumn<T>[];
    rows: T[];
    rowKey: (row: T) => string;
    loading?: boolean;
    empty?: ReactNode;
    initialSort?: { key: string; dir: 'asc' | 'desc' };
    className?: string;
}

const HIDE_CLASSES: Record<'md' | 'lg', string> = {
    md: 'hidden md:table-cell',
    lg: 'hidden lg:table-cell',
};

type SortState = { key: string; dir: 'asc' | 'desc' } | null;

/**
 * Generic table with optional sorting, loading skeleton and empty state.
 * Scrolls horizontally on small screens.
 */
export default function DataTable<T>({
    columns,
    rows,
    rowKey,
    loading = false,
    empty,
    initialSort,
    className,
}: DataTableProps<T>) {
    const { t } = useTranslation();
    const [sort, setSort] = useState<SortState>(initialSort ?? null);

    const sortedRows = useMemo(() => {
        if (!sort) return rows;
        const column = columns.find(item => item.key === sort.key);
        if (!column?.sortValue) return rows;
        const factor = sort.dir === 'asc' ? 1 : -1;
        const sortValue = column.sortValue;
        return [...rows].sort((a, b) => {
            const left = sortValue(a);
            const right = sortValue(b);
            if (typeof left === 'number' && typeof right === 'number') {
                return (left - right) * factor;
            }
            return String(left).localeCompare(String(right), undefined, { sensitivity: 'base' }) * factor;
        });
    }, [rows, columns, sort]);

    const toggleSort = (key: string) => {
        setSort(prev =>
            prev?.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }
        );
    };

    const sortIcon = (key: string) => {
        if (sort?.key !== key) return <ArrowUpDown size={12} className="opacity-50" />;
        return sort.dir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />;
    };

    const showSkeleton = loading && sortedRows.length === 0;
    const showEmpty = !loading && sortedRows.length === 0;

    return (
        <div className={cn('overflow-x-auto', className)}>
            <div className="min-w-full">
            <table className="w-full text-left tabular-nums">
                <thead className="sticky top-0 z-10 border-b border-gray-700 bg-gray-800 text-xs uppercase text-gray-400">
                    <tr>
                        {columns.map(column => {
                            const headerClass = cn(
                                'px-4 py-3',
                                column.hideBelow ? HIDE_CLASSES[column.hideBelow] : undefined,
                                column.className
                            );
                            if (!column.sortValue) {
                                return (
                                    <th key={column.key} className={headerClass}>
                                        {column.header}
                                    </th>
                                );
                            }
                            return (
                                <th key={column.key} className={headerClass}>
                                    <button
                                        type="button"
                                        onClick={() => toggleSort(column.key)}
                                        className="inline-flex items-center gap-1 uppercase transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-blue-500"
                                    >
                                        {column.header} {sortIcon(column.key)}
                                    </button>
                                </th>
                            );
                        })}
                    </tr>
                </thead>
                <tbody>
                    {showSkeleton ? (
                        <SkeletonRows cols={columns.length} />
                    ) : showEmpty ? (
                        <tr>
                            <td colSpan={columns.length}>
                                {typeof empty === 'string' ? (
                                    <EmptyState title={empty} />
                                ) : (
                                    empty ?? <EmptyState title={t('ui.nothing_to_show')} />
                                )}
                            </td>
                        </tr>
                    ) : (
                        sortedRows.map(row => (
                            <tr
                                key={rowKey(row)}
                                className="border-t border-gray-700 transition-colors hover:bg-gray-700/30"
                            >
                                {columns.map(column => (
                                    <td
                                        key={column.key}
                                        className={cn(
                                            'px-4 py-3',
                                            column.hideBelow ? HIDE_CLASSES[column.hideBelow] : undefined,
                                            column.className
                                        )}
                                    >
                                        {column.render(row)}
                                    </td>
                                ))}
                            </tr>
                        ))
                    )}
                </tbody>
            </table>
            </div>
        </div>
    );
}
