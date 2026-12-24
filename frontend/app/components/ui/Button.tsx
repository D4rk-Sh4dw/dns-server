import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from './cn';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
export type ButtonSize = 'sm' | 'md';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: ButtonVariant;
    size?: ButtonSize;
    /** Shows a spinner and disables the button. */
    loading?: boolean;
    /** Rendered before the label. */
    icon?: ReactNode;
}

const BASE_CLASSES =
    'inline-flex h-10 items-center justify-center gap-2 rounded-lg font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-0 disabled:cursor-not-allowed disabled:opacity-50';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
    primary: 'bg-blue-600 text-white hover:bg-blue-500 focus-visible:ring-blue-500',
    secondary: 'bg-gray-800 text-white hover:bg-gray-700 focus-visible:ring-gray-400',
    danger: 'bg-red-600 text-white hover:bg-red-500 focus-visible:ring-red-500',
    ghost: 'text-gray-300 hover:bg-gray-800 hover:text-white focus-visible:ring-gray-400',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
    sm: 'h-8 px-3 text-xs',
    md: 'h-10 px-4 text-sm',
};

/**
 * Shared button with the app's dark look. Pass `className` to override colours
 * (for example the orange Cloudflare primary).
 */
const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
    {
        variant = 'primary',
        size = 'md',
        loading = false,
        icon,
        className,
        children,
        disabled,
        type = 'button',
        ...props
    },
    ref
) {
    return (
        <button
            ref={ref}
            type={type}
            disabled={disabled || loading}
            className={cn(BASE_CLASSES, VARIANT_CLASSES[variant], SIZE_CLASSES[size], className)}
            {...props}
        >
            {loading ? <Loader2 size={size === 'sm' ? 14 : 16} className="animate-spin" /> : icon}
            {children !== undefined && children !== null && <span>{children}</span>}
        </button>
    );
});

export default Button;
