import { sql } from "@/lib/db";
import { CHANNELS } from "@/lib/constants";

export type ContactInput = {
  name: string;
  role: string | null;
  company: string | null;
  email: string | null;
  phone: string | null;
  channel: string | null;
  linkedin: string | null;
};

function clean(v: unknown, max = 300): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === "" ? null : s.slice(0, max);
}

/** Normalizes untrusted input (forms, the API or MCP) into safe column values. */
export function normalizeContact(input: Record<string, unknown>): ContactInput | null {
  const name = clean(input.name);
  if (!name) return null;
  const email = clean(input.email)?.toLowerCase() ?? null;
  const channel = clean(input.channel);
  return {
    name,
    role: clean(input.role),
    company: clean(input.company),
    email: email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null,
    phone: clean(input.phone, 60),
    channel: channel && (CHANNELS as readonly string[]).includes(channel) ? channel : null,
    linkedin: clean(input.linkedin, 500),
  };
}

const COLS = ["name", "role", "company", "email", "phone", "channel", "linkedin"] as const;

export async function insertContact(ws: number, c: ContactInput): Promise<number> {
  const rows = await sql<{ id: number }>(
    `INSERT INTO contacts (workspace_id, ${COLS.join(",")}) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [ws, ...COLS.map((k) => c[k])]
  );
  return rows[0].id;
}

export async function updateContact(ws: number, id: number, c: ContactInput): Promise<void> {
  const sets = COLS.map((k, i) => `${k}=$${i + 1}`).join(", ");
  await sql(`UPDATE contacts SET ${sets} WHERE id=$${COLS.length + 1} AND workspace_id=$${COLS.length + 2}`, [
    ...COLS.map((k) => c[k]),
    id,
    ws,
  ]);
}

/** Finds a contact with the same email, or the same name at the same company. */
export async function findContactDuplicate(ws: number, c: ContactInput): Promise<number | null> {
  const rows = await sql<{ id: number }>(
    `SELECT id FROM contacts WHERE workspace_id = $1 AND (
       ($2::text IS NOT NULL AND lower(email) = $2)
       OR (lower(trim(name)) = lower(trim($3)) AND lower(trim(coalesce(company, ''))) = lower(trim(coalesce($4, ''))))
     ) ORDER BY id LIMIT 1`,
    [ws, c.email, c.name, c.company]
  );
  return rows[0]?.id ?? null;
}
