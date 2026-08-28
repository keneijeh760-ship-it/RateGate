import { Request, Response, NextFunction } from 'express';
import Redis from 'ioredis';
import { AppConfig } from '../types';
import { resolveRoute } from '../config/routes';
import { checkRateLimit } from '../lib/rateLimiter';

export function createRateLimitMiddleware(redis: Redis, config: AppConfig) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const route = resolveRoute(req.path, config.routes);
    if (!route) {
      next();
      return;
    }

    const identity = req.client?.clientId ?? req.ip ?? 'unknown';
    const tier = req.client?.tier ?? 'default';
    const limit = config.tierLimits[tier] ?? config.defaultRateLimit;

    const result = await checkRateLimit(redis, {
      identity,
      routePrefix: route.prefix,
      limit,
      windowMs: config.rateLimitWindowMs,
    });

    res.setHeader('X-RateLimit-Limit', String(limit));
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));

    if (!result.allowed) {
      req.rateLimited = true;
      if (result.retryAfterMs) {
        res.setHeader('Retry-After', String(Math.ceil(result.retryAfterMs / 1000)));
      }
      res.status(429).json({ error: 'rate_limit_exceeded' });
      return;
    }

    next();
  };
}
