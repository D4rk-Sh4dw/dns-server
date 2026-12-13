'use client'

import { SessionProvider } from "next-auth/react"
import { I18nProvider } from "@/lib/i18n-context"
import { ToastProvider } from "./components/ui/Toast"
import { ConfirmProvider } from "./components/ui/ConfirmDialog"

export function Providers({ children }: { children: React.ReactNode }) {
    return (
        <I18nProvider>
            <SessionProvider>
                <ToastProvider>
                    <ConfirmProvider>{children}</ConfirmProvider>
                </ToastProvider>
            </SessionProvider>
        </I18nProvider>
    )
}
