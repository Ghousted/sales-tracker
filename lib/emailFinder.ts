// Finds email addresses for a company without paid APIs: it reads the company's own site,
// learns the email pattern from the addresses it finds, and checks that the domain takes mail.
// It cannot prove that a mailbox exists (that needs SMTP on port 25, which Vercel blocks),
// so every address it builds from a pattern is marked as not verified.

import { promises as dns } from "node:dns";
import { FetchError, fetchSite, type SitePage } from "@/lib/fetchSite";

export type EmailStatus = "found" | "pattern" | "guess";
export const EMAIL_STATUSES: readonly EmailStatus[] = ["found", "pattern", "guess"];

type Parts = { first: string; last: string | null };
const PATTERNS: Record<string, (p: Parts) => string | null> = {
  "first.last": (p) => (p.last ? `${p.first}.${p.last}` : null),
  first: (p) => p.first,
  flast: (p) => (p.last ? `${p.first[0]}${p.last}` : null),
  firstlast: (p) => (p.last ? `${p.first}${p.last}` : null),
  first_last: (p) => (p.last ? `${p.first}_${p.last}` : null),
  "f.last": (p) => (p.last ? `${p.first[0]}.${p.last}` : null),
  firstl: (p) => (p.last ? `${p.first}${p.last[0]}` : null),
  "last.first": (p) => (p.last ? `${p.last}.${p.first}` : null),
  last: (p) => p.last,
};
/** The patterns to try when the site gives no evidence, most common first. */
const DEFAULT_ORDER = ["first.last", "first", "flast"];

const ROLE_INBOX =
  /^(info|contact|contactus|hello|hi|sales|support|admin|office|inquir(y|ies)|enquir(y|ies)|marketing|hr|careers?|jobs|billing|accounts?|accounting|finance|team|help|service|reservations?|booking|bookings|orders?|customercare|customerservice|cs|noreply|no-reply|webmaster|media|press|events?|partners?|legal|privacy|recruitment|hiring|frontdesk|reception|mail|email)$/;

const PARTICLES = new Set(["de", "dela", "del", "la", "las", "los", "delos", "san", "santa", "sta", "sto", "van", "von", "der", "den", "da", "das", "do", "dos", "di", "du", "le", "mac", "mc", "bin", "binti", "al", "el"]);
const TITLES = new Set(["dr", "mr", "mrs", "ms", "miss", "engr", "atty", "arch", "prof", "sir", "jr", "sr", "ii", "iii", "iv", "md", "phd", "cpa"]);

