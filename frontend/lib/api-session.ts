// Session check for the sensors API routes.
//
// The middleware already protects every page and API route; this explicit check
// keeps the sensitive endpoints safe even if the matcher is ever changed.

import { getServerSession } from 'next-auth/next';

export async function hasSession(): Promise<boolean> {
    if (process.env.AUTH_DISABLED === 'true') return true;
    try {
        const session = await getServerSession();
        return session !== null && session !== undefined;
    } catch {
        return false;
    }
}

export const NO_STORE_HEADERS = {
    'Cache-Control': 'no-store, max-age=0',
} as const;
