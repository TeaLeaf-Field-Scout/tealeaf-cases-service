import { describe, expect, it } from '@jest/globals';
import {
  MASTER_EVENT_VERSION,
  buildMasterEventEnvelope,
} from './event-envelope.util.js';

describe('buildMasterEventEnvelope', () => {
  it('should return exactly the eight master event envelope fields', () => {
    const payload = {
      caseId: 'CASE-001',
      aggregateVersion: 2,
    };

    const envelope = buildMasterEventEnvelope({
      eventId: 'event-001',
      eventType: 'DiagnosisConfirmed',
      occurredAt: '2026-12-31T02:00:00+05:30',
      correlationId: 'correlation-001',
      aggregateId: 'CASE-001',
      aggregateVersion: 2,
      payload,
    });

    expect(envelope).toEqual({
      eventId: 'event-001',
      eventType: 'DiagnosisConfirmed',
      eventVersion: MASTER_EVENT_VERSION,
      occurredAt: '2026-12-30T20:30:00.000Z',
      correlationId: 'correlation-001',
      aggregateId: 'CASE-001',
      aggregateVersion: 2,
      payload,
    });

    expect(Object.keys(envelope)).toHaveLength(8);
  });

  it('should use event version 1', () => {
    expect(MASTER_EVENT_VERSION).toBe(1);
  });

  it('should reject an invalid occurredAt date', () => {
    expect(() =>
      buildMasterEventEnvelope({
        eventId: 'event-001',
        eventType: 'CaseLinked',
        occurredAt: 'invalid-date',
        correlationId: null,
        aggregateId: 'CASE-001',
        aggregateVersion: 1,
        payload: {},
      }),
    ).toThrow(RangeError);
  });
});
