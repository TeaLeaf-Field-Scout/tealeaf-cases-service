import { config } from 'dotenv';
import { defineConfig } from 'drizzle-kit';

/** Override .env so Drizzle Kit always runs DDL migrations with cases_migrator credentials. */
config({ path: '.env.migration', override: true });

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL environment variable is required');
}

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/infrastructure/database/schema.ts',
  out: './drizzle',
  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
});
