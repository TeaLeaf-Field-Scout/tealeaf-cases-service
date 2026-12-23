import { getTableConfig } from 'drizzle-orm/pg-core';
import * as schema from './schema.js';

/** Verifies cases_db schema structure, constraints, sequences, and SQL data-type rules. */
const tables = [
  schema.catalogVersions,
  schema.diseases,
  schema.symptoms,
  schema.diseaseSymptoms,
  schema.catalogDrafts,
  schema.pendingReferrals,
  schema.cases,
  schema.diagnoses,
  schema.followUpPlans,
  schema.caseTimelineEvents,
  schema.outboxEvents,
  schema.processedEvents,
  schema.idempotencyKeys,
];

const tableConfigs = tables.map((table) => getTableConfig(table));

describe('Database schema', () => {
  it('should define all 13 expected tables', () => {
    expect(tableConfigs.map((table) => table.name)).toEqual([
      'catalog_versions',
      'diseases',
      'symptoms',
      'disease_symptoms',
      'catalog_drafts',
      'pending_referrals',
      'cases',
      'diagnoses',
      'follow_up_plans',
      'case_timeline_events',
      'outbox_events',
      'processed_events',
      'idempotency_keys',
    ]);
  });

  it('should export all four business ID sequences', () => {
    expect(schema.caseBusinessIdSeq).toBeDefined();
    expect(schema.diagnosisBusinessIdSeq).toBeDefined();
    expect(schema.diseaseBusinessIdSeq).toBeDefined();
    expect(schema.symptomBusinessIdSeq).toBeDefined();
  });

  it('should define important case columns', () => {
    const columns = getTableConfig(schema.cases).columns.map(
      (column) => column.name,
    );

    expect(columns).toEqual(
      expect.arrayContaining([
        'id',
        'case_id',
        'referral_id',
        'observation_id',
        'estate_id',
        'division_id',
        'status',
        'version',
      ]),
    );
  });

  it('should define important diagnosis columns', () => {
    const columns = getTableConfig(schema.diagnoses).columns.map(
      (column) => column.name,
    );

    expect(columns).toEqual(
      expect.arrayContaining([
        'id',
        'diagnosis_id',
        'case_uuid',
        'confirmed_disease_uuid',
        'catalog_version_pinned',
        'severity',
        'confirmed_symptom_ids',
      ]),
    );
  });

  it('should define foreign keys for disease-symptom relationships', () => {
    const config = getTableConfig(schema.diseaseSymptoms);

    expect(config.foreignKeys).toHaveLength(2);
  });

  it('should define foreign keys for diagnoses', () => {
    const config = getTableConfig(schema.diagnoses);

    expect(config.foreignKeys).toHaveLength(2);
  });

  it('should define expected database indexes', () => {
    expect(getTableConfig(schema.cases).indexes).toHaveLength(2);

    expect(
      getTableConfig(schema.pendingReferrals).indexes,
    ).toHaveLength(1);

    expect(
      getTableConfig(schema.caseTimelineEvents).indexes,
    ).toHaveLength(1);

    expect(
      getTableConfig(schema.outboxEvents).indexes,
    ).toHaveLength(1);
  });

  it('should enforce Estate -> Division hierarchy with no block_id column', () => {
    const caseColumns = getTableConfig(schema.cases).columns.map((c) => c.name);
    const referralColumns = getTableConfig(schema.pendingReferrals).columns.map((c) => c.name);

    expect(caseColumns).not.toContain('block_id');
    expect(referralColumns).not.toContain('block_id');
  });

  it('should avoid fixed-width CHAR columns across all tables', () => {
    const allSqlTypes = tableConfigs.flatMap((cfg) =>
      cfg.columns.map((column) => column.getSQLType().toLowerCase()),
    );

    expect(allSqlTypes.some((type) => type.startsWith('char('))).toBe(false);
  });
});
