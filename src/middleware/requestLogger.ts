import { Request, Response, NextFunction } from 'express';
import pino from 'pino';

const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
});

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  req.startTime = Date.now();

  res.on('finish', () => {
    const latencyMs = Date.now() - (req.startTime ?? Date.now());
    logger.info({
      clientId: req.client?.clientId ?? req.ip ?? 'anonymous',
      method: req.method,
      path: req.path,
      status: res.statusCode,
      latencyMs,
      rateLimited: req.rateLimited ?? false,
      requestId: req.requestId,
    });
  });

  next();
}

export { logger };
