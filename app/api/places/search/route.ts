import { NextResponse, type NextRequest } from "next/server";
import { authorize } from "@/lib/apiAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FIELDS = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.nationalPhoneNumber",
  "places.internationalPhoneNumber",
  "places.websiteUri",
  "places.businessStatus",
  "places.googleMapsUri",
  "places.primaryTypeDisplayName",
  "nextPageToken",
].join(",");

type Place = {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  websiteUri?: string;
  businessStatus?: string;
  googleMapsUri?: string;
  primaryTypeDisplayName?: { text?: string };
};

/**
 * GET /api/places/search?q=dental clinic Quezon City&pageToken=...
 * Proxies Google Places Text Search (New), limited to the Philippines. The Google key stays in
 * the server's GOOGLE_PLACES_API_KEY and is never sent to the caller.
 * Search a brand name (for example "Uy Dental Clinic") to list its branches and count them.
 */
export async function GET(req: NextRequest) {
  const denied = authorize(req);
  if (denied) return denied;

  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) {
    return NextResponse.json({ error: "Places search is off. Set GOOGLE_PLACES_API_KEY." }, { status: 503 });
  }
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 200);
  const pageToken = (req.nextUrl.searchParams.get("pageToken") ?? "").trim().slice(0, 2000);
  if (!q) return NextResponse.json({ error: "Add a search query: ?q=..." }, { status: 400 });

  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": key,
      "X-Goog-FieldMask": FIELDS,
    },
    body: JSON.stringify({
      textQuery: q,
      regionCode: "PH",
      languageCode: "en",
      pageSize: 20,
      ...(pageToken ? { pageToken } : {}),
    }),
    cache: "no-store",
  });

  const data = (await res.json().catch(() => ({}))) as {
    places?: Place[];
    nextPageToken?: string;
    error?: { message?: string; status?: string };
  };
  if (!res.ok) {
    return NextResponse.json(
      { error: "Google Places request failed.", status: res.status, detail: data.error?.message ?? data.error?.status ?? null },
      { status: 502 }
    );
  }

  const places = (data.places ?? []).map((p) => ({
    place_id: p.id ?? null,
    name: p.displayName?.text ?? null,
    address: p.formattedAddress ?? null,
    phone: p.nationalPhoneNumber ?? p.internationalPhoneNumber ?? null,
    website: p.websiteUri ?? null,
    status: p.businessStatus ?? null,
    type: p.primaryTypeDisplayName?.text ?? null,
    maps_url: p.googleMapsUri ?? null,
  }));
  return NextResponse.json({ query: q, count: places.length, places, nextPageToken: data.nextPageToken ?? null });
}
