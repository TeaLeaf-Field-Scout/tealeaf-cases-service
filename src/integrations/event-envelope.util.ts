
export const MASTER_EVENT_VERSION = 1;

export type MasterEventEnvelope<TPayload> = {
  readonly eventId: string;
  readonly eventType: string;
  readonly eventVersion: number;
  readonly occurredAt: string;
  readonly correlationId: string | null;
  readonly aggregateId: string;
  readonly aggregateVersion: number;
  readonly payload: TPayload;
};

export type BuildMasterEventEnvelopeInput<TPayload> = {
  readonly eventId: string;
  readonly eventType: string;
  readonly occurredAt: string | Date;
  readonly correlationId: string | null;
  readonly aggregateId: string;
  readonly aggregateVersion: number;
  readonly payload: TPayload;
};

export function buildMasterEventEnvelope<TPayload>(
  input: BuildMasterEventEnvelopeInput<TPayload>,
): MasterEventEnvelope<TPayload> {
  const occurredAt = new Date(input.occurredAt);

  if (Number.isNaN(occurredAt.getTime())) {
    throw new RangeError('occurredAt must be a valid date.');
  }

  return {
    eventId: input.eventId,
    eventType: input.eventType,
    eventVersion: MASTER_EVENT_VERSION,
    occurredAt: occurredAt.toISOString(),
    correlationId: input.correlationId,
    aggregateId: input.aggregateId,
    aggregateVersion: input.aggregateVersion,
    payload: input.payload,
  };
}
