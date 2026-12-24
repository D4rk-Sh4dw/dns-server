'use client'

import { useState, useEffect } from 'react'
import { signIn } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { Lock, User } from 'lucide-react'
import { useTranslation } from '@/lib/i18n-context'

export default function LoginPage() {
    const { t, language } = useTranslation()
    const router = useRouter()
    const [error, setError] = useState<string | null>(null)
    const [loading, setLoading] = useState(false)
    const authDisabled = process.env.NEXT_PUBLIC_AUTH_DISABLED === 'true'

    useEffect(() => {
        document.documentElement.lang = language
    }, [language])

    useEffect(() => {
        if (authDisabled) {
            signIn('no-auth', { redirect: false }).then(() => {
                router.push('/')
                router.refresh()
            })
        }
    }, [authDisabled, router])

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault()
        setLoading(true)
        setError(null)

        const formData = new FormData(e.currentTarget)
        const username = formData.get('username') as string
        const password = formData.get('password') as string

        try {
            const res = await signIn('credentials', {
                username,
                password,
                redirect: false,
            })

            if (res?.error) {
                setError(res.error === 'LOCKED' ? t('login.locked') : t('login.invalid_credentials'))
                setLoading(false)
            } else {
                router.push('/')
                router.refresh()
            }
        } catch {
            setError(t('login.failed'))
            setLoading(false)
        }
    }

    if (authDisabled) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-gray-950 p-4">
                <div className="w-full max-w-md overflow-hidden rounded-[12px] border border-gray-700 bg-gray-800 shadow-2xl">
                    <div className="p-8 text-center">
                        <div className="flex justify-center mb-6">
                            <div className="overflow-hidden rounded-full border border-gray-700 bg-gray-900 p-1">
                                <img src="/logo.png" alt="Logo" className="w-12 h-12" />
                            </div>
                        </div>
                        <h2 className="text-2xl font-bold text-white mb-2">{t('login.auth_disabled_title')}</h2>
                        <p className="mb-6 text-gray-400">{t('login.auth_disabled_desc')}</p>
                        <div className="animate-spin h-8 w-8 border-2 border-blue-500 border-t-transparent rounded-full mx-auto"></div>
                    </div>
                </div>
            </div>
        )
    }

    return (
        <div className="flex min-h-screen items-center justify-center bg-gray-950 p-4">
            <div className="w-full max-w-md overflow-hidden rounded-[12px] border border-gray-700 bg-gray-800 shadow-2xl">
                <div className="p-8">
                    <div className="flex justify-center mb-6">
                        <div className="overflow-hidden rounded-full border border-gray-700 bg-gray-900 p-1">
                            <img src="/logo.png" alt="Logo" className="w-12 h-12" />
                        </div>
                    </div>

                    <h2 className="mb-2 text-center text-2xl font-bold text-white">{t('login.welcome')}</h2>
                    <p className="mb-8 text-center text-gray-400">{t('login.subtitle')}</p>

                    <form onSubmit={handleSubmit} className="space-y-6">
                        {error && (
                            <div role="alert" className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-center text-sm text-red-400">
                                {error}
                            </div>
                        )}

                        <div>
                            <label className="mb-2 block text-sm font-medium text-gray-400">
                                {t('login.username')}
                            </label>
                            <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <User className="h-5 w-5 text-gray-400" />
                                </div>
                                <input
                                    name="username"
                                    type="text"
                                    required
                                    className="h-10 w-full rounded-lg border border-gray-700 bg-gray-900 py-2 pl-10 pr-3 text-sm text-white placeholder-gray-500 transition-colors focus:border-blue-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                                    placeholder={t('login.username_placeholder')}
                                />
                            </div>
                        </div>

                        <div>
                            <label className="mb-2 block text-sm font-medium text-gray-400">
                                {t('login.password')}
                            </label>
                            <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <Lock className="h-5 w-5 text-gray-400" />
                                </div>
                                <input
                                    name="password"
                                    type="password"
                                    required
                                    className="h-10 w-full rounded-lg border border-gray-700 bg-gray-900 py-2 pl-10 pr-3 text-sm text-white placeholder-gray-500 transition-colors focus:border-blue-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                                    placeholder={t('login.password_placeholder')}
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="flex h-10 w-full items-center justify-center rounded-lg border border-transparent px-4 text-sm font-medium text-white bg-blue-600 shadow-sm transition-colors hover:bg-blue-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-gray-800 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {loading ? t('login.signing_in') : t('login.sign_in')}
                        </button>
                    </form>
                </div>
            </div>
        </div>
    )
}
