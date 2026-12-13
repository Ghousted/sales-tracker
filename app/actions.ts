"use server";

import { cookies } from "next/headers";
import { redirect as nextRedirect, RedirectType } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { expectedToken, safeEqual } from "@/lib/session";
import { insertLead, normalizeLead, updateLead } from "@/lib/leads";
import { todayManila } from "@/lib/format";
import {
  CALL_OUTCOMES,
  CHANNELS,
  DEAL_STAGES,
  DEAL_TYPES,
  OUTCOME_STATUS,
  SCRIPT_CATEGORIES,
  SESSION_COOKIE,
  SOURCES,
  TIERS,
} from "@/lib/constants";

export type ActionResult = { ok: true; id?: number } | { ok: false; error: string };

/* ---------- helpers ---------- */

// Replace the history entry, so "back" (and closing a modal) returns to the page the user came from.
function redirect(url: string): never {
  nextRedirect(url, RedirectType.replace);
}

function str(fd: FormData, key: string): string | null {
  const v = fd.get(key);
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t === "" ? null : t;
}

function int(fd: FormData, key: string): number | null {
  const v = str(fd, key);
  if (v === null) return null;
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : null;
}

function money(fd: FormData, key: string): number {
  const v = str(fd, key);
  if (v === null) return 0;
  const n = parseFloat(v.replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function date(fd: FormData, key: string): string | null {
  const v = str(fd, key);
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

function oneOf<T extends readonly string[]>(value: string | null, allowed: T): T[number] | null {
  return value && (allowed as readonly string[]).includes(value) ? (value as T[number]) : null;
}

function refreshAll() {
  for (const p of ["/pipeline", "/deals", "/leads", "/calls", "/contacts", "/playbook"]) revalidatePath(p);
}

/* ---------- auth ---------- */

export async function login(formData: FormData) {
  const password = str(formData, "password") ?? "";
  const configured = process.env.APP_PASSWORD;
  const token = await expectedToken();
  if (!configured || !token) redirect("/login?error=config");
  if (!safeEqual(password, configured)) redirect("/login?error=1");

  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  redirect("/pipeline");
}

export async function logout() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  redirect("/login");
}

/* ---------- contacts ---------- */

export async function saveContact(formData: FormData) {
  const id = int(formData, "id");
  const name = str(formData, "name");
  if (!name) redirect(id ? `/contacts/${id}?error=name` : "/contacts/new?error=name");
  const values = [
    name,
    str(formData, "role"),
    str(formData, "company"),
    str(formData, "email"),
    str(formData, "phone"),
    oneOf(str(formData, "channel"), CHANNELS),
  ];
  let savedId = id;
  if (id) {
    await sql(
      `UPDATE contacts SET name=$1, role=$2, company=$3, email=$4, phone=$5, channel=$6 WHERE id=$7`,
      [...values, id]
    );
  } else {
    const rows = await sql<{ id: number }>(
      `INSERT INTO contacts (name, role, company, email, phone, channel)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      values
    );
    savedId = rows[0].id;
  }
  refreshAll();
  redirect(`/contacts/${savedId}`);
}

export async function deleteContact(formData: FormData) {
  const id = int(formData, "id");
  if (id) {
    await sql(`DELETE FROM notes WHERE entity_type='contact' AND entity_id=$1`, [id]);
    await sql(`DELETE FROM contacts WHERE id=$1`, [id]);
  }
  refreshAll();
  redirect("/contacts");
}

/* ---------- leads ---------- */

export async function saveLead(formData: FormData) {
  const id = int(formData, "id");
  const fields: Record<string, unknown> = {};
  formData.forEach((v, k) => {
    if (typeof v === "string") fields[k] = v;
  });
  const lead = normalizeLead(fields);
  if (!lead) redirect(id ? `/leads/${id}?error=company` : "/leads/new?error=company");
  let savedId = id;
  if (id) await updateLead(id, lead);
  else savedId = await insertLead(lead);
  refreshAll();
  redirect(`/leads/${savedId}`);
}

export async function deleteLead(formData: FormData) {
  const id = int(formData, "id");
  if (id) {
    await sql(`DELETE FROM notes WHERE entity_type='lead' AND entity_id=$1`, [id]);
    await sql(`DELETE FROM leads WHERE id=$1`, [id]);
  }
  refreshAll();
  redirect("/leads");
}

export async function convertLead(formData: FormData) {
  const id = int(formData, "id");
  if (!id) redirect("/leads");
  const leads = await sql<{
    company: string;
    contact_id: number | null;
    tier: string | null;
    source: string | null;
    next_step: string | null;
    next_date: string | null;
  }>(`SELECT company, contact_id, tier, source, next_step, next_date FROM leads WHERE id=$1`, [id]);
  const lead = leads[0];
  if (!lead) redirect("/leads");
  const rows = await sql<{ id: number }>(
    `INSERT INTO deals (title, company, contact_id, lead_id, stage, deal_type, tier, source, next_step, next_date)
     VALUES ($1,$2,$3,$4,'Free audit','Paid discovery',$5,$6,$7,$8) RETURNING id`,
    [
      lead.company,
      lead.company,
      lead.contact_id,
      id,
      lead.tier,
      lead.source,
      lead.next_step,
      lead.next_date,
    ]
  );
  await sql(`UPDATE leads SET status='Converted' WHERE id=$1`, [id]);
  refreshAll();
  redirect(`/deals/${rows[0].id}`);
}

/* ---------- deals ---------- */

export async function saveDeal(formData: FormData) {
  const id = int(formData, "id");
  const title = str(formData, "title");
  if (!title) redirect(id ? `/deals/${id}?error=title` : "/deals/new?error=title");
  const values = [
    title,
    str(formData, "company"),
    int(formData, "contact_id"),
    oneOf(str(formData, "stage"), DEAL_STAGES) ?? "Qualified",
    oneOf(str(formData, "deal_type"), DEAL_TYPES),
    money(formData, "value"),
    oneOf(str(formData, "tier"), TIERS),
    oneOf(str(formData, "source"), SOURCES),
    str(formData, "next_step"),
    date(formData, "next_date"),
    date(formData, "expected_close"),
  ];
  let savedId = id;
  if (id) {
    await sql(
      `UPDATE deals SET title=$1, company=$2, contact_id=$3, stage=$4, deal_type=$5, value=$6, tier=$7,
       source=$8, next_step=$9, next_date=$10, expected_close=$11, updated_at=now() WHERE id=$12`,
      [...values, id]
    );
  } else {
    const rows = await sql<{ id: number }>(
      `INSERT INTO deals (title, company, contact_id, stage, deal_type, value, tier, source, next_step, next_date, expected_close)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      values
    );
    savedId = rows[0].id;
  }
  refreshAll();
  redirect(`/deals/${savedId}`);
}

export async function deleteDeal(formData: FormData) {
  const id = int(formData, "id");
  if (id) {
    await sql(`DELETE FROM notes WHERE entity_type='deal' AND entity_id=$1`, [id]);
    await sql(`DELETE FROM deals WHERE id=$1`, [id]);
  }
  refreshAll();
  redirect("/deals");
}

export async function moveDeal(id: number, stage: string) {
  const valid = oneOf(stage, DEAL_STAGES);
  if (!Number.isInteger(id) || !valid) return { ok: false };
  await sql(`UPDATE deals SET stage=$1, updated_at=now() WHERE id=$2`, [valid, id]);
  refreshAll();
  revalidatePath(`/deals/${id}`);
  return { ok: true };
}

/* ---------- notes ---------- */

const NOTE_PATHS = { deal: "/deals", lead: "/leads", contact: "/contacts" } as const;

export async function addNote(formData: FormData) {
  const type = oneOf(str(formData, "entity_type"), ["deal", "lead", "contact"] as const);
  const entityId = int(formData, "entity_id");
  const body = str(formData, "body");
  if (!type || !entityId) return;
  if (body) {
    await sql(`INSERT INTO notes (entity_type, entity_id, body) VALUES ($1,$2,$3)`, [
      type,
      entityId,
      body,
    ]);
    if (type === "deal") await sql(`UPDATE deals SET updated_at=now() WHERE id=$1`, [entityId]);
  }
  revalidatePath(`${NOTE_PATHS[type]}/${entityId}`);
}

export async function deleteNote(formData: FormData) {
  const id = int(formData, "id");
  const type = oneOf(str(formData, "entity_type"), ["deal", "lead", "contact"] as const);
  const entityId = int(formData, "entity_id");
  if (id) await sql(`DELETE FROM notes WHERE id=$1`, [id]);
  if (type && entityId) revalidatePath(`${NOTE_PATHS[type]}/${entityId}`);
}

/* ---------- calls ---------- */

function failure(err: unknown): ActionResult {
  console.error(err);
  return { ok: false, error: "Something went wrong while saving. Please try again." };
}

/** Logs a cold call on a lead: adds a note, updates status, last contacted, and next step. */
export async function logCall(formData: FormData): Promise<ActionResult> {
  const id = int(formData, "lead_id");
  const outcome = oneOf(str(formData, "outcome"), CALL_OUTCOMES);
  if (!id || !outcome) return { ok: false, error: "Please choose how the call went." };
  const note = str(formData, "note");
  const nextStep = str(formData, "next_step");
  const nextDate = date(formData, "next_date");
  try {
    await sql(
      `UPDATE leads SET
         last_contacted = $2,
         status = CASE WHEN $3::text IS NULL OR status = 'Converted' THEN status ELSE $3 END,
         next_step = COALESCE($4, next_step),
         next_date = CASE WHEN $4::text IS NOT NULL OR $5::date IS NOT NULL THEN $5::date ELSE next_date END
       WHERE id = $1`,
      [id, todayManila(), OUTCOME_STATUS[outcome], nextStep, nextDate]
    );
    await sql(`INSERT INTO notes (entity_type, entity_id, body) VALUES ('lead', $1, $2)`, [
      id,
      `Call: ${outcome}${note ? `\n${note}` : ""}`,
    ]);
    refreshAll();
    revalidatePath(`/leads/${id}`);
    return { ok: true, id };
  } catch (e) {
    return failure(e);
  }
}

/* ---------- scripts ---------- */

export async function saveScript(formData: FormData): Promise<ActionResult> {
  const id = int(formData, "id");
  const category = oneOf(str(formData, "category"), SCRIPT_CATEGORIES);
  const title = str(formData, "title")?.slice(0, 200) ?? null;
  const body = str(formData, "body")?.slice(0, 20000) ?? null;
  if (!category || !title || !body) return { ok: false, error: "Please fill in the category, title, and script." };
  try {
    if (id) {
      await sql(`UPDATE scripts SET category=$1, title=$2, body=$3, updated_at=now() WHERE id=$4`, [
        category,
        title,
        body,
        id,
      ]);
    } else {
      await sql(
        `INSERT INTO scripts (category, title, body, sort_order)
         VALUES ($1, $2, $3, COALESCE((SELECT MAX(sort_order) + 1 FROM scripts), 0))`,
        [category, title, body]
      );
    }
    revalidatePath("/scripts");
    return { ok: true };
  } catch (e) {
    return failure(e);
  }
}

export async function deleteScript(formData: FormData): Promise<ActionResult> {
  const id = int(formData, "id");
  try {
    if (id) await sql(`DELETE FROM scripts WHERE id=$1`, [id]);
    revalidatePath("/scripts");
    return { ok: true };
  } catch (e) {
    return failure(e);
  }
}
