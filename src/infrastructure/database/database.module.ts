import {
  Inject,
  Injectable,
  Module,
  OnApplicationShutdown,
} from '@nestjs/common';
import { Pool } from 'pg';
import {
  DATABASE_POOL,
  databasePoolProvider,
} from './database.provider.js';
import { DRIZZLE_DB, drizzleProvider } from './drizzle.provider.js';

/** Gracefully drains the PostgreSQL pool when NestJS shuts down. */
@Injectable()
class DatabaseShutdownService implements OnApplicationShutdown {
  constructor(
    @Inject(DATABASE_POOL)
    private readonly pool: Pool,
  ) {}

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}

/** Provides the isolated PostgreSQL/Drizzle persistence layer for tealeaf-cases-backend. */
@Module({
  providers: [databasePoolProvider, drizzleProvider, DatabaseShutdownService],
  exports: [DRIZZLE_DB],
})
export class DatabaseModule {}
