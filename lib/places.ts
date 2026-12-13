// Google Places Text Search (New). The Google key stays on the server.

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

export type PlaceResult = {
  place_id: string | null;
  name: string | null;
  address: string | null;
  phone: string | null;
  website: string | null;
  status: string | null;
  type: string | null;
  maps_url: string | null;
};

export type PlacesResponse =
  | { ok: true; query: string; count: number; places: PlaceResult[]; nextPageToken: string | null }
  | { ok: false; status: number; error: string; detail?: string | null };

/** Searches Google Places. regionCode defaults to PH; pass another two-letter code to search elsewhere. */
export async function searchPlaces(query: string, pageToken = "", regionCode = "PH"): Promise<PlacesResponse> {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) return { ok: false, status: 503, error: "Places search is off. Set GOOGLE_PLACES_API_KEY." };
  const q = query.trim().slice(0, 200);
  if (!q) return { ok: false, status: 400, error: "Add a search query." };
  const region = /^[A-Za-z]{2}$/.test(regionCode) ? regionCode.toUpperCase() : "PH";
  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": FIELDS },
    body: JSON.stringify({
      textQuery: q,
      regionCode: region,
      languageCode: "en",
      pageSize: 20,
      ...(pageToken ? { pageToken: pageToken.slice(0, 2000) } : {}),
    }),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as {
    places?: Place[];
    nextPageToken?: string;
    error?: { message?: string; status?: string };
  };
  if (!res.ok) {
    return { ok: false, status: 502, error: "Google Places request failed.", detail: data.error?.message ?? data.error?.status ?? null };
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
  return { ok: true, query: q, count: places.length, places, nextPageToken: data.nextPageToken ?? null };
}
