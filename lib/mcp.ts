// MCP tools and prompts for AI agents. Every call works inside one workspace, chosen by the API key.

import { sql } from "@/lib/db";
import { logActivity, type Agent } from "@/lib/apiAuth";
import { CHANNELS, DEAL_STAGES, DEAL_TYPES, LEAD_STATUSES, OPEN_STAGES, SOURCES, TIERS } from "@/lib/constants";
import { callQueue, getDeal, getIcp, getLead, listIcps, type Icp } from "@/lib/data";
import { FetchError, fetchSite } from "@/lib/fetchSite";
import { todayManila } from "@/lib/format";
import { findDuplicate, insertLead, insertNote, normalizeLead, normalizePatch, patchLead } from "@/lib/leads";
import { findContactDuplicate, insertContact, normalizeContact } from "@/lib/contacts";
import { placesUsage, searchPlaces } from "@/lib/places";

type Json = Record<string, unknown>;
type Schema = Json;

export class ToolError extends Error {}

type Tool = {
  name: string;
  title: string;
  description: string;
  inputSchema: Schema;
  annotations?: Json;
  /** Changes data. Read-only keys cannot see or call these tools. */
  write?: boolean;
  run: (ws: number, args: Json, agent: Agent) => Promise<unknown>;
};

/* ---------- schema helpers ---------- */

const str = (description: string, extra: Json = {}) => ({ type: "string", description, ...extra });
const int = (description: string, extra: Json = {}) => ({ type: "integer", description, ...extra });
const obj = (properties: Json, required: string[] = []) => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});

const CONTACT_PROPS = {
  name: str("Full name."),
  role: str("Job title, for example Owner or Operations head."),
  company: str("Company name. Defaults to the lead's company when nested in a lead."),
  email: str("Work email."),
  phone: str("Direct phone or mobile."),
  channel: str("Best way to reach them.", { enum: [...CHANNELS] }),
  linkedin: str("LinkedIn profile URL."),
};

const LEAD_PROPS = {
  company: str("Company or brand name. Required."),
  website: str("Website or domain."),
  phone: str("Main business phone."),
  city: str("City or area."),
  branches: int("Number of branches or locations.", { minimum: 0 }),
  icp_id: int("The ICP this lead matches. Get ids from get_workspace or list_icps."),
  fit_score: int("How well the lead matches the ICP, 0 to 100.", { minimum: 0, maximum: 100 }),
  signals: str("Why it is a fit: buying signals you found, with facts."),
  brief: str("What they do, the likely pain, and a suggested opening line."),
  source_url: str("Link where you found the information."),
  tier: str("Tier.", { enum: [...TIERS] }),
  source: str("Defaults to Agent research.", { enum: [...SOURCES] }),
  next_step: str("Suggested next step, for example First call."),
  next_date: str("Due date for the next step, YYYY-MM-DD.", { pattern: "^\\d{4}-\\d{2}-\\d{2}$" }),
};

function arr(v: unknown): Json[] {
  return Array.isArray(v) ? v.filter((x): x is Json => !!x && typeof x === "object" && !Array.isArray(x)) : [];
}

