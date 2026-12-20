import mongoose from 'mongoose';
import { InMemoryRateLimitStore, type RateLimitStore } from '../../middleware/rateLimiter';
import type { RateLimitDoc } from './models';

/**
 * MongoDB-backed rate-limit store using the native collection handle (avoids
 * Mongoose generic overload overhead in TypeScript) with transparent fallback
 * to in-memory counters when MongoDB is unavailable (SDS Table 13 & Table 83).
 */
export class MongoRateLimitStore implements RateLimitStore {
  private readonly fallback = new InMemoryRateLimitStore();

  private isConnected(): boolean {
    return mongoose.connection.readyState === 1;
  }

  private getCollection() {
    return mongoose.connection.collection<RateLimitDoc>('rate_limits');
  }

  async increment(
    key: string,
    windowMs: number,
    now: number = Date.now(),
  ): Promise<{ count: number; resetAt: number }> {
    if (!this.isConnected()) {
      return this.fallback.increment(key, windowMs, now);
    }
    try {
      const col = this.getCollection();
      const nowDate = new Date(now);
      const expiresAt = new Date(now + windowMs);

      const updated = await col.findOneAndUpdate(
        { _id: key, expiresAt: { $gt: nowDate } },
        { $inc: { count: 1 } },
        { returnDocument: 'after' },
      );

      if (updated) {
        return { count: updated.count, resetAt: updated.expiresAt.getTime() };
      }

      const fresh = await col.findOneAndUpdate(
        { _id: key },
        { $set: { count: 1, expiresAt } },
        { upsert: true, returnDocument: 'after' },
      );

      return {
        count: fresh?.count ?? 1,
        resetAt: fresh?.expiresAt.getTime() ?? expiresAt.getTime(),
      };
    } catch {
      return this.fallback.increment(key, windowMs, now);
    }
  }

  async get(key: string, now: number = Date.now()): Promise<{ count: number; resetAt: number } | null> {
    if (!this.isConnected()) {
      return this.fallback.get(key, now);
    }
    try {
      const doc = await this.getCollection().findOne({ _id: key });
      if (!doc || doc.expiresAt.getTime() <= now) {
        return null;
      }
      return { count: doc.count, resetAt: doc.expiresAt.getTime() };
    } catch {
      return this.fallback.get(key, now);
    }
  }

  async setBlock(key: string, durationMs: number, now: number = Date.now()): Promise<number> {
    const until = now + durationMs;
    if (!this.isConnected()) {
      return this.fallback.setBlock(key, durationMs, now);
    }
    try {
      const blockKey = `block:${key}`;
      await this.getCollection().updateOne(
        { _id: blockKey },
        { $set: { count: 1, blockUntil: new Date(until), expiresAt: new Date(until) } },
        { upsert: true },
      );
      return until;
    } catch {
      return this.fallback.setBlock(key, durationMs, now);
    }
  }

  async getBlockUntil(key: string, now: number = Date.now()): Promise<number | null> {
    if (!this.isConnected()) {
      return this.fallback.getBlockUntil(key, now);
    }
    try {
      const blockKey = `block:${key}`;
      const doc = await this.getCollection().findOne({ _id: blockKey });
      if (!doc?.blockUntil || doc.blockUntil.getTime() <= now) {
        return null;
      }
      return doc.blockUntil.getTime();
    } catch {
      return this.fallback.getBlockUntil(key, now);
    }
  }

  async reset(key: string): Promise<void> {
    await this.fallback.reset(key);
    if (!this.isConnected()) {
      return;
    }
    try {
      await this.getCollection().deleteMany({ _id: { $in: [key, `block:${key}`] } });
    } catch {
      // Ignore transient cleanup failure; TTL handles expiration.
    }
  }
}
