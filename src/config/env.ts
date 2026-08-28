import { AppConfig, RouteConfig } from '../types';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function parseRoutesConfig(raw: string): RouteConfig[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('ROUTES_CONFIG must be valid JSON');
  }

  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('ROUTES_CONFIG must be a non-empty array');
  }

  return parsed.map((route, index) => {
    if (
      typeof route !== 'object' ||
      route === null ||
      typeof (route as RouteConfig).prefix !== 'string' ||
      typeof (route as RouteConfig).upstream !== 'string'
    ) {
      throw new Error(`ROUTES_CONFIG[${index}] must have string prefix and upstream`);
    }
    return route as RouteConfig;
  });
}

function parseTierLimits(raw: string | undefined, defaultLimit: number): Record<string, number> {
  if (!raw) {
    return { default: defaultLimit };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('TIER_LIMITS must be valid JSON');
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('TIER_LIMITS must be a JSON object');
  }

  const limits: Record<string, number> = {};
  for (const [tier, limit] of Object.entries(parsed)) {
    if (typeof limit !== 'number' || limit <= 0) {
      throw new Error(`TIER_LIMITS.${tier} must be a positive number`);
    }
    limits[tier] = limit;
  }

  if (!limits.default) {
    limits.default = defaultLimit;
  }

  return limits;
}

export function loadConfig(): AppConfig {
  const defaultRateLimit = Number(process.env.DEFAULT_RATE_LIMIT ?? '100');
  const rateLimitWindowMs = Number(process.env.RATE_LIMIT_WINDOW_MS ?? '60000');

  if (!Number.isFinite(defaultRateLimit) || defaultRateLimit <= 0) {
    throw new Error('DEFAULT_RATE_LIMIT must be a positive number');
  }

  if (!Number.isFinite(rateLimitWindowMs) || rateLimitWindowMs <= 0) {
    throw new Error('RATE_LIMIT_WINDOW_MS must be a positive number');
  }

  return {
    port: Number(process.env.PORT ?? '3000'),
    redisUrl: requireEnv('REDIS_URL'),
    databaseUrl: requireEnv('DATABASE_URL'),
    routes: parseRoutesConfig(requireEnv('ROUTES_CONFIG')),
    defaultRateLimit,
    rateLimitWindowMs,
    apiKeyHeader: process.env.API_KEY_HEADER ?? 'X-API-Key',
    tierLimits: parseTierLimits(process.env.TIER_LIMITS, defaultRateLimit),
  };
}
