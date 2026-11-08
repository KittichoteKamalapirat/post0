import { PostgresStore } from '@mastra/pg';

// Mastra owns its tables, so they live outside the "public" schema that
// `prisma db push` manages. See prisma/repair/move-mastra-tables.sql.
export const pStore = new PostgresStore({
  id: 'postiz-store',
  connectionString: process.env.DATABASE_URL!,
  schemaName: 'mastra',
});
