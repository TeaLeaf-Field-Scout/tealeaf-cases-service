import { config } from 'dotenv';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '../src/infrastructure/database/schema.js';

/** Load migrator credentials from .env.migration so seeding has full write access. */
config({ path: '.env.migration', override: true });

const SEED_POOL_MAX = 5;
const SEED_CONNECTION_TIMEOUT_MS = 5_000;
const DEFAULT_EXPERT_ID = 'USR-005';
const SECONDARY_EXPERT_ID = 'USR-008';
const ACTIVE_CATALOG_VERSION = 2;
const DRAFT_CATALOG_VERSION = 3;
const PENDING_LINK_STATUS = 'pending_case_link';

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

/** 10 standardized clinical tea-leaf symptoms across plant parts and stages. */
const symptomSeeds = [
  {
    symptomId: 'SYM-001',
    name: 'Translucent leaf spots',
    description: 'Small pale-yellow translucent spots on tender flush leaves.',
    plantPart: 'Young flush leaf',
    progressionStage: 'Early',
    status: 'active',
  },
  {
    symptomId: 'SYM-002',
    name: 'White velvety blisters',
    description: 'Convex blister-like lesions with white powdery sporulation underneath.',
    plantPart: 'Young flush leaf',
    progressionStage: 'Intermediate',
    status: 'active',
  },
  {
    symptomId: 'SYM-003',
    name: 'Grey concentric lesions',
    description: 'Ash-grey necrotic patches with dark concentric rings and black acervuli.',
    plantPart: 'Mature leaf',
    progressionStage: 'Intermediate',
    status: 'active',
  },
  {
    symptomId: 'SYM-004',
    name: 'Dark brown necrotic blotches',
    description: 'Irregular dark-brown margins spreading inward from leaf tips.',
    plantPart: 'Leaf margin & apex',
    progressionStage: 'Advanced',
    status: 'active',
  },
  {
    symptomId: 'SYM-005',
    name: 'Orange-red algal crust',
    description: 'Velvety orange-brown algal colonies raised on upper leaf epidermis.',
    plantPart: 'Mature leaf',
    progressionStage: 'Intermediate',
    status: 'active',
  },
  {
    symptomId: 'SYM-006',
    name: 'Leaf yellowing and chlorosis',
    description: 'Progressive interveinal yellowing surrounding active lesions.',
    plantPart: 'Mature leaf',
    progressionStage: 'Early',
    status: 'active',
  },
  {
    symptomId: 'SYM-007',
    name: 'Shoot curling and dieback',
    description: 'Twisting, blackening, and dieback of young pluckable shoots.',
    plantPart: 'Young flush leaf',
    progressionStage: 'Advanced',
    status: 'active',
  },
  {
    symptomId: 'SYM-008',
    name: 'Stem canker patches',
    description: 'Rough reddish-brown patches along woody stems and petioles.',
    plantPart: 'Stem & petiole',
    progressionStage: 'Advanced',
    status: 'active',
  },
  {
    symptomId: 'SYM-009',
    name: 'Water-soaked lesion margins',
    description: 'Dark water-soaked halos expanding rapidly during misty weather.',
    plantPart: 'Upper & lower epidermis',
    progressionStage: 'Early',
    status: 'active',
  },
  {
    symptomId: 'SYM-010',
    name: 'Premature defoliation',
    description: 'Heavy leaf drop observed beneath affected tea bushes.',
    plantPart: 'Mature leaf',
    progressionStage: 'Advanced',
    status: 'active',
  },
];

