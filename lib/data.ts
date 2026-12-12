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
  created_at: string;
};

export type Lead = {
  id: number;
  company: string;
  contact_id: number | null;
  contact_name: string | null;
  contact_role: string | null;
  /** The linked contact, or else a contact at the same company. */
  contact_ref_id: number | null;
  contact_phone: string | null;
  /** True when the contact was found by company name, not linked. */
  contact_matched: boolean;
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

export type Script = {
  id: number;
  category: string;
  title: string;
  body: string;
  sort_order: number;
  updated_at: string;
};

const DEAL_SELECT = `
  SELECT d.*, c.name AS contact_name,
         d.created_at::text AS created_at, d.updated_at::text AS updated_at
  FROM deals d LEFT JOIN contacts c ON c.id = d.contact_id`;

// When a lead has no linked contact, fall back to a contact at the same company.
const LEAD_SELECT = `
  SELECT l.*,
         COALESCE(c.id, m.id) AS contact_ref_id,
         COALESCE(c.name, m.name) AS contact_name,
         COALESCE(c.role, m.role) AS contact_role,
         COALESCE(c.phone, m.phone) AS contact_phone,
         (c.id IS NULL AND m.id IS NOT NULL) AS contact_matched,
         l.created_at::text AS created_at,
         (SELECT d.id FROM deals d WHERE d.lead_id = l.id ORDER BY d.id LIMIT 1) AS deal_id
  FROM leads l
  LEFT JOIN contacts c ON c.id = l.contact_id
  LEFT JOIN LATERAL (
    SELECT mc.id, mc.name, mc.role, mc.phone FROM contacts mc
    WHERE l.contact_id IS NULL AND l.company IS NOT NULL
      AND lower(trim(mc.company)) = lower(trim(l.company))
    ORDER BY mc.id LIMIT 1
  ) m ON true`;

export async function listDeals(): Promise<Deal[]> {
  return sql<Deal>(`${DEAL_SELECT} ORDER BY d.updated_at DESC`);
}

export async function getDeal(id: number): Promise<Deal | null> {
  const rows = await sql<Deal>(`${DEAL_SELECT} WHERE d.id = $1`, [id]);
  return rows[0] ?? null;
}

export async function listLeads(): Promise<Lead[]> {
  return sql<Lead>(`${LEAD_SELECT} ORDER BY l.created_at DESC`);
}

export async function getLead(id: number): Promise<Lead | null> {
  const rows = await sql<Lead>(`${LEAD_SELECT} WHERE l.id = $1`, [id]);
  return rows[0] ?? null;
}

/** Leads ready to call: best fit first, then oldest next step, then least recently contacted. */
export async function callQueue(): Promise<Lead[]> {
  return sql<Lead>(
    `${LEAD_SELECT}
     WHERE l.status = ANY($1::text[])
     ORDER BY l.fit_score DESC NULLS LAST, l.next_date ASC NULLS LAST,
              l.last_contacted ASC NULLS FIRST, l.created_at ASC`,
    [CALLABLE_STATUSES as unknown as string[]]
  );
}

export async function listContacts(): Promise<Contact[]> {
  return sql<Contact>(
    `SELECT *, created_at::text AS created_at FROM contacts ORDER BY name ASC`
  );
}

export async function getContact(id: number): Promise<Contact | null> {
  const rows = await sql<Contact>(
    `SELECT *, created_at::text AS created_at FROM contacts WHERE id = $1`,
    [id]
  );
  return rows[0] ?? null;
}

export async function dealsForContact(id: number): Promise<Deal[]> {
  return sql<Deal>(`${DEAL_SELECT} WHERE d.contact_id = $1 ORDER BY d.updated_at DESC`, [id]);
}

export async function leadsForContact(id: number): Promise<Lead[]> {
  return sql<Lead>(`${LEAD_SELECT} WHERE l.contact_id = $1 ORDER BY l.created_at DESC`, [id]);
}

export async function listNotes(type: Note["entity_type"], id: number): Promise<Note[]> {
  return sql<Note>(
    `SELECT id, entity_type, entity_id, body, created_at::text AS created_at FROM notes
     WHERE entity_type = $1 AND entity_id = $2 ORDER BY notes.created_at DESC, id DESC`,
    [type, id]
  );
}

export async function listScripts(): Promise<Script[]> {
  return sql<Script>(
    `SELECT id, category, title, body, sort_order, updated_at::text AS updated_at
     FROM scripts ORDER BY sort_order ASC, id ASC`
  );
}

export type FunnelCounts = {
  leadsActive: number;
  leadsFromMagnet: number;
  leadsDoNotContact: number;
  dealsByStage: Record<string, { count: number; value: number }>;
  retainers: number;
};

export async function funnelCounts(): Promise<FunnelCounts> {
  const [leadRows, dealRows, retainerRows] = await Promise.all([
    sql<{ active: string; magnet: string; dnc: string }>(
      `SELECT
         COUNT(*) FILTER (WHERE status IN ('New','Contacted','Qualifying')) AS active,
         COUNT(*) FILTER (WHERE source = 'Lead magnet' AND status <> 'Do not contact') AS magnet,
         COUNT(*) FILTER (WHERE status = 'Do not contact') AS dnc
       FROM leads`
    ),
    sql<{ stage: string; count: string; value: number }>(
      `SELECT stage, COUNT(*) AS count, COALESCE(SUM(value), 0) AS value FROM deals GROUP BY stage`
    ),
    sql<{ count: string }>(
      `SELECT COUNT(*) AS count FROM deals WHERE deal_type = 'Retainer' AND stage = 'Won'`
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
