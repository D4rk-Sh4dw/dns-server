'use client';

import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useTranslation } from '@/lib/i18n-context';

type ToastVariant = 'success' | 'error' | 'info';

interface ToastItem {
    id: number;
    variant: ToastVariant;
    message: string;
}

interface ToastApi {
    success: (message: string) => void;
    error: (message: string) => void;
    info: (message: string) => void;
    dismiss: (id: number) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

/**
 * Access the global toast queue. Must be used inside <ToastProvider />.
 * Success and info toasts disappear after 4 seconds, errors stay until closed.
 */
export function useToast(): ToastApi {
    const ctx = useContext(ToastContext);
    if (!ctx) throw new Error('useToast must be used within a ToastProvider');
    return ctx;
}

const VARIANT_STYLES: Record<ToastVariant, { box: string; icon: string }> = {
    success: { box: 'border-green-700/60 text-green-100', icon: 'text-green-400' },
    error: { box: 'border-red-700/60 text-red-100', icon: 'text-red-400' },
    info: { box: 'border-blue-700/60 text-blue-100', icon: 'text-blue-400' },
};

const VARIANT_ICONS: Record<ToastVariant, ReactNode> = {
    success: <CheckCircle2 size={18} className={VARIANT_STYLES.success.icon} />,
    error: <XCircle size={18} className={VARIANT_STYLES.error.icon} />,
    info: <Info size={18} className={VARIANT_STYLES.info.icon} />,
};

const AUTO_DISMISS_MS = 4000;
const MAX_TOASTS = 5;

export function ToastProvider({ children }: { children: ReactNode }) {
    const { t } = useTranslation();
    const [toasts, setToasts] = useState<ToastItem[]>([]);
    const nextId = useRef(0);
    const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

    const dismiss = useCallback((id: number) => {
        const timer = timers.current.get(id);
        if (timer) {
            clearTimeout(timer);
            timers.current.delete(id);
        }
        setToasts(prev => prev.filter(toast => toast.id !== id));
    }, []);

    const push = useCallback(
        (variant: ToastVariant, message: string) => {
            const id = ++nextId.current;
            setToasts(prev => [...prev.slice(-(MAX_TOASTS - 1)), { id, variant, message }]);
            if (variant !== 'error') {
                timers.current.set(
                    id,
                    setTimeout(() => dismiss(id), AUTO_DISMISS_MS)
                );
            }
        },
        [dismiss]
    );

    // Clear pending timers when the provider goes away.
    useEffect(() => {
        const pending = timers.current;
        return () => {
            pending.forEach(clearTimeout);
            pending.clear();
        };
    }, []);

    const api = useMemo<ToastApi>(
        () => ({
            success: (message: string) => push('success', message),
            error: (message: string) => push('error', message),
            info: (message: string) => push('info', message),
            dismiss,
        }),
        [push, dismiss]
    );

    return (
        <ToastContext.Provider value={api}>
            {children}
            <div
                aria-live="polite"
                aria-atomic="false"
                className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2"
            >
                {toasts.map(toast => (
                    <div
                        key={toast.id}
                        role="status"
                        className={`pointer-events-auto flex items-start gap-3 rounded-lg border bg-gray-900/95 px-4 py-3 shadow-xl backdrop-blur ${VARIANT_STYLES[toast.variant].box}`}
                    >
                        <span className="mt-0.5 flex-shrink-0">{VARIANT_ICONS[toast.variant]}</span>
                        <p className="flex-1 break-words text-sm">{toast.message}</p>
                        <button
                            type="button"
                            onClick={() => dismiss(toast.id)}
                            aria-label={t('ui.dismiss_notification')}
                            className="-mr-1 -mt-1 rounded p-1 text-gray-500 transition-colors hover:bg-gray-800 hover:text-white"
                        >
                            <X size={14} />
                        </button>
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    );
}
