import { sql } from "@/lib/db";
import { CHANNELS } from "@/lib/constants";
import { EMAIL_STATUSES } from "@/lib/emailFinder";

export type ContactInput = {
  name: string;
  role: string | null;
  company: string | null;
  email: string | null;
  phone: string | null;
  channel: string | null;
  linkedin: string | null;
  /** found, pattern or guess when an agent filled the email. Null when a person typed it. */
  email_status: string | null;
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
    email_status: email && EMAIL_STATUSES.includes(input.email_status as never) ? String(input.email_status) : null,
  };
}

const COLS = ["name", "role", "company", "email", "phone", "channel", "linkedin"] as const;

export async function insertContact(ws: number, c: ContactInput): Promise<number> {
  const rows = await sql<{ id: number }>(
    `INSERT INTO contacts (workspace_id, ${COLS.join(",")}, email_status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
    [ws, ...COLS.map((k) => c[k]), c.email_status]
  );
  return rows[0].id;
}

export async function updateContact(ws: number, id: number, c: ContactInput): Promise<void> {
  const sets = COLS.map((k, i) => `${k}=$${i + 1}`).join(", ");
  // A person who edits the form keeps the email status when the email stays the same.
  // A changed email was typed by a person, so it has no agent status.
  const status = `email_status = CASE WHEN email IS NOT DISTINCT FROM $4 THEN email_status ELSE NULL END`;
  await sql(`UPDATE contacts SET ${status}, ${sets} WHERE id=$${COLS.length + 1} AND workspace_id=$${COLS.length + 2}`, [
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

/**
 * Saves a contact, or fills the empty fields of the same contact when it exists already.
 * It never overwrites a field that has a value.
 */
export async function upsertContact(
  ws: number,
  raw: Record<string, unknown>
): Promise<{ id: number; name: string; existing: boolean } | null> {
  const c = normalizeContact(raw);
  if (!c) return null;
  const dup = await findContactDuplicate(ws, c);
  if (dup) {
    await sql(
      `UPDATE contacts SET role = COALESCE(role, $3), email = COALESCE(email, $4), phone = COALESCE(phone, $5),
         channel = COALESCE(channel, $6), linkedin = COALESCE(linkedin, $7), company = COALESCE(company, $8),
         email_status = CASE WHEN email IS NULL THEN $9 ELSE email_status END
       WHERE id = $1 AND workspace_id = $2`,
      [dup, ws, c.role, c.email, c.phone, c.channel, c.linkedin, c.company, c.email_status]
    );
    return { id: dup, name: c.name, existing: true };
  }
  return { id: await insertContact(ws, c), name: c.name, existing: false };
}
