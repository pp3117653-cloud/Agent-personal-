export interface RateLimitCheck {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
  count: number;
}

/**
 * Memory-safe sliding-window rate limiter keyed by client IP or task scope.
 */
export class SlidingWindowRateLimiter {
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly hits = new Map<string, number[]>();

  constructor(maxRequests: number, windowMs: number) {
    this.maxRequests = Math.max(1, Math.floor(maxRequests));
    this.windowMs = Math.max(1000, Math.floor(windowMs));
  }

  check(key: string, now = Date.now()): RateLimitCheck {
    const safeKey = key || 'default';
    const cutoff = now - this.windowMs;
    const recent = (this.hits.get(safeKey) ?? []).filter((ts) => ts > cutoff);

    if (recent.length >= this.maxRequests) {
      this.hits.set(safeKey, recent);
      const oldest = recent[0];
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      return {
        allowed: false,
        remaining: 0,
        retryAfterSec,
        count: recent.length,
      };
    }

    recent.push(now);
    this.hits.set(safeKey, recent);

    // Opportunistically prune stale keys so memory stays bounded.
    if (this.hits.size > 500) {
      for (const [k, list] of this.hits.entries()) {
        if (!list.length || list[list.length - 1] <= cutoff) {
          this.hits.delete(k);
        }
      }
    }

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - recent.length),
      retryAfterSec: 0,
      count: recent.length,
    };
  }

  reset(key?: string): void {
    if (key === undefined) {
      this.hits.clear();
    } else {
      this.hits.delete(key);
    }
  }
}

export interface FailureRecordResult {
  failures: number;
  stopped: boolean;
  maxAllowedBeforeStop: number;
}

/**
 * Circuit breaker that stops a task automatically when it fails MORE than
 * `maxFailures` consecutive times (default: 3 -> stops automatically on failure #4).
 */
export class FailureCircuitBreaker {
  private readonly maxFailures: number;
  private readonly counts = new Map<string, number>();

  constructor(maxFailures = 3) {
    this.maxFailures = Math.max(1, Math.floor(maxFailures));
  }

  recordFailure(taskKey: string): FailureRecordResult {
    const next = (this.counts.get(taskKey) ?? 0) + 1;
    this.counts.set(taskKey, next);
    return {
      failures: next,
      stopped: next > this.maxFailures,
      maxAllowedBeforeStop: this.maxFailures,
    };
  }

  recordSuccess(taskKey: string): void {
    this.counts.delete(taskKey);
  }

  getFailures(taskKey: string): number {
    return this.counts.get(taskKey) ?? 0;
  }

  isStopped(taskKey: string): boolean {
    return this.getFailures(taskKey) > this.maxFailures;
  }

  reset(taskKey: string): void {
    this.counts.delete(taskKey);
  }
}

export function buildAutoStopNotice(failures: number, maxFailures = 3, reason?: string): string {
  const detail = reason ? ` Last error: ${reason}` : '';
  return `Task automatically stopped after failing **${failures} times** (more than ${maxFailures} consecutive failures). This protects your rate limits and prevents repeated wasted requests.${detail}\n\nAdjust your prompt or check your model/API connection, then click **Reset & Unlock** to try again.`;
}
