import { sql } from 'drizzle-orm';

import {
  pgSequence,
  pgTable,
  uuid,
  varchar,
  timestamp,
  integer,
  text,
  primaryKey,
  jsonb,
  index,
} from 'drizzle-orm/pg-core';

// Business ID sequences

export const caseBusinessIdSeq = pgSequence(
  'case_business_id_seq',
  {
    startWith: 1,
    increment: 1,
  },
);

export const diagnosisBusinessIdSeq = pgSequence(
  'diagnosis_business_id_seq',
  {
    startWith: 1,
    increment: 1,
  },
);

export const diseaseBusinessIdSeq = pgSequence(
  'disease_business_id_seq',
  {
    startWith: 1,
    increment: 1,
  },
);

export const symptomBusinessIdSeq = pgSequence(
  'symptom_business_id_seq',
  {
    startWith: 1,
    increment: 1,
  },
);


export const cases = pgTable(
  'cases',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    caseId: varchar('case_id', {
      length: 32,
    })
      .notNull()
      .unique()
      .default(
        sql`'CASE-' || lpad(nextval('case_business_id_seq')::text, 6, '0')`,
      ),

    referralId: varchar('referral_id', {
      length: 32,
    })
      .notNull()
      .unique(),

    observationId: varchar('observation_id', {
      length: 32,
    }).notNull(),

    estateId: varchar('estate_id', {
      length: 32,
    }).notNull(),

    divisionId: varchar('division_id', {
      length: 32,
    }).notNull(),

    status: varchar('status', {
      length: 24,
    }).notNull(),

    version: integer('version')
      .notNull()
      .default(1),

    suspectedDiseaseId: varchar('suspected_disease_id', {
      length: 32,
    }),

    latestRevisionId: uuid('latest_revision_id'),

    latestRevisionNumber: integer('latest_revision_number'),

    closedAt: timestamp('closed_at', {
      withTimezone: true,
    }),

    createdAt: timestamp('created_at', {
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),

    updatedAt: timestamp('updated_at', {
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('cases_estate_status_idx').on(
      table.estateId,
      table.status,
    ),

    index('cases_observation_id_idx').on(
      table.observationId,
    ),
  ],
);

export const catalogVersions = pgTable('catalog_versions', {
  id: uuid('id').defaultRandom().primaryKey(),

  versionNumber: integer('version_number')
    .notNull()
    .unique(),

  status: varchar('status', { length: 24 })
    .notNull(),

  releaseNotes: text('release_notes'),

  publishedBy: varchar('published_by', { length: 32 }),

  publishedAt: timestamp('published_at', {
    withTimezone: true,
  }),

  createdAt: timestamp('created_at', {
    withTimezone: true,
  })
    .defaultNow()
    .notNull(),
});

export const diseases = pgTable('diseases', {
  id: uuid('id').defaultRandom().primaryKey(),

  diseaseId: varchar('disease_id', { length: 32 })
    .notNull()
    .unique()
    .default(
      sql`'DIS-' || lpad(nextval('disease_business_id_seq')::text, 6, '0')`,
    ),

  name: varchar('name', { length: 100 })
    .notNull(),

  pathogen: varchar('pathogen', { length: 150 }),

  category: varchar('category', { length: 24 })
    .notNull(),

  status: varchar('status', { length: 24 })
    .notNull(),

  catalogVersion: integer('catalog_version')
    .notNull(),

  summary: text('summary'),

  clinicalFindings: text('clinical_findings'),

  treatmentGuidance: text('treatment_guidance'),

  createdAt: timestamp('created_at', {
    withTimezone: true,
  })
    .defaultNow()
    .notNull(),

  updatedAt: timestamp('updated_at', {
    withTimezone: true,
  })
    .defaultNow()
    .notNull(),
});

export const symptoms = pgTable('symptoms', {
  id: uuid('id').defaultRandom().primaryKey(),

  symptomId: varchar('symptom_id', { length: 32 })
    .notNull()
    .unique()
    .default(
      sql`'SYM-' || lpad(nextval('symptom_business_id_seq')::text, 6, '0')`,
    ),

  name: varchar('name', { length: 100 })
    .notNull(),

  plantPart: varchar('plant_part', { length: 24 }),

  description: text('description'),

  progressionStage: varchar('progression_stage', {
    length: 24,
  }),

  status: varchar('status', { length: 24 })
    .notNull(),

  createdAt: timestamp('created_at', {
    withTimezone: true,
  })
    .defaultNow()
    .notNull(),
});

export const diseaseSymptoms = pgTable(
  'disease_symptoms',
  {
    diseaseUuid: uuid('disease_uuid')
      .notNull()
      .references(() => diseases.id, {
        onDelete: 'cascade',
      }),

    symptomUuid: uuid('symptom_uuid')
      .notNull()
      .references(() => symptoms.id, {
        onDelete: 'cascade',
      }),
  },
  (table) => [
    primaryKey({
      columns: [
        table.diseaseUuid,
        table.symptomUuid,
      ],
    }),
  ],
);

export const catalogDrafts = pgTable('catalog_drafts', {
  id: uuid('id').defaultRandom().primaryKey(),

  diseaseUuid: uuid('disease_uuid')
    .notNull()
    .references(() => diseases.id, {
      onDelete: 'cascade',
    }),

  targetVersion: integer('target_version')
    .notNull(),

  proposedPayload: jsonb('proposed_payload')
    .notNull(),

  note: text('note'),

  updatedBy: varchar('updated_by', {
    length: 32,
  }).notNull(),

  createdAt: timestamp('created_at', {
    withTimezone: true,
  })
    .defaultNow()
    .notNull(),

  updatedAt: timestamp('updated_at', {
    withTimezone: true,
  })
    .defaultNow()
    .notNull(),
});

export const pendingReferrals = pgTable(
  'pending_referrals',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    referralId: varchar('referral_id', {
      length: 32,
    })
      .notNull()
      .unique(),

    observationId: varchar('observation_id', {
      length: 32,
    }).notNull(),

    estateId: varchar('estate_id', {
      length: 32,
    }).notNull(),

    divisionId: varchar('division_id', {
      length: 32,
    }).notNull(),

    suspectedDiseaseId: varchar('suspected_disease_id', {
      length: 32,
    }),

    linkStatus: varchar('link_status', {
      length: 24,
    }).notNull(),

    linkedCaseId: varchar('linked_case_id', {
      length: 32,
    }),

    createdAt: timestamp('created_at', {
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),

    updatedAt: timestamp('updated_at', {
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('pending_referrals_estate_id_idx')
      .on(table.estateId),
  ],
);

export const diagnoses = pgTable(
  'diagnoses',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    diagnosisId: varchar('diagnosis_id', {
      length: 32,
    })
      .notNull()
      .unique()
      .default(
        sql`'DIAG-' || lpad(nextval('diagnosis_business_id_seq')::text, 6, '0')`,
      ),

    caseUuid: uuid('case_uuid')
      .notNull()
      .unique()
      .references(() => cases.id, {
        onDelete: 'cascade',
      }),

    confirmedDiseaseUuid: uuid('confirmed_disease_uuid')
      .notNull()
      .references(() => diseases.id, {
        onDelete: 'restrict',
      }),

    catalogVersionPinned: integer('catalog_version_pinned')
      .notNull(),

    severity: varchar('severity', {
      length: 24,
    }).notNull(),

    confirmedSymptomIds: jsonb('confirmed_symptom_ids')
      .notNull(),

    clinicalFindings: text('clinical_findings')
      .notNull(),

    reasoning: text('reasoning'),

    recommendedAction: text('recommended_action'),

    recordedBy: varchar('recorded_by', {
      length: 32,
    }).notNull(),

    diagnosedAt: timestamp('diagnosed_at', {
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),

    createdAt: timestamp('created_at', {
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),
  },
);

export const followUpPlans = pgTable('follow_up_plans', {
  id: uuid('id').defaultRandom().primaryKey(),

  diagnosisUuid: uuid('diagnosis_uuid')
    .notNull()
    .unique()
    .references(() => diagnoses.id, {
      onDelete: 'cascade',
    }),

  priority: varchar('priority', {
    length: 24,
  }).notNull(),

  dueDate: timestamp('due_date', {
    withTimezone: true,
  }),

  monitoringWindow: varchar('monitoring_window', {
    length: 32,
  }).notNull(),

  inspectionFocus: text('inspection_focus')
    .notNull(),

  notes: text('notes'),

  createdAt: timestamp('created_at', {
    withTimezone: true,
  })
    .defaultNow()
    .notNull(),

  updatedAt: timestamp('updated_at', {
    withTimezone: true,
  })
    .defaultNow()
    .notNull(),
});

export const caseTimelineEvents = pgTable(
  'case_timeline_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),

    caseUuid: uuid('case_uuid')
      .notNull()
      .references(() => cases.id, {
        onDelete: 'cascade',
      }),

    eventType: varchar('event_type', {
      length: 32,
    }).notNull(),

    actorId: varchar('actor_id', {
      length: 32,
    }).notNull(),

    summary: text('summary')
      .notNull(),

    occurredAt: timestamp('occurred_at', {
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),

    createdAt: timestamp('created_at', {
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('case_timeline_events_case_uuid_idx')
      .on(table.caseUuid),
  ],
);

export const outboxEvents = pgTable(
  'outbox_events',
  {
    eventId: uuid('event_id').defaultRandom().primaryKey(),

    aggregateType: varchar('aggregate_type', {
      length: 32,
    }).notNull(),

    aggregateId: varchar('aggregate_id', {
      length: 32,
    }).notNull(),

    eventType: varchar('event_type', {
      length: 64,
    }).notNull(),

    payload: jsonb('payload').notNull(),

    status: varchar('status', {
      length: 24,
    }).notNull().default('pending'),

    createdAt: timestamp('created_at', {
      withTimezone: true,
    }).defaultNow().notNull(),

    publishedAt: timestamp('published_at', {
      withTimezone: true,
    }),
  },
  (table) => [
    index('outbox_events_status_created_at_idx')
      .on(table.status, table.createdAt),
  ],
);

export const processedEvents = pgTable(
  'processed_events',
  {
    eventId: uuid('event_id').notNull(),

    consumer: varchar('consumer', {
      length: 64,
    }).notNull(),

    processedAt: timestamp('processed_at', {
      withTimezone: true,
    }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.eventId, table.consumer],
    }),
  ],
);

export const idempotencyKeys = pgTable(
  'idempotency_keys',
  {
    idempotencyKey: varchar('idempotency_key', {
      length: 128,
    }).primaryKey(),

    operation: varchar('operation', {
      length: 128,
    }).notNull(),

    actorId: varchar('actor_id', {
      length: 32,
    }).notNull(),

    requestHash: varchar('request_hash', {
      length: 64,
    }).notNull(),

    responseStatus: integer('response_status'),

    responseBody: jsonb('response_body'),

    createdAt: timestamp('created_at', {
      withTimezone: true,
    }).defaultNow().notNull(),

    expiresAt: timestamp('expires_at', {
      withTimezone: true,
    }).notNull(),
  },
);