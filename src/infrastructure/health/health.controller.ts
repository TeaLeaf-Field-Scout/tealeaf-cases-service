import {
  Controller,
  Get,
  Inject,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { sql } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DRIZZLE_DB } from '../database/drizzle.provider.js';
import * as schema from '../database/schema.js';

const HEALTH_STATUS_OK = 'ok';
const DATABASE_CONNECTED = 'connected';
const DATABASE_UNAVAILABLE_CODE = 'service.database_unavailable';

/** Exposes separate liveness and database readiness probes for gateway and container checks. */
@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    @Inject(DRIZZLE_DB)
    private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  @Get('live')
  @ApiOperation({ summary: 'Process liveness check' })
  @ApiResponse({ status: 200, description: 'Service process is running' })
  checkLiveness() {
    return {
      status: HEALTH_STATUS_OK,
      message: 'Application is running',
    };
  }

  @Get('ready')
  @ApiOperation({ summary: 'Database readiness check (SELECT 1)' })
  @ApiResponse({ status: 200, description: 'Database connection is ready' })
  @ApiResponse({ status: 503, description: 'Database is unavailable' })
  async checkReadiness() {
    try {
      await this.db.execute(sql`SELECT 1`);
      return {
        status: HEALTH_STATUS_OK,
        database: DATABASE_CONNECTED,
      };
    } catch {
      throw new ServiceUnavailableException({
        code: DATABASE_UNAVAILABLE_CODE,
        message: 'Database readiness check failed',
      });
    }
  }
}