/** 6 diseases: 4 active (v2), 1 draft (v3), 1 inactive (historical). */
const diseaseSeeds = [
  {
    diseaseId: 'DIS-001',
    name: 'Blister blight',
    pathogen: 'Exobasidium vexans',
    category: 'fungal',
    status: 'active',
    catalogVersion: 2,
    summary: 'Major fungal foliar disease attacking tender tea shoots in cool, misty estates.',
    clinicalFindings:
      'Translucent spots on young leaves developing into white velvety convex blisters on the underside.',
    treatmentGuidance:
      'Apply copper oxychloride or hexaconazole spray at 7-day intervals during monsoon flush.',
  },
  {
    diseaseId: 'DIS-002',
    name: 'Grey blight',
    pathogen: 'Pestalotiopsis theae',
    category: 'fungal',
    status: 'active',
    catalogVersion: 2,
    summary: 'Fungal leaf blight causing ash-grey concentric lesions on mature maintenance foliage.',
    clinicalFindings:
      'Light-brown spots turning greyish-white with dark brown borders and tiny black fruiting bodies.',
    treatmentGuidance:
      'Improve bush sanitation, avoid mechanical plucking wounds, and apply approved carbendazim spray.',
  },
  {
    diseaseId: 'DIS-003',
    name: 'Brown blight',
    pathogen: 'Colletotrichum camelliae',
    category: 'fungal',
    status: 'active',
    catalogVersion: 2,
    summary: 'Fungal infection producing dark-brown irregular necrotic patches along leaf margins.',
    clinicalFindings:
      'Water-soaked margins turning dark chocolate-brown with concentric rings and shoot dieback.',
    treatmentGuidance:
      'Prune heavily infected shoots, reduce shade excess, and apply copper-based protective fungicide.',
  },
  {
    diseaseId: 'DIS-004',
    name: 'Algal leaf spot',
    pathogen: 'Cephaleuros virescens',
    category: 'algal',
    status: 'active',
    catalogVersion: 2,
    summary: 'Algal foliar infection forming raised orange-red velvety spots on stressed bushes.',
    clinicalFindings:
      'Circular reddish-orange furry colonies on upper mature leaf surfaces with mild chlorosis.',
    treatmentGuidance:
      'Correct soil drainage and potash nutrition; apply copper fungicide in severe outbreaks.',
  },
  {
    diseaseId: 'DIS-005',
    name: 'Red rust stem & foliar blight',
    pathogen: 'Cephaleuros parasiticus',
    category: 'algal',
    status: 'draft',
    catalogVersion: 3,
    summary: 'Severe stem and leaf algal disease causing dieback in young replanted tea.',
    clinicalFindings:
      'Orange-red velvety fructifications on stems and petioles accompanied by chlorotic foliage.',
    treatmentGuidance:
      'Improve drainage, apply balanced NPK fertilizer, and spray 0.25% copper oxychloride.',
  },
  {
    diseaseId: 'DIS-006',
    name: 'Black rot (legacy classification)',
    pathogen: 'Corticium theae',
    category: 'fungal',
    status: 'inactive',
    catalogVersion: 1,
    summary: 'Deprecated v1 classification retained strictly for historical diagnosis preservation.',
    clinicalFindings: 'Blackish mycelial strands binding dead leaves to twigs.',
    treatmentGuidance: 'Superseded by updated TRI fungal blight protocol in Catalog v2.',
  },
];

const diseaseSymptomLinks: Record<string, string[]> = {
  'DIS-001': ['SYM-001', 'SYM-002', 'SYM-007', 'SYM-009'],
  'DIS-002': ['SYM-003', 'SYM-006', 'SYM-010'],
  'DIS-003': ['SYM-004', 'SYM-006', 'SYM-007', 'SYM-009'],
  'DIS-004': ['SYM-005', 'SYM-006'],
  'DIS-005': ['SYM-005', 'SYM-006', 'SYM-008'],
  'DIS-006': ['SYM-004', 'SYM-010'],
};

