import { config } from 'dotenv';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '../src/infrastructure/database/schema.js';

/** Override .env so seeding always runs with migrator credentials from .env.migration. */
config({ path: '.env.migration', override: true });

const SEED_POOL_MAX = 5;
const SEED_CONNECTION_TIMEOUT_MS = 5_000;
const ACTIVE_CATALOG_VERSION = 2;
const DEFAULT_EXPERT_ID = 'USR-005';
const CATALOG_PUBLISHED_AT = new Date('2026-10-01T08:30:00+05:30');
const PENDING_REFERRAL_CREATED_AT = new Date('2026-10-15T14:30:00+05:30');

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error('DATABASE_URL is required in .env.migration');
}

const pool = new Pool({
  connectionString: databaseUrl,
  max: SEED_POOL_MAX,
  connectionTimeoutMillis: SEED_CONNECTION_TIMEOUT_MS,
});

const db = drizzle(pool, { schema });

/** Standardized symptom taxonomy records owned by the Cases service. */
const symptomSeeds = [
  {
    symptomId: 'SYM-001',
    name: 'Leaf spots',
    description: 'Visible spots or lesions on tea leaves.',
    plantPart: 'leaf',
    status: 'active',
  },
  {
    symptomId: 'SYM-002',
    name: 'Leaf yellowing',
    description: 'Yellow discoloration of leaf tissue.',
    plantPart: 'leaf',
    status: 'active',
  },
  {
    symptomId: 'SYM-003',
    name: 'Leaf blight',
    description: 'Areas of dead or damaged leaf tissue.',
    plantPart: 'leaf',
    status: 'active',
  },
  {
    symptomId: 'SYM-004',
    name: 'Leaf curling',
    description: 'Abnormal curling or distortion of leaves.',
    plantPart: 'leaf',
    status: 'active',
  },
  {
    symptomId: 'SYM-005',
    name: 'Algal growth',
    description: 'Visible algal growth on leaf surfaces.',
    plantPart: 'leaf',
    status: 'active',
  },
  {
    symptomId: 'SYM-006',
    name: 'Leaf discoloration',
    description: 'Unusual changes in normal leaf color.',
    plantPart: 'leaf',
    status: 'active',
  },
];

/** Active tea-leaf disease entries for Catalog v2. */
const diseaseSeeds = [
  {
    diseaseId: 'DIS-001',
    name: 'Blister blight',
    category: 'fungal',
    status: 'active',
    catalogVersion: 2,
    summary: 'A fungal disease affecting tea leaves and young shoots.',
  },
  {
    diseaseId: 'DIS-002',
    name: 'Grey blight',
    category: 'fungal',
    status: 'active',
    catalogVersion: 2,
    summary: 'A leaf disease associated with grey-coloured lesions.',
  },
  {
    diseaseId: 'DIS-003',
    name: 'Brown blight',
    category: 'fungal',
    status: 'active',
    catalogVersion: 2,
    summary: 'A disease that causes brown lesions on tea leaves.',
  },
  {
    diseaseId: 'DIS-004',
    name: 'Algal leaf spot',
    category: 'algal',
    status: 'active',
    catalogVersion: 2,
    summary: 'A leaf disease associated with visible algal spots.',
  },
];

/** Mapping between seeded disease IDs and their standardized symptom IDs. */
const diseaseSymptomLinks: Record<string, string[]> = {
  'DIS-001': ['SYM-001', 'SYM-003', 'SYM-006'],
  'DIS-002': ['SYM-001', 'SYM-002', 'SYM-006'],
  'DIS-003': ['SYM-001', 'SYM-003', 'SYM-006'],
  'DIS-004': ['SYM-001', 'SYM-005', 'SYM-006'],
};

/** Estate-scoped seed cases (Estate -> Division hierarchy, no block_id). */
const caseSeeds = [
  {
    caseId: 'CASE-011',
    referralId: 'REF-011',
    observationId: 'OBS-011',
    estateId: 'EST-001',
    divisionId: 'DIV-002',
    status: 'awaiting_diagnosis',
    version: 1,
    suspectedDiseaseId: 'DIS-003',
  },
  {
    caseId: 'CASE-023',
    referralId: 'REF-023',
    observationId: 'OBS-023',
    estateId: 'EST-002',
    divisionId: 'DIV-005',
    status: 'awaiting_diagnosis',
    version: 1,
    suspectedDiseaseId: 'DIS-003',
  },
  {
    caseId: 'CASE-047',
    referralId: 'REF-047',
    observationId: 'OBS-047',
    estateId: 'EST-001',
    divisionId: 'DIV-002',
    status: 'awaiting_diagnosis',
    version: 1,
    suspectedDiseaseId: 'DIS-003',
  },
  {
    caseId: 'CASE-006',
    referralId: 'REF-006',
    observationId: 'OBS-006',
    estateId: 'EST-002',
    divisionId: 'DIV-006',
    status: 'diagnosed',
    version: 2,
    suspectedDiseaseId: 'DIS-002',
  },
  {
    caseId: 'CASE-042',
    referralId: 'REF-042',
    observationId: 'OBS-042',
    estateId: 'EST-002',
    divisionId: 'DIV-006',
    status: 'diagnosed',
    version: 2,
    suspectedDiseaseId: 'DIS-002',
  },
];

