// Web search through SearXNG, the open-source metasearch engine (github.com/searxng/searxng).
// The company runs its own SearXNG and the app calls its JSON API. It is used to find people
// at a company from public search results (for example LinkedIn profile titles). It never
// opens or logs in to LinkedIn.
import { sql } from "@/lib/db";
import { todayManila } from "@/lib/format";

/** Most web searches the app sends in one day (Manila time), so the search engines behind SearXNG do not block it. */
export function webDailyLimit(): number {
  const n = Number(process.env.WEB_SEARCH_DAILY_LIMIT);
  return Number.isInteger(n) && n >= 0 ? n : 50;
}

function searxngUrl(): string | null {
  const raw = process.env.SEARXNG_URL?.trim();
  if (!raw) return null;
  return raw.replace(/\/+$/, "");
}

export async function webSearchUsage(): Promise<{ used_today: number; daily_limit: number; left_today: number; enabled: boolean }> {
  const limit = webDailyLimit();
  const rows = await sql<{ searches: number }>(`SELECT searches FROM web_search_usage WHERE day = $1`, [todayManila()]);
  const used = rows[0]?.searches ?? 0;
  return { used_today: used, daily_limit: limit, left_today: Math.max(0, limit - used), enabled: Boolean(searxngUrl()) };
}

async function takeWebSearch(): Promise<boolean> {
  const limit = webDailyLimit();
  if (limit === 0) return false;
  const rows = await sql<{ searches: number }>(
    `INSERT INTO web_search_usage (day, searches) VALUES ($1, 1)
     ON CONFLICT (day) DO UPDATE SET searches = web_search_usage.searches + 1
       WHERE web_search_usage.searches < $2
     RETURNING searches`,
    [todayManila(), limit]
  );
  return Boolean(rows[0]);
}

export class WebSearchError extends Error {}

export type WebResult = { title: string; url: string; description: string };

/**
 * Sends one search to SearXNG. SEARXNG_URL is the instance address. When the instance is
 * behind a login, SEARXNG_AUTH holds the whole Authorization header value (for example
 * "Basic ..." or "Bearer ...").
 */
export async function webSearch(q: string): Promise<WebResult[]> {
  const base = searxngUrl();
  if (!base) throw new WebSearchError("People search is off. Set SEARXNG_URL to your SearXNG instance to turn it on.");
  if (!(await takeWebSearch())) {
    throw new WebSearchError(`The daily limit of ${webDailyLimit()} web searches is used. Try again tomorrow, or use your own web search.`);
  }
  const headers: Record<string, string> = { Accept: "application/json" };
  if (process.env.SEARXNG_AUTH) headers.Authorization = process.env.SEARXNG_AUTH;
  let res: Response;
  try {
    res = await fetch(`${base}/search?format=json&safesearch=0&q=${encodeURIComponent(q)}`, {
      headers,
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new WebSearchError("Could not reach SearXNG. Check that the instance is running and SEARXNG_URL is right.");
  }
  if (!res.ok) {
    if (res.status === 401) throw new WebSearchError("SearXNG asked for a login. Check SEARXNG_AUTH.");
    if (res.status === 403) throw new WebSearchError("SearXNG refused the request. Turn on the json format in its settings.yml.");
    if (res.status === 429) throw new WebSearchError("SearXNG says there are too many searches. Try again later.");
    throw new WebSearchError(`SearXNG search failed (${res.status}).`);
  }
  let data: { results?: { title?: string; url?: string; content?: string }[]; unresponsive_engines?: unknown[] };
  try {
    data = await res.json();
  } catch {
    throw new WebSearchError("SearXNG did not send JSON. Turn on the json format in its settings.yml.");
  }
  const strip = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
  return (data.results ?? [])
    .filter((r) => r.url && r.title)
    .map((r) => ({ title: strip(r.title!), url: r.url!, description: strip(r.content ?? "") }));
}

const COMPANY_SUFFIX = /\b(inc|incorporated|corp|corporation|co|company|ltd|limited|llc|opc|plc|group|holdings|enterprises?|phils?|philippines)\b\.?/gi;

/** The words of a company name that identify it, without suffixes like Inc or Corp. */
export function companyWords(company: string): string[] {
  return company
    .toLowerCase()
    .replace(COMPANY_SUFFIX, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1);
}

export type PersonHit = {
  name: string;
  headline: string;
  linkedin: string;
  snippet: string;
  /** The profile title (the person's current job) names the company. The strongest sign. */
  headline_names_company: boolean;
  /** The title or snippet names the company. It can be a past job. */
  mentions_company: boolean;
};

/** Searches public LinkedIn profile results for people at a company in the given roles. */
export async function findPeople(company: string, roles: string[], location: string | null): Promise<PersonHit[]> {
  const roleQuery = roles.length ? `(${roles.slice(0, 6).map((r) => `"${r.replace(/"/g, "")}"`).join(" OR ")})` : "";
  // "Reyes Pharmacy Inc." finds fewer profiles than "Reyes Pharmacy", so search without the suffix.
  const core = company.replace(COMPANY_SUFFIX, " ").replace(/[",.]/g, " ").replace(/\s+/g, " ").trim() || company.replace(/"/g, "");
  const q = [`site:linkedin.com/in`, `"${core}"`, roleQuery, location ? `"${location.replace(/"/g, "")}"` : ""].filter(Boolean).join(" ");
  const results = await webSearch(q);
  const words = companyWords(company);
  const hits: PersonHit[] = [];
  const seen = new Set<string>();
  for (const r of results) {
    let u: URL;
    try {
      u = new URL(r.url);
    } catch {
      continue;
    }
    if (!/(^|\.)linkedin\.com$/.test(u.hostname) || !u.pathname.startsWith("/in/")) continue;
    const linkedin = `https://www.linkedin.com${u.pathname.replace(/\/+$/, "")}`;
    if (seen.has(linkedin)) continue;
    seen.add(linkedin);
    const title = r.title.replace(/\s*[|\-–]\s*LinkedIn\s*$/i, "");
    const [name, ...rest] = title.split(/\s+[-–|]\s+/);
    const text = `${r.title} ${r.description}`.toLowerCase();
    const has = (t: string) => words.length > 0 && words.every((w) => t.includes(w));
    hits.push({
      name: name.trim(),
      headline: rest.join(" - ").trim(),
      linkedin,
      snippet: r.description.slice(0, 300),
      headline_names_company: has(title.toLowerCase()),
      mentions_company: has(text),
    });
  }
  const score = (h: PersonHit) => Number(h.headline_names_company) * 2 + Number(h.mentions_company);
  return hits.sort((a, b) => score(b) - score(a));
}
