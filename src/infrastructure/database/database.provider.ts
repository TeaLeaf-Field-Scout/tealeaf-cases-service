import { ConfigService } from '@nestjs/config';
import { Pool } from 'pg';

export const DATABASE_POOL = 'DATABASE_POOL';

const DB_POOL_MAX_CONNECTIONS = 10;
const DB_POOL_IDLE_TIMEOUT_MS = 30_000;
const DB_POOL_CONNECTION_TIMEOUT_MS = 5_000;

/**
 * Creates a bounded PostgreSQL connection pool using least-privilege runtime
 * credentials loaded via ConfigService.
 */
export const databasePoolProvider = {
  provide: DATABASE_POOL,
  inject: [ConfigService],
  useFactory: (configService: ConfigService): Pool =>
    new Pool({
      connectionString: configService.getOrThrow<string>('databaseUrl'),
      max: DB_POOL_MAX_CONNECTIONS,
      idleTimeoutMillis: DB_POOL_IDLE_TIMEOUT_MS,
      connectionTimeoutMillis: DB_POOL_CONNECTION_TIMEOUT_MS,
    }),
};
