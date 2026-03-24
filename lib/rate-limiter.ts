interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterMs?: number;
}

interface RateLimiterConfig {
  maxRequests: number;
  windowMs: number;
}

interface WindowEntry {
  count: number;
  windowStart: number;
}

export class RateLimiter {
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly store = new Map<string, WindowEntry>();

  constructor({ maxRequests, windowMs }: RateLimiterConfig) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  check(ip: string): RateLimitResult {
    const now = Date.now();

    // Evict expired entries to prevent unbounded memory growth
    for (const [key, val] of this.store) {
      if (now - val.windowStart >= this.windowMs) {
        this.store.delete(key);
      }
    }

    const entry = this.store.get(ip);

    if (!entry || now - entry.windowStart >= this.windowMs) {
      // New window
      this.store.set(ip, { count: 1, windowStart: now });
      return { allowed: true, remaining: this.maxRequests - 1 };
    }

    if (entry.count >= this.maxRequests) {
      const retryAfterMs = this.windowMs - (now - entry.windowStart);
      return { allowed: false, remaining: 0, retryAfterMs };
    }

    entry.count += 1;
    return { allowed: true, remaining: this.maxRequests - entry.count };
  }
}
