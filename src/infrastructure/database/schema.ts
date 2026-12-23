
import {
  pgTable,
  uuid,
  varchar,
  timestamp,
} from 'drizzle-orm/pg-core';

export const cases = pgTable('cases', {
  id: uuid('id').defaultRandom().primaryKey(),

  caseNumber: varchar('case_number', {
    length: 50,
  }).notNull().unique(),

  status: varchar('status', {
    length: 30,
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
