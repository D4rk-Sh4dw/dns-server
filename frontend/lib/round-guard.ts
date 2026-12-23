// A tiny non-reentrant guard for background rounds that share one state file.
//
// The notifier and the weekly report both read-modify-write the notification
// state. Without one shared guard one round could overwrite the other's outbox.

export interface RoundGuard {
    /** Returns false when another round already holds the guard. */
    tryAcquire(): boolean;
    release(): void;
    isRunning(): boolean;
}

export function createRoundGuard(): RoundGuard {
    let running = false;
    return {
        tryAcquire() {
            if (running) return false;
            running = true;
            return true;
        },
        release() {
            running = false;
        },
        isRunning() {
            return running;
        },
    };
}
