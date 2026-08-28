import { describe, it, expect } from 'vitest';
import { parseRoutesConfig, resolveRoute } from '../src/config/routes';

const routesJson = JSON.stringify([
  { prefix: '/api/users', upstream: 'http://users:4001' },
  { prefix: '/api/orders', upstream: 'http://orders:4002' },
  { prefix: '/api/users/admin', upstream: 'http://users-admin:4003' },
]);

describe('parseRoutesConfig', () => {
  it('parses valid route configuration', () => {
    const routes = parseRoutesConfig(routesJson);
    expect(routes).toHaveLength(3);
    expect(routes[0].prefix).toBe('/api/users');
  });

  it('throws on invalid JSON', () => {
    expect(() => parseRoutesConfig('not-json')).toThrow('ROUTES_CONFIG must be valid JSON');
  });

  it('throws on empty array', () => {
    expect(() => parseRoutesConfig('[]')).toThrow('ROUTES_CONFIG must be a non-empty array');
  });

  it('throws on malformed route entry', () => {
    expect(() => parseRoutesConfig('[{"prefix":"/api"}]')).toThrow(
      'ROUTES_CONFIG[0] must have string prefix and upstream',
    );
  });
});

describe('resolveRoute', () => {
  const routes = parseRoutesConfig(routesJson);

  it('matches exact prefix', () => {
    const route = resolveRoute('/api/users', routes);
    expect(route?.upstream).toBe('http://users:4001');
  });

  it('matches nested paths', () => {
    const route = resolveRoute('/api/users/42', routes);
    expect(route?.upstream).toBe('http://users:4001');
  });

  it('prefers longest prefix match', () => {
    const route = resolveRoute('/api/users/admin/settings', routes);
    expect(route?.upstream).toBe('http://users-admin:4003');
  });

  it('returns null for unknown routes', () => {
    const route = resolveRoute('/api/products', routes);
    expect(route).toBeNull();
  });
});
