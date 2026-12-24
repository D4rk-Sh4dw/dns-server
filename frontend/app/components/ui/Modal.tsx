'use client';

import { useEffect, useId, type MouseEvent, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useTranslation } from '@/lib/i18n-context';

type ModalSize = 'sm' | 'md' | 'lg' | 'xl';

interface ModalProps {
    open: boolean;
    onClose: () => void;
    title?: ReactNode;
    icon?: ReactNode;
    children: ReactNode;
    footer?: ReactNode;
    size?: ModalSize;
    /** Clicking the backdrop closes the modal (default: true). */
    closeOnBackdrop?: boolean;
    bodyClassName?: string;
}

const SIZE_CLASSES: Record<ModalSize, string> = {
    sm: 'max-w-sm',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
};

/**
 * Accessible dark modal: Esc and backdrop clicks close it, the body scrolls
 * while the header/footer stay in place.
 */
export default function Modal({
    open,
    onClose,
    title,
    icon,
    children,
    footer,
    size = 'md',
    closeOnBackdrop = true,
    bodyClassName = '',
}: ModalProps) {
    const { t } = useTranslation();
    const titleId = useId();

    useEffect(() => {
        if (!open) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                onClose();
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [open, onClose]);

    // Prevent the page behind the modal from scrolling while it is open.
    useEffect(() => {
        if (!open) return;
        const previous = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = previous;
        };
    }, [open]);

    if (!open) return null;

    const handleBackdropMouseDown = (event: MouseEvent<HTMLDivElement>) => {
        if (closeOnBackdrop && event.target === event.currentTarget) onClose();
    };

    return (
        <div
            role="presentation"
            onMouseDown={handleBackdropMouseDown}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby={title ? titleId : undefined}
                aria-label={title ? undefined : t('ui.dialog')}
                className={`flex max-h-[90vh] w-full flex-col overflow-hidden rounded-[12px] border border-gray-700 bg-gray-800 shadow-2xl ${SIZE_CLASSES[size]}`}
            >
                {(title || icon) && (
                    <div className="flex flex-shrink-0 items-center justify-between gap-3 border-b border-gray-700 px-5 py-4">
                        <h2
                            id={titleId}
                            className="flex min-w-0 items-center gap-2 text-lg font-semibold text-white"
                        >
                            {icon}
                            <span className="truncate">{title}</span>
                        </h2>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label={t('ui.close_dialog')}
                            className="flex-shrink-0 rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-gray-700 hover:text-white focus-visible:ring-2 focus-visible:ring-blue-500"
                        >
                            <X size={18} />
                        </button>
                    </div>
                )}

                <div className={`min-h-0 flex-1 overflow-y-auto px-5 py-4 ${bodyClassName}`}>
                    {children}
                </div>

                {footer && (
                    <div className="flex flex-shrink-0 flex-wrap items-center justify-end gap-2 border-t border-gray-700 px-5 py-4">
                        {footer}
                    </div>
                )}
            </div>
        </div>
    );
}
