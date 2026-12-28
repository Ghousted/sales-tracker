"use server";

import { cookies } from "next/headers";
import { redirect as nextRedirect, RedirectType } from "next/navigation";
import { revalidatePath } from "next/cache";
import { seedScripts, sql } from "@/lib/db";
import { signSession, SESSION_MAX_AGE } from "@/lib/session";
import { insertLead, insertNote, normalizeLead, updateLead } from "@/lib/leads";
import { insertContact, normalizeContact, updateContact, upsertContact } from "@/lib/contacts";
import {
  allowedEmails,
  ensureUser,
  hashPassword,
  normalizeEmail,
  requireContext,
  secretEquals,
  verifyPassword,
  wsId,
} from "@/lib/auth";
import { createApiKey, revokeApiKey } from "@/lib/apiKeys";
import { todayManila } from "@/lib/format";
import {
  CALL_OUTCOMES,
  DEAL_STAGES,
  DEAL_TYPES,
  OUTCOME_STATUS,
  SCRIPT_CATEGORIES,
  SESSION_COOKIE,
  SOURCES,
  TIERS,
  WORKSPACE_COOKIE,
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
  for (const p of ["/pipeline", "/deals", "/leads", "/calls", "/contacts", "/playbook", "/icps"]) revalidatePath(p);
}

const COOKIE_BASE = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

async function startSession(userId: number, version: number) {
  const token = await signSession(userId, version);
  if (!token) redirect("/login?error=config");
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, { ...COOKIE_BASE, maxAge: SESSION_MAX_AGE });
}

/* ---------- auth ---------- */

/**
 * Signs in an allowed email.
 * Before an account has its own password, the shared APP_PASSWORD works once and the user must
 * then set a personal password on the Profile page.
 */
export async function login(formData: FormData) {
  const email = normalizeEmail(str(formData, "email"));
  const password = str(formData, "password") ?? "";
  if (!process.env.SESSION_SECRET) redirect("/login?error=config");
  // Slow every attempt down a little to make guessing expensive.
  await new Promise((r) => setTimeout(r, 400));
  if (!email || !allowedEmails().includes(email) || !password) redirect("/login?error=1");

  const user = await ensureUser(email);
  let firstTime = false;
  if (user.password_hash) {
    if (!(await verifyPassword(password, user.password_hash))) redirect("/login?error=1");
  } else {
    const shared = process.env.APP_PASSWORD;
    if (!shared || !secretEquals(password, shared)) redirect("/login?error=1");
    firstTime = true;
  }
  await startSession(user.id, user.session_version);
  redirect(firstTime ? "/profile?setup=1" : "/pipeline");
}

export async function logout() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  redirect("/login");
}

/* ---------- profile ---------- */

