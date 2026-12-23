import test from 'node:test';
import assert from 'node:assert/strict';

import { createRoundGuard } from '../lib/round-guard.ts';

test('the notification guard is held while a round is enqueueing', () => {
    const guard = createRoundGuard();
    assert.equal(guard.tryAcquire(), true);
    assert.equal(guard.tryAcquire(), false);
    assert.equal(guard.isRunning(), true);
    guard.release();
    assert.equal(guard.isRunning(), false);
    assert.equal(guard.tryAcquire(), true);
    guard.release();
});

test('a second report round cannot run in parallel with the notifier', () => {
    const guard = createRoundGuard();
    assert.equal(guard.tryAcquire(), true);
    // This is what enqueueWeeklyReport returns while the notifier holds it.
    const outcome = guard.tryAcquire() ? 'sent' : 'error';
    assert.equal(outcome, 'error');
    guard.release();
});
