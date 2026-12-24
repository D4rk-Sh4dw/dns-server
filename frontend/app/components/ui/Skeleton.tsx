import { cn } from './cn';

export interface SkeletonProps {
    className?: string;
}

/** Animated grey block used as a loading placeholder. */
export function Skeleton({ className }: SkeletonProps) {
    return <div className={cn('animate-pulse rounded-md bg-gray-700', className)} />;
}

export interface SkeletonRowsProps {
    rows?: number;
    cols: number;
}

/**
 * Loading placeholder rows for a table body. Render it directly inside
 * <tbody>.
 */
export function SkeletonRows({ rows = 5, cols }: SkeletonRowsProps) {
    return (
        <>
            {Array.from({ length: rows }).map((_, rowIndex) => (
                <tr key={rowIndex} className="border-t border-gray-700">
                    {Array.from({ length: cols }).map((__, columnIndex) => (
                        <td key={columnIndex} className="px-4 py-4">
                            <Skeleton
                                className={cn(
                                    'h-4',
                                    columnIndex === 0 ? 'w-40' : columnIndex === 1 ? 'w-14' : 'w-24'
                                )}
                            />
                        </td>
                    ))}
                </tr>
            ))}
        </>
    );
}

export default Skeleton;
