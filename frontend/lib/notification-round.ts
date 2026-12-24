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
import type { Incident } from './security-types';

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
    /**
     * Optional locked read-modify-write. When present, saves go through it
     * and entries queued into the current file after the round loaded its
     * state (e.g. by the automation) are merged into the result instead of
     * being overwritten.
     */
    updateState?: (
        fn: (state: NotificationStateFile) => NotificationStateFile | null | Promise<NotificationStateFile | null>
    ) => Promise<NotificationStateFile | null>;
    collectSnapshot: (now: number) => Promise<NotificationSnapshot>;
    send: (channel: NotificationChannel, payload: NotificationPayload) => Promise<void>;
    render: (event: NotificationEvent, language: NotificationLanguage) => RenderedNotification;
    /** Pending security incidents of this round (optional, fault-isolated). */
    collectSecurityIncidents?: (now: number) => Promise<Incident[]>;
    /** Marks incidents as handed to the outbox after the state was saved. */
    markSecurityNotified?: (ids: string[], now: number) => Promise<void>;
    config: RoundConfig;
    now: number;
    firstRun: boolean;
}

/**
 * Runs one round. Returns `restored: true` once the restored state was
 * persisted, so the caller can remember that the first-run restore happened.
 */
async function persistState(
    deps: RoundDeps,
    loadedOutboxIds: ReadonlySet<string>,
    next: NotificationStateFile
): Promise<void> {
    if (!deps.updateState) {
        await deps.saveState(next);
        return;
    }
    await deps.updateState(current => {
        // Entries added after this round loaded its state must survive.
        const known = new Set([...loadedOutboxIds, ...next.outbox.map(entry => entry.id)]);
        const extras = current.outbox.filter(entry => !known.has(entry.id));
        return extras.length > 0 ? { ...next, outbox: [...next.outbox, ...extras] } : next;
    });
}

export async function runRound(deps: RoundDeps): Promise<{ restored: boolean }> {
    const state = await deps.loadState();
    const loadedOutboxIds = new Set(state.outbox.map(entry => entry.id));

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

    const events = [...evaluated.events];
    let notifiedIncidentIds: string[] = [];

    // Security incidents are all pending incidents of this round, bundled into
    // one event. A broken security store must never break the notification
    // round, so collection failures are only logged.
    if (deps.config.events.securityIncident && deps.collectSecurityIncidents) {
        try {
            const incidents = await deps.collectSecurityIncidents(deps.now);
            if (incidents.length > 0) {
                notifiedIncidentIds = incidents.map(incident => incident.id);
                events.push({
                    kind: 'securityIncident',
                    incidents: incidents.map(incident => ({
                        type: incident.type,
                        severity: incident.severity,
                        deviceName: incident.deviceName,
                        ip: incident.ip,
                        subject: incident.subject,
                        count: incident.count,
                    })),
                });
            }
        } catch (error) {
            console.warn(
                '[Notifications] Could not collect security incidents:',
                error instanceof Error ? error.message : error
            );
        }
    }

    let sequence = 0;
    const outbox = deps.enqueue({
        outbox: state.outbox,
        events,
        channels: deps.config.channels,
        now: deps.now,
        render: event => {
            const rendered = deps.render(event, deps.config.language);
            const alerting =
                event.kind === 'newDevice' ||
                event.kind === 'securityIncident' ||
                event.kind === 'weeklyReport' ||
                event.kind === 'automationAction';
            return {
                id: `${deps.now}-${sequence++}`,
                kind: event.kind,
                status: alerting ? 'alert' : event.status,
                title: rendered.title,
                message: rendered.message,
                priority: rendered.priority,
                tags: rendered.tags,
                timestamp: deps.now,
            };
        },
    });

    // Persist the outbox before delivering so a crash cannot lose events.
    await persistState(deps, loadedOutboxIds, {
        rules: evaluated.state,
        outbox,
        delivery: state.delivery,
    });
    const restored = deps.firstRun;

    // Save first, then mark, then deliver: a delivery failure must not make the
    // next round enqueue the same incidents again.
    if (notifiedIncidentIds.length > 0 && deps.markSecurityNotified) {
        try {
            await deps.markSecurityNotified(notifiedIncidentIds, deps.now);
        } catch (error) {
            console.warn(
                '[Notifications] Could not mark security incidents:',
                error instanceof Error ? error.message : error
            );
        }
    }

    const delivered = await deps.deliverOutbox({
        outbox,
        delivery: state.delivery,
        send: deps.send,
        now: deps.now,
        language: deps.config.language,
    });

    await persistState(deps, loadedOutboxIds, {
        rules: evaluated.state,
        outbox: delivered.outbox,
        delivery: delivered.delivery,
    });

    return { restored };
}