/** 10 realistic cases across awaiting_diagnosis (4), diagnosed (4), and closed (2). */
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
    closedAt: null,
  },
  {
    caseId: 'CASE-023',
    referralId: 'REF-023',
    observationId: 'OBS-023',
    estateId: 'EST-002',
    divisionId: 'DIV-005',
    status: 'awaiting_diagnosis',
    version: 1,
    suspectedDiseaseId: 'DIS-001',
    closedAt: null,
  },
  {
    caseId: 'CASE-047',
    referralId: 'REF-047',
    observationId: 'OBS-047',
    estateId: 'EST-001',
    divisionId: 'DIV-001',
    status: 'awaiting_diagnosis',
    version: 1,
    suspectedDiseaseId: 'DIS-002',
    closedAt: null,
  },
  {
    caseId: 'CASE-051',
    referralId: 'REF-051',
    observationId: 'OBS-051',
    estateId: 'EST-002',
    divisionId: 'DIV-006',
    status: 'awaiting_diagnosis',
    version: 1,
    suspectedDiseaseId: 'DIS-004',
    closedAt: null,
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
    closedAt: null,
  },
  {
    caseId: 'CASE-042',
    referralId: 'REF-042',
    observationId: 'OBS-042',
    estateId: 'EST-002',
    divisionId: 'DIV-006',
    status: 'diagnosed',
    version: 2,
    suspectedDiseaseId: 'DIS-001',
    closedAt: null,
  },
  {
    caseId: 'CASE-052',
    referralId: 'REF-052',
    observationId: 'OBS-052',
    estateId: 'EST-001',
    divisionId: 'DIV-002',
    status: 'diagnosed',
    version: 2,
    suspectedDiseaseId: 'DIS-003',
    closedAt: null,
  },
  {
    caseId: 'CASE-053',
    referralId: 'REF-053',
    observationId: 'OBS-053',
    estateId: 'EST-001',
    divisionId: 'DIV-001',
    status: 'diagnosed',
    version: 2,
    suspectedDiseaseId: 'DIS-004',
    closedAt: null,
  },
  {
    caseId: 'CASE-003',
    referralId: 'REF-003',
    observationId: 'OBS-003',
    estateId: 'EST-001',
    divisionId: 'DIV-002',
    status: 'closed',
    version: 3,
    suspectedDiseaseId: 'DIS-001',
    closedAt: new Date('2026-10-12T17:15:00+05:30'),
  },
  {
    caseId: 'CASE-009',
    referralId: 'REF-009',
    observationId: 'OBS-009',
    estateId: 'EST-002',
    divisionId: 'DIV-005',
    status: 'closed',
    version: 3,
    suspectedDiseaseId: 'DIS-002',
    closedAt: new Date('2026-10-14T11:45:00+05:30'),
  },
];

