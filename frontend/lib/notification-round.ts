// One notification round: restore (first run only), evaluate, persist the
// outbox, deliver and persist the result.
//
// This module must stay importable by `node --test` through Node's type
// stripping: it only uses type-only imports, every side effect is injected.

import type { NotificationChannel, NotificationPayload } from './notification-channels';
import type { NotificationLanguage, RenderedNotification } from './notification-messages';
import type {
    NotificationEvent,
    NotificationSnapshot,
    RuleConfig,
    RuleState,
} from './notification-rules';
import type { NotificationStateFile } from './notification-store';

export interface RoundConfig extends RuleConfig {
    language: NotificationLanguage;
    channels: NotificationChannel[];
}

export interface RoundDeps {
    evaluate: (params: {
        state: RuleState;
        snapshot: NotificationSnapshot;
        config: RuleConfig;
        now: number;
    }) => { state: RuleState; events: NotificationEvent[] };
    restoreState: (raw: unknown) => RuleState;
    enqueue: (params: {
        outbox: NotificationStateFile['outbox'];
        events: NotificationEvent[];
        channels: NotificationChannel[];
        now: number;
        render: (event: NotificationEvent) => NotificationPayload;
        createId?: () => string;
    }) => NotificationStateFile['outbox'];
    deliverOutbox: (params: {
        outbox: NotificationStateFile['outbox'];
        delivery: NotificationStateFile['delivery'];
        send: (channel: NotificationChannel, payload: NotificationPayload) => Promise<void>;
        now: number;
        language: string;
    }) => Promise<{
        outbox: NotificationStateFile['outbox'];
        delivery: NotificationStateFile['delivery'];
    }>;
    loadState: () => Promise<NotificationStateFile>;
    saveState: (state: NotificationStateFile) => Promise<unknown>;
    collectSnapshot: (now: number) => Promise<NotificationSnapshot>;
    send: (channel: NotificationChannel, payload: NotificationPayload) => Promise<void>;
    render: (event: NotificationEvent, language: NotificationLanguage) => RenderedNotification;
    config: RoundConfig;
    now: number;
    firstRun: boolean;
}

/**
 * Runs one round. Returns `restored: true` once the restored state was
 * persisted, so the caller can remember that the first-run restore happened.
 */
export async function runRound(deps: RoundDeps): Promise<{ restored: boolean }> {
    const state = await deps.loadState();

    // restoreState drops conditions that never alerted (a restart must not
    // trigger them immediately). It may only run once per process, otherwise
    // every minute would reset the hold clock and no alert could ever fire.
    const rules = deps.firstRun ? deps.restoreState(state.rules) : state.rules;

    const snapshot = await deps.collectSnapshot(deps.now);

    const evaluated = deps.evaluate({
        state: rules,
        snapshot,
        config: deps.config,
        now: deps.now,
    });

    let sequence = 0;
    const outbox = deps.enqueue({
        outbox: state.outbox,
        events: evaluated.events,
        channels: deps.config.channels,
        now: deps.now,
        render: event => {
            const rendered = deps.render(event, deps.config.language);
            return {
                id: `${deps.now}-${sequence++}`,
                kind: event.kind,
                status: event.kind === 'newDevice' ? 'alert' : event.status,
                title: rendered.title,
                message: rendered.message,
                priority: rendered.priority,
                tags: rendered.tags,
                timestamp: deps.now,
            };
        },
    });

    // Persist the outbox before delivering so a crash cannot lose events.
    await deps.saveState({
        rules: evaluated.state,
        outbox,
        delivery: state.delivery,
    });
    const restored = deps.firstRun;

    const delivered = await deps.deliverOutbox({
        outbox,
        delivery: state.delivery,
        send: deps.send,
        now: deps.now,
        language: deps.config.language,
    });

    await deps.saveState({
        rules: evaluated.state,
        outbox: delivered.outbox,
        delivery: delivered.delivery,
    });

    return { restored };
}
