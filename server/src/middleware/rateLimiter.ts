/**
 * Shared rate-limit store interface.
 * Production uses MongoDB `rate_limits` collection with TTL indexes (SDS Table 60)
 * and falls back gracefully to in-memory counters if MongoDB is unavailable (SDS Table 13).
 */
export interface RateLimitStore {
  increment(key: string, windowMs: number, now?: number): Promise<{ count: number; resetAt: number }>;
  get(key: string, now?: number): Promise<{ count: number; resetAt: number } | null>;
  setBlock(key: string, durationMs: number, now?: number): Promise<number>;
  getBlockUntil(key: string, now?: number): Promise<number | null>;
  reset(key: string): Promise<void>;
}

interface CounterEntry {
  count: number;
  resetAt: number;
}

export class InMemoryRateLimitStore implements RateLimitStore {
  private readonly counters = new Map<string, CounterEntry>();
  private readonly blocks = new Map<string, number>();

  async increment(
    key: string,
    windowMs: number,
    now: number = Date.now(),
  ): Promise<{ count: number; resetAt: number }> {
    const existing = this.counters.get(key);
    if (!existing || existing.resetAt <= now) {
      const entry = { count: 1, resetAt: now + windowMs };
      this.counters.set(key, entry);
      return entry;
    }
    existing.count += 1;
    return { count: existing.count, resetAt: existing.resetAt };
  }

  async get(key: string, now: number = Date.now()): Promise<{ count: number; resetAt: number } | null> {
    const existing = this.counters.get(key);
    if (!existing || existing.resetAt <= now) {
      this.counters.delete(key);
      return null;
    }
    return { count: existing.count, resetAt: existing.resetAt };
  }

  async setBlock(key: string, durationMs: number, now: number = Date.now()): Promise<number> {
    const until = now + durationMs;
    this.blocks.set(key, until);
    return until;
  }

  async getBlockUntil(key: string, now: number = Date.now()): Promise<number | null> {
    const until = this.blocks.get(key);
    if (!until || until <= now) {
      this.blocks.delete(key);
      return null;
    }
    return until;
  }

  async reset(key: string): Promise<void> {
    this.counters.delete(key);
    this.blocks.delete(key);
  }
}
