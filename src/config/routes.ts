import { RouteConfig } from '../types';

export function parseRoutesConfig(raw: string): RouteConfig[] {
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

export function resolveRoute(path: string, routes: RouteConfig[]): RouteConfig | null {
  const matches = routes
    .filter((route) => path === route.prefix || path.startsWith(`${route.prefix}/`))
    .sort((a, b) => b.prefix.length - a.prefix.length);

  return matches[0] ?? null;
}
