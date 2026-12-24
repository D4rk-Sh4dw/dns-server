'use client';

import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import { AlertTriangle } from 'lucide-react';
import { useTranslation } from '@/lib/i18n-context';
import Modal from './Modal';

export interface ConfirmOptions {
    title: string;
    message?: ReactNode;
    confirmLabel?: string;
    cancelLabel?: string;
    /** Styles the confirm button red and focuses Cancel by default. */
    danger?: boolean;
    /** Requires the user to type this exact text before confirming (e.g. a zone name). */
    requireText?: string;
    /** Hint above the type-to-confirm input. */
    requireTextHint?: string;
    /** Called with the typed text when confirming, before the promise resolves. */
    onConfirmText?: (typed: string) => void;
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

/**
 * Promise-based confirmation dialogs with the app's dark look.
 *
 *   const askConfirm = useConfirm();
 *   if (!(await askConfirm({ title: 'Delete?', danger: true }))) return;
 */
export function useConfirm(): ConfirmFn {
    const ctx = useContext(ConfirmContext);
    if (!ctx) throw new Error('useConfirm must be used within a ConfirmProvider');
    return ctx;
}

interface PendingConfirm {
    options: ConfirmOptions;
    resolve: (value: boolean) => void;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
    const { t } = useTranslation();
    const [pending, setPending] = useState<PendingConfirm | null>(null);
    const [typed, setTyped] = useState('');
    const typedRef = useRef('');
    const pendingRef = useRef<PendingConfirm | null>(null);

    useEffect(() => {
        typedRef.current = typed;
    }, [typed]);
    const cancelRef = useRef<HTMLButtonElement>(null);
    const confirmRef = useRef<HTMLButtonElement>(null);

    const settle = useCallback((result: boolean) => {
        const entry = pendingRef.current;
        if (!entry) return;
        pendingRef.current = null;
        if (result) entry.options.onConfirmText?.(typedRef.current);
        entry.resolve(result);
        setPending(null);
        setTyped('');
    }, []);

    const askConfirm = useCallback<ConfirmFn>((options: ConfirmOptions) => {
        return new Promise<boolean>(resolve => {
            // A second request cancels the one still open.
            pendingRef.current?.resolve(false);
            const entry: PendingConfirm = { options, resolve };
            pendingRef.current = entry;
            setTyped('');
            setPending(entry);
        });
    }, []);

    // Danger dialogs focus Cancel, everything else focuses the confirm button.
    useEffect(() => {
        if (!pending) return;
        const target = pending.options.danger ? cancelRef.current : confirmRef.current;
        target?.focus();
    }, [pending]);

    // Enter confirms from anywhere in the dialog (including the focused Cancel
    // button, whose native Enter behaviour would cancel).
    useEffect(() => {
        if (!pending) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            event.stopPropagation();
            const required = pending.options.requireText;
            if (!required || typed === required) settle(true);
        };
        document.addEventListener('keydown', onKeyDown, true);
        return () => document.removeEventListener('keydown', onKeyDown, true);
    }, [pending, typed, settle]);

    const options = pending?.options;
    const canConfirm = !options?.requireText || typed === options.requireText;

    return (
        <ConfirmContext.Provider value={askConfirm}>
            {children}
            <Modal
                open={!!pending}
                onClose={() => settle(false)}
                size="sm"
                title={options?.title}
                icon={
                    options?.danger ? (
                        <AlertTriangle size={18} className="flex-shrink-0 text-red-400" />
                    ) : undefined
                }
                footer={
                    <>
                        <button
                            ref={cancelRef}
                            type="button"
                            onClick={() => settle(false)}
                            className="rounded-lg bg-gray-800 px-4 py-2 text-sm text-white transition-colors hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-500"
                        >
                            {options?.cancelLabel ?? t('common.cancel')}
                        </button>
                        <button
                            ref={confirmRef}
                            type="button"
                            onClick={() => settle(true)}
                            disabled={!canConfirm}
                            className={`rounded-lg px-4 py-2 text-sm font-medium text-white transition-colors focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-40 ${
                                options?.danger
                                    ? 'bg-red-600 hover:bg-red-500 focus:ring-red-500'
                                    : 'bg-blue-600 hover:bg-blue-500 focus:ring-blue-500'
                            }`}
                        >
                            {options?.confirmLabel ?? t('ui.confirm')}
                        </button>
                    </>
                }
            >
                <div className="space-y-4">
                    {options?.message && <div className="text-sm text-gray-300">{options.message}</div>}
                    {options?.requireText && (
                        <div>
                            <label className="mb-1 block text-xs font-medium text-gray-400">
                                {options.requireTextHint ?? t('ui.type_to_confirm', [options.requireText])}
                            </label>
                            <input
                                type="text"
                                value={typed}
                                onChange={event => setTyped(event.target.value)}
                                autoComplete="off"
                                spellCheck={false}
                                className="w-full rounded-lg border border-gray-800 bg-gray-900 px-3 py-2 font-mono text-sm text-white placeholder-gray-600 focus:border-red-500 focus:outline-none"
                                placeholder={options.requireText}
                            />
                            {typed.length > 0 && typed !== options.requireText && (
                                <p className="mt-1 text-xs text-red-400">{t('ui.text_mismatch')}</p>
                            )}
                        </div>
                    )}
                </div>
            </Modal>
        </ConfirmContext.Provider>
    );
}
