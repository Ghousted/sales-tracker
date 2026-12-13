// Web search through the Brave Search API, used to find people at a company from public
// search results (for example LinkedIn profile titles). It never opens or logs in to LinkedIn.
import { sql } from "@/lib/db";
import { todayManila } from "@/lib/format";

/** Most web searches the app sends in one day (Manila time). 30 a day stays inside Brave's free monthly credit. */
export function webDailyLimit(): number {
  const n = Number(process.env.WEB_SEARCH_DAILY_LIMIT);
  return Number.isInteger(n) && n >= 0 ? n : 30;
}

export async function webSearchUsage(): Promise<{ used_today: number; daily_limit: number; left_today: number; enabled: boolean }> {
  const limit = webDailyLimit();
  const rows = await sql<{ searches: number }>(`SELECT searches FROM web_search_usage WHERE day = $1`, [todayManila()]);
  const used = rows[0]?.searches ?? 0;
  return { used_today: used, daily_limit: limit, left_today: Math.max(0, limit - used), enabled: Boolean(process.env.BRAVE_SEARCH_API_KEY) };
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

export async function webSearch(q: string, count = 20): Promise<WebResult[]> {
  const key = process.env.BRAVE_SEARCH_API_KEY;
  if (!key) throw new WebSearchError("People search is off. Add BRAVE_SEARCH_API_KEY in Vercel to turn it on.");
  if (!(await takeWebSearch())) {
    throw new WebSearchError(`The daily limit of ${webDailyLimit()} web searches is used. Try again tomorrow, or use your own web search.`);
  }
  const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(q)}&count=${Math.min(20, Math.max(1, count))}`;
  const res = await fetch(url, {
    headers: { Accept: "application/json", "X-Subscription-Token": key },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) throw new WebSearchError("Brave refused the API key. Check BRAVE_SEARCH_API_KEY.");
    if (res.status === 429) throw new WebSearchError("Brave says the search limit is reached. Try again later.");
    throw new WebSearchError(`Brave search failed (${res.status}).`);
  }
  const data = (await res.json()) as { web?: { results?: { title?: string; url?: string; description?: string }[] } };
  const strip = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
  return (data.web?.results ?? [])
    .filter((r) => r.url && r.title)
    .map((r) => ({ title: strip(r.title!), url: r.url!, description: strip(r.description ?? "") }));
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

export type PersonHit = { name: string; headline: string; linkedin: string; snippet: string; mentions_company: boolean };

/** Searches public LinkedIn profile results for people at a company in the given roles. */
export async function findPeople(company: string, roles: string[], location: string | null): Promise<PersonHit[]> {
  const roleQuery = roles.length ? `(${roles.slice(0, 6).map((r) => `"${r.replace(/"/g, "")}"`).join(" OR ")})` : "";
  // "Reyes Pharmacy Inc." finds fewer profiles than "Reyes Pharmacy", so search without the suffix.
  const core = company.replace(COMPANY_SUFFIX, " ").replace(/[",.]/g, " ").replace(/\s+/g, " ").trim() || company.replace(/"/g, "");
  const q = [`site:linkedin.com/in`, `"${core}"`, roleQuery, location ? `"${location.replace(/"/g, "")}"` : ""].filter(Boolean).join(" ");
  const results = await webSearch(q, 20);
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
    hits.push({
      name: name.trim(),
      headline: rest.join(" - ").trim(),
      linkedin,
      snippet: r.description.slice(0, 300),
      mentions_company: words.length > 0 && words.every((w) => text.includes(w)),
    });
  }
  return hits.sort((a, b) => Number(b.mentions_company) - Number(a.mentions_company));
}
