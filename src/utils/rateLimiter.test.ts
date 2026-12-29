import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  FailureCircuitBreaker,
  SlidingWindowRateLimiter,
  buildAutoStopNotice,
} from './rateLimiter';

describe('rateLimiter & failure circuit breaker', () => {
  it('enforces sliding window rate limits and recovers after window elapses', () => {
    const limiter = new SlidingWindowRateLimiter(3, 60_000);
    const t0 = 1_000_000;

    assert.equal(limiter.check('ip-1', t0).allowed, true);
    assert.equal(limiter.check('ip-1', t0 + 100).allowed, true);
    const third = limiter.check('ip-1', t0 + 200);
    assert.equal(third.allowed, true);
    assert.equal(third.remaining, 0);

    const blocked = limiter.check('ip-1', t0 + 300);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSec >= 59);

    // Different key is unaffected
    assert.equal(limiter.check('ip-2', t0 + 300).allowed, true);

    // After window passes, requests are allowed again
    const recovered = limiter.check('ip-1', t0 + 61_000);
    assert.equal(recovered.allowed, true);
  });

  it('stops a task automatically only after failing more than 3 consecutive times', () => {
    const breaker = new FailureCircuitBreaker(3);

    const f1 = breaker.recordFailure('task-a');
    assert.equal(f1.failures, 1);
    assert.equal(f1.stopped, false);

    const f2 = breaker.recordFailure('task-a');
    assert.equal(f2.failures, 2);
    assert.equal(f2.stopped, false);

    const f3 = breaker.recordFailure('task-a');
    assert.equal(f3.failures, 3);
    assert.equal(f3.stopped, false);

    const f4 = breaker.recordFailure('task-a');
    assert.equal(f4.failures, 4);
    assert.equal(f4.stopped, true);
    assert.equal(breaker.isStopped('task-a'), true);

    // Other tasks remain unaffected
    assert.equal(breaker.isStopped('task-b'), false);

    // Reset unlocks the task
    breaker.reset('task-a');
    assert.equal(breaker.isStopped('task-a'), false);
    assert.equal(breaker.getFailures('task-a'), 0);
  });

  it('resets consecutive failure counter on success', () => {
    const breaker = new FailureCircuitBreaker(3);
    breaker.recordFailure('task-x');
    breaker.recordFailure('task-x');
    breaker.recordFailure('task-x');
    breaker.recordSuccess('task-x');
    const afterSuccess = breaker.recordFailure('task-x');
    assert.equal(afterSuccess.failures, 1);
    assert.equal(afterSuccess.stopped, false);
  });

  it('builds a clear plain-language auto-stop chat notice', () => {
    const msg = buildAutoStopNotice(4, 3, 'HTTP 503 Service Unavailable');
    assert.match(msg, /4 times/);
    assert.match(msg, /more than 3/);
    assert.match(msg, /HTTP 503 Service Unavailable/);
    assert.match(msg, /Reset & Unlock/);
  });
});
