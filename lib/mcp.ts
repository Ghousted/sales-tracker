// MCP tools and prompts for AI agents. Every call works inside one workspace, chosen by the API key.

import { sql } from "@/lib/db";
import { CHANNELS, LEAD_STATUSES, SOURCES, TIERS } from "@/lib/constants";
import { getIcp, getLead, listIcps, type Icp } from "@/lib/data";
import { findDuplicate, insertLead, insertNote, normalizeLead, normalizePatch, patchLead } from "@/lib/leads";
import { findContactDuplicate, insertContact, normalizeContact } from "@/lib/contacts";
import { searchPlaces } from "@/lib/places";

type Json = Record<string, unknown>;
type Schema = Json;

export class ToolError extends Error {}

type Tool = {
  name: string;
  title: string;
  description: string;
  inputSchema: Schema;
  annotations?: Json;
  run: (ws: number, args: Json) => Promise<unknown>;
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

/* ---------- tools ---------- */

export const TOOLS: Tool[] = [
  {
    name: "get_workspace",
    title: "Get workspace",
    description:
      "Start here. Returns the company you are finding leads for (what it sells), its active ICPs with full details, and lead counts by status.",
    inputSchema: obj({}),
    annotations: { readOnlyHint: true },
    async run(ws) {
      const [w, icps, counts] = await Promise.all([
        sql<{ name: string; description: string | null; website: string | null }>(
          `SELECT name, description, website FROM workspaces WHERE id = $1`,
          [ws]
        ),
        listIcps(ws, true),
        sql<{ status: string; n: number }>(
          `SELECT status, COUNT(*)::int AS n FROM leads WHERE workspace_id = $1 GROUP BY status`,
          [ws]
        ),
      ]);
      return {
        company: w[0]?.name,
        what_we_sell: w[0]?.description,
        website: w[0]?.website,
        active_icps: icps.map(icpView),
        leads_by_status: Object.fromEntries(counts.map((c) => [c.status, c.n])),
        allowed_values: { tier: TIERS, source: SOURCES, status: LEAD_STATUSES, channel: CHANNELS },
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
    async run(ws, a) {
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
        await insertNote(ws, "lead", id, "Added by an AI agent through MCP.");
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
    async run(ws, a) {
      const id = num(a.id);
      const rows = id ? await sql<{ status: string }>(`SELECT status FROM leads WHERE id = $1 AND workspace_id = $2`, [id, ws]) : [];
      if (!id || !rows[0]) throw new ToolError("Lead not found.");
      if (rows[0].status === "Do not contact" || rows[0].status === "Converted")
        throw new ToolError(`Lead is "${rows[0].status}" and cannot be changed by an agent.`);
      const updated = await patchLead(ws, id, normalizePatch(a));
      const note = typeof a.note === "string" ? a.note.trim().slice(0, 4000) : "";
      if (note) await insertNote(ws, "lead", id, `Agent: ${note}`);
      if (updated.length === 0 && !note) throw new ToolError("Nothing to update.");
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
    async run(ws, a) {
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
    async run(ws, a) {
      const tables = { lead: "leads", deal: "deals", contact: "contacts" } as const;
      const type = a.entity_type as keyof typeof tables;
      const id = num(a.id);
      const body = typeof a.body === "string" ? a.body.trim().slice(0, 4000) : "";
      if (!tables[type] || !id || !body) throw new ToolError("Give entity_type, id and body.");
      const found = await sql(`SELECT 1 FROM ${tables[type]} WHERE id = $1 AND workspace_id = $2`, [id, ws]);
      if (!found.length) throw new ToolError("Record not found.");
      await insertNote(ws, type, id, `Agent: ${body}`);
      return { ok: true };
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
  "Sales Tracker MCP. Call get_workspace first to learn what this company sells and its ICPs. Use search_places and check_duplicates to find new companies, add_leads to add them with contacts, update_lead and save_contacts to enrich them. The find_leads prompt gives a full workflow.";
