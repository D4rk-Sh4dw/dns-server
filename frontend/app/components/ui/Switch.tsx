'use client';

import { useId, type ReactNode } from 'react';
import { cn } from './cn';

export interface SwitchProps {
    checked: boolean;
    onCheckedChange: (checked: boolean) => void;
    label?: ReactNode;
    disabled?: boolean;
    /** Classes for the toggle track. */
    className?: string;
    /** Classes for the wrapper (track + label). */
    containerClassName?: string;
    /** Track colour while checked (defaults to blue). */
    activeClassName?: string;
    id?: string;
    /** Accessible name when there is no visible label. */
    ariaLabel?: string;
}

/** Accessible toggle button (role="switch") with an optional label. */
export default function Switch({
    checked,
    onCheckedChange,
    label,
    disabled = false,
    className,
    containerClassName,
    activeClassName = 'bg-blue-600',
    id,
    ariaLabel,
}: SwitchProps) {
    const autoId = useId();
    const switchId = id ?? autoId;

    return (
        <div className={cn('inline-flex items-center gap-2', containerClassName)}>
            <button
                type="button"
                id={switchId}
                role="switch"
                aria-checked={checked}
                aria-label={ariaLabel}
                disabled={disabled}
                onClick={() => onCheckedChange(!checked)}
                className={cn(
                    'relative inline-flex h-5 w-9 flex-shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-950 disabled:cursor-not-allowed disabled:opacity-50',
                    checked ? activeClassName : 'bg-gray-700',
                    className
                )}
            >
                <span
                    className={cn(
                        'inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform',
                        checked ? 'translate-x-4' : 'translate-x-0.5'
                    )}
                />
            </button>
            {label && (
                <label htmlFor={switchId} className="cursor-pointer text-sm text-gray-300">
                    {label}
                </label>
            )}
        </div>
    );
}
