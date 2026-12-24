import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';

import { audited, sessionUser } from '@/lib/audited';
import { listBlocks, removeBlock } from '@/lib/response-actions';
import {
    countRealActions,
    buildNextConfig,
    isResponseRulesFileError,
} from '@/lib/response-rules';
import {
    emergencyDisableRules,
    loadResponseRuleLog,
    setAutomationStopFlag,
    loadResponseRules,
    updateResponseRules,
    waitForAutomationIdle,
} from '@/lib/response-automation-runner';

export const dynamic = 'force-dynamic';

function asRecord(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

export async function GET() {
    try {
        const [config, log] = await Promise.all([loadResponseRules(), loadResponseRuleLog()]);
        const counts = countRealActions(log, Date.now());
        let activeAutomaticBlocks = 0;
        try {
            const now = Date.now();
            activeAutomaticBlocks = (await listBlocks()).filter(
                block =>
                    block.createdBy.startsWith('automation:') &&
                    (block.expiresAt === null || block.expiresAt > now)
            ).length;
        } catch {
            // The block list is only a hint for the emergency button.
            activeAutomaticBlocks = 0;
        }
        return NextResponse.json({
            config,
            log: [...log.entries].slice(-100).reverse(),
            nextAllowed: {
                remainingHour: Math.max(0, 3 - counts.hour),
                remainingDay: Math.max(0, 10 - counts.day),
            },
            activeAutomaticBlocks,
        });
    } catch (error) {
        if (isResponseRulesFileError(error) || error instanceof Error) {
            console.error('[API] The response rules file is unreadable');
            return NextResponse.json({ error: 'rules_file_invalid' }, { status: 500 });
        }
        console.error('[API] Failed to read automation config:', error);
        return NextResponse.json({ error: 'Failed to read automation config' }, { status: 500 });
    }
}

export const PUT = audited('automation.config', async function (request: Request) {
    const body = await request.json().catch(() => null);
    if (!asRecord(body)) {
        return NextResponse.json({ error: 'invalid_rules' }, { status: 400 });
    }

    if (asRecord(body)?.emergencyStop === true) {
        // The emergency stop always works: it needs no rules in the request,
        // works when the switch is already off, and repairs a damaged file.
        // Even when writing the config fails, the automatic blocks are still
        // removed and the process-wide stop flag blocks new rounds.
        let config: Awaited<ReturnType<typeof emergencyDisableRules>> | null = null;
        let writeFailed = false;
        try {
            config = await emergencyDisableRules();
        } catch {
            writeFailed = true;
            setAutomationStopFlag();
        }
        await waitForAutomationIdle();
        let removed = 0;
        let failed = 0;
        try {
            for (const block of await listBlocks()) {
                if (!block.createdBy.startsWith('automation:')) continue;
                const result = await removeBlock(block.id);
                if ('removed' in result) removed++;
                else failed++;
            }
        } catch {
            console.error('[API] Emergency stop could not list blocks');
            failed = -1;
        }
        return NextResponse.json({
            success: !writeFailed,
            config,
            removed,
            failed,
            user: await sessionUser(),
        });
    }

    let validationError: string | null = null;
    try {
        const result = await updateResponseRules(current => {
            const next = buildNextConfig(current, body, Date.now(), () => randomUUID());
            if ('error' in next) {
                validationError = next.error;
                return null;
            }
            return next.config;
        });
        if (result === null) {
            // Nothing was saved: report the validation error captured inside
            // the lock instead of re-reading the config.
            return NextResponse.json(
                { error: validationError ?? 'invalid_rules' },
                { status: 400 }
            );
        }
        return NextResponse.json({ success: true, config: result, user: await sessionUser() });
    } catch (error) {
        if (isResponseRulesFileError(error)) {
            console.error('[API] The response rules file is unreadable');
            return NextResponse.json({ error: 'rules_file_invalid' }, { status: 500 });
        }
        console.error('[API] Failed to save automation config');
        return NextResponse.json({ error: 'save_failed' }, { status: 500 });
    }
});