/** Historical expert diagnoses pinned to Catalog v2. */
const diagnosisSeeds = [
  {
    diagnosisId: 'DIAG-006',
    caseId: 'CASE-006',
    diseaseId: 'DIS-002',
    severity: 'Moderate',
    confirmedSymptomIds: ['SYM-001'],
    clinicalFindings: 'Previously recorded diagnosis.',
    recommendedAction:
      'Follow the approved disease management guidance.',
    recordedAt: new Date('2026-10-07T15:00:00+05:30'),
  },
  {
    diagnosisId: 'DIAG-042',
    caseId: 'CASE-042',
    diseaseId: 'DIS-002',
    severity: 'High',
    confirmedSymptomIds: ['SYM-001', 'SYM-002'],
    clinicalFindings: 'Previously recorded diagnosis.',
    recommendedAction:
      'Follow the approved disease management guidance.',
    recordedAt: new Date('2026-10-05T16:30:00+05:30'),
  },
];

/**
 * Idempotently seeds cases_db inside a single transaction and synchronizes
 * PostgreSQL business ID sequences so future inserts never collide with seed IDs.
 */
async function seed(): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      await tx
        .insert(schema.catalogVersions)
        .values({
          versionNumber: ACTIVE_CATALOG_VERSION,
          status: 'Active',
          releaseNotes: 'Current approved disease catalog.',
          publishedBy: DEFAULT_EXPERT_ID,
          publishedAt: CATALOG_PUBLISHED_AT,
        })
        .onConflictDoUpdate({
          target: schema.catalogVersions.versionNumber,
          set: {
            status: 'Active',
            releaseNotes: 'Current approved disease catalog.',
            publishedBy: DEFAULT_EXPERT_ID,
            publishedAt: CATALOG_PUBLISHED_AT,
          },
        });

      const symptomIds = new Map<string, string>();

      for (const item of symptomSeeds) {
        const [row] = await tx
          .insert(schema.symptoms)
          .values(item)
          .onConflictDoUpdate({
            target: schema.symptoms.symptomId,
            set: {
              name: item.name,
              description: item.description,
              plantPart: item.plantPart,
              status: item.status,
            },
          })
          .returning({
            id: schema.symptoms.id,
            symptomId: schema.symptoms.symptomId,
          });

        if (!row) {
          throw new Error(`Could not insert symptom ${item.symptomId}`);
        }

        symptomIds.set(row.symptomId, row.id);
      }

      const diseaseIds = new Map<string, string>();

      for (const item of diseaseSeeds) {
        const [row] = await tx
          .insert(schema.diseases)
          .values(item)
          .onConflictDoUpdate({
            target: schema.diseases.diseaseId,
            set: {
              name: item.name,
              category: item.category,
              status: item.status,
              catalogVersion: item.catalogVersion,
              summary: item.summary,
              updatedAt: new Date(),
            },
          })
          .returning({
            id: schema.diseases.id,
            diseaseId: schema.diseases.diseaseId,
          });

        if (!row) {
          throw new Error(`Could not insert disease ${item.diseaseId}`);
        }

        diseaseIds.set(row.diseaseId, row.id);
      }

      const relationshipRows = Object.entries(
        diseaseSymptomLinks,
      ).flatMap(([diseaseId, symptomList]) =>
        symptomList.map((symptomId) => {
          const diseaseUuid = diseaseIds.get(diseaseId);
          const symptomUuid = symptomIds.get(symptomId);

          if (!diseaseUuid || !symptomUuid) {
            throw new Error(
              `Missing disease or symptom: ${diseaseId} / ${symptomId}`,
            );
          }

          return {
            diseaseUuid,
            symptomUuid,
          };
        }),
      );

      await tx
        .insert(schema.diseaseSymptoms)
        .values(relationshipRows)
        .onConflictDoNothing();

      const caseIds = new Map<string, string>();

      for (const item of caseSeeds) {
        const [row] = await tx
          .insert(schema.cases)
          .values(item)
          .onConflictDoUpdate({
            target: schema.cases.caseId,
            set: {
              referralId: item.referralId,
              observationId: item.observationId,
              estateId: item.estateId,
              divisionId: item.divisionId,
              status: item.status,
              version: item.version,
              suspectedDiseaseId: item.suspectedDiseaseId,
              updatedAt: new Date(),
            },
          })
          .returning({
            id: schema.cases.id,
            caseId: schema.cases.caseId,
          });

        if (!row) {
          throw new Error(`Could not insert case ${item.caseId}`);
        }

        caseIds.set(row.caseId, row.id);
      }

      for (const item of diagnosisSeeds) {
        const caseUuid = caseIds.get(item.caseId);
        const confirmedDiseaseUuid = diseaseIds.get(item.diseaseId);

        if (!caseUuid || !confirmedDiseaseUuid) {
          throw new Error(
            `Missing case or disease for ${item.diagnosisId}`,
          );
        }

        await tx
          .insert(schema.diagnoses)
          .values({
            diagnosisId: item.diagnosisId,
            caseUuid,
            confirmedDiseaseUuid,
            catalogVersionPinned: ACTIVE_CATALOG_VERSION,
            severity: item.severity,
            confirmedSymptomIds: item.confirmedSymptomIds,
            clinicalFindings: item.clinicalFindings,
            recommendedAction: item.recommendedAction,
            recordedBy: DEFAULT_EXPERT_ID,
            diagnosedAt: item.recordedAt,
          })
          .onConflictDoUpdate({
            target: schema.diagnoses.caseUuid,
            set: {
              diagnosisId: item.diagnosisId,
              confirmedDiseaseUuid,
              catalogVersionPinned: ACTIVE_CATALOG_VERSION,
              severity: item.severity,
              confirmedSymptomIds: item.confirmedSymptomIds,
              clinicalFindings: item.clinicalFindings,
              recommendedAction: item.recommendedAction,
              recordedBy: DEFAULT_EXPERT_ID,
              diagnosedAt: item.recordedAt,
            },
          });
      }

      await tx
        .insert(schema.pendingReferrals)
        .values({
          referralId: 'REF-014',
          observationId: 'OBS-014',
          estateId: 'EST-002',
          divisionId: 'DIV-005',
          suspectedDiseaseId: 'DIS-002',
          linkStatus: 'pending_case_link',
          linkedCaseId: null,
          createdAt: PENDING_REFERRAL_CREATED_AT,
          updatedAt: PENDING_REFERRAL_CREATED_AT,
        })
        .onConflictDoUpdate({
          target: schema.pendingReferrals.referralId,
          set: {
            observationId: 'OBS-014',
            estateId: 'EST-002',
            divisionId: 'DIV-005',
            suspectedDiseaseId: 'DIS-002',
            linkStatus: 'pending_case_link',
            linkedCaseId: null,
          },
        });
    });

    /** Advance sequences past the highest seeded numeric suffix to prevent ID collisions. */
    await pool.query(`
      SELECT
        setval(
          'case_business_id_seq',
          COALESCE(
            (SELECT MAX(substring(case_id FROM 6)::integer) FROM cases),
            0
          ) + 1,
          false
        ),
        setval(
          'diagnosis_business_id_seq',
          COALESCE(
            (SELECT MAX(substring(diagnosis_id FROM 6)::integer) FROM diagnoses),
            0
          ) + 1,
          false
        ),
        setval(
          'disease_business_id_seq',
          COALESCE(
            (SELECT MAX(substring(disease_id FROM 5)::integer) FROM diseases),
            0
          ) + 1,
          false
        ),
        setval(
          'symptom_business_id_seq',
          COALESCE(
            (SELECT MAX(substring(symptom_id FROM 5)::integer) FROM symptoms),
            0
          ) + 1,
          false
        );
    `);

    console.log('Cases database seed completed successfully.');
    console.log('Catalog versions: 1');
    console.log(`Diseases: ${diseaseSeeds.length}`);
    console.log(`Symptoms: ${symptomSeeds.length}`);
    console.log(`Cases: ${caseSeeds.length}`);
    console.log(`Diagnoses: ${diagnosisSeeds.length}`);
    console.log('Pending referrals: 1');
    console.log('Business ID sequences synchronized.');
  } finally {
    await pool.end();
  }
}

seed().catch((error: unknown) => {
  console.error('Database seed failed:', error);
  process.exitCode = 1;
});
