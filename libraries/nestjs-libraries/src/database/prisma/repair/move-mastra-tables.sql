-- Runs before `prisma migrate deploy` on every boot. It does nothing once the move is done.
--
-- Mastra (@mastra/pg) creates and alters its own tables at runtime. While they
-- lived in "public", `prisma db push --accept-data-loss` treated every table and
-- column it did not know about as drift and dropped it on each boot, and Mastra
-- put it back. That wiped Mastra data on every deploy and, by burning column
-- slots, pushed mastra_ai_spans to Postgres's 1600-column limit.
--
-- Mastra now uses its own "mastra" schema, which Prisma does not manage. This
-- moves existing tables and their rows there, so chat history survives. It must
-- run before migrations, whose one-time baseline step (db push) would otherwise
-- refuse to boot over public tables that are gone from schema.prisma.
--
-- Mastra names indexes and constraints after the schema and creates them with
-- IF NOT EXISTS, so the old names would leave duplicates behind (and a second
-- primary key on mastra_ai_spans fails outright). Secondary indexes are dropped
-- and Mastra recreates them under its names on startup; primary keys stay and
-- get the name Mastra looks for.
CREATE SCHEMA IF NOT EXISTS mastra;

DO $$
DECLARE
  t record;
  i record;
BEGIN
  FOR t IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p')
      AND c.relname LIKE 'mastra\_%'
      AND to_regclass(format('mastra.%I', c.relname)) IS NULL
  LOOP
    RAISE NOTICE 'Moving public.% to schema mastra', t.relname;
    EXECUTE format('ALTER TABLE public.%I SET SCHEMA mastra', t.relname);

    FOR i IN
      SELECT ix.relname AS index_name, con.conname, con.contype
      FROM pg_index x
      JOIN pg_class ix ON ix.oid = x.indexrelid
      LEFT JOIN pg_constraint con ON con.conindid = x.indexrelid
        AND con.conrelid = x.indrelid
      WHERE x.indrelid = format('mastra.%I', t.relname)::regclass
    LOOP
      IF i.contype = 'p' THEN
        IF i.conname LIKE 'public\_%' THEN
          EXECUTE format('ALTER TABLE mastra.%I RENAME CONSTRAINT %I TO %I',
            t.relname, i.conname, 'mastra_' || substr(i.conname, 8));
        END IF;
      ELSIF i.conname IS NOT NULL THEN
        EXECUTE format('ALTER TABLE mastra.%I DROP CONSTRAINT %I', t.relname, i.conname);
      ELSE
        EXECUTE format('DROP INDEX mastra.%I', i.index_name);
      END IF;
    END LOOP;
  END LOOP;
END $$;
