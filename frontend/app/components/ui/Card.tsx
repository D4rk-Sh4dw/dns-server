import type { ReactNode } from 'react';
import { cn } from './cn';

export interface CardProps {
    children: ReactNode;
    title?: ReactNode;
    actions?: ReactNode;
    className?: string;
    bodyClassName?: string;
    /** Adds the default body padding (default: true). */
    padded?: boolean;
}

/** Dark surface container with an optional header row. */
export default function Card({
    children,
    title,
    actions,
    className,
    bodyClassName,
    padded = true,
}: CardProps) {
    return (
        <div
            className={cn(
                'overflow-hidden rounded-[12px] border border-gray-700 bg-gray-800',
                className
            )}
        >
            {(title || actions) && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-700 px-5 py-4">
                    {title && <h2 className="min-w-0 text-sm font-semibold text-white">{title}</h2>}
                    {actions && <div className="flex flex-shrink-0 items-center gap-2">{actions}</div>}
                </div>
            )}
            <div className={cn(padded && 'px-5 py-4', bodyClassName)}>{children}</div>
        </div>
    );
}
