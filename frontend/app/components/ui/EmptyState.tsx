import type { ReactNode } from 'react';
import { cn } from './cn';

export interface EmptyStateProps {
    icon?: ReactNode;
    title: ReactNode;
    description?: ReactNode;
    action?: ReactNode;
    className?: string;
}

/** Centered placeholder for empty lists and tables. */
export default function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
    return (
        <div className={cn('flex flex-col items-center gap-2 px-6 py-14 text-center', className)}>
            {icon && <div className="text-gray-600">{icon}</div>}
            <p className="text-gray-300">{title}</p>
            {description && <p className="max-w-md text-sm text-gray-500">{description}</p>}
            {action && <div className="mt-2">{action}</div>}
        </div>
    );
}
