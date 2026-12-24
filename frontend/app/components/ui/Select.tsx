'use client';

import { forwardRef, useId, type ReactNode, type SelectHTMLAttributes } from 'react';
import { cn } from './cn';

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
    label?: ReactNode;
    hint?: ReactNode;
    error?: string;
}

/** Full-width select with the shared label / hint / error treatment. */
const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
    { label, hint, error, className, id, children, ...props },
    ref
) {
    const autoId = useId();
    const selectId = id ?? autoId;
    const errorId = `${selectId}-error`;
    const hintId = `${selectId}-hint`;
    const describedBy = error ? errorId : hint ? hintId : undefined;

    return (
        <div className="w-full">
            {label && (
                <label htmlFor={selectId} className="mb-1 block text-sm text-gray-400">
                    {label}
                </label>
            )}
            <select
                ref={ref}
                id={selectId}
                aria-invalid={error ? true : undefined}
                aria-describedby={describedBy}
                className={cn(
                    'w-full h-10 rounded-lg border bg-gray-900 px-3 py-2 text-sm text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-60',
                    error
                        ? 'border-red-600 focus:border-red-500'
                        : 'border-gray-800 focus:border-blue-500',
                    className
                )}
                {...props}
            >
                {children}
            </select>
            {error ? (
                <p id={errorId} className="mt-1 text-xs text-red-400">
                    {error}
                </p>
            ) : hint ? (
                <p id={hintId} className="mt-1 text-xs text-gray-400">
                    {hint}
                </p>
            ) : null}
        </div>
    );
});

export default Select;
