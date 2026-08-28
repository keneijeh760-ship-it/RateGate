import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { loadConfig } from './config/env';
import { getRedis, connectRedis, disconnectRedis } from './lib/redis';
import { getDb, disconnectDb } from './lib/db';
import { createHealthHandler } from './routes/health';
import { createProxyHandler } from './routes/proxy';
import { createAuthMiddleware } from './middleware/auth';
import { createRateLimitMiddleware } from './middleware/rateLimit';
import { requestLogger } from './middleware/requestLogger';

async function main(): Promise<void> {
  const config = loadConfig();
  const redis = getRedis(config.redisUrl);
  const database = getDb(config.databaseUrl);

  await connectRedis(redis);

  const app = express();
  app.set('trust proxy', true);

  app.use((req, _res, next) => {
    req.requestId = uuidv4();
    next();
  });

  app.use(requestLogger);
  app.get('/health', createHealthHandler(redis, database, config));
  app.use(createAuthMiddleware(database, config));
  app.use(createRateLimitMiddleware(redis, config));
  app.all('*', createProxyHandler(config));

  const server = app.listen(config.port, () => {
    console.log(`RateGate listening on port ${config.port}`);
  });

  const shutdown = async (signal: string) => {
    console.log(`Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      await disconnectRedis();
      await disconnectDb();
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

main().catch((error: unknown) => {
  console.error('Failed to start RateGate:', error);
  process.exit(1);
});