export async function saveProfile(formData: FormData): Promise<ActionResult> {
  const { user } = await requireContext();
  const name = str(formData, "name")?.slice(0, 120) ?? null;
  await sql(`UPDATE users SET name = $1 WHERE id = $2`, [name, user.id]);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function changePassword(formData: FormData): Promise<ActionResult> {
  const { user } = await requireContext();
  const current = str(formData, "current") ?? "";
  const next = (formData.get("password") as string | null) ?? "";
  const confirm = (formData.get("confirm") as string | null) ?? "";
  if (next.length < 10) return { ok: false, error: "Use at least 10 characters." };
  if (next !== confirm) return { ok: false, error: "The two new passwords do not match." };
  const rows = await sql<{ password_hash: string | null }>(`SELECT password_hash FROM users WHERE id = $1`, [user.id]);
  const stored = rows[0]?.password_hash;
  if (stored && !(await verifyPassword(current, stored))) return { ok: false, error: "Your current password is not correct." };
  const hash = await hashPassword(next);
  // A new session version signs out every other browser.
  const updated = await sql<{ session_version: number }>(
    `UPDATE users SET password_hash = $1, session_version = session_version + 1 WHERE id = $2 RETURNING session_version`,
    [hash, user.id]
  );
  await startSession(user.id, updated[0].session_version);
  revalidatePath("/", "layout");
  return { ok: true };
}

/* ---------- workspaces ---------- */

export async function switchWorkspace(formData: FormData) {
  const { workspaces } = await requireContext();
  const id = int(formData, "workspace_id");
  const back = str(formData, "back") ?? "/pipeline";
  if (id && workspaces.some((w) => w.id === id)) {
    const jar = await cookies();
    jar.set(WORKSPACE_COOKIE, String(id), { ...COOKIE_BASE, maxAge: 60 * 60 * 24 * 365 });
  }
  revalidatePath("/", "layout");
  // Record pages belong to one workspace, so go back to the list instead.
  const safe = back.startsWith("/") && !back.startsWith("//") ? back.replace(/^\/(deals|leads|contacts|icps)\/.+$/, "/$1") : "/pipeline";
  redirect(safe);
}

export async function saveWorkspace(formData: FormData): Promise<ActionResult> {
  const { user, workspaces } = await requireContext();
  const id = int(formData, "id");
  const name = str(formData, "name")?.slice(0, 120);
  if (!name) return { ok: false, error: "Please give the company a name." };
  const description = str(formData, "description")?.slice(0, 4000) ?? null;
  const website = str(formData, "website")?.slice(0, 300) ?? null;
  try {
    if (id) {
      if (!workspaces.some((w) => w.id === id)) return { ok: false, error: "Workspace not found." };
      await sql(`UPDATE workspaces SET name=$1, description=$2, website=$3 WHERE id=$4`, [name, description, website, id]);
    } else {
      const rows = await sql<{ id: number }>(
        `INSERT INTO workspaces (name, description, website) VALUES ($1,$2,$3) RETURNING id`,
        [name, description, website]
      );
      const newId = rows[0].id;
      // Every account (all of them are yours) can open every workspace.
      await sql(`INSERT INTO workspace_members (workspace_id, user_id) SELECT $1, id FROM users ON CONFLICT DO NOTHING`, [newId]);
      await sql(`INSERT INTO workspace_members (workspace_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [newId, user.id]);
      await seedScripts((t, p) => sql(t, p), newId);
      const jar = await cookies();
      jar.set(WORKSPACE_COOKIE, String(newId), { ...COOKIE_BASE, maxAge: 60 * 60 * 24 * 365 });
    }
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return failure(e);
  }
}

export async function deleteWorkspace(formData: FormData): Promise<ActionResult> {
  const { workspaces } = await requireContext();
  const id = int(formData, "id");
  if (!id || !workspaces.some((w) => w.id === id)) return { ok: false, error: "Workspace not found." };
  if (workspaces.length <= 1) return { ok: false, error: "You need at least one company." };
  try {
    await sql(`DELETE FROM workspaces WHERE id = $1`, [id]);
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return failure(e);
  }
}

/* ---------- ICPs ---------- */

export async function saveIcp(formData: FormData): Promise<ActionResult> {
  const ws = await wsId();
  const id = int(formData, "id");
  const name = str(formData, "name")?.slice(0, 120);
  if (!name) return { ok: false, error: "Please give the ICP a name." };
  const long = (k: string) => str(formData, k)?.slice(0, 4000) ?? null;
  const minBranches = int(formData, "min_branches");
  const values = [
    name,
    long("summary"),
    long("industries"),
    long("locations"),
    long("company_size"),
    minBranches !== null && minBranches >= 0 ? minBranches : null,
    long("roles"),
    long("signals"),
    long("exclusions"),
    long("search_terms"),
    formData.get("active") === "on",
  ];
  try {
    if (id) {
      await sql(
        `UPDATE icps SET name=$1, summary=$2, industries=$3, locations=$4, company_size=$5, min_branches=$6,
         roles=$7, signals=$8, exclusions=$9, search_terms=$10, active=$11, updated_at=now()
         WHERE id=$12 AND workspace_id=$13`,
        [...values, id, ws]
      );
    } else {
      await sql(
        `INSERT INTO icps (workspace_id, name, summary, industries, locations, company_size, min_branches, roles,
           signals, exclusions, search_terms, active)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [ws, ...values]
      );
    }
    refreshAll();
    return { ok: true };
  } catch (e) {
    return failure(e);
  }
}

export async function deleteIcp(formData: FormData): Promise<ActionResult> {
  const ws = await wsId();
  const id = int(formData, "id");
  try {
    if (id) await sql(`DELETE FROM icps WHERE id=$1 AND workspace_id=$2`, [id, ws]);
    refreshAll();
    return { ok: true };
  } catch (e) {
    return failure(e);
  }
}

/* ---------- API keys ---------- */

export async function makeApiKey(formData: FormData): Promise<{ ok: true; key: string } | { ok: false; error: string }> {
  const { user, workspaces, workspace } = await requireContext();
  const ws = int(formData, "workspace_id") ?? workspace.id;
  const name = str(formData, "name")?.slice(0, 80) ?? "Agent";
  if (!workspaces.some((w) => w.id === ws)) return { ok: false, error: "Workspace not found." };
  try {
    const key = await createApiKey(ws, user.id, name, str(formData, "scope") === "read" ? "read" : "write");
    revalidatePath("/profile");
    return { ok: true, key };
  } catch (e) {
    console.error(e);
    return { ok: false, error: "Could not make the key. Please try again." };
  }
}

export async function removeApiKey(formData: FormData): Promise<ActionResult> {
  const { user } = await requireContext();
  const id = int(formData, "id");
  if (id) await revokeApiKey(user.id, id);
  revalidatePath("/profile");
  return { ok: true };
}

/* ---------- contacts ---------- */

export async function saveContact(formData: FormData) {
  const ws = await wsId();
  const id = int(formData, "id");
  const fields: Record<string, unknown> = {};
  formData.forEach((v, k) => {
    if (typeof v === "string") fields[k] = v;
  });
  const contact = normalizeContact(fields);
  if (!contact) redirect(id ? `/contacts/${id}?error=name` : "/contacts/new?error=name");
  let savedId = id;
  if (id) await updateContact(ws, id, contact);
  else savedId = await insertContact(ws, contact);
  refreshAll();
  redirect(`/contacts/${savedId}`);
}

export async function deleteContact(formData: FormData) {
  const ws = await wsId();
  const id = int(formData, "id");
  if (id) {
    await sql(`DELETE FROM notes WHERE workspace_id=$2 AND entity_type='contact' AND entity_id=$1`, [id, ws]);
    await sql(`DELETE FROM contacts WHERE id=$1 AND workspace_id=$2`, [id, ws]);
  }
  refreshAll();
  redirect("/contacts");
}

/* ---------- leads ---------- */

export async function saveLead(formData: FormData) {
  const ws = await wsId();
  const id = int(formData, "id");
  const fields: Record<string, unknown> = {};
  formData.forEach((v, k) => {
    if (typeof v === "string") fields[k] = v;
  });
  const lead = normalizeLead(fields);
  if (!lead) redirect(id ? `/leads/${id}?error=company` : "/leads/new?error=company");
  let savedId = id;
  if (id) await updateLead(ws, id, lead);
  else savedId = await insertLead(ws, lead);
  refreshAll();
  redirect(`/leads/${savedId}`);
}

export async function deleteLead(formData: FormData) {
  const ws = await wsId();
  const id = int(formData, "id");
  if (id) {
    await sql(`DELETE FROM notes WHERE workspace_id=$2 AND entity_type='lead' AND entity_id=$1`, [id, ws]);
    await sql(`DELETE FROM leads WHERE id=$1 AND workspace_id=$2`, [id, ws]);
  }
  refreshAll();
  redirect("/leads");
}

export async function convertLead(formData: FormData) {
  const ws = await wsId();
  const id = int(formData, "id");
  if (!id) redirect("/leads");
  const leads = await sql<{
    company: string;
    contact_id: number | null;
    tier: string | null;
    source: string | null;
    next_step: string | null;
    next_date: string | null;
  }>(`SELECT company, contact_id, tier, source, next_step, next_date FROM leads WHERE id=$1 AND workspace_id=$2`, [id, ws]);
  const lead = leads[0];
  if (!lead) redirect("/leads");
  const rows = await sql<{ id: number }>(
    `INSERT INTO deals (workspace_id, title, company, contact_id, lead_id, stage, deal_type, tier, source, next_step, next_date)
     VALUES ($9,$1,$2,$3,$4,'Free audit','Paid discovery',$5,$6,$7,$8) RETURNING id`,
    [lead.company, lead.company, lead.contact_id, id, lead.tier, lead.source, lead.next_step, lead.next_date, ws]
  );
  await sql(`UPDATE leads SET status='Converted' WHERE id=$1 AND workspace_id=$2`, [id, ws]);
  refreshAll();
  redirect(`/deals/${rows[0].id}`);
}

/* ---------- deals ---------- */

async function contactInWorkspace(ws: number, id: number | null): Promise<number | null> {
  if (!id) return null;
  const r = await sql(`SELECT 1 FROM contacts WHERE id=$1 AND workspace_id=$2`, [id, ws]);
  return r.length ? id : null;
}

export async function saveDeal(formData: FormData) {
  const ws = await wsId();
  const id = int(formData, "id");
  const title = str(formData, "title");
  if (!title) redirect(id ? `/deals/${id}?error=title` : "/deals/new?error=title");
  const values = [
    title,
    str(formData, "company"),
    await contactInWorkspace(ws, int(formData, "contact_id")),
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
       source=$8, next_step=$9, next_date=$10, expected_close=$11, updated_at=now() WHERE id=$12 AND workspace_id=$13`,
      [...values, id, ws]
    );
  } else {
    const rows = await sql<{ id: number }>(
      `INSERT INTO deals (workspace_id, title, company, contact_id, stage, deal_type, value, tier, source, next_step, next_date, expected_close)
       VALUES ($12,$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      [...values, ws]
    );
    savedId = rows[0].id;
  }
  refreshAll();
  redirect(`/deals/${savedId}`);
}

export async function deleteDeal(formData: FormData) {
  const ws = await wsId();
  const id = int(formData, "id");
  if (id) {
    await sql(`DELETE FROM notes WHERE workspace_id=$2 AND entity_type='deal' AND entity_id=$1`, [id, ws]);
    await sql(`DELETE FROM deals WHERE id=$1 AND workspace_id=$2`, [id, ws]);
  }
  refreshAll();
  redirect("/deals");
}

export async function moveDeal(id: number, stage: string) {
  const ws = await wsId();
  const valid = oneOf(stage, DEAL_STAGES);
  if (!Number.isInteger(id) || !valid) return { ok: false };
  await sql(`UPDATE deals SET stage=$1, updated_at=now() WHERE id=$2 AND workspace_id=$3`, [valid, id, ws]);
  refreshAll();
  revalidatePath(`/deals/${id}`);
  return { ok: true };
}

/** Form version of moveDeal, for the stage track on the deal page. */
export async function moveDealStage(formData: FormData) {
  const id = int(formData, "id");
  if (!id) return;
  await moveDeal(id, str(formData, "stage") ?? "");
}

/* ---------- notes ---------- */

const NOTE_PATHS = { deal: "/deals", lead: "/leads", contact: "/contacts" } as const;
const NOTE_TABLES = { deal: "deals", lead: "leads", contact: "contacts" } as const;

export async function addNote(formData: FormData) {
  const ws = await wsId();
  const type = oneOf(str(formData, "entity_type"), ["deal", "lead", "contact"] as const);
  const entityId = int(formData, "entity_id");
  const body = str(formData, "body");
  if (!type || !entityId) return;
  const owned = await sql(`SELECT 1 FROM ${NOTE_TABLES[type]} WHERE id=$1 AND workspace_id=$2`, [entityId, ws]);
  if (body && owned.length) {
    await insertNote(ws, type, entityId, body);
    if (type === "deal") await sql(`UPDATE deals SET updated_at=now() WHERE id=$1`, [entityId]);
  }
  revalidatePath(`${NOTE_PATHS[type]}/${entityId}`);
}

export async function deleteNote(formData: FormData) {
  const ws = await wsId();
  const id = int(formData, "id");
  const type = oneOf(str(formData, "entity_type"), ["deal", "lead", "contact"] as const);
  const entityId = int(formData, "entity_id");
  if (id) await sql(`DELETE FROM notes WHERE id=$1 AND workspace_id=$2`, [id, ws]);
  if (type && entityId) revalidatePath(`${NOTE_PATHS[type]}/${entityId}`);
}

/* ---------- calls ---------- */

function failure(err: unknown): ActionResult {
  console.error(err);
  return { ok: false, error: "Something went wrong while saving. Please try again." };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Saves the person you learned about on a call and links them to the lead.
 * With contact_id, it fills the empty email and phone of that contact.
 * With contact_name, it saves a new contact (or fills the same one) at the lead's company.
 * Returns the name for the call note, or null when the form named nobody.
 */
async function saveCallContact(ws: number, leadId: number, fd: FormData): Promise<string | null> {
  const lead = (
    await sql<{ company: string; contact_id: number | null }>(
      `SELECT company, contact_id FROM leads WHERE id = $1 AND workspace_id = $2`,
      [leadId, ws]
    )
  )[0];
  if (!lead) return null;
  const email = str(fd, "contact_email")?.toLowerCase() ?? null;
  const phone = str(fd, "contact_phone");
  const existingId = int(fd, "contact_id");
  let id: number | null = null;
  let label: string | null = null;

  if (existingId) {
    const rows = await sql<{ id: number; name: string }>(
      `UPDATE contacts SET email = COALESCE(email, $3), phone = COALESCE(phone, $4)
       WHERE id = $1 AND workspace_id = $2 RETURNING id, name`,
      [existingId, ws, email, phone?.slice(0, 60) ?? null]
    );
    id = rows[0]?.id ?? null;
    if (id && (email || phone)) label = rows[0].name;
  } else {
    const name = str(fd, "contact_name");
    if (!name) return null;
    const role = str(fd, "contact_role");
    const saved = await upsertContact(ws, { name, role, email, phone, company: lead.company });
    if (!saved) return null;
    id = saved.id;
    label = role ? `${saved.name}, ${role}` : saved.name;
  }
  if (id && !lead.contact_id) {
    await sql(`UPDATE leads SET contact_id = $1 WHERE id = $2 AND workspace_id = $3 AND contact_id IS NULL`, [id, leadId, ws]);
  }
  return label;
}

/** Logs a cold call on a lead: adds a note, updates status, last contacted, and next step. */
export async function logCall(formData: FormData): Promise<ActionResult> {
  const ws = await wsId();
  const id = int(formData, "lead_id");
  const outcome = oneOf(str(formData, "outcome"), CALL_OUTCOMES);
  if (!id || !outcome) return { ok: false, error: "Please choose how the call went." };
  const email = str(formData, "contact_email");
  if (email && !EMAIL_RE.test(email)) return { ok: false, error: "Check the email address." };
  if (!str(formData, "contact_id") && !str(formData, "contact_name") && (email || str(formData, "contact_phone") || str(formData, "contact_role")))
    return { ok: false, error: "Add the name of the decision maker, or clear their details." };
  const note = str(formData, "note");
  const nextStep = str(formData, "next_step");
  const nextDate = date(formData, "next_date");
  try {
    const owned = await sql(
      `UPDATE leads SET
         last_contacted = $2,
         status = CASE WHEN $3::text IS NULL OR status = 'Converted' THEN status ELSE $3 END,
         next_step = COALESCE($4, next_step),
         next_date = CASE WHEN $4::text IS NOT NULL OR $5::date IS NOT NULL THEN $5::date ELSE next_date END
       WHERE id = $1 AND workspace_id = $6 RETURNING id`,
      [id, todayManila(), OUTCOME_STATUS[outcome], nextStep, nextDate, ws]
    );
    if (owned.length) {
      const person = await saveCallContact(ws, id, formData);
      const lines = [`Call: ${outcome}`, person ? `Contact: ${person}` : null, note].filter(Boolean);
      await insertNote(ws, "lead", id, lines.join("\n"));
    }
    refreshAll();
    revalidatePath(`/leads/${id}`);
    return { ok: true, id };
  } catch (e) {
    return failure(e);
  }
}

/* ---------- scripts ---------- */

export async function saveScript(formData: FormData): Promise<ActionResult> {
  const ws = await wsId();
  const id = int(formData, "id");
  const category = oneOf(str(formData, "category"), SCRIPT_CATEGORIES);
  const title = str(formData, "title")?.slice(0, 200) ?? null;
  const body = str(formData, "body")?.slice(0, 20000) ?? null;
  if (!category || !title || !body) return { ok: false, error: "Please fill in the category, title, and script." };
  try {
    if (id) {
      await sql(`UPDATE scripts SET category=$1, title=$2, body=$3, updated_at=now() WHERE id=$4 AND workspace_id=$5`, [
        category,
        title,
        body,
        id,
        ws,
      ]);
    } else {
      await sql(
        `INSERT INTO scripts (workspace_id, category, title, body, sort_order)
         VALUES ($4, $1, $2, $3, COALESCE((SELECT MAX(sort_order) + 1 FROM scripts WHERE workspace_id = $4), 0))`,
        [category, title, body, ws]
      );
    }
    revalidatePath("/scripts");
    return { ok: true };
  } catch (e) {
    return failure(e);
  }
}

export async function deleteScript(formData: FormData): Promise<ActionResult> {
  const ws = await wsId();
  const id = int(formData, "id");
  try {
    if (id) await sql(`DELETE FROM scripts WHERE id=$1 AND workspace_id=$2`, [id, ws]);
    revalidatePath("/scripts");
    return { ok: true };
  } catch (e) {
    return failure(e);
  }
}
