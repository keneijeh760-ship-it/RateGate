import { Request, Response } from 'express';
import { Kysely } from 'kysely';
import Redis from 'ioredis';
import { AppConfig } from '../types';
import { Database } from '../lib/db';
import { checkRedis } from '../lib/redis';
import { checkDb } from '../lib/db';

interface UpstreamStatus {
  prefix: string;
  upstream: string;
  reachable: boolean;
}

async function checkUpstream(upstream: string): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    const healthUrl = new URL('/health', upstream);
    const response = await fetch(healthUrl, {
      method: 'GET',
      signal: controller.signal,
    });
    clearTimeout(timeout);
    return response.ok;
  } catch {
    return false;
  }
}

export function createHealthHandler(
  redis: Redis,
  database: Kysely<Database>,
  config: AppConfig,
) {
  return async (_req: Request, res: Response): Promise<void> => {
    const [redisOk, postgresOk, upstreamResults] = await Promise.all([
      checkRedis(redis),
      checkDb(database),
      Promise.all(
        config.routes.map(async (route) => ({
          prefix: route.prefix,
          upstream: route.upstream,
          reachable: await checkUpstream(route.upstream),
        })),
      ),
    ]);

    const upstreamsReachable = upstreamResults.every((u) => u.reachable);
    const healthy = redisOk && postgresOk && upstreamsReachable;

    res.status(healthy ? 200 : 503).json({
      status: healthy ? 'ok' : 'degraded',
      redis: redisOk ? 'ok' : 'unavailable',
      postgres: postgresOk ? 'ok' : 'unavailable',
      upstreams: upstreamResults.reduce<Record<string, UpstreamStatus>>((acc, upstream) => {
        acc[upstream.prefix] = upstream;
        return acc;
      }, {}),
    });
  };
}
