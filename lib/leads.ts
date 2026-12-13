import { sql } from "@/lib/db";
import { LEAD_STATUSES, SOURCES, TIERS } from "@/lib/constants";

export type LeadInput = {
  company: string;
  contact_id?: number | null;
  icp_id?: number | null;
  tier?: string | null;
  source?: string | null;
  branches?: number | null;
  status?: string | null;
  next_step?: string | null;
  next_date?: string | null;
  website?: string | null;
  phone?: string | null;
  city?: string | null;
  fit_score?: number | null;
  signals?: string | null;
  brief?: string | null;
  source_url?: string | null;
};

const MAX = { short: 300, long: 4000 };

function clean(v: unknown, max = MAX.short): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === "" ? null : s.slice(0, max);
}

function cleanInt(v: unknown, min: number, max: number): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, n));
}

function cleanDate(v: unknown): string | null {
  const s = clean(v);
  return s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

function oneOf(v: unknown, allowed: readonly string[]): string | null {
  const s = clean(v);
  return s && allowed.includes(s) ? s : null;
}

/** Normalizes untrusted input (forms or the API) into safe column values. */
export function normalizeLead(input: Record<string, unknown>): LeadInput | null {
  const company = clean(input.company);
  if (!company) return null;
  return {
    company,
    contact_id: cleanInt(input.contact_id, 1, 2_000_000_000),
    icp_id: cleanInt(input.icp_id, 1, 2_000_000_000),
    tier: oneOf(input.tier, TIERS),
    source: oneOf(input.source, SOURCES),
    branches: cleanInt(input.branches, 0, 100_000),
    status: oneOf(input.status, LEAD_STATUSES) ?? "New",
    next_step: clean(input.next_step),
    next_date: cleanDate(input.next_date),
    website: clean(input.website),
    phone: clean(input.phone, 60),
    city: clean(input.city),
    fit_score: cleanInt(input.fit_score, 0, 100),
    signals: clean(input.signals, MAX.long),
    brief: clean(input.brief, MAX.long),
    source_url: clean(input.source_url, 1000),
  };
}

const COLS = [
  "company",
  "contact_id",
  "icp_id",
  "tier",
  "source",
  "branches",
  "status",
  "next_step",
  "next_date",
  "website",
  "phone",
  "city",
  "fit_score",
  "signals",
  "brief",
  "source_url",
] as const;

function values(l: LeadInput): unknown[] {
  return COLS.map((c) => l[c] ?? null);
}

/** Drops a contact or ICP id that does not belong to the workspace. */
async function checkRefs<T extends Partial<LeadInput>>(ws: number, l: T): Promise<T> {
  const out = { ...l };
  if (out.contact_id) {
    const r = await sql(`SELECT 1 FROM contacts WHERE id = $1 AND workspace_id = $2`, [out.contact_id, ws]);
    if (r.length === 0) out.contact_id = null;
  }
  if (out.icp_id) {
    const r = await sql(`SELECT 1 FROM icps WHERE id = $1 AND workspace_id = $2`, [out.icp_id, ws]);
    if (r.length === 0) out.icp_id = null;
  }
  return out;
}

export async function insertLead(ws: number, input: LeadInput): Promise<number> {
  const l = await checkRefs(ws, input);
  const placeholders = COLS.map((_, i) => `$${i + 2}`).join(",");
  const rows = await sql<{ id: number }>(
    `INSERT INTO leads (workspace_id, ${COLS.join(",")}) VALUES ($1, ${placeholders}) RETURNING id`,
    [ws, ...values(l)]
  );
  return rows[0].id;
}

export async function updateLead(ws: number, id: number, input: LeadInput): Promise<void> {
  const l = await checkRefs(ws, input);
  const sets = COLS.map((c, i) => `${c}=$${i + 1}`).join(", ");
  await sql(`UPDATE leads SET ${sets} WHERE id=$${COLS.length + 1} AND workspace_id=$${COLS.length + 2}`, [
    ...values(l),
    id,
    ws,
  ]);
}

/** Fields an agent may change on an existing lead. Status is handled separately. */
const PATCHABLE = [
  "icp_id",
  "contact_id",
  "website",
  "phone",
  "city",
  "branches",
  "tier",
  "source",
  "fit_score",
  "signals",
  "brief",
  "source_url",
  "next_step",
  "next_date",
] as const;

/**
 * Normalizes a partial update. Only keys present in the input are returned.
 * A key sent as null or "" clears that field.
 */
export function normalizePatch(input: Record<string, unknown>): Partial<LeadInput> {
  const out: Partial<LeadInput> = {};
  const full = normalizeLead({ company: "x", ...input }) as LeadInput;
  for (const k of PATCHABLE) {
    if (!Object.prototype.hasOwnProperty.call(input, k)) continue;
    const raw = input[k];
    const clearing = raw === null || (typeof raw === "string" && raw.trim() === "");
    const value = full[k] ?? null;
    // An invalid value (unknown tier, bad date, non-number) is ignored rather than wiping the field.
    if (value === null && !clearing) continue;
    (out as Record<string, unknown>)[k] = value;
  }
  if (Object.prototype.hasOwnProperty.call(input, "status")) {
    const s = clean(input.status);
    if (s && LEAD_STATUSES.includes(s as (typeof LEAD_STATUSES)[number]) && s !== "Converted") out.status = s;
  }
  return out;
}

export async function patchLead(ws: number, id: number, input: Partial<LeadInput>): Promise<string[]> {
  const patch = await checkRefs(ws, input);
  const keys = Object.keys(patch) as (keyof LeadInput)[];
  if (keys.length === 0) return [];
  const sets = keys.map((k, i) => `${k}=$${i + 1}`).join(", ");
  await sql(`UPDATE leads SET ${sets} WHERE id=$${keys.length + 1} AND workspace_id=$${keys.length + 2}`, [
    ...keys.map((k) => patch[k] ?? null),
    id,
    ws,
  ]);
  return keys;
}

/** Lowercased domain of a website, for duplicate checks. */
export function domainOf(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    return u.hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

/** Finds an existing lead with the same company name or website domain. */
export async function findDuplicate(
  ws: number,
  l: { company: string; website?: string | null }
): Promise<{ id: number; status: string } | null> {
  const domain = domainOf(l.website);
  const rows = await sql<{ id: number; status: string; company: string; website: string | null }>(
    `SELECT id, status, company, website FROM leads
     WHERE workspace_id = $3 AND (lower(company) = lower($1) OR ($2::text IS NOT NULL AND website ILIKE '%' || $2 || '%'))
     ORDER BY id LIMIT 20`,
    [l.company, domain, ws]
  );
  const match = rows.find(
    (r) =>
      r.company.toLowerCase() === l.company.toLowerCase() ||
      (domain !== null && domainOf(r.website) === domain)
  );
  return match ? { id: match.id, status: match.status } : null;
}

/** Adds a note to a lead, deal or contact in a workspace. */
export async function insertNote(ws: number, type: "lead" | "deal" | "contact", id: number, body: string): Promise<void> {
  await sql(`INSERT INTO notes (workspace_id, entity_type, entity_id, body) VALUES ($1, $2, $3, $4)`, [ws, type, id, body]);
}
