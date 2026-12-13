import { NextResponse, type NextRequest } from "next/server";
import { sql } from "@/lib/db";
import { authorize, logActivity } from "@/lib/apiAuth";
import { findDuplicate, insertLead, insertNote, normalizeLead } from "@/lib/leads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BATCH = 100;

/**
 * GET /api/leads
 * Lists existing leads so an agent can avoid duplicates, skip "Do not contact", and find leads to enrich
 * (for example, leads with no phone).
 * Optional: ?status=Do%20not%20contact
 */
export async function GET(req: NextRequest) {
  const auth = await authorize(req);
  if ("denied" in auth) return auth.denied;
  const ws = auth.ws;
  const status = req.nextUrl.searchParams.get("status");
  const rows = await sql(
    `SELECT id, company, website, phone, city, branches, tier, fit_score, status, source, icp_id,
            next_step, next_date, created_at::text AS created_at
     FROM leads WHERE workspace_id = $1 ${status ? "AND status = $2" : ""} ORDER BY id DESC LIMIT 5000`,
    status ? [ws, status] : [ws]
  );
  return NextResponse.json({ leads: rows });
}

/**
 * POST /api/leads
 * Body: one lead object, an array of leads, or { "leads": [...] } (max 100 per request).
 * Fields: company (required), website, phone, city, branches, tier, source, source_url,
 *         signals, brief, fit_score (0-100), next_step, next_date (YYYY-MM-DD), status.
 * Duplicates (same company name or website domain) are skipped, including any lead marked "Do not contact".
 */
export async function POST(req: NextRequest) {
  const auth = await authorize(req, { write: true });
  if ("denied" in auth) return auth.denied;
  const ws = auth.ws;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body must be JSON." }, { status: 400 });
  }
  const items: unknown[] = Array.isArray(body)
    ? body
    : body && typeof body === "object" && Array.isArray((body as { leads?: unknown }).leads)
      ? (body as { leads: unknown[] }).leads
      : [body];
  if (items.length === 0) return NextResponse.json({ error: "No leads given." }, { status: 400 });
  if (items.length > MAX_BATCH) {
    return NextResponse.json({ error: `Send at most ${MAX_BATCH} leads per request.` }, { status: 413 });
  }

  const created: { id: number; company: string }[] = [];
  const skipped: { company: string | null; reason: string; existing_id?: number }[] = [];

  for (const item of items) {
    if (!item || typeof item !== "object") {
      skipped.push({ company: null, reason: "not an object" });
      continue;
    }
    const raw = item as Record<string, unknown>;
    const lead = normalizeLead({ source: "Agent research", ...raw, contact_id: null });
    if (!lead) {
      skipped.push({ company: null, reason: "missing company" });
      continue;
    }
    if (lead.status === "Converted") lead.status = "New";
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
    await insertNote(ws, "lead", id, "Added by the leads API.");
    created.push({ id, company: lead.company });
    await logActivity(auth.agent, "add_lead", `Added lead ${lead.company}`, { type: "lead", id });
  }

  return NextResponse.json({ created, skipped }, { status: created.length ? 201 : 200 });
}