function num(v: unknown): number | null {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function icpView(i: Icp) {
  return {
    id: i.id,
    name: i.name,
    active: i.active,
    summary: i.summary,
    industries: i.industries,
    locations: i.locations,
    company_size: i.company_size,
    min_branches: i.min_branches,
    roles_to_reach: i.roles,
    buying_signals: i.signals,
    not_a_fit_when: i.exclusions,
    search_terms: i.search_terms?.split("\n").map((t) => t.trim()).filter(Boolean) ?? [],
    leads_so_far: i.lead_count,
  };
}

/** Saves a contact, or returns the existing one with the same email or name and company. */
async function saveContact(ws: number, raw: Json): Promise<{ id: number; name: string; existing: boolean } | null> {
  const c = normalizeContact(raw);
  if (!c) return null;
  const dup = await findContactDuplicate(ws, c);
  if (dup) {
    // Fill in fields the existing contact does not have yet. Never overwrite what is there.
    await sql(
      `UPDATE contacts SET role = COALESCE(role, $3), email = COALESCE(email, $4), phone = COALESCE(phone, $5),
         channel = COALESCE(channel, $6), linkedin = COALESCE(linkedin, $7), company = COALESCE(company, $8)
       WHERE id = $1 AND workspace_id = $2`,
      [dup, ws, c.role, c.email, c.phone, c.channel, c.linkedin, c.company]
    );
    return { id: dup, name: c.name, existing: true };
  }
  return { id: await insertContact(ws, c), name: c.name, existing: false };
}

const DEAL_PROPS = {
  company: str("Company name."),
  contact_id: int("Saved contact to link. Get ids from list_contacts."),
  stage: str("Pipeline stage.", { enum: [...DEAL_STAGES] }),
  deal_type: str("Deal type.", { enum: [...DEAL_TYPES] }),
  value: { type: "number", description: "Expected value in pesos.", minimum: 0 },
  tier: str("Tier.", { enum: [...TIERS] }),
  source: str("Where the deal came from.", { enum: [...SOURCES] }),
  next_step: str("Next step, for example 'Send proposal'."),
  next_date: str("Due date for the next step, YYYY-MM-DD.", { pattern: "^\\d{4}-\\d{2}-\\d{2}$" }),
  expected_close: str("Expected close date, YYYY-MM-DD.", { pattern: "^\\d{4}-\\d{2}-\\d{2}$" }),
};

type DealPatch = Partial<{
  title: string;
  company: string | null;
  contact_id: number | null;
  stage: string;
  deal_type: string | null;
  value: number;
  tier: string | null;
  source: string | null;
  next_step: string | null;
  next_date: string | null;
  expected_close: string | null;
}>;

/** Cleans deal fields from an agent. Only fields that were sent are returned; null clears a field. */
async function dealFields(ws: number, a: Json): Promise<DealPatch> {
  const d: DealPatch = {};
  const has = (k: string) => Object.prototype.hasOwnProperty.call(a, k);
  const text = (v: unknown, max = 300) => (v === null || v === undefined || String(v).trim() === "" ? null : String(v).trim().slice(0, max));
  const pick = (v: unknown, list: readonly string[]) => (typeof v === "string" && list.includes(v) ? v : null);
  const day = (v: unknown) => {
    const t = text(v, 10);
    if (t === null) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) throw new ToolError(`Dates must be YYYY-MM-DD, not "${t}".`);
    return t;
  };
  if (has("company")) d.company = text(a.company);
  if (has("stage")) {
    const s = pick(a.stage, DEAL_STAGES);
    if (!s) throw new ToolError(`Stage must be one of: ${DEAL_STAGES.join(", ")}.`);
    d.stage = s;
  }
  if (has("deal_type")) d.deal_type = pick(a.deal_type, DEAL_TYPES);
  if (has("tier")) d.tier = pick(a.tier, TIERS);
  if (has("source")) d.source = pick(a.source, SOURCES);
  if (has("value")) {
    const v = Number(a.value ?? 0);
    if (!Number.isFinite(v) || v < 0) throw new ToolError("Value must be a number of 0 or more.");
    d.value = Math.round(v);
  }
  if (has("next_step")) d.next_step = text(a.next_step, 500);
  if (has("next_date")) d.next_date = day(a.next_date);
  if (has("expected_close")) d.expected_close = day(a.expected_close);
  if (has("contact_id")) {
    const id = num(a.contact_id);
    if (id) {
      const r = await sql(`SELECT 1 FROM contacts WHERE id = $1 AND workspace_id = $2`, [id, ws]);
      if (!r.length) throw new ToolError("Contact not found.");
    }
    d.contact_id = id;
  }
  return d;
}

/* ---------- tools ---------- */

