'use client';

import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from './cn';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
    label?: ReactNode;
    hint?: ReactNode;
}

/** Checkbox with a clickable label and optional hint. `className` targets the input. */
const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
    { label, hint, className, id, ...props },
    ref
) {
    const autoId = useId();
    const inputId = id ?? autoId;

    return (
        <div className="flex items-start gap-2">
            <input
                ref={ref}
                id={inputId}
                type="checkbox"
                className={cn(
                    'mt-0.5 h-4 w-4 flex-shrink-0 rounded border-gray-700 bg-gray-900 text-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-60',
                    className
                )}
                {...props}
            />
            {(label || hint) && (
                <div className="min-w-0">
                    {label && (
                        <label htmlFor={inputId} className="cursor-pointer text-sm text-gray-300">
                            {label}
                        </label>
                    )}
                    {hint && <p className="text-xs text-gray-400">{hint}</p>}
                </div>
            )}
        </div>
    );
});

export default Checkbox;