/** Splits a person's name into lowercase ASCII first and last parts. */
export function nameParts(name: string): Parts | null {
  const words = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z\s'-]/g, " ")
    .replace(/['-]/g, "")
    .split(/\s+/)
    .filter((w) => w && !TITLES.has(w));
  if (words.length === 0) return null;
  if (words.length === 1) return { first: words[0], last: null };
  // Join surname particles to the surname: "Dela Cruz" -> "delacruz", "De los Santos" -> "delossantos".
  let start = words.length - 1;
  while (start > 1 && PARTICLES.has(words[start - 1])) start--;
  return { first: words[0], last: words.slice(start).join("") };
}

/** The domain of a website, without www. */
export function domainOf(website: string): string | null {
  try {
    const u = new URL(/^https?:\/\//i.test(website) ? website : `https://${website}`);
    return u.hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

async function mailServer(domain: string): Promise<{ accepts_mail: boolean; provider: string | null }> {
  try {
    const mx = await dns.resolveMx(domain);
    if (mx.length === 0) return { accepts_mail: false, provider: null };
    const host = mx.sort((a, b) => a.priority - b.priority)[0].exchange.toLowerCase();
    const provider = /google|googlemail/.test(host)
      ? "Google Workspace"
      : /outlook|microsoft/.test(host)
        ? "Microsoft 365"
        : /zoho/.test(host)
          ? "Zoho"
          : host;
    return { accepts_mail: true, provider };
  } catch {
    return { accepts_mail: false, provider: null };
  }
}

/** Reads the home page and up to max - 1 of its contact, about, team or branch pages. */
export async function crawlCompany(website: string, max: number): Promise<{ pages: SitePage[]; failed: { url: string; error: string }[] }> {
  const home = await fetchSite(website);
  const rank = (u: { text: string; url: string }) => {
    const t = `${u.url} ${u.text}`.toLowerCase();
    if (/contact/.test(t)) return 0;
    if (/about/.test(t)) return 1;
    if (/team|leadership|management/.test(t)) return 2;
    if (/branch|location|store|clinic/.test(t)) return 3;
    return 4;
  };
  const next = [...home.useful_links].sort((x, y) => rank(x) - rank(y)).slice(0, max - 1);
  const pages = [home];
  const failed: { url: string; error: string }[] = [];
  for (const link of next) {
    try {
      pages.push(await fetchSite(link.url));
    } catch (e) {
      failed.push({ url: link.url, error: e instanceof FetchError ? e.message : "Could not read the page." });
    }
  }
  return { pages, failed };
}

/** Names that look like people ("Juan Dela Cruz") in page text, to learn the email pattern from. */
function peopleOnPages(pages: SitePage[]): Parts[] {
  const out: Parts[] = [];
  for (const p of pages) {
    for (const m of p.text.matchAll(/\b([A-Z][a-z]{1,15})(?: [A-Z]\.?)?(?: (?:de la|dela|del|de|van|von|da|dos))? ([A-Z][a-z]{1,20})\b/g)) {
      const parts = nameParts(m[0]);
      if (parts) out.push(parts);
      if (out.length > 300) return out;
    }
  }
  return out;
}

export type FoundEmail = { email: string; status: EmailStatus; kind: "person" | "inbox"; source?: string; pattern?: string; note?: string };

export async function findEmails(website: string, people: { name: string; role?: string | null }[], maxPages: number) {
  const domain = domainOf(website);
  if (!domain) throw new FetchError("That is not a valid website or domain.");
  const [{ pages, failed }, mail] = await Promise.all([crawlCompany(website, maxPages), mailServer(domain)]);

  // Every address seen on the site, with the first page it was on.
  const seen = new Map<string, string>();
  for (const p of pages) for (const e of p.emails) if (!seen.has(e)) seen.set(e, p.url);

  const onDomain: FoundEmail[] = [];
  const other: { email: string; source: string }[] = [];
  for (const [email, source] of seen) {
    const [local, host] = email.split("@");
    if (host === domain || host.endsWith(`.${domain}`)) {
      onDomain.push({ email, status: "found", kind: ROLE_INBOX.test(local) ? "inbox" : "person", source });
    } else {
      other.push({ email, source });
    }
  }

  // Learn the pattern: which pattern turns a known name into a personal address we saw?
  const personal = onDomain.filter((e) => e.kind === "person").map((e) => e.email.split("@")[0]);
  const knownNames = [...people.map((p) => nameParts(p.name)).filter((x): x is Parts => x !== null), ...peopleOnPages(pages)];
  const votes = new Map<string, number>();
  for (const local of personal) {
    const hit = new Set<string>();
    for (const n of knownNames) {
      for (const [key, make] of Object.entries(PATTERNS)) {
        if (!hit.has(key) && make(n) === local) hit.add(key);
      }
    }
    if (hit.size === 0) {
      // No name matched. The shape alone still says something.
      if (/^[a-z]{2,}\.[a-z]{2,}$/.test(local)) hit.add("first.last");
      else if (/^[a-z]{2,}_[a-z]{2,}$/.test(local)) hit.add("first_last");
    }
    // A short local part like "juan" can match both "first" and "last"; count each once.
    for (const key of hit) votes.set(key, (votes.get(key) ?? 0) + 1);
  }
  const ranked = [...votes.entries()].sort((a, b) => b[1] - a[1]);
  const pattern = ranked[0] ? { pattern: ranked[0][0], examples: ranked[0][1] } : null;

  const results = people.slice(0, 10).map((person) => {
    const parts = nameParts(person.name);
    if (!parts) return { name: person.name, error: "Could not read this name." };
    const onSite = onDomain.find((e) => Object.values(PATTERNS).some((make) => make(parts) === e.email.split("@")[0]));
    if (onSite) return { name: person.name, best: { ...onSite, status: "found" as const }, alternatives: [] };
    const order = pattern ? [pattern.pattern, ...DEFAULT_ORDER.filter((k) => k !== pattern.pattern)] : DEFAULT_ORDER;
    const candidates = order
      .map((key) => ({ key, local: PATTERNS[key](parts) }))
      .filter((c): c is { key: string; local: string } => Boolean(c.local))
      .slice(0, 3)
      .map((c, i): FoundEmail => ({
        email: `${c.local}@${domain}`,
        status: pattern && i === 0 ? "pattern" : "guess",
        kind: "person",
        pattern: c.key,
      }));
    return {
      name: person.name,
      best: candidates[0] ?? null,
      alternatives: candidates.slice(1),
      note: parts.last ? undefined : "Only a first name was given, so the guesses are weak.",
    };
  });

  return {
    domain,
    accepts_mail: mail.accepts_mail,
    mail_provider: mail.provider,
    pattern: pattern ? { ...pattern, from_emails: personal.length } : null,
    emails_on_site: onDomain,
    other_emails_on_site: other.slice(0, 15),
    people: results,
    pages_read: pages.map((p) => p.url),
    failed,
    statuses: {
      found: "Seen on the company's own site.",
      pattern: "Built from the pattern of other addresses on the site. Likely, not verified.",
      guess: "A common pattern with no evidence from the site. Not verified.",
    },
    warning: mail.accepts_mail ? undefined : `${domain} has no mail server (no MX record). Emails at this domain will bounce.`,
  };
}
