"use server";

import { cookies } from "next/headers";
import { redirect as nextRedirect, RedirectType } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { expectedToken, safeEqual } from "@/lib/session";
import {
  CHANNELS,
  DEAL_STAGES,
  LEAD_STATUSES,
  SESSION_COOKIE,
  SOURCES,
  TIERS,
} from "@/lib/constants";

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
  for (const p of ["/pipeline", "/deals", "/leads", "/contacts"]) revalidatePath(p);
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
  const company = str(formData, "company");
  if (!company) redirect(id ? `/leads/${id}?error=company` : "/leads/new?error=company");
  const values = [
    company,
    int(formData, "contact_id"),
    oneOf(str(formData, "tier"), TIERS),
    oneOf(str(formData, "source"), SOURCES),
    int(formData, "branches"),
    oneOf(str(formData, "status"), LEAD_STATUSES) ?? "New",
    str(formData, "next_step"),
    date(formData, "next_date"),
  ];
  let savedId = id;
  if (id) {
    await sql(
      `UPDATE leads SET company=$1, contact_id=$2, tier=$3, source=$4, branches=$5,
       status=$6, next_step=$7, next_date=$8 WHERE id=$9`,
      [...values, id]
    );
  } else {
    const rows = await sql<{ id: number }>(
      `INSERT INTO leads (company, contact_id, tier, source, branches, status, next_step, next_date)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      values
    );
    savedId = rows[0].id;
  }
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
    `INSERT INTO deals (title, company, contact_id, lead_id, stage, tier, source, next_step, next_date)
     VALUES ($1,$2,$3,$4,'Qualified',$5,$6,$7,$8) RETURNING id`,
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
      `UPDATE deals SET title=$1, company=$2, contact_id=$3, stage=$4, value=$5, tier=$6,
       source=$7, next_step=$8, next_date=$9, expected_close=$10, updated_at=now() WHERE id=$11`,
      [...values, id]
    );
  } else {
    const rows = await sql<{ id: number }>(
      `INSERT INTO deals (title, company, contact_id, stage, value, tier, source, next_step, next_date, expected_close)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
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
