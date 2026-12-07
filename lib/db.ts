import { Pool, types } from "pg";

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
CREATE TABLE IF NOT EXISTS notes (
  id SERIAL PRIMARY KEY,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('deal', 'lead', 'contact')),
  entity_id INTEGER NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notes_entity_idx ON notes (entity_type, entity_id);
`;

async function ensureSchema(): Promise<void> {
  if (!global.__salesTrackerSchema) {
    global.__salesTrackerSchema = getPool()
      .query(SCHEMA)
      .then(() => undefined)
      .catch((err) => {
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
