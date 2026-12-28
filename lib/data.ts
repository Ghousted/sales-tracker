import { sql } from "@/lib/db";
import { CALLABLE_STATUSES } from "@/lib/constants";

export type Contact = {
  id: number;
  name: string;
  role: string | null;
  company: string | null;
  email: string | null;
  phone: string | null;
  channel: string | null;
  linkedin: string | null;
  email_status: string | null;
  created_at: string;
};

export type Lead = {
  id: number;
  company: string;
  contact_id: number | null;
  contact_name: string | null;
  contact_phone: string | null;
  contact_role: string | null;
  contact_email: string | null;
  contact_email_status: string | null;
  contact_ref_id: number | null;
  contact_matched: boolean;
  /** True when the main contact, or any contact at the same company, has an email. */
  has_email: boolean;
  icp_id: number | null;
  icp_name: string | null;
  tier: string | null;
  source: string | null;
  branches: number | null;
  status: string;
  next_step: string | null;
  next_date: string | null;
  website: string | null;
  phone: string | null;
  city: string | null;
  fit_score: number | null;
  signals: string | null;
  brief: string | null;
  source_url: string | null;
  last_contacted: string | null;
  deal_id: number | null;
  created_at: string;
};

export type Deal = {
  id: number;
  title: string;
  company: string | null;
  contact_id: number | null;
  contact_name: string | null;
  contact_role: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  contact_email_status: string | null;
  lead_id: number | null;
  stage: string;
  deal_type: string | null;
  value: number;
  tier: string | null;
  source: string | null;
  next_step: string | null;
  next_date: string | null;
  expected_close: string | null;
  created_at: string;
  updated_at: string;
};

export type Note = {
  id: number;
  entity_type: "deal" | "lead" | "contact";
  entity_id: number;
  body: string;
  created_at: string;
};

const DEAL_SELECT = `
  SELECT d.*, c.name AS contact_name, c.role AS contact_role, c.phone AS contact_phone,
         c.email AS contact_email, c.email_status AS contact_email_status,
         d.created_at::text AS created_at, d.updated_at::text AS updated_at
  FROM deals d LEFT JOIN contacts c ON c.id = d.contact_id AND c.workspace_id = d.workspace_id`;

const LEAD_SELECT = `
  SELECT l.*, COALESCE(c.id, m.id) AS contact_ref_id, COALESCE(c.name, m.name) AS contact_name,
         COALESCE(c.phone, m.phone) AS contact_phone, COALESCE(c.role, m.role) AS contact_role,
         COALESCE(c.email, m.email) AS contact_email, COALESCE(c.email_status, m.email_status) AS contact_email_status,
         (c.id IS NULL AND m.id IS NOT NULL) AS contact_matched, i.name AS icp_name,
         EXISTS (
           SELECT 1 FROM contacts ec WHERE ec.workspace_id = l.workspace_id AND ec.email IS NOT NULL
             AND (ec.id = l.contact_id OR lower(trim(ec.company)) = lower(trim(l.company)))
         ) AS has_email,
         l.created_at::text AS created_at,
         (SELECT d.id FROM deals d WHERE d.lead_id = l.id ORDER BY d.id LIMIT 1) AS deal_id
  FROM leads l LEFT JOIN contacts c ON c.id = l.contact_id AND c.workspace_id = l.workspace_id
  LEFT JOIN icps i ON i.id = l.icp_id
  LEFT JOIN LATERAL (
    SELECT mc.id, mc.name, mc.phone, mc.role, mc.email, mc.email_status FROM contacts mc
    WHERE l.contact_id IS NULL AND l.company IS NOT NULL AND mc.workspace_id = l.workspace_id
      AND lower(trim(mc.company)) = lower(trim(l.company))
    ORDER BY mc.id LIMIT 1
  ) m ON true`;

export async function listDeals(ws: number): Promise<Deal[]> {
  return sql<Deal>(`${DEAL_SELECT} WHERE d.workspace_id = $1 ORDER BY d.updated_at DESC`, [ws]);
}

export async function getDeal(ws: number, id: number): Promise<Deal | null> {
  const rows = await sql<Deal>(`${DEAL_SELECT} WHERE d.workspace_id = $1 AND d.id = $2`, [ws, id]);
  return rows[0] ?? null;
}

export async function listLeads(ws: number): Promise<Lead[]> {
  return sql<Lead>(`${LEAD_SELECT} WHERE l.workspace_id = $1 ORDER BY l.created_at DESC`, [ws]);
}

export async function getLead(ws: number, id: number): Promise<Lead | null> {
  const rows = await sql<Lead>(`${LEAD_SELECT} WHERE l.workspace_id = $1 AND l.id = $2`, [ws, id]);
  return rows[0] ?? null;
}

export async function listContacts(ws: number): Promise<Contact[]> {
  return sql<Contact>(
    `SELECT *, created_at::text AS created_at FROM contacts WHERE workspace_id = $1 ORDER BY name ASC`,
    [ws]
  );
}

export async function getContact(ws: number, id: number): Promise<Contact | null> {
  const rows = await sql<Contact>(
    `SELECT *, created_at::text AS created_at FROM contacts WHERE workspace_id = $1 AND id = $2`,
    [ws, id]
  );
  return rows[0] ?? null;
}

