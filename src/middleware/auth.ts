import { Request, Response, NextFunction } from 'express';
import { createHash } from 'crypto';
import { Kysely } from 'kysely';
import { AppConfig } from '../types';
import { Database } from '../lib/db';

function hashApiKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

export function createAuthMiddleware(database: Kysely<Database>, config: AppConfig) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const apiKey = req.header(config.apiKeyHeader);

    if (!apiKey) {
      next();
      return;
    }

    const keyHash = hashApiKey(apiKey);
    const record = await database
      .selectFrom('api_keys')
      .select(['client_id', 'tier', 'is_active'])
      .where('key_hash', '=', keyHash)
      .executeTakeFirst();

    if (!record) {
      next();
      return;
    }

    if (!record.is_active) {
      res.status(401).json({ error: 'api_key_inactive' });
      return;
    }

    req.client = {
      clientId: record.client_id,
      tier: record.tier,
    };

    next();
  };
}
