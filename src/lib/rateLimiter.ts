export interface RedisZSetClient {
  zremrangebyscore(key: string, min: number, max: number): Promise<number>;
  zcard(key: string): Promise<number>;
  zadd(key: string, score: number, member: string): Promise<number>;
  expire(key: string, seconds: number): Promise<number>;
}

export interface RateLimitOptions {
  identity: string;
  routePrefix: string;
  limit: number;
  windowMs: number;
  now?: number;
}

export interface RateLimitOutcome {
  allowed: boolean;
  remaining: number;
  retryAfterMs?: number;
}

function buildKey(identity: string, routePrefix: string): string {
  return `rate:${identity}:${routePrefix}`;
}

export async function checkRateLimit(
  redis: RedisZSetClient,
  options: RateLimitOptions,
): Promise<RateLimitOutcome> {
  const { identity, routePrefix, limit, windowMs } = options;
  const now = options.now ?? Date.now();
  const windowStart = now - windowMs;
  const key = buildKey(identity, routePrefix);

  await redis.zremrangebyscore(key, 0, windowStart);
  const currentCount = await redis.zcard(key);

  if (currentCount >= limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterMs: windowMs,
    };
  }

  await redis.zadd(key, now, `${now}-${Math.random()}`);
  await redis.expire(key, Math.ceil(windowMs / 1000));

  return {
    allowed: true,
    remaining: Math.max(limit - currentCount - 1, 0),
  };
}
