import { NextResponse, type NextRequest } from "next/server";
import { sql } from "@/lib/db";
import { authorize, logActivity } from "@/lib/apiAuth";
import { insertNote, normalizePatch, patchLead } from "@/lib/leads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

async function findLead(ws: number, id: string) {
  const n = Number(id);
  if (!Number.isInteger(n) || n < 1) return null;
  const rows = await sql<{ id: number; company: string; status: string }>(
    `SELECT id, company, status FROM leads WHERE id = $1 AND workspace_id = $2`,
    [n, ws]
  );
  return rows[0] ?? null;
}

/** GET /api/leads/:id returns one lead with all fields. */
export async function GET(req: NextRequest, { params }: Ctx) {
  const auth = await authorize(req);
  if ("denied" in auth) return auth.denied;
  const { id } = await params;
  const lead = await findLead(auth.ws, id);
  if (!lead) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  const rows = await sql(
    `SELECT id, company, website, phone, city, branches, tier, source, fit_score, signals, brief, source_url, icp_id, contact_id,
            status, next_step, next_date, last_contacted, created_at::text AS created_at
     FROM leads WHERE id = $1`,
    [lead.id]
  );
  return NextResponse.json({ lead: rows[0] });
}

/**
 * PATCH /api/leads/:id updates an existing lead, for example to add a phone number found later.
 * Body fields (all optional): website, phone, city, branches, tier, source, fit_score, signals, brief,
 * source_url, next_step, next_date, status, note.
 * Sending null or "" clears a field. "note" is added to the lead's notes (it does not replace anything).
 * Leads marked "Do not contact" or "Converted" cannot be changed through the API.
 */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const auth = await authorize(req, { write: true });
  if ("denied" in auth) return auth.denied;
  const { id } = await params;
  const lead = await findLead(auth.ws, id);
  if (!lead) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  if (lead.status === "Do not contact" || lead.status === "Converted") {
    return NextResponse.json(
      { error: `Lead is "${lead.status}" and cannot be changed through the API.` },
      { status: 409 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body must be JSON." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Body must be a JSON object." }, { status: 400 });
  }
  const input = body as Record<string, unknown>;
  const patch = normalizePatch(input);
  const updated = await patchLead(auth.ws, lead.id, patch);

  const note = typeof input.note === "string" ? input.note.trim().slice(0, 4000) : "";
  if (note) {
    await insertNote(auth.ws, "lead", lead.id, `API update: ${note}`);
  }
  if (updated.length === 0 && !note) {
    return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
  }
  await logActivity(
    auth.agent,
    "update_lead",
    `Updated ${lead.company}: ${[...updated, ...(note ? ["note"] : [])].join(", ")}`,
    { type: "lead", id: lead.id }
  );
  return NextResponse.json({ id: lead.id, updated, note_added: Boolean(note) });
}
