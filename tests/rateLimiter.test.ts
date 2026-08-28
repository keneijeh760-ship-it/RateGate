import { describe, it, expect, vi, beforeEach } from 'vitest';
import { checkRateLimit, RedisZSetClient } from '../src/lib/rateLimiter';

function createMockRedis(initialCount = 0): RedisZSetClient {
  const store = new Map<string, Set<{ score: number; member: string }>>();

  return {
    zremrangebyscore: vi.fn(async (key: string, min: number, max: number) => {
      const entries = store.get(key);
      if (!entries) return 0;
      let removed = 0;
      for (const entry of [...entries]) {
        if (entry.score >= min && entry.score <= max) {
          entries.delete(entry);
          removed++;
        }
      }
      return removed;
    }),
    zcard: vi.fn(async (key: string) => store.get(key)?.size ?? initialCount),
    zadd: vi.fn(async (key: string, score: number, member: string) => {
      if (!store.has(key)) store.set(key, new Set());
      store.get(key)!.add({ score, member });
      return 1;
    }),
    expire: vi.fn(async () => 1),
  };
}

describe('checkRateLimit', () => {
  let redis: RedisZSetClient;

  beforeEach(() => {
    redis = createMockRedis();
  });

  it('allows requests under the limit', async () => {
    const result = await checkRateLimit(redis, {
      identity: 'client-1',
      routePrefix: '/api/users',
      limit: 5,
      windowMs: 60_000,
      now: 1_000_000,
    });

    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(4);
  });

  it('denies requests at the limit', async () => {
    redis = createMockRedis(5);

    const result = await checkRateLimit(redis, {
      identity: 'client-1',
      routePrefix: '/api/users',
      limit: 5,
      windowMs: 60_000,
      now: 1_000_000,
    });

    expect(result.allowed).toBe(false);
    expect(result.remaining).toBe(0);
    expect(result.retryAfterMs).toBe(60_000);
  });

  it('removes expired entries before counting', async () => {
    const result = await checkRateLimit(redis, {
      identity: 'client-1',
      routePrefix: '/api/users',
      limit: 2,
      windowMs: 60_000,
      now: 120_000,
    });

    expect(redis.zremrangebyscore).toHaveBeenCalledWith(
      'rate:client-1:/api/users',
      0,
      60_000,
    );
    expect(result.allowed).toBe(true);
  });

  it('uses separate keys per identity and route', async () => {
    await checkRateLimit(redis, {
      identity: 'client-a',
      routePrefix: '/api/users',
      limit: 10,
      windowMs: 60_000,
    });

    await checkRateLimit(redis, {
      identity: 'client-b',
      routePrefix: '/api/orders',
      limit: 10,
      windowMs: 60_000,
    });

    expect(redis.zadd).toHaveBeenCalledWith(
      'rate:client-a:/api/users',
      expect.any(Number),
      expect.any(String),
    );
    expect(redis.zadd).toHaveBeenCalledWith(
      'rate:client-b:/api/orders',
      expect.any(Number),
      expect.any(String),
    );
  });
});
