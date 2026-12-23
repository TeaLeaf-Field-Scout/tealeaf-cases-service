import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { DATABASE_POOL } from './database.provider.js';
import * as schema from './schema.js';

export const DRIZZLE_DB = 'DRIZZLE_DB';

/** Wraps the PostgreSQL pool with the strongly-typed Drizzle ORM instance for cases_db. */
export const drizzleProvider = {
  provide: DRIZZLE_DB,
  inject: [DATABASE_POOL],
  useFactory: (pool: Pool) => drizzle(pool, { schema }),
};
