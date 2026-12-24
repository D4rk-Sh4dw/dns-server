'use client';

import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from './cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
    label?: ReactNode;
    hint?: ReactNode;
    error?: string;
}

/**
 * Full-width text input with an optional label, hint and inline error.
 * The error is announced through aria-invalid / aria-describedby.
 */
const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
    { label, hint, error, className, id, ...props },
    ref
) {
    const autoId = useId();
    const inputId = id ?? autoId;
    const errorId = `${inputId}-error`;
    const hintId = `${inputId}-hint`;
    const describedBy = error ? errorId : hint ? hintId : undefined;

    return (
        <div className="w-full">
            {label && (
                <label htmlFor={inputId} className="mb-1 block text-sm text-gray-400">
                    {label}
                </label>
            )}
            <input
                ref={ref}
                id={inputId}
                aria-invalid={error ? true : undefined}
                aria-describedby={describedBy}
                className={cn(
                    'w-full h-10 rounded-lg border bg-gray-900 px-3 py-2 text-sm text-white placeholder-gray-500 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-60',
                    error
                        ? 'border-red-600 focus:border-red-500'
                        : 'border-gray-800 focus:border-blue-500',
                    className
                )}
                {...props}
            />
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

export default Input;