/** 6 diagnoses spanning Low, Medium, High, and Critical severities with follow-up plans. */
const diagnosisSeeds = [
  {
    diagnosisId: 'DIAG-006',
    caseId: 'CASE-006',
    diseaseId: 'DIS-002',
    severity: 'Medium',
    confirmedSymptomIds: ['SYM-003', 'SYM-006'],
    clinicalFindings: 'Ash-grey concentric lesions on mature maintenance foliage in DIV-006.',
    recommendedAction: 'Remove heavily blighted foliage and apply approved carbendazim round.',
    recordedBy: DEFAULT_EXPERT_ID,
    recordedAt: new Date('2026-10-07T15:00:00+05:30'),
    followUp: {
      priority: 'Medium',
      dueDate: new Date('2026-10-21T09:00:00+05:30'),
      monitoringWindow: '14 days',
      inspectionFocus: 'Check mature canopy recovery after sanitation.',
      notes: 'Re-sample 15 bushes in West Ridge plot.',
    },
  },
  {
    diagnosisId: 'DIAG-042',
    caseId: 'CASE-042',
    diseaseId: 'DIS-001',
    severity: 'Critical',
    confirmedSymptomIds: ['SYM-001', 'SYM-002', 'SYM-007'],
    clinicalFindings: 'Widespread white sporulating blisters across tender flush shoots.',
    recommendedAction: 'Immediate copper oxychloride spray across shaded pockets in DIV-006.',
    recordedBy: DEFAULT_EXPERT_ID,
    recordedAt: new Date('2026-10-09T10:30:00+05:30'),
    followUp: {
      priority: 'High',
      dueDate: new Date('2026-10-16T08:00:00+05:30'),
      monitoringWindow: '7 days',
      inspectionFocus: 'Verify sporulation arrest on new flush.',
      notes: 'Urgent supervisor follow-up required before next plucking round.',
    },
  },
  {
    diagnosisId: 'DIAG-052',
    caseId: 'CASE-052',
    diseaseId: 'DIS-003',
    severity: 'High',
    confirmedSymptomIds: ['SYM-004', 'SYM-009'],
    clinicalFindings: 'Dark chocolate-brown marginal necrosis with water-soaked halos.',
    recommendedAction: 'Prune infected shoots and apply protective copper fungicide.',
    recordedBy: SECONDARY_EXPERT_ID,
    recordedAt: new Date('2026-10-15T14:20:00+05:30'),
    followUp: {
      priority: 'High',
      dueDate: new Date('2026-10-22T09:00:00+05:30'),
      monitoringWindow: '7 days',
      inspectionFocus: 'Inspect margin spread along Central Terrace.',
      notes: 'Check drainage channels alongside affected rows.',
    },
  },
  {
    diagnosisId: 'DIAG-053',
    caseId: 'CASE-053',
    diseaseId: 'DIS-004',
    severity: 'Low',
    confirmedSymptomIds: ['SYM-005'],
    clinicalFindings: 'Isolated orange-red algal spots on older leaves near shade trees.',
    recommendedAction: 'Apply potash foliar feed and monitor during next inspection cycle.',
    recordedBy: DEFAULT_EXPERT_ID,
    recordedAt: new Date('2026-10-16T11:10:00+05:30'),
    followUp: {
      priority: 'Low',
      dueDate: new Date('2026-11-01T09:00:00+05:30'),
      monitoringWindow: '21 days',
      inspectionFocus: 'Routine check for algal expansion.',
      notes: 'Low urgency; review during monthly estate audit.',
    },
  },
  {
    diagnosisId: 'DIAG-003',
    caseId: 'CASE-003',
    diseaseId: 'DIS-001',
    severity: 'High',
    confirmedSymptomIds: ['SYM-001', 'SYM-002'],
    clinicalFindings: 'Confirmed early blister blight outbreak on young shoots; treated and resolved.',
    recommendedAction: 'Completed 2 rounds of copper oxychloride spray; bush recovery verified.',
    recordedBy: DEFAULT_EXPERT_ID,
    recordedAt: new Date('2026-10-04T09:40:00+05:30'),
    followUp: null,
  },
  {
    diagnosisId: 'DIAG-009',
    caseId: 'CASE-009',
    diseaseId: 'DIS-002',
    severity: 'Medium',
    confirmedSymptomIds: ['SYM-003', 'SYM-010'],
    clinicalFindings: 'Grey blight patches along plucking table; resolved after sanitation round.',
    recommendedAction: 'Sanitation completed and maintenance foliage stabilized.',
    recordedBy: SECONDARY_EXPERT_ID,
    recordedAt: new Date('2026-10-08T13:15:00+05:30'),
    followUp: null,
  },
];

/** 3 pending supervisor referrals ready to test live case linking. */
const pendingReferralSeeds = [
  {
    referralId: 'REF-014',
    observationId: 'OBS-014',
    estateId: 'EST-002',
    divisionId: 'DIV-005',
    suspectedDiseaseId: 'DIS-002',
    linkStatus: 'pending_case_link',
    createdAt: new Date('2026-10-18T14:30:00+05:30'),
  },
  {
    referralId: 'REF-015',
    observationId: 'OBS-015',
    estateId: 'EST-001',
    divisionId: 'DIV-002',
    suspectedDiseaseId: 'DIS-001',
    linkStatus: 'pending_case_link',
    createdAt: new Date('2026-10-19T09:15:00+05:30'),
  },
  {
    referralId: 'REF-016',
    observationId: 'OBS-016',
    estateId: 'EST-002',
    divisionId: 'DIV-006',
    suspectedDiseaseId: 'DIS-003',
    linkStatus: 'pending_case_link',
    createdAt: new Date('2026-10-20T16:40:00+05:30'),
  },
];

/**
 * Idempotently seeds the full Cases demo/testing dataset (versions, symptoms, diseases,
 * staged v3 draft, cases, diagnoses, follow-up plans, and pending referrals) and
 * synchronizes all PostgreSQL business ID sequences.
 */
