import { Pool, types } from "pg";
import { DEFAULT_SCRIPTS } from "@/lib/scriptDefaults";

// Return DATE columns as plain "YYYY-MM-DD" strings and NUMERIC as numbers.
types.setTypeParser(1082, (v) => v);
types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));

const connectionString = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;

declare global {
  // eslint-disable-next-line no-var
  var __salesTrackerPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __salesTrackerSchema: Promise<void> | undefined;
}

function getPool(): Pool {
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Add a Neon database to the Vercel project, or set DATABASE_URL in .env.local."
    );
  }
  if (!global.__salesTrackerPool) {
    const needsSsl = /sslmode=require|neon\.tech/.test(connectionString);
    global.__salesTrackerPool = new Pool({
      connectionString,
      ssl: needsSsl ? true : undefined,
      max: 5,
    });
  }
  return global.__salesTrackerPool;
}

// Every statement is idempotent, so this is safe to run on every cold start.
const SCHEMA = `
CREATE TABLE IF NOT EXISTS contacts (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT,
  company TEXT,
  email TEXT,
  phone TEXT,
  channel TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS leads (
  id SERIAL PRIMARY KEY,
  company TEXT NOT NULL,
  contact_id INTEGER REFERENCES contacts(id) ON DELETE SET NULL,
  tier TEXT,
  source TEXT,
  branches INTEGER,
  status TEXT NOT NULL DEFAULT 'New',
  next_step TEXT,
  next_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE leads
  ADD COLUMN IF NOT EXISTS website TEXT,
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS city TEXT,
  ADD COLUMN IF NOT EXISTS fit_score INTEGER,
  ADD COLUMN IF NOT EXISTS signals TEXT,
  ADD COLUMN IF NOT EXISTS brief TEXT,
  ADD COLUMN IF NOT EXISTS source_url TEXT,
  ADD COLUMN IF NOT EXISTS last_contacted DATE;
CREATE TABLE IF NOT EXISTS deals (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  company TEXT,
  contact_id INTEGER REFERENCES contacts(id) ON DELETE SET NULL,
  lead_id INTEGER REFERENCES leads(id) ON DELETE SET NULL,
  stage TEXT NOT NULL DEFAULT 'Qualified',
  value NUMERIC(14,2) NOT NULL DEFAULT 0,
  tier TEXT,
  source TEXT,
  next_step TEXT,
  next_date DATE,
  expected_close DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE deals ADD COLUMN IF NOT EXISTS deal_type TEXT;
UPDATE deals SET stage = 'Free audit' WHERE stage = 'Free review';
UPDATE deals SET stage = 'Paid discovery' WHERE stage = 'Recap & scope';
UPDATE deals SET stage = 'Build proposal' WHERE stage = 'Proposal';
CREATE TABLE IF NOT EXISTS notes (
  id SERIAL PRIMARY KEY,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('deal', 'lead', 'contact')),
  entity_id INTEGER NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notes_entity_idx ON notes (entity_type, entity_id);
CREATE TABLE IF NOT EXISTS scripts (
  id SERIAL PRIMARY KEY,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT
);
`;

/** Bump this whenever SCHEMA or the seed data changes, so existing databases migrate once. */
const SCHEMA_VERSION = "3";

async function migrate(): Promise<void> {
  // Fast path: one small query on cold start when the database is already up to date.
  try {
    const current = await getPool().query(`SELECT value FROM app_meta WHERE key = 'schema_version'`);
    if (current.rows[0]?.value === SCHEMA_VERSION) return;
  } catch {
    // app_meta does not exist yet: fall through and create everything.
  }

  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    // Serialize migrations across concurrent cold starts.
    await client.query("SELECT pg_advisory_xact_lock(731604)");
    await client.query(SCHEMA);
    const seeded = await client.query(`SELECT 1 FROM app_meta WHERE key = 'scripts_seeded'`);
    if (seeded.rowCount === 0) {
      let order = 0;
      for (const s of DEFAULT_SCRIPTS) {
        await client.query(
          `INSERT INTO scripts (category, title, body, sort_order) VALUES ($1, $2, $3, $4)`,
          [s.category, s.title, s.body, order++]
        );
      }
      await client.query(`INSERT INTO app_meta (key, value) VALUES ('scripts_seeded', 'yes')`);
    }
    await client.query(
      `INSERT INTO app_meta (key, value) VALUES ('schema_version', $1)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      [SCHEMA_VERSION]
    );
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

async function ensureSchema(): Promise<void> {
  if (!global.__salesTrackerSchema) {
    global.__salesTrackerSchema = migrate().catch((err) => {
      global.__salesTrackerSchema = undefined;
      throw err;
    });
  }
  return global.__salesTrackerSchema;
}

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = []
): Promise<T[]> {
  await ensureSchema();
  const res = await getPool().query(text, params);
  return res.rows as T[];
}
