import { sql } from "@/lib/db";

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
  contact_phone: string | null;
  tier: string | null;
  source: string | null;
  branches: number | null;
  status: string;
  next_step: string | null;
  next_date: string | null;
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
  SELECT d.*, c.name AS contact_name,
         d.created_at::text AS created_at, d.updated_at::text AS updated_at
  FROM deals d LEFT JOIN contacts c ON c.id = d.contact_id`;

const LEAD_SELECT = `
  SELECT l.*, c.name AS contact_name, c.phone AS contact_phone, l.created_at::text AS created_at,
         (SELECT d.id FROM deals d WHERE d.lead_id = l.id ORDER BY d.id LIMIT 1) AS deal_id
  FROM leads l LEFT JOIN contacts c ON c.id = l.contact_id`;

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
