import { ConflictException, InternalServerErrorException } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import type { ExtractTablesWithRelations } from 'drizzle-orm';
import type { NodePgTransaction } from 'drizzle-orm/node-postgres';

import * as schema from '../../infrastructure/database/schema.js';

type IdempotencyTransaction = NodePgTransaction<
  typeof schema,
  ExtractTablesWithRelations<typeof schema>
>;

interface IdempotencyOptions {
  readonly key: string;
  readonly operation: string;
  readonly actorId: string;
  readonly requestHash: string;
}

export interface IdempotentResult<T = unknown> {
  readonly statusCode: number;
  readonly responseBody: T;
}

type IdempotentHandler<T> = (
  tx: IdempotencyTransaction,
) => Promise<IdempotentResult<T>>;

const IDEMPOTENCY_TTL_HOURS = 24;
const MS_PER_HOUR = 60 * 60 * 1000;
const IDEMPOTENCY_TTL_MS = IDEMPOTENCY_TTL_HOURS * MS_PER_HOUR;
const ADVISORY_LOCK_SEED = 0;
const SINGLE_RECORD_LIMIT = 1;
const ERROR_IDEMPOTENCY_CONFLICT = 'IDEMPOTENCY_CONFLICT';

/**
 * Executes a write operation transactionally with PostgreSQL advisory-lock idempotency.
 * Replays the stored response for matching retries and rejects conflicting payloads with 409.
 */
export async function executeIdempotent<T>(
  tx: IdempotencyTransaction,
  options: IdempotencyOptions,
  handler: IdempotentHandler<T>,
): Promise<IdempotentResult<T>> {
  const { key, operation, actorId, requestHash } = options;

  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtextextended(${key}, ${ADVISORY_LOCK_SEED}))`,
  );

  const [existing] = await tx
    .select()
    .from(schema.idempotencyKeys)
    .where(eq(schema.idempotencyKeys.idempotencyKey, key))
    .limit(SINGLE_RECORD_LIMIT);

  const now = new Date();

  if (existing && existing.expiresAt > now) {
    const sameRequest =
      existing.operation === operation &&
      existing.actorId === actorId &&
      existing.requestHash === requestHash;

    if (!sameRequest) {
      throw new ConflictException({
        code: ERROR_IDEMPOTENCY_CONFLICT,
        message: 'Idempotency key was already used for a different request.',
        details: {},
      });
    }

    if (existing.responseStatus === null) {
      throw new InternalServerErrorException(
        'Idempotency response is incomplete.',
      );
    }

    return {
      statusCode: existing.responseStatus,
      responseBody: existing.responseBody as T,
    };
  }

  if (existing) {
    await tx
      .delete(schema.idempotencyKeys)
      .where(eq(schema.idempotencyKeys.idempotencyKey, key));
  }

  const result = await handler(tx);

  await tx.insert(schema.idempotencyKeys).values({
    idempotencyKey: key,
    operation,
    actorId,
    requestHash,
    responseStatus: result.statusCode,
    responseBody: result.responseBody,
    expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_MS),
  });

  return result;
}
