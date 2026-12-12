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

// Replace the history entry, so "back" (and closing a drawer) returns to the page the user came from.
function redirect(url: string): never {
  nextRedirect(url, RedirectType.replace);
}

export type ActionResult = { ok: true; id?: number } | { ok: false; error: string };

/* ---------- helpers ---------- */

function str(fd: FormData, key: string, max = 4000): string | null {
  const v = fd.get(key);
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t === "" ? null : t.slice(0, max);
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

function formObject(fd: FormData): Record<string, unknown> {
  const o: Record<string, unknown> = {};
  fd.forEach((v, k) => {
    if (typeof v === "string") o[k] = v;
  });
  return o;
}

function refreshAll() {
  for (const p of ["/pipeline", "/deals", "/leads", "/calls", "/contacts", "/playbook"]) revalidatePath(p);
}

function failure(err: unknown): ActionResult {
  console.error(err);
  return { ok: false, error: "Something went wrong while saving. Please try again." };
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

function contactValues(fd: FormData) {
  return [
    str(fd, "name", 300),
    str(fd, "role", 300),
    str(fd, "company", 300),
    str(fd, "email", 300),
    str(fd, "phone", 60),
    oneOf(str(fd, "channel"), CHANNELS),
  ];
}

export async function createContact(formData: FormData): Promise<ActionResult> {
  const values = contactValues(formData);
  if (!values[0]) return { ok: false, error: "Please enter the contact's name." };
  try {
    const rows = await sql<{ id: number }>(
      `INSERT INTO contacts (name, role, company, email, phone, channel)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      values
    );
    refreshAll();
    return { ok: true, id: rows[0].id };
  } catch (e) {
    return failure(e);
  }
}

export async function saveContact(formData: FormData) {
  const id = int(formData, "id");
  if (!id) redirect("/contacts");
  const values = contactValues(formData);
  if (!values[0]) redirect(`/contacts/${id}?error=name`);
  await sql(
    `UPDATE contacts SET name=$1, role=$2, company=$3, email=$4, phone=$5, channel=$6 WHERE id=$7`,
    [...values, id]
  );
  refreshAll();
  redirect(`/contacts/${id}`);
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

export async function createLead(formData: FormData): Promise<ActionResult> {
  const lead = normalizeLead(formObject(formData));
  if (!lead) return { ok: false, error: "Please enter the company name." };
  try {
    const id = await insertLead(lead);
    refreshAll();
    return { ok: true, id };
  } catch (e) {
    return failure(e);
  }
}

export async function saveLead(formData: FormData) {
  const id = int(formData, "id");
  if (!id) redirect("/leads");
  const lead = normalizeLead(formObject(formData));
  if (!lead) redirect(`/leads/${id}?error=company`);
  await updateLead(id, lead);
  refreshAll();
  redirect(`/leads/${id}`);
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

/** Logs a cold call on a lead: adds a note, updates status, last contacted, and next step. */
export async function logCall(formData: FormData): Promise<ActionResult> {
  const id = int(formData, "lead_id");
  const outcome = oneOf(str(formData, "outcome"), CALL_OUTCOMES);
  if (!id || !outcome) return { ok: false, error: "Please choose how the call went." };
  const note = str(formData, "note");
  const nextStep = str(formData, "next_step", 300);
  const nextDate = date(formData, "next_date");
  try {
    const newStatus = OUTCOME_STATUS[outcome];
    await sql(
      `UPDATE leads SET
         last_contacted = $2,
         status = CASE WHEN $3::text IS NULL OR status IN ('Converted') THEN status ELSE $3 END,
         next_step = COALESCE($4, next_step),
         next_date = CASE WHEN $4::text IS NOT NULL OR $5::date IS NOT NULL THEN $5::date ELSE next_date END
       WHERE id = $1`,
      [id, todayManila(), newStatus, nextStep, nextDate]
    );
    const body = `Call: ${outcome}${note ? `\n${note}` : ""}`;
    await sql(`INSERT INTO notes (entity_type, entity_id, body) VALUES ('lead', $1, $2)`, [id, body]);
    refreshAll();
    revalidatePath(`/leads/${id}`);
    return { ok: true, id };
  } catch (e) {
    return failure(e);
  }
}

/* ---------- deals ---------- */

function dealValues(fd: FormData) {
  return [
    str(fd, "title", 300),
    str(fd, "company", 300),
    int(fd, "contact_id"),
    oneOf(str(fd, "stage"), DEAL_STAGES) ?? "Qualified",
    oneOf(str(fd, "deal_type"), DEAL_TYPES),
    money(fd, "value"),
    oneOf(str(fd, "tier"), TIERS),
    oneOf(str(fd, "source"), SOURCES),
    str(fd, "next_step", 300),
    date(fd, "next_date"),
    date(fd, "expected_close"),
  ];
}

export async function createDeal(formData: FormData): Promise<ActionResult> {
  const values = dealValues(formData);
  if (!values[0]) return { ok: false, error: "Please give the deal a name." };
  try {
    const rows = await sql<{ id: number }>(
      `INSERT INTO deals (title, company, contact_id, stage, deal_type, value, tier, source, next_step, next_date, expected_close)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      values
    );
    refreshAll();
    return { ok: true, id: rows[0].id };
  } catch (e) {
    return failure(e);
  }
}

export async function saveDeal(formData: FormData) {
  const id = int(formData, "id");
  if (!id) redirect("/deals");
  const values = dealValues(formData);
  if (!values[0]) redirect(`/deals/${id}?error=title`);
  await sql(
    `UPDATE deals SET title=$1, company=$2, contact_id=$3, stage=$4, deal_type=$5, value=$6, tier=$7,
     source=$8, next_step=$9, next_date=$10, expected_close=$11, updated_at=now() WHERE id=$12`,
    [...values, id]
  );
  refreshAll();
  redirect(`/deals/${id}`);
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

/* ---------- scripts ---------- */

export async function saveScript(formData: FormData): Promise<ActionResult> {
  const id = int(formData, "id");
  const category = oneOf(str(formData, "category"), SCRIPT_CATEGORIES);
  const title = str(formData, "title", 200);
  const body = str(formData, "body", 20000);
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

export async function deleteScript(formData: FormData) {
  const id = int(formData, "id");
  if (id) await sql(`DELETE FROM scripts WHERE id=$1`, [id]);
  revalidatePath("/scripts");
}
