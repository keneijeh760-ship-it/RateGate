import { Request } from 'express';

export interface RouteConfig {
  prefix: string;
  upstream: string;
}

export interface ApiClient {
  clientId: string;
  tier: string;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterMs?: number;
}

export interface AppConfig {
  port: number;
  redisUrl: string;
  databaseUrl: string;
  routes: RouteConfig[];
  defaultRateLimit: number;
  rateLimitWindowMs: number;
  apiKeyHeader: string;
  tierLimits: Record<string, number>;
}

declare global {
  namespace Express {
    interface Request {
      client?: ApiClient;
      rateLimited?: boolean;
      requestId?: string;
      startTime?: number;
    }
  }
}

export type AuthenticatedRequest = Request & {
  client?: ApiClient;
};