async function seedDemoDataset(): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      // 1. Seed Catalog Versions (v1 Published, v2 Active, v3 Draft)
      const versions = [
        {
          versionNumber: 1,
          status: 'Published',
          releaseNotes: 'Initial Tea Research Institute baseline disease catalog.',
          publishedBy: DEFAULT_EXPERT_ID,
          publishedAt: new Date('2026-08-15T09:00:00+05:30'),
        },
        {
          versionNumber: 2,
          status: 'Active',
          releaseNotes: 'Updated fungal & algal diagnostic criteria and standardized symptoms.',
          publishedBy: DEFAULT_EXPERT_ID,
          publishedAt: new Date('2026-10-01T08:30:00+05:30'),
        },
        {
          versionNumber: 3,
          status: 'Draft',
          releaseNotes: 'Staged draft adding Red rust stem & foliar blight.',
          publishedBy: null,
          publishedAt: null,
        },
      ];

      for (const version of versions) {
        await tx
          .insert(schema.catalogVersions)
          .values(version)
          .onConflictDoUpdate({
            target: schema.catalogVersions.versionNumber,
            set: {
              status: version.status,
              releaseNotes: version.releaseNotes,
              publishedBy: version.publishedBy,
              publishedAt: version.publishedAt,
            },
          });
      }

      // 2. Seed Symptoms
      const symptomUuidById = new Map<string, string>();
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
              progressionStage: item.progressionStage,
              status: item.status,
            },
          })
          .returning({ id: schema.symptoms.id, symptomId: schema.symptoms.symptomId });

        if (!row) throw new Error(`Failed to seed symptom ${item.symptomId}`);
        symptomUuidById.set(row.symptomId, row.id);
      }

      // 3. Seed Diseases
      const diseaseUuidById = new Map<string, string>();
      for (const item of diseaseSeeds) {
        const [row] = await tx
          .insert(schema.diseases)
          .values(item)
          .onConflictDoUpdate({
            target: schema.diseases.diseaseId,
            set: {
              name: item.name,
              pathogen: item.pathogen,
              category: item.category,
              status: item.status,
              catalogVersion: item.catalogVersion,
              summary: item.summary,
              clinicalFindings: item.clinicalFindings,
              treatmentGuidance: item.treatmentGuidance,
              updatedAt: new Date(),
            },
          })
          .returning({ id: schema.diseases.id, diseaseId: schema.diseases.diseaseId });

        if (!row) throw new Error(`Failed to seed disease ${item.diseaseId}`);
        diseaseUuidById.set(row.diseaseId, row.id);
      }

      // 4. Link Disease <-> Symptoms
      const links = Object.entries(diseaseSymptomLinks).flatMap(([diseaseId, symptomIds]) =>
        symptomIds.map((symptomId) => ({
          diseaseUuid: diseaseUuidById.get(diseaseId)!,
          symptomUuid: symptomUuidById.get(symptomId)!,
        })),
      );
      await tx.insert(schema.diseaseSymptoms).values(links).onConflictDoNothing();

      // 5. Stage v3 Draft for DIS-005
      const dis005Uuid = diseaseUuidById.get('DIS-005');
      if (dis005Uuid) {
        await tx.delete(schema.catalogDrafts);
        await tx.insert(schema.catalogDrafts).values({
          diseaseUuid: dis005Uuid,
          targetVersion: DRAFT_CATALOG_VERSION,
          proposedPayload: {
            name: 'Red rust stem & foliar blight',
            pathogen: 'Cephaleuros parasiticus',
            category: 'algal',
            summary: 'Severe stem and leaf algal disease causing dieback in young replanted tea.',
            clinicalFindings:
              'Orange-red velvety fructifications on stems and petioles accompanied by chlorotic foliage.',
            treatmentGuidance:
              'Improve drainage, apply balanced NPK fertilizer, and spray 0.25% copper oxychloride.',
            symptomIds: ['SYM-005', 'SYM-006', 'SYM-008'],
          },
          note: 'Ready for expert review and v3 catalog publication.',
          updatedBy: DEFAULT_EXPERT_ID,
        });
      }

      // 6. Seed Cases + Timeline Events
      const caseUuidById = new Map<string, string>();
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
              closedAt: item.closedAt,
              updatedAt: new Date(),
            },
          })
          .returning({ id: schema.cases.id, caseId: schema.cases.caseId });

        if (!row) throw new Error(`Failed to seed case ${item.caseId}`);
        caseUuidById.set(row.caseId, row.id);
      }

      // 7. Seed Diagnoses + Follow-up Plans
      for (const item of diagnosisSeeds) {
        const caseUuid = caseUuidById.get(item.caseId)!;
        const confirmedDiseaseUuid = diseaseUuidById.get(item.diseaseId)!;

        const [diagRow] = await tx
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
            recordedBy: item.recordedBy,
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
              recordedBy: item.recordedBy,
              diagnosedAt: item.recordedAt,
            },
          })
          .returning({ id: schema.diagnoses.id });

        if (diagRow && item.followUp) {
          await tx
            .insert(schema.followUpPlans)
            .values({
              diagnosisUuid: diagRow.id,
              priority: item.followUp.priority,
              dueDate: item.followUp.dueDate,
              monitoringWindow: item.followUp.monitoringWindow,
              inspectionFocus: item.followUp.inspectionFocus,
              notes: item.followUp.notes,
            })
            .onConflictDoUpdate({
              target: schema.followUpPlans.diagnosisUuid,
              set: {
                priority: item.followUp.priority,
                dueDate: item.followUp.dueDate,
                monitoringWindow: item.followUp.monitoringWindow,
                inspectionFocus: item.followUp.inspectionFocus,
                notes: item.followUp.notes,
                updatedAt: new Date(),
              },
            });
        }
      }

      // 8. Seed Pending Referrals
      for (const referral of pendingReferralSeeds) {
        await tx
          .insert(schema.pendingReferrals)
          .values({
            ...referral,
            linkedCaseId: null,
            updatedAt: referral.createdAt,
          })
          .onConflictDoUpdate({
            target: schema.pendingReferrals.referralId,
            set: {
              observationId: referral.observationId,
              estateId: referral.estateId,
              divisionId: referral.divisionId,
              suspectedDiseaseId: referral.suspectedDiseaseId,
              linkStatus: PENDING_LINK_STATUS,
              linkedCaseId: null,
            },
          });
      }
    });

    // Synchronize PostgreSQL business ID sequences so new inserts never collide
    await pool.query(`
      SELECT
        setval('case_business_id_seq', COALESCE((SELECT MAX(substring(case_id FROM 6)::integer) FROM cases), 0) + 1, false),
        setval('diagnosis_business_id_seq', COALESCE((SELECT MAX(substring(diagnosis_id FROM 6)::integer) FROM diagnoses), 0) + 1, false),
        setval('disease_business_id_seq', COALESCE((SELECT MAX(substring(disease_id FROM 5)::integer) FROM diseases), 0) + 1, false),
        setval('symptom_business_id_seq', COALESCE((SELECT MAX(substring(symptom_id FROM 5)::integer) FROM symptoms), 0) + 1, false);
    `);

    console.log('Full testing dataset seeded successfully!');
    console.log('Catalog versions: 3 (v1 Published, v2 Active, v3 Draft)');
    console.log(`Symptoms: ${symptomSeeds.length}`);
    console.log(`Diseases: ${diseaseSeeds.length} (4 active, 1 draft, 1 inactive)`);
    console.log(`Cases: ${caseSeeds.length} (4 awaiting_diagnosis, 4 diagnosed, 2 closed)`);
    console.log(`Diagnoses: ${diagnosisSeeds.length} (Low, Medium, High, Critical)`);
    console.log(`Pending referrals: ${pendingReferralSeeds.length} (REF-014, REF-015, REF-016)`);
  } finally {
    await pool.end();
  }
}

seedDemoDataset().catch((error: unknown) => {
  console.error('Demo dataset seed failed:', error);
  process.exitCode = 1;
});
