import { NextResponse, type NextRequest } from "next/server";
import { authorize } from "@/lib/apiAuth";
import { searchPlaces } from "@/lib/places";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/places/search?q=dental clinic Quezon City&pageToken=...&region=PH
 * Proxies Google Places Text Search (New). The Google key stays in GOOGLE_PLACES_API_KEY.
 * Search a brand name (for example "Uy Dental Clinic") to list its branches and count them.
 */
export async function GET(req: NextRequest) {
  const auth = await authorize(req);
  if ("denied" in auth) return auth.denied;
  const sp = req.nextUrl.searchParams;
  const r = await searchPlaces(sp.get("q") ?? "", sp.get("pageToken") ?? "", sp.get("region") ?? "PH");
  if (!r.ok) return NextResponse.json({ error: r.error, detail: r.detail ?? null }, { status: r.status });
  const { ok: _ok, ...body } = r;
  return NextResponse.json(body);
}
