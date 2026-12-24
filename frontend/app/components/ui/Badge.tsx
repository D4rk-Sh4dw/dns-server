import type { ReactNode } from 'react';
import { cn } from './cn';

export type BadgeVariant = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'orange';
export type BadgeSize = 'sm' | 'md';

export interface BadgeProps {
    children: ReactNode;
    variant?: BadgeVariant;
    size?: BadgeSize;
    className?: string;
    title?: string;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
    neutral: 'bg-gray-800 text-gray-200',
    success: 'bg-green-500/15 text-green-400',
    warning: 'bg-yellow-500/15 text-yellow-400',
    danger: 'bg-red-500/15 text-red-400',
    info: 'bg-blue-500/15 text-blue-300',
    orange: 'bg-orange-500/15 text-orange-300',
};

const SIZE_CLASSES: Record<BadgeSize, string> = {
    sm: 'h-6 px-2 py-0.5 text-xs',
    md: 'h-7 px-2.5 py-1 text-xs',
};

/** Small inline status pill. */
export default function Badge({ children, variant = 'neutral', size = 'sm', className, title }: BadgeProps) {
    return (
        <span
            title={title}
            className={cn(
                'inline-flex items-center gap-1 whitespace-nowrap rounded-lg font-medium',
                VARIANT_CLASSES[variant],
                SIZE_CLASSES[size],
                className
            )}
        >
            {children}
        </span>
    );
}
