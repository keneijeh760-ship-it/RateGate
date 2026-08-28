import { Request, Response } from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { v4 as uuidv4 } from 'uuid';
import { AppConfig } from '../types';
import { resolveRoute } from '../config/routes';

export function createProxyHandler(config: AppConfig) {
  return (req: Request, res: Response): void => {
    const route = resolveRoute(req.path, config.routes);

    if (!route) {
      res.status(404).json({ error: 'route_not_found' });
      return;
    }

    const requestId = req.requestId ?? uuidv4();
    req.requestId = requestId;

    const proxy = createProxyMiddleware({
      target: route.upstream,
      changeOrigin: true,
      on: {
        proxyReq: (proxyReq, incomingReq) => {
          const req = incomingReq as Request;
          const clientIp = req.socket.remoteAddress ?? 'unknown';
          proxyReq.setHeader('X-Forwarded-For', clientIp);
          proxyReq.setHeader('X-Request-Id', requestId);
          if (req.client) {
            proxyReq.setHeader('X-Client-Id', req.client.clientId);
          }
        },
        error: (_err, _req, proxyRes) => {
          if ('writeHead' in proxyRes && typeof proxyRes.writeHead === 'function') {
            proxyRes.writeHead(502, { 'Content-Type': 'application/json' });
            proxyRes.end(JSON.stringify({ error: 'upstream_unavailable' }));
          }
        },
      },
    });

    proxy(req, res, () => {
      res.status(502).json({ error: 'proxy_error' });
    });
  };
}