export const TOOLS: Tool[] = [
  {
    name: "get_workspace",
    title: "Get workspace",
    description:
      "Start here. Returns the company you are finding leads for (what it sells), its active ICPs with full details, lead counts by status, open deals, and how many Google searches are left today.",
    inputSchema: obj({}),
    annotations: { readOnlyHint: true },
    async run(ws, _a, agent) {
      const [w, icps, counts, deals, google] = await Promise.all([
        sql<{ name: string; description: string | null; website: string | null }>(
          `SELECT name, description, website FROM workspaces WHERE id = $1`,
          [ws]
        ),
        listIcps(ws, true),
        sql<{ status: string; n: number }>(
          `SELECT status, COUNT(*)::int AS n FROM leads WHERE workspace_id = $1 GROUP BY status`,
          [ws]
        ),
        sql<{ stage: string; n: number; value: number }>(
          `SELECT stage, COUNT(*)::int AS n, COALESCE(SUM(value), 0)::float AS value FROM deals WHERE workspace_id = $1 GROUP BY stage`,
          [ws]
        ),
        placesUsage(),
      ]);
      return {
        company: w[0]?.name,
        what_we_sell: w[0]?.description,
        website: w[0]?.website,
        active_icps: icps.map(icpView),
        leads_by_status: Object.fromEntries(counts.map((c) => [c.status, c.n])),
        deals_by_stage: Object.fromEntries(deals.map((d) => [d.stage, { count: d.n, value: d.value }])),
        google_searches: google,
        you: { agent: agent.name, access: agent.scope === "write" ? "read and write" : "read only" },
        today: todayManila(),
        allowed_values: {
          tier: TIERS,
          source: SOURCES,
          status: LEAD_STATUSES,
          channel: CHANNELS,
          deal_stage: DEAL_STAGES,
          deal_type: DEAL_TYPES,
        },
      };
    },
  },
  {
    name: "list_icps",
    title: "List ICPs",
    description: "Lists the ideal customer profiles (ICPs) of this company.",
    inputSchema: obj({ include_paused: { type: "boolean", description: "Also list paused ICPs." } }),
    annotations: { readOnlyHint: true },
    async run(ws, a) {
      return { icps: (await listIcps(ws, !a.include_paused)).map(icpView) };
    },
  },
  {
    name: "search_places",
    title: "Search businesses (Google Places)",
    description:
      "Searches Google Places for businesses, for example 'dental clinic Quezon City'. Each result says if it is already a lead (existing_lead_id). Search a brand name to count its branches.",
    inputSchema: obj(
      {
        query: str("What to search for."),
        region: str("Two-letter country code. Defaults to PH.", { pattern: "^[A-Za-z]{2}$" }),
        page_token: str("nextPageToken from an earlier search, for more results."),
      },
      ["query"]
    ),
    annotations: { readOnlyHint: true, openWorldHint: true },
    async run(ws, a) {
      const r = await searchPlaces(String(a.query ?? ""), String(a.page_token ?? ""), String(a.region ?? "PH"));
      if (!r.ok) throw new ToolError(r.detail ? `${r.error} ${r.detail}` : r.error);
      const places = await Promise.all(
        r.places.map(async (p) => {
          const dup = p.name ? await findDuplicate(ws, { company: p.name, website: p.website }) : null;
          return { ...p, existing_lead_id: dup?.id ?? null, existing_status: dup?.status ?? null };
        })
      );
      return { query: r.query, count: r.count, places, next_page_token: r.nextPageToken };
    },
  },
  {
    name: "check_duplicates",
    title: "Check for existing leads",
    description: "Checks companies against existing leads by name and website domain, before you research them further.",
    inputSchema: obj(
      {
        companies: {
          type: "array",
          maxItems: 100,
          items: obj({ company: str("Company name."), website: str("Website or domain.") }, ["company"]),
        },
      },
      ["companies"]
    ),
    annotations: { readOnlyHint: true },
    async run(ws, a) {
      const items = arr(a.companies).slice(0, 100);
      const results = await Promise.all(
        items.map(async (i) => {
          const company = String(i.company ?? "").trim();
          if (!company) return { company, exists: false };
          const dup = await findDuplicate(ws, { company, website: (i.website as string) ?? null });
          return dup
            ? { company, exists: true, lead_id: dup.id, status: dup.status, do_not_contact: dup.status === "Do not contact" }
            : { company, exists: false };
        })
      );
      return { results };
    },
  },
  {
    name: "list_leads",
    title: "List leads",
    description: "Lists leads, newest first. Filter by status, ICP, a search text, or a missing field to find leads to enrich.",
    inputSchema: obj({
      status: str("Lead status.", { enum: [...LEAD_STATUSES] }),
      icp_id: int("Only leads for this ICP."),
      search: str("Text to find in company, city or website."),
      missing: str("Only leads without this field.", { enum: ["phone", "contact", "website", "brief"] }),
      limit: int("Maximum results, 1 to 200. Default 50.", { minimum: 1, maximum: 200 }),
    }),
    annotations: { readOnlyHint: true },
    async run(ws, a) {
      const where = ["l.workspace_id = $1"];
      const params: unknown[] = [ws];
      const add = (cond: string, v: unknown) => {
        params.push(v);
        where.push(cond.replace("?", `$${params.length}`));
      };
      if (typeof a.status === "string") add("l.status = ?", a.status);
      if (num(a.icp_id)) add("l.icp_id = ?", num(a.icp_id));
      if (typeof a.search === "string" && a.search.trim())
        add("(l.company ILIKE ? OR l.city ILIKE $X OR l.website ILIKE $X)".replace(/\$X/g, `$${params.length + 1}`), `%${a.search.trim()}%`);
      const missing = { phone: "l.phone IS NULL", contact: "l.contact_id IS NULL", website: "l.website IS NULL", brief: "l.brief IS NULL" } as Record<string, string>;
      if (typeof a.missing === "string" && missing[a.missing]) where.push(missing[a.missing]);
      const limit = Math.min(200, Math.max(1, Number(a.limit) || 50));
      const rows = await sql(
        `SELECT l.id, l.company, l.status, l.website, l.phone, l.city, l.branches, l.fit_score, l.icp_id, i.name AS icp,
                c.name AS contact, l.next_step, l.next_date, l.created_at::text AS created_at
         FROM leads l LEFT JOIN icps i ON i.id = l.icp_id LEFT JOIN contacts c ON c.id = l.contact_id
         WHERE ${where.join(" AND ")} ORDER BY l.created_at DESC LIMIT ${limit}`,
        params
      );
      return { count: rows.length, leads: rows };
    },
  },
  {
    name: "get_lead",
    title: "Get lead",
    description: "Returns one lead with all fields, its contact, other contacts at the same company, and recent notes.",
    inputSchema: obj({ id: int("Lead id.") }, ["id"]),
    annotations: { readOnlyHint: true },
    async run(ws, a) {
      const id = num(a.id);
      const lead = id ? await getLead(ws, id) : null;
      if (!lead) throw new ToolError("Lead not found.");
      const [contacts, notes] = await Promise.all([
        sql(
          `SELECT id, name, role, email, phone, channel, linkedin FROM contacts
           WHERE workspace_id = $1 AND (id = $2 OR lower(trim(company)) = lower(trim($3))) ORDER BY id LIMIT 20`,
          [ws, lead.contact_id, lead.company]
        ),
        sql(
          `SELECT body, created_at::text AS created_at FROM notes
           WHERE workspace_id = $1 AND entity_type = 'lead' AND entity_id = $2 ORDER BY created_at DESC LIMIT 20`,
          [ws, lead.id]
        ),
      ]);
      return { lead, contacts, notes };
    },
  },
  {
    name: "add_leads",
    title: "Add leads",
    description:
      "Adds up to 50 leads to the Leads page. Duplicates (same name or website domain) and Do not contact companies are skipped. Add contacts inside each lead; the first one becomes the lead's main contact.",
    inputSchema: obj(
      {
        leads: {
          type: "array",
          minItems: 1,
          maxItems: 50,
          items: obj(
            {
              ...LEAD_PROPS,
              contacts: { type: "array", maxItems: 10, items: obj(CONTACT_PROPS, ["name"]) },
            },
            ["company"]
          ),
        },
      },
      ["leads"]
    ),
    annotations: { destructiveHint: false, idempotentHint: true },
    write: true,
    async run(ws, a, agent) {
      const items = arr(a.leads);
      if (items.length === 0) throw new ToolError("Send at least one lead.");
      if (items.length > 50) throw new ToolError("Send at most 50 leads per call.");
      const created: Json[] = [];
      const skipped: Json[] = [];
      for (const raw of items) {
        const lead = normalizeLead({ source: "Agent research", ...raw, contact_id: null, status: "New" });
        if (!lead) {
          skipped.push({ company: null, reason: "missing company" });
          continue;
        }
        const dup = await findDuplicate(ws, lead);
        if (dup) {
          skipped.push({
            company: lead.company,
            reason: dup.status === "Do not contact" ? "do not contact" : "duplicate",
            existing_id: dup.id,
          });
          continue;
        }
        const id = await insertLead(ws, lead);
        const contacts = [];
        for (const c of arr(raw.contacts).slice(0, 10)) {
          const saved = await saveContact(ws, { company: lead.company, ...c });
          if (saved) contacts.push(saved);
        }
        if (contacts[0]) await sql(`UPDATE leads SET contact_id = $1 WHERE id = $2`, [contacts[0].id, id]);
        await insertNote(ws, "lead", id, `Added by the agent "${agent.name}" through MCP.`);
        await logActivity(agent, "add_lead", `Added lead ${lead.company}${contacts.length ? ` with ${contacts.length} contact(s)` : ""}`, { type: "lead", id });
        created.push({ id, company: lead.company, contacts });
      }
      return { created, skipped };
    },
  },
  {
    name: "update_lead",
    title: "Update lead",
    description:
      "Updates fields on an existing lead, for example a phone number or brief found later. Only the fields you send change. 'note' adds a note. Leads marked Do not contact or Converted cannot change.",
    inputSchema: obj(
      {
        id: int("Lead id."),
        ...Object.fromEntries(Object.entries(LEAD_PROPS).filter(([k]) => k !== "company")),
        contact_id: int("Link this saved contact as the main contact."),
        status: str("New status. Converted is not allowed.", { enum: LEAD_STATUSES.filter((s) => s !== "Converted") }),
        note: str("A note to add to the lead."),
      },
      ["id"]
    ),
    write: true,
    async run(ws, a, agent) {
      const id = num(a.id);
      const rows = id
        ? await sql<{ status: string; company: string }>(`SELECT status, company FROM leads WHERE id = $1 AND workspace_id = $2`, [id, ws])
        : [];
      if (!id || !rows[0]) throw new ToolError("Lead not found.");
      if (rows[0].status === "Do not contact" || rows[0].status === "Converted")
        throw new ToolError(`Lead is "${rows[0].status}" and cannot be changed by an agent.`);
      const updated = await patchLead(ws, id, normalizePatch(a));
      const note = typeof a.note === "string" ? a.note.trim().slice(0, 4000) : "";
      if (note) await insertNote(ws, "lead", id, `${agent.name}: ${note}`);
      if (updated.length === 0 && !note) throw new ToolError("Nothing to update.");
      await logActivity(agent, "update_lead", `Updated ${rows[0].company}: ${[...updated, ...(note ? ["note"] : [])].join(", ")}`, { type: "lead", id });
      return { id, updated, note_added: Boolean(note) };
    },
  },
  {
    name: "save_contacts",
    title: "Save contacts",
    description:
      "Saves up to 50 contacts. A contact with the same email, or the same name at the same company, is not saved twice; empty fields on it are filled in. Give lead_id to link the contact to a lead that has no main contact yet.",
    inputSchema: obj(
      {
        contacts: {
          type: "array",
          minItems: 1,
          maxItems: 50,
          items: obj({ ...CONTACT_PROPS, lead_id: int("Lead to link this contact to.") }, ["name"]),
        },
      },
      ["contacts"]
    ),
    annotations: { destructiveHint: false, idempotentHint: true },
    write: true,
    async run(ws, a, agent) {
      const items = arr(a.contacts).slice(0, 50);
      const results: Json[] = [];
      for (const raw of items) {
        const leadId = num(raw.lead_id);
        let company = raw.company;
        if (leadId && !company) {
          const l = await sql<{ company: string }>(`SELECT company FROM leads WHERE id = $1 AND workspace_id = $2`, [leadId, ws]);
          company = l[0]?.company;
        }
        const saved = await saveContact(ws, { ...raw, company });
        if (!saved) {
          results.push({ name: raw.name ?? null, error: "missing name" });
          continue;
        }
        let linked = false;
        if (leadId) {
          const r = await sql(
            `UPDATE leads SET contact_id = $1 WHERE id = $2 AND workspace_id = $3 AND contact_id IS NULL RETURNING id`,
            [saved.id, leadId, ws]
          );
          linked = r.length > 0;
        }
        if (!saved.existing || linked)
          await logActivity(
            agent,
            "save_contact",
            `${saved.existing ? "Linked" : "Saved"} contact ${saved.name}${linked ? ` to lead ${leadId}` : ""}`,
            { type: "contact", id: saved.id }
          );
        results.push({ ...saved, linked_to_lead: linked ? leadId : null });
      }
      return { results };
    },
  },
  {
    name: "list_contacts",
    title: "List contacts",
    description: "Lists saved contacts. Filter by a search text (name, company, email) or an exact company name.",
    inputSchema: obj({
      search: str("Text to find in name, company or email."),
      company: str("Exact company name."),
      limit: int("Maximum results, 1 to 200. Default 50.", { minimum: 1, maximum: 200 }),
    }),
    annotations: { readOnlyHint: true },
    async run(ws, a) {
      const limit = Math.min(200, Math.max(1, Number(a.limit) || 50));
      const search = typeof a.search === "string" && a.search.trim() ? `%${a.search.trim()}%` : null;
      const company = typeof a.company === "string" && a.company.trim() ? a.company.trim() : null;
      const rows = await sql(
        `SELECT id, name, role, company, email, phone, channel, linkedin FROM contacts
         WHERE workspace_id = $1
           AND ($2::text IS NULL OR name ILIKE $2 OR company ILIKE $2 OR email ILIKE $2)
           AND ($3::text IS NULL OR lower(trim(company)) = lower($3))
         ORDER BY name LIMIT ${limit}`,
        [ws, search, company]
      );
      return { count: rows.length, contacts: rows };
    },
  },
  {
    name: "add_note",
    title: "Add note",
    description: "Adds a note to a lead, deal or contact.",
    inputSchema: obj(
      {
        entity_type: str("What the note is about.", { enum: ["lead", "deal", "contact"] }),
        id: int("Id of the lead, deal or contact."),
        body: str("The note."),
      },
      ["entity_type", "id", "body"]
    ),
    write: true,
    async run(ws, a, agent) {
      const tables = { lead: "leads", deal: "deals", contact: "contacts" } as const;
      const type = a.entity_type as keyof typeof tables;
      const id = num(a.id);
      const body = typeof a.body === "string" ? a.body.trim().slice(0, 4000) : "";
      if (!tables[type] || !id || !body) throw new ToolError("Give entity_type, id and body.");
      const found = await sql(`SELECT 1 FROM ${tables[type]} WHERE id = $1 AND workspace_id = $2`, [id, ws]);
      if (!found.length) throw new ToolError("Record not found.");
      await insertNote(ws, type, id, `${agent.name}: ${body}`);
      await logActivity(agent, "add_note", `Added a note to ${type} ${id}`, { type, id });
      return { ok: true };
    },
  },
  {
    name: "list_deals",
    title: "List deals",
    description: "Lists deals in the pipeline, most recently changed first. Filter by stage, open deals only, or a search text.",
    inputSchema: obj({
      stage: str("Only deals in this stage.", { enum: [...DEAL_STAGES] }),
      open_only: { type: "boolean", description: "Only deals that are not Won or Lost." },
      search: str("Text to find in the title or company."),
      limit: int("Maximum results, 1 to 200. Default 50.", { minimum: 1, maximum: 200 }),
    }),
    annotations: { readOnlyHint: true },
    async run(ws, a) {
      const limit = Math.min(200, Math.max(1, Number(a.limit) || 50));
      const stage = typeof a.stage === "string" && (DEAL_STAGES as readonly string[]).includes(a.stage) ? a.stage : null;
      const search = typeof a.search === "string" && a.search.trim() ? `%${a.search.trim()}%` : null;
      const rows = await sql(
        `SELECT d.id, d.title, d.company, d.stage, d.deal_type, d.value::float AS value, d.next_step, d.next_date::text AS next_date,
                d.expected_close::text AS expected_close, d.lead_id, d.contact_id, c.name AS contact, d.updated_at::text AS updated_at
         FROM deals d LEFT JOIN contacts c ON c.id = d.contact_id
         WHERE d.workspace_id = $1 AND ($2::text IS NULL OR d.stage = $2)
           AND ($3::boolean IS NOT TRUE OR d.stage = ANY($4::text[]))
           AND ($5::text IS NULL OR d.title ILIKE $5 OR d.company ILIKE $5)
         ORDER BY d.updated_at DESC LIMIT ${limit}`,
        [ws, stage, a.open_only === true, OPEN_STAGES as unknown as string[], search]
      );
      return { count: rows.length, deals: rows };
    },
  },
  {
    name: "get_deal",
    title: "Get deal",
    description: "Returns one deal with all fields, its contact and recent notes.",
    inputSchema: obj({ id: int("Deal id.") }, ["id"]),
    annotations: { readOnlyHint: true },
    async run(ws, a) {
      const id = num(a.id);
      const deal = id ? await getDeal(ws, id) : null;
      if (!deal) throw new ToolError("Deal not found.");
      const [contact, notes] = await Promise.all([
        deal.contact_id
          ? sql(`SELECT id, name, role, email, phone, channel, linkedin FROM contacts WHERE id = $1 AND workspace_id = $2`, [deal.contact_id, ws])
          : Promise.resolve([]),
        sql(
          `SELECT body, created_at::text AS created_at FROM notes
           WHERE workspace_id = $1 AND entity_type = 'deal' AND entity_id = $2 ORDER BY created_at DESC LIMIT 20`,
          [ws, deal.id]
        ),
      ]);
      return { deal, contact: contact[0] ?? null, notes };
    },
  },
  {
    name: "add_deal",
    title: "Add deal",
    description: "Adds a deal to the pipeline. To turn an existing lead into a deal, use convert_lead instead.",
    inputSchema: obj(
      {
        title: str("Deal name, for example 'Branch inventory system'."),
        ...DEAL_PROPS,
      },
      ["title"]
    ),
    write: true,
    async run(ws, a, agent) {
      const title = typeof a.title === "string" ? a.title.trim().slice(0, 300) : "";
      if (!title) throw new ToolError("Give a title.");
      const d = await dealFields(ws, a);
      const rows = await sql<{ id: number }>(
        `INSERT INTO deals (workspace_id, title, company, contact_id, stage, deal_type, value, tier, source, next_step, next_date, expected_close)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING id`,
        [ws, title, d.company ?? null, d.contact_id ?? null, d.stage ?? "Qualified", d.deal_type ?? null, d.value ?? 0,
         d.tier ?? null, d.source ?? "Agent research", d.next_step ?? null, d.next_date ?? null, d.expected_close ?? null]
      );
      const id = rows[0].id;
      await insertNote(ws, "deal", id, `Added by the agent "${agent.name}" through MCP.`);
      await logActivity(agent, "add_deal", `Added deal ${title}`, { type: "deal", id });
      return { id, title, stage: d.stage ?? "Qualified" };
    },
  },
  {
    name: "update_deal",
    title: "Update deal",
    description:
      "Changes a deal, for example to move it to another stage or set the next step. Only the fields you send change. 'note' adds a note. Send null to clear a field.",
    inputSchema: obj(
      {
        id: int("Deal id."),
        title: str("New deal name."),
        ...DEAL_PROPS,
        note: str("A note to add to the deal."),
      },
      ["id"]
    ),
    write: true,
    async run(ws, a, agent) {
      const id = num(a.id);
      const found = id
        ? await sql<{ title: string; stage: string }>(`SELECT title, stage FROM deals WHERE id = $1 AND workspace_id = $2`, [id, ws])
        : [];
      if (!id || !found[0]) throw new ToolError("Deal not found.");
      const d = await dealFields(ws, a);
      if (typeof a.title === "string" && a.title.trim()) d.title = a.title.trim().slice(0, 300);
      const keys = Object.keys(d) as (keyof typeof d)[];
      if (keys.length) {
        const sets = keys.map((k, i) => `${k} = $${i + 3}`);
        await sql(`UPDATE deals SET ${sets.join(", ")}, updated_at = now() WHERE id = $1 AND workspace_id = $2`, [id, ws, ...keys.map((k) => d[k])]);
      }
      const note = typeof a.note === "string" ? a.note.trim().slice(0, 4000) : "";
      if (note) await insertNote(ws, "deal", id, `${agent.name}: ${note}`);
      if (!keys.length && !note) throw new ToolError("Nothing to update.");
      const moved = d.stage && d.stage !== found[0].stage ? ` (stage ${found[0].stage} to ${d.stage})` : "";
      await logActivity(agent, "update_deal", `Updated deal ${found[0].title}: ${[...keys, ...(note ? ["note"] : [])].join(", ")}${moved}`, { type: "deal", id });
      return { id, updated: keys, note_added: Boolean(note) };
    },
  },
  {
    name: "convert_lead",
    title: "Convert lead to deal",
    description:
      "Turns a lead into a deal in the pipeline and marks the lead Converted. The deal keeps the lead's company, contact, tier, source and next step.",
    inputSchema: obj(
      {
        lead_id: int("Lead id."),
        title: str("Deal name. Defaults to the company name."),
        stage: str("Starting stage. Defaults to Free audit.", { enum: OPEN_STAGES as unknown as string[] }),
        deal_type: str("Deal type. Defaults to Paid discovery.", { enum: [...DEAL_TYPES] }),
        value: { type: "number", description: "Expected value in pesos.", minimum: 0 },
        note: str("A note to add to the new deal."),
      },
      ["lead_id"]
    ),
    write: true,
    async run(ws, a, agent) {
      const leadId = num(a.lead_id);
      const rows = leadId
        ? await sql<{ company: string; contact_id: number | null; tier: string | null; source: string | null; next_step: string | null; next_date: string | null; status: string }>(
            `SELECT company, contact_id, tier, source, next_step, next_date::text AS next_date, status FROM leads WHERE id = $1 AND workspace_id = $2`,
            [leadId, ws]
          )
        : [];
      const lead = rows[0];
      if (!leadId || !lead) throw new ToolError("Lead not found.");
      if (lead.status === "Converted") throw new ToolError("This lead is already converted.");
      if (lead.status === "Do not contact") throw new ToolError("This lead is marked Do not contact.");
      const stage = typeof a.stage === "string" && (OPEN_STAGES as readonly string[]).includes(a.stage) ? a.stage : "Free audit";
      const type = typeof a.deal_type === "string" && (DEAL_TYPES as readonly string[]).includes(a.deal_type) ? a.deal_type : "Paid discovery";
      const value = Number.isFinite(Number(a.value)) && Number(a.value) >= 0 ? Math.round(Number(a.value)) : 0;
      const title = typeof a.title === "string" && a.title.trim() ? a.title.trim().slice(0, 300) : lead.company;
      const deal = await sql<{ id: number }>(
        `INSERT INTO deals (workspace_id, title, company, contact_id, lead_id, stage, deal_type, value, tier, source, next_step, next_date)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING id`,
        [ws, title, lead.company, lead.contact_id, leadId, stage, type, value, lead.tier, lead.source, lead.next_step, lead.next_date]
      );
      await sql(`UPDATE leads SET status = 'Converted' WHERE id = $1 AND workspace_id = $2`, [leadId, ws]);
      const note = typeof a.note === "string" ? a.note.trim().slice(0, 4000) : "";
      if (note) await insertNote(ws, "deal", deal[0].id, `${agent.name}: ${note}`);
      await logActivity(agent, "convert_lead", `Converted lead ${lead.company} to a deal (${stage})`, { type: "deal", id: deal[0].id });
      return { deal_id: deal[0].id, lead_id: leadId, stage, deal_type: type, value };
    },
  },
  {
    name: "get_due_today",
    title: "Get today's follow-ups",
    description:
      "Returns what needs attention today: overdue and due-today next steps on leads and open deals, and the call queue (best-fit leads to call first). Use it to plan the day.",
    inputSchema: obj({ queue_size: int("How many leads from the call queue. Default 15.", { minimum: 1, maximum: 50 }) }),
    annotations: { readOnlyHint: true },
    async run(ws, a) {
      const today = todayManila();
      const size = Math.min(50, Math.max(1, Number(a.queue_size) || 15));
      const [leads, deals, queue] = await Promise.all([
        sql<{ id: number; company: string; status: string; next_step: string | null; next_date: string; phone: string | null; contact: string | null }>(
          `SELECT l.id, l.company, l.status, l.next_step, l.next_date::text AS next_date, COALESCE(c.phone, l.phone) AS phone, c.name AS contact
           FROM leads l LEFT JOIN contacts c ON c.id = l.contact_id
           WHERE l.workspace_id = $1 AND l.next_date <= $2 AND l.status <> ALL($3::text[])
           ORDER BY l.next_date, l.id`,
          [ws, today, ["Converted", "Do not contact", "Not a fit"]]
        ),
        sql<{ id: number; title: string; company: string | null; stage: string; value: number; next_step: string | null; next_date: string; contact: string | null }>(
          `SELECT d.id, d.title, d.company, d.stage, d.value::float AS value, d.next_step, d.next_date::text AS next_date, c.name AS contact
           FROM deals d LEFT JOIN contacts c ON c.id = d.contact_id
           WHERE d.workspace_id = $1 AND d.next_date <= $2 AND d.stage = ANY($3::text[])
           ORDER BY d.next_date, d.value DESC`,
          [ws, today, OPEN_STAGES as unknown as string[]]
        ),
        callQueue(ws),
      ]);
      const split = <T extends { next_date: string }>(rows: T[]) => ({
        overdue: rows.filter((r) => r.next_date < today),
        due_today: rows.filter((r) => r.next_date === today),
      });
      return {
        today,
        leads: split(leads),
        deals: split(deals),
        call_queue: queue.slice(0, size).map((l) => ({
          id: l.id,
          company: l.company,
          status: l.status,
          fit_score: l.fit_score,
          phone: l.contact_phone || l.phone,
          contact: l.contact_name,
          next_step: l.next_step,
          next_date: l.next_date,
          last_contacted: l.last_contacted,
          brief: l.brief,
        })),
      };
    },
  },
  {
    name: "fetch_website",
    title: "Read a website",
    description:
      "Reads one public web page and returns its title, description, emails, phone numbers, social links, links to contact or about pages, and the page text. Use it to research a company before you add or update a lead. Only public sites work.",
    inputSchema: obj({ url: str("Page address, for example luzondental.com or https://example.com/contact.") }, ["url"]),
    annotations: { readOnlyHint: true, openWorldHint: true },
    async run(_ws, a) {
      try {
        return await fetchSite(String(a.url ?? ""));
      } catch (e) {
        if (e instanceof FetchError) throw new ToolError(e.message);
        throw e;
      }
    },
  },
];