export async function dealsForContact(ws: number, id: number): Promise<Deal[]> {
  return sql<Deal>(`${DEAL_SELECT} WHERE d.workspace_id = $1 AND d.contact_id = $2 ORDER BY d.updated_at DESC`, [ws, id]);
}

export async function leadsForContact(ws: number, id: number): Promise<Lead[]> {
  return sql<Lead>(`${LEAD_SELECT} WHERE l.workspace_id = $1 AND l.contact_id = $2 ORDER BY l.created_at DESC`, [ws, id]);
}

export async function listNotes(ws: number, type: Note["entity_type"], id: number): Promise<Note[]> {
  return sql<Note>(
    `SELECT id, entity_type, entity_id, body, created_at::text AS created_at FROM notes
     WHERE workspace_id = $1 AND entity_type = $2 AND entity_id = $3 ORDER BY notes.created_at DESC, id DESC`,
    [ws, type, id]
  );
}

export type Script = {
  id: number;
  category: string;
  title: string;
  body: string;
  sort_order: number;
  updated_at: string;
};

/** Leads ready to call: best fit first, then oldest next step, then least recently contacted. */
export async function callQueue(ws: number): Promise<Lead[]> {
  return sql<Lead>(
    `${LEAD_SELECT}
     WHERE l.workspace_id = $2 AND l.status = ANY($1::text[])
     ORDER BY l.fit_score DESC NULLS LAST, l.next_date ASC NULLS LAST,
              l.last_contacted ASC NULLS FIRST, l.created_at ASC`,
    [CALLABLE_STATUSES as unknown as string[], ws]
  );
}

export async function listScripts(ws: number): Promise<Script[]> {
  return sql<Script>(
    `SELECT id, category, title, body, sort_order, updated_at::text AS updated_at
     FROM scripts WHERE workspace_id = $1 ORDER BY sort_order ASC, id ASC`,
    [ws]
  );
}

export type FunnelCounts = {
  leadsActive: number;
  leadsFromMagnet: number;
  leadsDoNotContact: number;
  dealsByStage: Record<string, { count: number; value: number }>;
  retainers: number;
};

export async function funnelCounts(ws: number): Promise<FunnelCounts> {
  const [leadRows, dealRows, retainerRows] = await Promise.all([
    sql<{ active: string; magnet: string; dnc: string }>(
      `SELECT
         COUNT(*) FILTER (WHERE status IN ('New','Contacted','Qualifying')) AS active,
         COUNT(*) FILTER (WHERE source = 'Lead magnet' AND status <> 'Do not contact') AS magnet,
         COUNT(*) FILTER (WHERE status = 'Do not contact') AS dnc
       FROM leads WHERE workspace_id = $1`,
      [ws]
    ),
    sql<{ stage: string; count: string; value: number }>(
      `SELECT stage, COUNT(*) AS count, COALESCE(SUM(value), 0) AS value FROM deals WHERE workspace_id = $1 GROUP BY stage`,
      [ws]
    ),
    sql<{ count: string }>(
      `SELECT COUNT(*) AS count FROM deals WHERE workspace_id = $1 AND deal_type = 'Retainer' AND stage = 'Won'`,
      [ws]
    ),
  ]);
  const dealsByStage: FunnelCounts["dealsByStage"] = {};
  for (const r of dealRows) dealsByStage[r.stage] = { count: Number(r.count), value: Number(r.value) };
  return {
    leadsActive: Number(leadRows[0]?.active ?? 0),
    leadsFromMagnet: Number(leadRows[0]?.magnet ?? 0),
    leadsDoNotContact: Number(leadRows[0]?.dnc ?? 0),
    dealsByStage,
    retainers: Number(retainerRows[0]?.count ?? 0),
  };
}

/* ---------- ICPs ---------- */

export type Icp = {
  id: number;
  name: string;
  summary: string | null;
  industries: string | null;
  locations: string | null;
  company_size: string | null;
  min_branches: number | null;
  roles: string | null;
  signals: string | null;
  exclusions: string | null;
  search_terms: string | null;
  active: boolean;
  lead_count: number;
  converted_count: number;
  updated_at: string;
};

const ICP_SELECT = `
  SELECT i.id, i.name, i.summary, i.industries, i.locations, i.company_size, i.min_branches, i.roles,
         i.signals, i.exclusions, i.search_terms, i.active, i.updated_at::text AS updated_at,
         (SELECT COUNT(*)::int FROM leads l WHERE l.icp_id = i.id) AS lead_count,
         (SELECT COUNT(*)::int FROM leads l WHERE l.icp_id = i.id AND l.status = 'Converted') AS converted_count
  FROM icps i`;

export async function listIcps(ws: number, activeOnly = false): Promise<Icp[]> {
  return sql<Icp>(
    `${ICP_SELECT} WHERE i.workspace_id = $1 ${activeOnly ? "AND i.active" : ""} ORDER BY i.active DESC, i.name ASC`,
    [ws]
  );
}

export async function getIcp(ws: number, id: number): Promise<Icp | null> {
  const rows = await sql<Icp>(`${ICP_SELECT} WHERE i.workspace_id = $1 AND i.id = $2`, [ws, id]);
  return rows[0] ?? null;
}
