import { NextResponse } from 'next/server';

import { audited } from '@/lib/audited';
import { loadWazuhConfig } from '@/lib/wazuh-config';
import { createWazuhEnrollmentToken, toWazuhCode } from '@/lib/wazuh-client';
import type { WazuhErrorCode } from '@/lib/wazuh-types';

export const dynamic = 'force-dynamic';

function statusForCode(code: WazuhErrorCode): number {
    if (code === 'not_configured') return 400;
    if (code === 'rate_limited') return 429;
    if (code === 'address_not_in_certificate') return 409;
    return 502;
}

/**
 * Mints one enrollment token. The token is part of this response only:
 * `Cache-Control: no-store`, never stored, never logged, never audited.
 */
export const POST = audited('wazuh.enroll', async function (request: Request) {
    // The request body is empty; the token exists in the response only.
    void request;
    try {
        const config = await loadWazuhConfig();
        if (!config) return NextResponse.json({ error: 'not_configured' }, { status: 400 });

        const enrollment = await createWazuhEnrollmentToken(config);
        return NextResponse.json(enrollment, {
            headers: {
                'Cache-Control': 'no-store, max-age=0',
                Pragma: 'no-cache',
            },
        });
    } catch (error) {
        console.error('[API] Wazuh enrollment token failed');
        const code = toWazuhCode(error);
        return NextResponse.json({ error: code }, { status: statusForCode(code) });
    }
});
