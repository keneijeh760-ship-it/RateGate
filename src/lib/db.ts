import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';

export interface Database {
  api_keys: {
    id: string;
    key_hash: string;
    client_id: string;
    tier: string;
    is_active: boolean;
    created_at: Date;
  };
}

let db: Kysely<Database> | null = null;
let pool: Pool | null = null;

export function getDb(databaseUrl: string): Kysely<Database> {
  if (!db) {
    pool = new Pool({ connectionString: databaseUrl });
    db = new Kysely<Database>({
      dialect: new PostgresDialect({ pool }),
    });
  }
  return db;
}

export async function disconnectDb(): Promise<void> {
  if (db) {
    await db.destroy();
    db = null;
    pool = null;
  }
}

export async function checkDb(database: Kysely<Database>): Promise<boolean> {
  try {
    await database.selectNoFrom((eb) => eb.val(1).as('ok')).execute();
    return true;
  } catch {
    return false;
  }
}