/* ---------- prompts ---------- */

export const PROMPTS = [
  {
    name: "find_leads",
    title: "Find leads for an ICP",
    description: "Step-by-step instructions to find, research and add new leads that match one ICP.",
    arguments: [
      { name: "icp", description: "ICP id or name. Leave empty to use the first active ICP.", required: false },
      { name: "count", description: "How many new leads to add. Default 10.", required: false },
    ],
  },
];

export async function getPrompt(ws: number, name: string, args: Record<string, string>) {
  if (name !== "find_leads") throw new ToolError(`Unknown prompt: ${name}`);
  const icps = await listIcps(ws, true);
  const wanted = (args.icp ?? "").trim();
  const icp =
    (num(wanted) ? await getIcp(ws, Number(wanted)) : null) ??
    icps.find((i) => i.name.toLowerCase() === wanted.toLowerCase()) ??
    icps[0];
  if (!icp) throw new ToolError("This company has no active ICP. Add one on the ICPs page first.");
  const count = Math.min(50, Math.max(1, Number(args.count) || 10));
  const w = await sql<{ name: string; description: string | null }>(`SELECT name, description FROM workspaces WHERE id = $1`, [ws]);
  const text = `You are a lead researcher for ${w[0]?.name ?? "this company"}.
${w[0]?.description ? `What we sell: ${w[0].description}\n` : ""}
Find ${count} NEW companies that match this ideal customer profile, and add them to the Sales Tracker.

ICP (id ${icp.id}): ${icp.name}
${JSON.stringify(icpView(icp), null, 2)}

Work like this:
1. Search for candidates with search_places, using the ICP search terms and locations. Use web search too if you have it.
2. Skip results that already have existing_lead_id. Use check_duplicates for candidates from other sources.
3. Drop companies that match "not_a_fit_when" or have fewer branches than min_branches.
4. For each good candidate, find facts: website, main phone, city, branch count, and buying signals.
5. Find 1 to 3 people to reach (see roles_to_reach) with role, email, phone or LinkedIn when public. Do not guess emails.
6. Add them with add_leads in batches. Set icp_id to ${icp.id}, a fit_score from 0 to 100, "signals" with the facts that make them a fit, a short "brief" with a suggested opening line, source_url, and the contacts.
7. Report what you added and what you skipped, with reasons.

Only use public business information. Never add a company that is marked Do not contact.`;
  return {
    description: `Find ${count} leads for ${icp.name}`,
    messages: [{ role: "user", content: { type: "text", text } }],
  };
}

export const INSTRUCTIONS =
  "Sales Tracker MCP. Call get_workspace first to learn what this company sells, its ICPs, the pipeline, and how many Google searches are left today. " +
  "Find leads: search_places, fetch_website and check_duplicates, then add_leads with contacts; update_lead and save_contacts enrich them. " +
  "Pipeline: list_deals, get_deal, add_deal, update_deal and convert_lead. Plan the day with get_due_today. " +
  "The find_leads prompt gives a full workflow. Read-only keys see only the tools that do not change data. Every change is logged with your key name.";
