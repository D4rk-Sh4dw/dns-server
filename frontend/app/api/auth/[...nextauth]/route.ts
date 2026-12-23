import NextAuth from "next-auth"
import CredentialsProvider from "next-auth/providers/credentials"
import { randomUUID } from "node:crypto"

import { appendAudit } from "@/lib/audit-log"
import {
    checkLogin,
    clientIpFromHeaders,
    getLoginGuardState,
    guardKey,
    recordFailure,
    recordSuccess,
    verifyCredentials,
} from "@/lib/login-guard"
import { getDefaultSecurityConfig, loadSecurityConfig } from "@/lib/security-config"
import { restoreDetectorState } from "@/lib/security-rules"
import { applyFindings, updateSecurityState } from "@/lib/security-store"

const authDisabled = process.env.AUTH_DISABLED === "true";

async function writeLoginAudit(params: {
    action: "auth.login" | "auth.login_failed"
    ip: string
    user: string
    status: number
    ok: boolean
}): Promise<void> {
    try {
        await appendAudit({
            id: randomUUID(),
            time: Date.now(),
            user: params.user,
            ip: params.ip,
            action: params.action,
            method: "POST",
            status: params.status,
            ok: params.ok,
            summary: {},
        })
    } catch (error) {
        // Auditing must never change the login result.
        console.error("[auth] Failed to append audit entry:", error)
    }
}

async function reportLoginAttack(ip: string, failures: number): Promise<void> {
    try {
        const config = await loadSecurityConfig().catch(() => getDefaultSecurityConfig())
        const now = Date.now()
        await updateSecurityState(restoreDetectorState, state =>
            applyFindings({
                state,
                findings: [
                    {
                        type: "loginAttack",
                        severity: "high",
                        deviceKey: `ip:${ip}`,
                        deviceName: ip,
                        ip,
                        subject: "dashboard-login",
                        details: { failures },
                        timeMs: now,
                        // The first finding covers the five attempts of the lock.
                        count: failures === 5 ? 5 : 1,
                    },
                ],
                newDomains: [],
                retentionDays: config.retentionDays,
                now,
                createId: () => randomUUID(),
            })
        )
    } catch (error) {
        // Incident reporting must never change the login result.
        console.error("[auth] Failed to report login attack:", error)
    }
}

const handler = NextAuth({
    providers: authDisabled
        ? [
            CredentialsProvider({
                id: "no-auth",
                name: "No Authentication",
                credentials: {},
                async authorize() {
                    return { id: "1", name: "admin", email: "admin@local" }
                }
            })
        ]
        : [
            CredentialsProvider({
                name: "Credentials",
                credentials: {
                    username: { label: "Username", type: "text" },
                    password: { label: "Password", type: "password" }
                },
                async authorize(credentials, req) {
                    const ip = clientIpFromHeaders(
                        req?.headers as Record<string, unknown> | undefined
                    )
                    const key = guardKey(ip)
                    const state = getLoginGuardState()
                    const now = Date.now()

                    const guard = checkLogin(state, key, now)
                    if (!guard.allowed) {
                        // Rejected before the password is checked.
                        throw new Error("LOCKED")
                    }

                    const adminUser = process.env.ADMIN_USER
                    const adminPassword = process.env.ADMIN_PASSWORD

                    if (
                        !verifyCredentials(credentials, {
                            user: adminUser,
                            password: adminPassword,
                        })
                    ) {
                        const result = recordFailure(state, key, now)
                        // No entered username or password: people type passwords
                        // into the username field.
                        await writeLoginAudit({
                            action: "auth.login_failed",
                            ip,
                            user: "anonymous",
                            status: 401,
                            ok: false,
                        })
                        if (result.failures >= 5) {
                            await reportLoginAttack(ip, result.failures)
                        }
                        return null
                    }

                    recordSuccess(state, key)
                    await writeLoginAudit({
                        action: "auth.login",
                        ip,
                        user: String(adminUser),
                        status: 200,
                        ok: true,
                    })
                    return { id: "1", name: String(adminUser), email: "admin@example.com" }
                }
            })
        ],
    pages: {
        signIn: "/login",
    },
    secret: process.env.AUTH_SECRET,
})

export { handler as GET, handler as POST }
