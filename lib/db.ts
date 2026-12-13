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

-- Accounts and workspaces (one workspace for each company you sell for).
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  password_hash TEXT,
  session_version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS workspaces (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  website TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS workspace_members (
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'owner',
  PRIMARY KEY (workspace_id, user_id)
);
INSERT INTO workspaces (name) SELECT 'My company' WHERE NOT EXISTS (SELECT 1 FROM workspaces);

ALTER TABLE contacts ADD COLUMN IF NOT EXISTS workspace_id INTEGER REFERENCES workspaces(id) ON DELETE CASCADE;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS linkedin TEXT;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS workspace_id INTEGER REFERENCES workspaces(id) ON DELETE CASCADE;
ALTER TABLE deals ADD COLUMN IF NOT EXISTS workspace_id INTEGER REFERENCES workspaces(id) ON DELETE CASCADE;
ALTER TABLE notes ADD COLUMN IF NOT EXISTS workspace_id INTEGER REFERENCES workspaces(id) ON DELETE CASCADE;
ALTER TABLE scripts ADD COLUMN IF NOT EXISTS workspace_id INTEGER REFERENCES workspaces(id) ON DELETE CASCADE;
UPDATE contacts SET workspace_id = (SELECT MIN(id) FROM workspaces) WHERE workspace_id IS NULL;
UPDATE leads SET workspace_id = (SELECT MIN(id) FROM workspaces) WHERE workspace_id IS NULL;
UPDATE deals SET workspace_id = (SELECT MIN(id) FROM workspaces) WHERE workspace_id IS NULL;
UPDATE notes SET workspace_id = (SELECT MIN(id) FROM workspaces) WHERE workspace_id IS NULL;
UPDATE scripts SET workspace_id = (SELECT MIN(id) FROM workspaces) WHERE workspace_id IS NULL;
ALTER TABLE contacts ALTER COLUMN workspace_id SET NOT NULL;
ALTER TABLE leads ALTER COLUMN workspace_id SET NOT NULL;
ALTER TABLE deals ALTER COLUMN workspace_id SET NOT NULL;
ALTER TABLE notes ALTER COLUMN workspace_id SET NOT NULL;
ALTER TABLE scripts ALTER COLUMN workspace_id SET NOT NULL;
-- Rows written without a workspace (for example by an older deployment after a rollback) go to the first one.
DO $$
DECLARE first_ws INTEGER;
BEGIN
  SELECT MIN(id) INTO first_ws FROM workspaces;
  EXECUTE format('ALTER TABLE contacts ALTER COLUMN workspace_id SET DEFAULT %s', first_ws);
  EXECUTE format('ALTER TABLE leads ALTER COLUMN workspace_id SET DEFAULT %s', first_ws);
  EXECUTE format('ALTER TABLE deals ALTER COLUMN workspace_id SET DEFAULT %s', first_ws);
  EXECUTE format('ALTER TABLE notes ALTER COLUMN workspace_id SET DEFAULT %s', first_ws);
  EXECUTE format('ALTER TABLE scripts ALTER COLUMN workspace_id SET DEFAULT %s', first_ws);
END $$;
CREATE INDEX IF NOT EXISTS contacts_ws_idx ON contacts (workspace_id);
CREATE INDEX IF NOT EXISTS leads_ws_idx ON leads (workspace_id);
CREATE INDEX IF NOT EXISTS deals_ws_idx ON deals (workspace_id);
CREATE INDEX IF NOT EXISTS scripts_ws_idx ON scripts (workspace_id);

-- Ideal customer profiles, used by people and by AI agents to find leads.
CREATE TABLE IF NOT EXISTS icps (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  summary TEXT,
  industries TEXT,
  locations TEXT,
  company_size TEXT,
  min_branches INTEGER,
  roles TEXT,
  signals TEXT,
  exclusions TEXT,
  search_terms TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS icps_ws_idx ON icps (workspace_id);
ALTER TABLE leads ADD COLUMN IF NOT EXISTS icp_id INTEGER REFERENCES icps(id) ON DELETE SET NULL;

-- Google Places searches for each day, so the app can stop before Google charges.
CREATE TABLE IF NOT EXISTS places_usage (
  day DATE PRIMARY KEY,
  searches INTEGER NOT NULL DEFAULT 0
);

-- SearXNG web searches for each day (people search), so the search engines behind it do not block the app.
CREATE TABLE IF NOT EXISTS web_search_usage (
  day DATE PRIMARY KEY,
  searches INTEGER NOT NULL DEFAULT 0
);
-- How sure an agent is about a contact's email: found on the site, built from the site's pattern, or a guess.
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS email_status TEXT;

-- API keys for agents. Only a SHA-256 hash of each key is stored.
CREATE TABLE IF NOT EXISTS api_keys (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  key_prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ
);
-- 'write' keys can change data. 'read' keys can only look.
ALTER TABLE api_keys ADD COLUMN IF NOT EXISTS scope TEXT NOT NULL DEFAULT 'write';

-- What each agent changed, so people can see and check its work.
CREATE TABLE IF NOT EXISTS agent_activity (
  id SERIAL PRIMARY KEY,
  workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  api_key_id INTEGER REFERENCES api_keys(id) ON DELETE SET NULL,
  agent_name TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id INTEGER,
  summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS agent_activity_ws_idx ON agent_activity (workspace_id, created_at DESC);
`;

/** Adds the starter scripts to a workspace. */
export async function seedScripts(
  run: (text: string, params: unknown[]) => Promise<unknown>,
  workspaceId: number
): Promise<void> {
  let order = 0;
  for (const s of DEFAULT_SCRIPTS) {
    await run(
      `INSERT INTO scripts (workspace_id, category, title, body, sort_order) VALUES ($1, $2, $3, $4, $5)`,
      [workspaceId, s.category, s.title, s.body, order++]
    );
  }
}

/** Bump this whenever SCHEMA or the seed data changes, so existing databases migrate once. */
const SCHEMA_VERSION = "7";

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
      const ws = await client.query(`SELECT MIN(id) AS id FROM workspaces`);
      await seedScripts((t, p) => client.query(t, p), ws.rows[0].id);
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
